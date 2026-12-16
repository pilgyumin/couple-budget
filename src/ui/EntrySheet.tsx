import { useEffect, useRef, useState } from 'react';
import { addEntry, deleteEntry, updateEntry } from '../data/api';
import type { Entry } from '../data/types';
import { digitsValue, formatDigits, fromDateInput, isSameMonth, toDateInput, won } from '../lib/format';
import { CategoryIcon, Segmented, Sheet, useApp } from './common';

export function EntrySheet({ entry, onClose }: { entry: Entry | null; onClose: () => void }) {
  const { ledger, categories, uid, myName, month, toast } = useApp();
  const defaultDate = isSameMonth(month, new Date()) ? new Date() : month;

  const [isIncome, setIsIncome] = useState(entry?.isIncome ?? false);
  const [amountText, setAmountText] = useState(entry ? formatDigits(String(entry.amount)) : '');
  const [date, setDate] = useState(toDateInput(entry?.date ?? defaultDate));
  const [memo, setMemo] = useState(entry?.memo ?? '');
  const [categoryId, setCategoryId] = useState<string | null>(entry?.categoryId ?? null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);

  const amount = digitsValue(amountText);
  const visible = categories.filter((c) => c.isIncome === isIncome);

  useEffect(() => { if (!entry) amountRef.current?.focus(); }, [entry]);

  const changeType = (income: boolean) => {
    setIsIncome(income);
    if (categories.find((c) => c.id === categoryId)?.isIncome !== income) setCategoryId(null);
  };

  const save = () => {
    const input = { amount, isIncome, date: fromDateInput(date, entry?.date), memo: memo.trim(), categoryId };
    // 오프라인이어도 바로 닫히도록 완료를 기다리지 않는다
    const write = entry ? updateEntry(ledger.id, entry.id, input) : addEntry(ledger.id, input, uid, myName);
    write.catch((e) => toast(`저장 실패: ${e.message}`));
    onClose();
  };

  const remove = () => {
    if (!entry) return;
    deleteEntry(ledger.id, entry.id).catch((e) => toast(`삭제 실패: ${e.message}`));
    onClose();
  };

  return (
    <Sheet title={entry ? '기록 수정' : '기록 추가'} onClose={onClose}
      primary={{ label: '저장', onClick: save, disabled: amount === 0 }}>
      <Segmented value={isIncome ? 'income' : 'expense'} onChange={(v) => changeType(v === 'income')}
        options={[{ value: 'expense', label: '지출' }, { value: 'income', label: '수입' }]} />

      <div className="group">
        <div className="group-title">금액</div>
        <div className="amount-input">
          <input ref={amountRef} inputMode="numeric" placeholder="0" aria-label="금액" value={amountText}
            onChange={(e) => setAmountText(formatDigits(e.target.value))} />
          <span>원</span>
        </div>
        <div className="chips">
          {[10_000, 50_000, 100_000].map((step) => (
            <button key={step} className="chip" onClick={() => setAmountText(formatDigits(String(amount + step)))}>
              +{step / 10_000}만
            </button>
          ))}
          <button className="chip ghost" onClick={() => setAmountText('')}>지우기</button>
        </div>
      </div>

      <div className="group">
        <div className="group-title">카테고리</div>
        <div className="category-grid">
          {visible.map((c) => (
            <button key={c.id} className={`category-cell ${categoryId === c.id ? 'on' : ''}`}
              style={categoryId === c.id ? { borderColor: c.color } : undefined}
              onClick={() => setCategoryId(categoryId === c.id ? null : c.id)}>
              <CategoryIcon category={c} size={44} />
              <span>{c.name}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="group list">
        <label className="row">
          <span>날짜</span>
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </label>
        <label className="row">
          <span>메모</span>
          <input value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="예: 마트, 점심" />
        </label>
        <div className="row">
          <span>작성자</span>
          <span className="muted">{entry?.authorName ?? myName}</span>
        </div>
      </div>

      {entry?.rawText && (
        <div className="group">
          <div className="group-title">⚡ 받은 알림 원문 (자동 입력)</div>
          <pre className="raw">{entry.rawText}</pre>
          {entry.needsReview && <p className="hint">가맹점을 읽지 못했어요. 내용을 확인하고 저장하면 '확인 필요'에서 빠져요.</p>}
        </div>
      )}

      {entry && (
        <div className="group">
          {confirmDelete
            ? <button className="danger full" onClick={remove}>{won(entry.amount)} 기록을 정말 삭제할까요?</button>
            : <button className="danger-text full" onClick={() => setConfirmDelete(true)}>이 기록 삭제</button>}
        </div>
      )}
    </Sheet>
  );
}
