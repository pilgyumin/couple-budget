const numberFormat = new Intl.NumberFormat('ko-KR');

export const won = (n: number) => `${numberFormat.format(n)}원`;
export const signedWon = (n: number, isIncome: boolean) => `${isIncome ? '+' : '-'}${won(n)}`;

export function shortWon(n: number): string {
  const v = Math.abs(n);
  if (v >= 100_000_000) return `${(n / 100_000_000).toFixed(1)}억`;
  if (v >= 10_000) return `${Math.round(n / 10_000)}만`;
  return String(Math.round(n));
}

/** 입력 문자열에서 숫자만 남겨 천 단위 콤마를 붙인다 */
export function formatDigits(text: string): string {
  const digits = text.replace(/[^0-9]/g, '').slice(0, 13).replace(/^0+/, '');
  return digits ? numberFormat.format(Number(digits)) : '';
}

export const digitsValue = (text: string) => Number(text.replace(/[^0-9]/g, '').slice(0, 13) || 0);

// MARK: 날짜 (모두 기기 현지 시간 기준)

export const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
export const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1);
export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const isSameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();

export const monthTitle = (d: Date) => `${d.getFullYear()}년 ${d.getMonth() + 1}월`;

const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
export const dayTitle = (d: Date) => `${d.getMonth() + 1}월 ${d.getDate()}일 ${weekdays[d.getDay()]}요일`;
export const shortDay = (d: Date) => `${d.getMonth() + 1}/${d.getDate()} (${weekdays[d.getDay()]})`;
export const timeText = (d: Date) =>
  `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** <input type="date">용 yyyy-mm-dd */
export const toDateInput = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * 날짜 입력값을 Date로. 수정 중인 기록과 같은 날이면 원래 시각을 유지하고,
 * 오늘이면 현재 시각, 그 외에는 그날 정오로 둔다.
 */
export function fromDateInput(value: string, original?: Date): Date {
  const [y, m, d] = value.split('-').map(Number);
  const day = new Date(y, m - 1, d);
  if (original && startOfDay(original).getTime() === day.getTime()) return original;
  const now = new Date();
  if (startOfDay(now).getTime() === day.getTime()) return now;
  return new Date(y, m - 1, d, 12);
}

export function randomCode(length: number, alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}
