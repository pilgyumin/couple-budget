import {
  arrayRemove, arrayUnion, collection, deleteDoc, deleteField, doc, getDoc, getDocs, limit, orderBy, query,
  serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch, type DocumentData, type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db } from '../firebase';
import { DEFAULT_EXPENSE, DEFAULT_INCOME } from '../lib/defaults';
import { randomCode } from '../lib/format';
import type { Category, Entry, InboxLog, Ledger, Profile } from './types';

// MARK: 경로

export const ledgerRef = (id: string) => doc(db, 'ledgers', id);
export const entriesCol = (ledgerId: string) => collection(db, 'ledgers', ledgerId, 'entries');
export const categoriesCol = (ledgerId: string) => collection(db, 'ledgers', ledgerId, 'categories');
export const inboxCol = (ledgerId: string) => collection(db, 'ledgers', ledgerId, 'inbox');
export const inboxKeysCol = (ledgerId: string) => collection(db, 'ledgers', ledgerId, 'inboxKeys');
export const inboxLogCol = (ledgerId: string) => collection(db, 'ledgers', ledgerId, 'inboxLog');
export const profileRef = (uid: string) => doc(db, 'users', uid);

// MARK: 변환

const toDate = (v: unknown): Date => (v instanceof Timestamp ? v.toDate() : v instanceof Date ? v : new Date());

export function toLedger(s: QueryDocumentSnapshot<DocumentData>): Ledger {
  const d = s.data();
  return {
    id: s.id,
    name: d.name ?? '우리 가계부',
    monthlyBudget: d.monthlyBudget ?? 0,
    ownerId: d.ownerId,
    members: d.members ?? [],
    memberNames: d.memberNames ?? {},
  };
}

export function toCategory(s: QueryDocumentSnapshot<DocumentData>): Category {
  const d = s.data();
  return {
    id: s.id, name: d.name ?? '미분류', icon: d.icon ?? '🏷️', color: d.color ?? '#8395A7',
    isIncome: !!d.isIncome, sortOrder: d.sortOrder ?? 0,
  };
}

export function toEntry(s: QueryDocumentSnapshot<DocumentData>): Entry {
  const d = s.data();
  return {
    id: s.id,
    amount: d.amount ?? 0,
    isIncome: !!d.isIncome,
    date: toDate(d.date),
    memo: d.memo ?? '',
    merchant: d.merchant ?? null,
    categoryId: d.categoryId ?? null,
    authorUid: d.authorUid ?? '',
    authorName: d.authorName ?? '',
    source: d.source === 'auto' ? 'auto' : 'manual',
    rawText: d.rawText ?? null,
    needsReview: !!d.needsReview,
    createdAt: toDate(d.createdAt),
  };
}

export function toInboxLog(s: QueryDocumentSnapshot<DocumentData>): InboxLog {
  const d = s.data();
  return {
    id: s.id, processedAt: toDate(d.processedAt), sentAt: toDate(d.sentAt), authorName: d.authorName ?? '',
    title: d.title ?? '', body: d.body ?? '', result: d.result ?? '', status: d.status ?? 'ignored',
  };
}

// MARK: 프로필

export const saveProfile = (uid: string, data: Partial<Profile>) => setDoc(profileRef(uid), data, { merge: true });

// MARK: 가계부

export async function createLedger(uid: string, myName: string, name: string): Promise<string> {
  const ref = doc(collection(db, 'ledgers'));
  // 규칙상 가계부가 먼저 있어야 카테고리를 만들 수 있다
  await setDoc(ref, {
    name, monthlyBudget: 0, ownerId: uid, members: [uid], memberNames: { [uid]: myName }, createdAt: serverTimestamp(),
  });
  const batch = writeBatch(db);
  DEFAULT_EXPENSE.forEach((c, i) => batch.set(doc(categoriesCol(ref.id)), { ...c, isIncome: false, sortOrder: i }));
  DEFAULT_INCOME.forEach((c, i) => batch.set(doc(categoriesCol(ref.id)), { ...c, isIncome: true, sortOrder: i }));
  await batch.commit();
  await saveProfile(uid, { currentLedgerId: ref.id });
  return ref.id;
}

export const updateLedger = (id: string, data: Partial<Pick<Ledger, 'name' | 'monthlyBudget'>>) =>
  updateDoc(ledgerRef(id), data);

export async function updateMyNameEverywhere(uid: string, name: string, ledgerIds: string[]) {
  await saveProfile(uid, { name });
  await Promise.all(ledgerIds.map((id) => updateDoc(ledgerRef(id), { [`memberNames.${uid}`]: name })));
  // 내 자동 입력 키의 이름도 바꿔 이후 자동 기록의 작성자 이름이 맞도록
  await Promise.all(ledgerIds.map(async (id) => {
    const keys = await getDocs(query(inboxKeysCol(id), where('uid', '==', uid)));
    await Promise.all(keys.docs.map((k) => updateDoc(k.ref, { name })));
  }));
}

/** 가계부와 그 안의 모든 데이터를 삭제 (소유자만) */
export async function deleteLedgerDeep(id: string) {
  for (const col of [entriesCol(id), categoriesCol(id), inboxCol(id), inboxKeysCol(id), inboxLogCol(id)]) {
    for (;;) {
      const snap = await getDocs(query(col, limit(400)));
      if (snap.empty) break;
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  }
  await deleteDoc(ledgerRef(id));
}

export async function leaveLedger(id: string, uid: string) {
  await updateDoc(ledgerRef(id), { members: arrayRemove(uid), [`memberNames.${uid}`]: deleteField() });
}

// MARK: 초대 코드

export async function createInvite(ledgerId: string, uid: string): Promise<{ code: string; expiresAt: Date }> {
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomCode(6);
    try {
      // 이미 있는 코드면 규칙상 '수정'이 되어 거부되므로 다른 코드로 재시도
      await setDoc(doc(db, 'invites', code), { ledgerId, createdBy: uid, createdAt: serverTimestamp(), expiresAt: Timestamp.fromDate(expiresAt) });
      return { code, expiresAt };
    } catch (e) {
      if (attempt === 4) throw e;
    }
  }
  throw new Error('초대 코드를 만들지 못했어요');
}

export async function joinWithCode(rawCode: string, uid: string, myName: string): Promise<string> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const invite = await getDoc(doc(db, 'invites', code));
  if (!invite.exists()) throw new Error('초대 코드를 찾을 수 없어요. 코드를 다시 확인해 주세요.');
  const { ledgerId, expiresAt } = invite.data();
  if (expiresAt instanceof Timestamp && expiresAt.toDate() < new Date()) throw new Error('만료된 초대 코드예요. 새 코드를 받아 주세요.');
  // 참여와 초대 코드 삭제를 한 번에 처리 (보안 규칙: 초대 코드는 한 번만 사용 가능)
  const batch = writeBatch(db);
  batch.update(ledgerRef(ledgerId), { members: arrayUnion(uid), [`memberNames.${uid}`]: myName, joinCode: code });
  batch.delete(doc(db, 'invites', code));
  await batch.commit();
  await saveProfile(uid, { currentLedgerId: ledgerId });
  return ledgerId;
}

// MARK: 기록

export interface EntryInput {
  amount: number;
  isIncome: boolean;
  date: Date;
  memo: string;
  categoryId: string | null;
}

/** 오프라인에서도 바로 반영되도록 쓰기 완료를 기다리지 않는다 (서버 반영은 자동) */
export function addEntry(ledgerId: string, input: EntryInput, uid: string, authorName: string) {
  const ref = doc(entriesCol(ledgerId));
  return setDoc(ref, {
    ...input, date: Timestamp.fromDate(input.date), merchant: null, authorUid: uid, authorName,
    source: 'manual', rawText: null, needsReview: false, createdAt: serverTimestamp(),
  });
}

export function updateEntry(ledgerId: string, id: string, input: EntryInput) {
  return updateDoc(doc(entriesCol(ledgerId), id), {
    ...input, date: Timestamp.fromDate(input.date), needsReview: false,
  });
}

export const deleteEntry = (ledgerId: string, id: string) => deleteDoc(doc(entriesCol(ledgerId), id));

export async function fetchAllEntries(ledgerId: string): Promise<Entry[]> {
  const snap = await getDocs(query(entriesCol(ledgerId), orderBy('date', 'asc')));
  return snap.docs.map(toEntry);
}

// MARK: 카테고리

export function saveCategory(ledgerId: string, category: Omit<Category, 'id'> & { id?: string }) {
  const { id, ...data } = category;
  const ref = id ? doc(categoriesCol(ledgerId), id) : doc(categoriesCol(ledgerId));
  return setDoc(ref, data, { merge: true });
}

export const deleteCategory = (ledgerId: string, id: string) => deleteDoc(doc(categoriesCol(ledgerId), id));

export function reorderCategories(ledgerId: string, ordered: Category[]) {
  const batch = writeBatch(db);
  ordered.forEach((c, i) => {
    if (c.sortOrder !== i) batch.update(doc(categoriesCol(ledgerId), c.id), { sortOrder: i });
  });
  return batch.commit();
}

// MARK: 자동 입력 키

export async function getOrCreateInboxKey(ledgerId: string, uid: string, name: string): Promise<string> {
  const existing = await getDocs(query(inboxKeysCol(ledgerId), where('uid', '==', uid), limit(1)));
  if (!existing.empty) return existing.docs[0].id;
  return createInboxKey(ledgerId, uid, name);
}

export async function createInboxKey(ledgerId: string, uid: string, name: string): Promise<string> {
  const key = randomCode(24, 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789');
  await setDoc(doc(inboxKeysCol(ledgerId), key), { uid, name, createdAt: serverTimestamp() });
  return key;
}

/** 키 재발급: 이전 키는 즉시 막힌다 */
export async function rotateInboxKey(ledgerId: string, uid: string, name: string): Promise<string> {
  const existing = await getDocs(query(inboxKeysCol(ledgerId), where('uid', '==', uid)));
  await Promise.all(existing.docs.map((d) => deleteDoc(d.ref)));
  return createInboxKey(ledgerId, uid, name);
}

export async function clearInboxLog(ledgerId: string) {
  const snap = await getDocs(inboxLogCol(ledgerId));
  const batch = writeBatch(db);
  snap.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
}
