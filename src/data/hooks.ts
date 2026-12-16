import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection, limit, onSnapshot, orderBy, query, Timestamp, where,
  type DocumentData, type DocumentReference, type FirestoreError, type DocumentSnapshot, type Query, type QueryDocumentSnapshot,
  type QuerySnapshot, type SnapshotListenOptions,
} from 'firebase/firestore';
import { useEffect, useRef, useState } from 'react';
import { auth, db } from '../firebase';
import {
  categoriesCol, entriesCol, inboxCol, inboxLogCol, profileRef, toCategory, toEntry, toInboxLog, toLedger,
} from './api';
import { processInboxItem } from './inbox';
import type { Category, Entry, InboxLog, Ledger, Profile } from './types';

/**
 * 실시간 구독. 권한 오류 등으로 끊기면 잠시 뒤 다시 연결한다.
 * (예: 가계부를 막 만들거나 참여한 직후, 서버 반영 전에 구독이 시작되면 한 번 거부될 수 있음)
 */
function resilient(subscribe: (onError: (e: FirestoreError) => void) => () => void, onFail?: (e: FirestoreError) => void): () => void {
  let stopped = false;
  let attempt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let unsubscribe = () => {};
  const start = () => {
    unsubscribe = subscribe((e) => {
      if (stopped) return;
      onFail?.(e);
      timer = setTimeout(start, Math.min(500 * 2 ** attempt++, 15000));
    });
  };
  start();
  return () => {
    stopped = true;
    clearTimeout(timer);
    unsubscribe();
  };
}

function listenQuery(q: Query<DocumentData>, onNext: (s: QuerySnapshot<DocumentData>) => void, options: SnapshotListenOptions = {}) {
  return resilient((onError) => onSnapshot(q, options, onNext, onError));
}

function listenDoc(ref: DocumentReference<DocumentData>, onNext: (s: DocumentSnapshot<DocumentData>) => void, onFail?: (e: FirestoreError) => void) {
  return resilient((onError) => onSnapshot(ref, onNext, onError), onFail);
}

export function useAuthUser(): User | null | undefined {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  return user;
}

/** 내 프로필. 'denied'는 보안 규칙의 허용 목록에 없는 계정(내 프로필조차 읽을 수 없음). */
export function useProfile(uid: string): Profile | null | undefined | 'denied' {
  const [profile, setProfile] = useState<Profile | null | undefined | 'denied'>(undefined);
  useEffect(() => listenDoc(
    profileRef(uid),
    (s) => setProfile(s.exists() ? (s.data() as Profile) : null),
    (e) => { if (e.code === 'permission-denied') setProfile('denied'); },
  ), [uid]);
  return profile;
}

export function useLedgers(uid: string): Ledger[] | undefined {
  const [ledgers, setLedgers] = useState<Ledger[] | undefined>(undefined);
  useEffect(() => listenQuery(
    query(collection(db, 'ledgers'), where('members', 'array-contains', uid)),
    (s) => setLedgers(s.docs.map(toLedger).sort((a, b) => a.name.localeCompare(b.name, 'ko'))),
  ), [uid]);
  return ledgers;
}

export function useCategories(ledgerId: string): Category[] {
  const [categories, setCategories] = useState<Category[]>([]);
  useEffect(() => listenQuery(categoriesCol(ledgerId), (s) =>
    setCategories(s.docs.map(toCategory).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'ko')))), [ledgerId]);
  return categories;
}

/** 기간 [start, end) 의 기록, 최신순 */
export function useEntries(ledgerId: string, start: Date, end: Date): Entry[] | undefined {
  const [entries, setEntries] = useState<Entry[] | undefined>(undefined);
  const s = start.getTime();
  const e = end.getTime();
  useEffect(() => {
    setEntries(undefined);
    return listenQuery(
      query(entriesCol(ledgerId), where('date', '>=', Timestamp.fromMillis(s)), where('date', '<', Timestamp.fromMillis(e)), orderBy('date', 'desc')),
      (snap) => setEntries(snap.docs.map(toEntry).sort((a, b) => b.date.getTime() - a.date.getTime() || b.createdAt.getTime() - a.createdAt.getTime())),
    );
  }, [ledgerId, s, e]);
  return entries;
}

export function useReviewEntries(ledgerId: string): Entry[] {
  const [entries, setEntries] = useState<Entry[]>([]);
  useEffect(() => listenQuery(query(entriesCol(ledgerId), where('needsReview', '==', true)),
    (s) => setEntries(s.docs.map(toEntry).sort((a, b) => b.date.getTime() - a.date.getTime()))), [ledgerId]);
  return entries;
}

export function useInboxLog(ledgerId: string): InboxLog[] | undefined {
  const [items, setItems] = useState<InboxLog[] | undefined>(undefined);
  useEffect(() => listenQuery(query(inboxLogCol(ledgerId), orderBy('processedAt', 'desc'), limit(50)),
    (s) => setItems(s.docs.map(toInboxLog))), [ledgerId]);
  return items;
}

/** 받은 알림함을 지켜보다가 새 알림이 오면 하나씩 처리 */
export function useInboxProcessor(ledgerId: string, categories: Category[], onError: (message: string) => void) {
  const categoriesRef = useRef(categories);
  categoriesRef.current = categories;
  const ready = categories.length > 0;

  useEffect(() => {
    if (!ready) return;
    const inFlight = new Set<string>();
    let queue: Promise<void> = Promise.resolve();
    const enqueue = (item: QueryDocumentSnapshot<DocumentData>) => {
      if (inFlight.has(item.id)) return;
      inFlight.add(item.id);
      queue = queue
        .then(() => processInboxItem(ledgerId, item, categoriesRef.current))
        .catch((e) => onError(`자동 입력 처리 실패: ${e instanceof Error ? e.message : String(e)}`))
        .finally(() => inFlight.delete(item.id));
    };
    return listenQuery(inboxCol(ledgerId), (s) => {
      // 서버에서 확인된 항목만 처리 (오프라인 캐시 상태에서는 처리하지 않음)
      if (s.metadata.fromCache) return;
      s.docs.forEach(enqueue);
    }, { includeMetadataChanges: true });
  }, [ledgerId, ready, onError]);
}
