import { signOut, type User } from 'firebase/auth';
import { useCallback, useMemo, useState } from 'react';
import { saveProfile } from './data/api';
import { auth } from './firebase';
import { useAuthUser, useCategories, useInboxProcessor, useLedgers, useProfile } from './data/hooks';
import type { Entry, Ledger } from './data/types';
import { startOfMonth } from './lib/format';
import { AuthScreen } from './ui/AuthScreen';
import { AppContext, Toast, useToast, type AppState } from './ui/common';
import { EntrySheet } from './ui/EntrySheet';
import { HomeTab } from './ui/HomeTab';
import { ListTab } from './ui/ListTab';
import { Onboarding } from './ui/Onboarding';
import { SettingsTab } from './ui/SettingsTab';
import { StatsTab } from './ui/StatsTab';

export default function App() {
  const user = useAuthUser();
  const [toastMessage, toast] = useToast();

  let content;
  if (user === undefined) content = <Splash />;
  else if (user === null) content = <AuthScreen />;
  else content = <SignedIn key={user.uid} user={user} toast={toast} />;

  return (
    <>
      {content}
      <Toast message={toastMessage} />
    </>
  );
}

const Splash = () => <div className="splash"><img src={import.meta.env.BASE_URL + 'icon-192.png'} alt="" width={72} height={72} /></div>;

function SignedIn({ user, toast }: { user: User; toast: (m: string) => void }) {
  const profileState = useProfile(user.uid);
  const ledgers = useLedgers(user.uid);
  if (profileState === 'denied') return <NotAllowed email={user.email} />;
  const profile = profileState;
  const myName = profile?.name || user.displayName || '';

  if (profile === undefined || ledgers === undefined) return <Splash />;
  if (!myName) return <NameSetup uid={user.uid} />;
  if (ledgers.length === 0) return <Onboarding uid={user.uid} myName={myName} onError={toast} />;

  const ledger = ledgers.find((l) => l.id === profile?.currentLedgerId) ?? ledgers[0];
  return <Main key={ledger.id} uid={user.uid} myName={myName} ledger={ledger} ledgers={ledgers} toast={toast} />;
}

function NotAllowed({ email }: { email: string | null }) {
  return (
    <div className="auth">
      <div className="card" style={{ textAlign: 'center', padding: 24 }}>
        <div style={{ fontSize: 40 }}>🔒</div>
        <h2>사용할 수 없는 계정이에요</h2>
        <p className="muted">{email ?? '이 계정'}은(는) 이 가계부를 쓸 수 있는 계정 목록에 없어요.</p>
        <button className="primary" onClick={() => signOut(auth)}>로그아웃</button>
      </div>
    </div>
  );
}

function NameSetup({ uid }: { uid: string }) {
  const [name, setName] = useState('');
  return (
    <div className="auth">
      <form className="card form" onSubmit={(e) => { e.preventDefault(); if (name.trim()) saveProfile(uid, { name: name.trim() }); }}>
        <label>
          <span>가계부에 표시될 내 이름</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 남편, 아내, 지민" autoFocus />
        </label>
        <button className="primary" disabled={!name.trim()}>저장</button>
      </form>
    </div>
  );
}

type Tab = 'home' | 'list' | 'stats' | 'settings';

function Main({ uid, myName, ledger, ledgers, toast }: {
  uid: string; myName: string; ledger: Ledger; ledgers: Ledger[]; toast: (m: string) => void;
}) {
  const categories = useCategories(ledger.id);
  const [tab, setTab] = useState<Tab>('home');
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [editing, setEditing] = useState<Entry | null | undefined>(undefined); // undefined: 닫힘, null: 새 기록

  const onInboxError = useCallback((m: string) => toast(m), [toast]);
  useInboxProcessor(ledger.id, categories, onInboxError);

  const state: AppState = useMemo(() => ({
    uid, myName, ledger, ledgers, categories, month, setMonth, toast, openEntry: setEditing,
  }), [uid, myName, ledger, ledgers, categories, month, toast]);

  return (
    <AppContext.Provider value={state}>
      <main className="tab-content">
        {tab === 'home' && <HomeTab />}
        {tab === 'list' && <ListTab />}
        {tab === 'stats' && <StatsTab />}
        {tab === 'settings' && <SettingsTab />}
      </main>
      {(tab === 'home' || tab === 'list') && (
        <button className="fab" aria-label="기록 추가" onClick={() => setEditing(null)}>＋</button>
      )}
      <nav className="tabbar">
        {([['home', '🏠', '홈'], ['list', '📋', '내역'], ['stats', '📊', '통계'], ['settings', '⚙️', '설정']] as const).map(([id, icon, label]) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
            <span className="tab-icon">{icon}</span>
            <span>{label}</span>
          </button>
        ))}
      </nav>
      {editing !== undefined && <EntrySheet entry={editing} onClose={() => setEditing(undefined)} />}
    </AppContext.Provider>
  );
}
