import { useState } from 'react';
import { createLedger, joinWithCode } from '../data/api';
import { Card } from './common';

export function Onboarding({ uid, myName, onError }: { uid: string; myName: string; onError: (m: string) => void }) {
  const [name, setName] = useState('우리 가계부');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (task: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await task();
    } catch (e) {
      const denied = (e as { code?: string })?.code === 'permission-denied';
      onError(denied
        ? '권한이 없어요. Firebase 보안 규칙이 최신인지, 허용 이메일 목록에 내 이메일이 있는지 확인해 주세요.'
        : e instanceof Error ? e.message : '문제가 생겼어요.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <header className="page-header"><span /><h1>시작하기</h1><span /></header>
      <div className="page-body">
        <p className="lead">{myName}님, 반가워요! 👋</p>
        <Card>
          <h3>✨ 새 가계부 만들기</h3>
          <p className="muted">가계부를 만들고 설정 → 함께 쓰기에서 배우자에게 초대 코드를 보내세요.</p>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="가계부 이름" aria-label="가계부 이름" />
          <button className="primary" disabled={busy}
            onClick={() => run(() => createLedger(uid, myName, name.trim() || '우리 가계부'))}>만들기</button>
        </Card>
        <Card>
          <h3>💌 초대 코드로 참여하기</h3>
          <p className="muted">배우자가 보내준 6자리 코드를 입력하세요.</p>
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="예: K7P2QX"
            aria-label="초대 코드" maxLength={8} autoCapitalize="characters" className="code-input" />
          <button className="primary" disabled={busy || code.trim().length < 6}
            onClick={() => run(() => joinWithCode(code, uid, myName))}>참여하기</button>
        </Card>
      </div>
    </div>
  );
}
