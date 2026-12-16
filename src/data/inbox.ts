import {
  doc, getDoc, getDocs, query, runTransaction, serverTimestamp, Timestamp, where,
  type DocumentData, type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db } from '../firebase';
import { suggestCategory } from '../lib/categoryRules';
import { won } from '../lib/format';
import { parseNotification, type ParsedTransaction } from '../lib/parser';
import { entriesCol, inboxKeysCol, inboxLogCol, toEntry } from './api';
import type { Category, Entry, InboxLog } from './types';

const DUPLICATE_WINDOW_MS = 5 * 60 * 1000;
const CANCEL_LOOKBACK_MS = 60 * 24 * 60 * 60 * 1000;

/**
 * 단축어가 보낸 알림(받은 알림함)을 하나 처리한다.
 * 두 분의 기기가 동시에 처리하려 해도 트랜잭션으로 한 번만 처리된다.
 */
export async function processInboxItem(ledgerId: string, item: QueryDocumentSnapshot<DocumentData>, categories: Category[]) {
  const data = item.data();
  const title: string = typeof data.title === 'string' ? data.title : '';
  const body: string = typeof data.body === 'string' ? data.body : '';
  const app: string | null = typeof data.app === 'string' ? data.app : null;
  const sentAt: Date = data.sentAt instanceof Timestamp ? data.sentAt.toDate() : new Date();

  const keyDoc = await getDoc(doc(inboxKeysCol(ledgerId), String(data.key ?? '')));
  const author = keyDoc.exists() ? { uid: keyDoc.data().uid as string, name: keyDoc.data().name as string } : { uid: '', name: '알 수 없음' };

  const parsed = parseNotification(title, body, app);
  const raw = [title, body].filter(Boolean).join('\n');

  let log: Omit<InboxLog, 'id' | 'processedAt'>;
  let entryToCreate: Record<string, unknown> | null = null;
  let entryToDelete: Entry | null = null;

  const base = { sentAt, authorName: author.name, title, body };

  if (parsed.type === 'ignored') {
    log = { ...base, status: 'ignored', result: `무시: ${parsed.reason}` };
  } else if (parsed.tx.kind === 'cancel') {
    entryToDelete = await findOriginalPayment(ledgerId, parsed.tx, sentAt, author.uid);
    const label = `${parsed.tx.merchant ?? '가맹점 미확인'} ${won(parsed.tx.amount)}`;
    log = entryToDelete
      ? { ...base, status: 'cancelled', result: `취소: ${label} 결제 기록을 삭제했어요` }
      : { ...base, status: 'failed', result: `취소: 원래 결제를 찾지 못했어요 (${label})` };
  } else {
    const tx = parsed.tx;
    const isIncome = tx.kind === 'income';
    const label = `${tx.merchant ?? '가맹점 미확인'} ${won(tx.amount)}`;
    if (await isDuplicate(ledgerId, tx, isIncome, sentAt)) {
      log = { ...base, status: 'duplicate', result: `중복: ${label} (이미 기록됨)` };
    } else {
      const categoryId = await matchCategory(ledgerId, tx.merchant, isIncome, categories);
      const needsReview = tx.merchant === null;
      entryToCreate = {
        amount: tx.amount, isIncome, date: Timestamp.fromDate(sentAt), memo: tx.merchant ?? '', merchant: tx.merchant,
        categoryId, authorUid: author.uid, authorName: author.name, source: 'auto', rawText: raw, needsReview,
        createdAt: serverTimestamp(),
      };
      const kind = isIncome ? '수입' : '지출';
      log = needsReview
        ? { ...base, status: 'review', result: `기록(확인 필요): ${kind} ${label}` }
        : { ...base, status: 'recorded', result: `기록: ${kind} ${label}` };
    }
  }

  await runTransaction(db, async (t) => {
    const fresh = await t.get(item.ref);
    if (!fresh.exists()) return; // 다른 기기가 이미 처리함
    t.delete(item.ref);
    if (entryToCreate) t.set(doc(entriesCol(ledgerId)), entryToCreate);
    if (entryToDelete) t.delete(doc(entriesCol(ledgerId), entryToDelete.id));
    t.set(doc(inboxLogCol(ledgerId)), {
      ...log, sentAt: Timestamp.fromDate(log.sentAt), processedAt: serverTimestamp(),
    });
  });
}

/** 날짜 범위로만 조회하고(색인 불필요) 나머지 조건은 기기에서 거른다 */
async function entriesBetween(ledgerId: string, start: Date, end: Date): Promise<Entry[]> {
  const snap = await getDocs(query(entriesCol(ledgerId),
    where('date', '>=', Timestamp.fromDate(start)), where('date', '<=', Timestamp.fromDate(end))));
  return snap.docs.map(toEntry);
}

async function isDuplicate(ledgerId: string, tx: ParsedTransaction, isIncome: boolean, at: Date) {
  const nearby = await entriesBetween(ledgerId, new Date(at.getTime() - DUPLICATE_WINDOW_MS), new Date(at.getTime() + DUPLICATE_WINDOW_MS));
  return nearby.some((e) => e.amount === tx.amount && e.isIncome === isIncome && sameMerchant(e.merchant ?? e.memo, tx.merchant));
}

/**
 * 취소 알림으로 지울 원래 결제를 찾는다. 위조된 알림으로 기록이 지워지지 않도록 조건을 좁게 둔다:
 * 같은 사람의 키로 자동 기록된 지출만, 가맹점이 양쪽 모두 확인되고 같을 때만.
 */
async function findOriginalPayment(ledgerId: string, tx: ParsedTransaction, at: Date, authorUid: string): Promise<Entry | null> {
  if (!tx.merchant || !authorUid) return null;
  const recent = await entriesBetween(ledgerId, new Date(at.getTime() - CANCEL_LOOKBACK_MS), new Date(at.getTime() + 60_000));
  return recent
    .filter((e) => !e.isIncome && e.source === 'auto' && e.authorUid === authorUid && e.amount === tx.amount
      && !!e.merchant && sameMerchant(e.merchant, tx.merchant))
    .sort((a, b) => b.date.getTime() - a.date.getTime())[0] ?? null;
}

async function matchCategory(ledgerId: string, merchant: string | null, isIncome: boolean, categories: Category[]) {
  const valid = new Set(categories.map((c) => c.id));
  // 1) 같은 가맹점을 전에 분류한 이력 (사용자가 고친 분류를 학습)
  if (merchant) {
    const snap = await getDocs(query(entriesCol(ledgerId), where('merchant', '==', merchant)));
    const previous = snap.docs.map(toEntry)
      .filter((e) => e.isIncome === isIncome && e.categoryId && valid.has(e.categoryId))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
    if (previous) return previous.categoryId;
  }
  // 2) 키워드 규칙
  const name = suggestCategory(merchant, isIncome);
  return categories.find((c) => c.isIncome === isIncome && c.name === name)?.id ?? null;
}

function sameMerchant(a: string | null, b: string | null) {
  const x = a?.trim();
  const y = b?.trim();
  if (!x || !y) return true;
  return x.includes(y) || y.includes(x);
}
