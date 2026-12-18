import { signOut } from 'firebase/auth';
import { useState } from 'react';
import {
  createInvite, createLedger, deleteLedgerDeep, fetchAllEntries, leaveLedger, saveProfile, updateLedger, updateMyNameEverywhere,
} from '../data/api';
import { auth } from '../firebase';
import { digitsValue, formatDigits, toDateInput } from '../lib/format';
import { AutoInputPage } from './AutoInput';
import { CategoryManager } from './CategoryManager';
import { Card, Page, useApp } from './common';

export function SettingsTab() {
  const [page, setPage] = useState<'main' | 'categories' | 'auto'>('main');
  if (page === 'categories') return <CategoryManager onBack={() => setPage('main')} />;
  if (page === 'auto') return <AutoInputPage onBack={() => setPage('main')} />;
  return <SettingsMain open={setPage} />;
}

function SettingsMain({ open }: { open: (p: 'categories' | 'auto') => void }) {
  const { uid, myName, ledger, ledgers, categories, toast } = useApp();
  const catName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? '미분류';
  const [name, setName] = useState(myName);
  const [ledgerName, setLedgerName] = useState(ledger.name);
  const [budget, setBudget] = useState(ledger.monthlyBudget ? formatDigits(String(ledger.monthlyBudget)) : '');
  const [confirm, setConfirm] = useState<'delete' | 'leave' | null>(null);
  const isOwner = ledger.ownerId === uid;
  const fail = (e: unknown) => toast(e instanceof Error ? e.message : '문제가 생겼어요.');

  const saveName = () => {
    const n = name.trim();
    if (n && n !== myName) updateMyNameEverywhere(uid, n, ledgers.map((l) => l.id)).then(() => toast('이름을 바꿨어요')).catch(fail);
  };
  const saveLedger = () => {
    const n = ledgerName.trim() || '우리 가계부';
    const b = digitsValue(budget);
    if (n !== ledger.name || b !== ledger.monthlyBudget) updateLedger(ledger.id, { name: n, monthlyBudget: b }).catch(fail);
  };

  const switchLedger = (id: string) => saveProfile(uid, { currentLedgerId: id }).catch(fail);
  const newLedger = () => {
    const n = prompt('새 가계부 이름', '새 가계부');
    if (n !== null) createLedger(uid, myName, n.trim() || '새 가계부').catch(fail);
  };

  const exportCsv = async () => {
    try {
      const entries = await fetchAllEntries(ledger.id);
      const csv = buildCsv(entries.map((e) => [
        toDateInput(e.date), e.isIncome ? '수입' : '지출', catName(e.categoryId), String(e.amount), e.memo, e.authorName,
      ]));
      const file = new File([csv], `${ledger.name}.csv`, { type: 'text/csv' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `${ledger.name} 내보내기` });
      } else {
        const url = URL.createObjectURL(file);
        const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') fail(e);
    }
  };
  return (
    <Page title="설정">
      <div className="group-title">내 정보</div>
      <Card className="list">
        <label className="row"><span>내 이름</span>
          <input value={name} onChange={(e) => setName(e.target.value)} onBlur={saveName} aria-label="내 이름" />
        </label>
        <div className="row"><span>계정</span><span className="muted small">{auth.currentUser?.email}</span></div>
      </Card>

      <div className="group-title">가계부</div>
      <Card className="list">
        <label className="row"><span>가계부 이름</span>
          <input value={ledgerName} onChange={(e) => setLedgerName(e.target.value)} onBlur={saveLedger} aria-label="가계부 이름" />
        </label>
        <label className="row"><span>월 예산</span>
          <span className="inline">
            <input inputMode="numeric" placeholder="설정 안 함" value={budget} aria-label="월 예산"
              onChange={(e) => setBudget(formatDigits(e.target.value))} onBlur={saveLedger} />원
          </span>
        </label>
      </Card>

      <div className="group-title">함께 쓰기</div>
      <Sharing />

      <div className="group-title">자동 입력 · 카테고리</div>
      <Card className="list">
        <button className="row nav" onClick={() => open('auto')}><span>⚡ 알림으로 자동 입력</span><span className="chev">›</span></button>
        <button className="row nav" onClick={() => open('categories')}><span>🏷️ 카테고리 관리</span><span className="chev">›</span></button>
      </Card>

      <div className="group-title">가계부 목록</div>
      <Card className="list">
        {ledgers.map((l) => (
          <button key={l.id} className="row nav" onClick={() => switchLedger(l.id)}>
            <span>{l.name} {l.members.length > 1 && <span className="muted small">👥 {l.members.length}명</span>}</span>
            {l.id === ledger.id && <span className="check">✓</span>}
          </button>
        ))}
        <button className="row nav accent" onClick={newLedger}>＋ 새 가계부 만들기</button>
      </Card>

      <div className="group-title">데이터</div>
      <Card className="list">
        <button className="row nav" onClick={exportCsv}><span>📤 CSV로 내보내기 (엑셀)</span><span className="chev">›</span></button>
        {isOwner && ledgers.length > 1 && (
          confirm === 'delete'
            ? <button className="row danger" onClick={() => deleteLedgerDeep(ledger.id).then(() => switchLedger(ledgers.find((l) => l.id !== ledger.id)!.id)).catch(fail)}>
                정말 삭제할까요? 모든 기록이 삭제되고 배우자에게서도 사라져요
              </button>
            : <button className="row danger-text" onClick={() => setConfirm('delete')}>이 가계부 삭제</button>
        )}
        {!isOwner && (
          confirm === 'leave'
            ? <button className="row danger" onClick={() => leaveLedger(ledger.id, uid).catch(fail)}>정말 나갈까요? 다시 들어오려면 초대 코드가 필요해요</button>
            : <button className="row danger-text" onClick={() => setConfirm('leave')}>이 가계부에서 나가기</button>
        )}
      </Card>

      <Card className="list">
        <button className="row danger-text" onClick={() => signOut(auth)}>로그아웃</button>
      </Card>
      <p className="footnote">아이폰: Safari에서 열고 공유 버튼 → <b>홈 화면에 추가</b>를 누르면 앱처럼 쓸 수 있어요.</p>
    </Page>
  );
}

function Sharing() {
  const { uid, ledger, toast } = useApp();
  const [invite, setInvite] = useState<{ code: string; expiresAt: Date } | null>(null);
  const [busy, setBusy] = useState(false);
  const others = Object.entries(ledger.memberNames).filter(([id]) => id !== uid && ledger.members.includes(id));

  const makeInvite = async () => {
    setBusy(true);
    try {
      setInvite(await createInvite(ledger.id, uid));
    } catch (e) {
      toast(e instanceof Error ? e.message : '초대 코드를 만들지 못했어요.');
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    if (!invite) return;
    const text = `우가우가 가계부에 초대할게요!\n앱 주소: ${location.origin + import.meta.env.BASE_URL}\n초대 코드: ${invite.code}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast('초대 메시지를 복사했어요'); }
    } catch { /* 공유 취소 */ }
  };

  return (
    <Card>
      {others.length > 0
        ? <p className="positive-text">👥 함께 쓰는 중: {others.map(([, n]) => n).join(', ')}</p>
        : <p className="muted small">배우자를 초대하면 같은 가계부를 실시간으로 함께 기록할 수 있어요.</p>}
      {invite ? (
        <div className="invite">
          <div className="muted small">초대 코드 (7일 동안 유효)</div>
          <div className="invite-code" data-testid="invite-code">{invite.code}</div>
          <button className="primary" onClick={share}>메시지로 보내기</button>
        </div>
      ) : (
        <button className="primary" disabled={busy} onClick={makeInvite}>
          {others.length > 0 ? '초대 코드 다시 만들기' : '💌 배우자 초대 코드 만들기'}
        </button>
      )}
    </Card>
  );
}

function buildCsv(rows: string[][]): string {
  // 엑셀 수식 주입 방지: =, +, -, @, 탭, CR로 시작하는 글자는 앞에 '를 붙여 글자로 취급 (금액 열은 숫자라 제외)
  const neutralize = (f: string) => (/^[=+\-@\t\r]/.test(f) && !/^-?\d+$/.test(f) ? `'${f}` : f);
  const esc = (raw: string) => {
    const f = neutralize(raw);
    return /[",\n\r]/.test(f) ? `"${f.replace(/"/g, '""')}"` : f;
  };
  // BOM: 엑셀에서 한글이 깨지지 않도록
  return '﻿' + [['날짜', '구분', '카테고리', '금액', '메모', '작성자'], ...rows].map((r) => r.map(esc).join(',')).join('\n');
}
