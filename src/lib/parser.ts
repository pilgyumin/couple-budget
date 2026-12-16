/**
 * 결제·입금 알림(토스 푸시, 카드사 문자, 카카오톡 알림톡 등)의 텍스트를 해석한다.
 * 아이폰 앱(Swift) 버전의 NotificationParser와 같은 규칙이다.
 */

export type Kind = 'expense' | 'income' | 'cancel';

export interface ParsedTransaction {
  kind: Kind;
  amount: number;
  merchant: string | null;
}

export type ParseResult =
  | { type: 'transaction'; tx: ParsedTransaction }
  | { type: 'ignored'; reason: string };

export function parseNotification(title: string | null | undefined, body: string, appName?: string | null): ParseResult {
  const text = normalize([title, body].filter((s): s is string => !!s).join('\n'));
  if (!text) return { type: 'ignored', reason: '내용 없음' };
  if (text.includes('(광고)') || text.startsWith('광고') || text.startsWith('[광고]')) {
    return { type: 'ignored', reason: '광고 알림' };
  }
  const amount = findAmount(text);
  if (amount === null) return { type: 'ignored', reason: '금액 없음' };
  const kind = detectKind(text);
  if (!kind) return { type: 'ignored', reason: '결제·입금 알림이 아님' };
  const merchant = findMerchant(text, kind, appName ?? null);
  return { type: 'transaction', tx: { kind, amount, merchant } };
}

// MARK: 정규화

export function normalize(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/ /g, ' ')
    .split('\n')
    .map((line) => line.trim().split(/[ \t]+/).filter(Boolean).join(' '))
    .filter((line) => line.length > 0)
    .join('\n');
}

// MARK: 금액

const AMOUNT = /(?<![0-9,.])([0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)\s*원/g;
/** 금액 바로 앞에 이런 단어가 있으면 결제 금액이 아니다 (예: "잔액 120,000원", "누적 500,000원") */
const NON_PAYMENT_PREFIXES = ['잔액', '누적', '한도', '남은', '포인트', '적립', '할인', '이용가능', '가능금액'];

export function findAmount(text: string): number | null {
  for (const match of text.matchAll(AMOUNT)) {
    const value = Number(match[1].replace(/,/g, ''));
    if (!Number.isFinite(value) || value <= 0) continue;
    const index = match.index ?? 0;
    const lineStart = text.lastIndexOf('\n', index - 1) + 1;
    const before = text.slice(lineStart, index);
    const nearBefore = Array.from(before).slice(-8).join('');
    if (NON_PAYMENT_PREFIXES.some((w) => nearBefore.includes(w))) continue;
    return value;
  }
  return null;
}

// MARK: 종류

const RECEIVED_TRANSFER = /님이\s*[0-9,]+\s*원[을를]?\s*보냈/;
const EXPENSE_WORDS = ['결제', '승인', '출금', '사용', '송금', '보냈', '이체', '납부', '지출', '구매'];

export function detectKind(text: string): Kind | null {
  if (text.includes('취소') || text.includes('환불')) return 'cancel';
  if (text.includes('입금') || text.includes('들어왔') || RECEIVED_TRANSFER.test(text)) return 'income';
  if (EXPENSE_WORDS.some((w) => text.includes(w))) return 'expense';
  if (text.includes('받았') || text.includes('급여') || text.includes('월급')) return 'income';
  return null;
}

// MARK: 가맹점 / 상대방

const SENT_TO = /([^\s]+?)님에게/;
const RECEIVED_FROM = /([^\s]+?)님이/;
const AT_PLACE = /([^\n|·]+?)에서/;

export function findMerchant(text: string, kind: Kind, appName: string | null): string | null {
  // 1) 송금
  if (kind !== 'income') {
    const name = firstGroup(SENT_TO, text);
    if (name) return `${name} 송금`;
  }
  if (kind === 'income') {
    const name = firstGroup(RECEIVED_FROM, text);
    if (name && isPlausible(name, appName)) return name;
  }

  // 2) "스타벅스 강남점에서 6,500원 결제했어요"
  const place = firstGroup(AT_PLACE, text);
  if (place) {
    const cleaned = cleanCandidate(place);
    if (isPlausible(cleaned, appName)) return cleaned;
  }

  // 3) 줄 단위
  const lines = text.split('\n').flatMap((l) => l.split(/[|·]/));
  const amountLine = lines.findIndex((l) => findAmount(l) !== null);
  const candidates: { index: number; value: string }[] = [];
  lines.forEach((line, index) => {
    const cleaned = cleanCandidate(line);
    if (isPlausible(cleaned, appName)) candidates.push({ index, value: cleaned });
  });
  if (candidates.length === 0) return null;
  if (amountLine < 0) return candidates[candidates.length - 1].value;
  const after = candidates.find((c) => c.index > amountLine);
  if (after) return after.value;
  const same = candidates.find((c) => c.index === amountLine);
  if (same) return same.value;
  const before = candidates.filter((c) => c.index < amountLine);
  return before.length ? before[before.length - 1].value : null;
}

const REMOVALS: RegExp[] = [
  /\[[^\]]*\]/g, // [Web발신]
  /\([^)]*\)/g, // (1234)
  /[0-9][0-9,]*\s*원[을를이가]?/g, // 12,000원
  /[0-9]{1,4}[/.\-][0-9]{1,2}([/.\-][0-9]{1,2})?/g, // 12/16
  /[0-9]{1,2}:[0-9]{2}(:[0-9]{2})?/g, // 21:07
  /(일시불|할부\s*[0-9]*\s*(개월)?)/g,
  /(결제|승인|출금|입금|사용|이체|송금|납부|구매|취소|환불)\s*(완료|됐어요|되었어요|되었습니다|했어요|했습니다|하셨습니다)?/g,
  /(됐어요|되었어요|되었습니다|했어요|했습니다)/g,
];

export function cleanCandidate(raw: string): string {
  let s = raw;
  for (const pattern of REMOVALS) s = s.replace(pattern, ' ');
  const words = s.split(/\s+/).filter(Boolean);
  // "토스페이로 스타벅스" → "스타벅스"
  while (words.length > 1 && (words[0].endsWith('로') || words[0].endsWith('으로'))) words.shift();
  return words.join(' ').replace(/^[\s.,:;\-~!?'"]+|[\s.,:;\-~!?'"]+$/g, '');
}

const BLOCKED_WORDS = new Set(['토스', '토스뱅크', '토스페이', '카카오페이', '네이버페이', '카카오뱅크', '알림', '안내']);
const BLOCKED_FRAGMENTS = ['카드', '승인', '결제', '일시불', '할부', '누적', '잔액', '한도', '발신',
  '체크', '입금', '출금', '이용가능', '은행', '뱅크', '고객님', '님'];

export function isPlausible(candidate: string, appName: string | null): boolean {
  const s = candidate.trim();
  const length = Array.from(s).length;
  if (length < 2 || length > 40) return false;
  if (!/\p{L}/u.test(s)) return false;
  if (s.includes('*')) return false; // 홍*동
  if (appName && s === appName) return false;
  if (s.split(' ').some((w) => BLOCKED_WORDS.has(w))) return false;
  if (BLOCKED_FRAGMENTS.some((f) => s.includes(f))) return false;
  return true;
}

function firstGroup(regex: RegExp, text: string): string | null {
  const m = regex.exec(text);
  const value = m?.[1]?.trim();
  return value ? value : null;
}
