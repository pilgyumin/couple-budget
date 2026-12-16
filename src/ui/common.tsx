import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Category, Entry, Ledger } from '../data/types';
import { addMonths, monthTitle, signedWon, startOfMonth } from '../lib/format';

// MARK: 앱 공통 상태

export interface AppState {
  uid: string;
  myName: string;
  ledger: Ledger;
  ledgers: Ledger[];
  categories: Category[];
  month: Date;
  setMonth: (d: Date) => void;
  toast: (message: string) => void;
  openEntry: (entry: Entry | null) => void;
}

export const AppContext = createContext<AppState | null>(null);

export function useApp(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('AppContext 없음');
  return ctx;
}

// MARK: 토스트 (짧은 안내 메시지)

export function useToast(): [string | null, (m: string) => void] {
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), 3200);
    return () => clearTimeout(t);
  }, [message]);
  return [message, useCallback((m: string) => setMessage(m), [])];
}

export const Toast = ({ message }: { message: string | null }) =>
  message ? <div className="toast" role="status">{message}</div> : null;

// MARK: 레이아웃

export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) =>
  <section className={`card ${className}`}>{children}</section>;

export function Page({ title, children, action, onBack }: {
  title: string; children: ReactNode; action?: ReactNode; onBack?: () => void;
}) {
  return (
    <div className="page">
      <header className="page-header">
        {onBack ? <button className="link back" onClick={onBack}>‹ 뒤로</button> : <span />}
        <h1>{title}</h1>
        <div className="page-action">{action}</div>
      </header>
      <div className="page-body">{children}</div>
    </div>
  );
}

export function Sheet({ title, onClose, children, primary }: {
  title: string; onClose: () => void; children: ReactNode;
  primary?: { label: string; onClick: () => void; disabled?: boolean };
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header className="sheet-header">
          <button className="link" onClick={onClose}>취소</button>
          <h2>{title}</h2>
          {primary
            ? <button className="link strong" onClick={primary.onClick} disabled={primary.disabled}>{primary.label}</button>
            : <span />}
        </header>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function MonthSwitcher() {
  const { month, setMonth } = useApp();
  return (
    <div className="month-switcher">
      <button aria-label="이전 달" onClick={() => setMonth(addMonths(month, -1))}>‹</button>
      <button className="month-title" onClick={() => setMonth(startOfMonth(new Date()))}>{monthTitle(month)}</button>
      <button aria-label="다음 달" onClick={() => setMonth(addMonths(month, 1))}>›</button>
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div className="segmented" role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={o.value === value}
          className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

// MARK: 카테고리 / 기록 표시

export function CategoryIcon({ category, size = 40 }: { category?: Pick<Category, 'icon' | 'color'> | null; size?: number }) {
  const color = category?.color ?? '#8395A7';
  return (
    <span className="cat-icon" style={{ width: size, height: size, fontSize: size * 0.5, background: `${color}29` }}>
      {category?.icon ?? '❔'}
    </span>
  );
}

export function EntryRow({ entry, onClick }: { entry: Entry; onClick?: () => void }) {
  const { categories, myName } = useApp();
  const category = categories.find((c) => c.id === entry.categoryId) ?? null;
  const title = entry.memo.trim() || category?.name || '미분류';
  const author = entry.authorName === myName ? `${entry.authorName}(나)` : entry.authorName;
  return (
    <button className="entry-row" onClick={onClick}>
      <CategoryIcon category={category} />
      <span className="entry-text">
        <span className="entry-title">{title}</span>
        <span className="entry-sub">
          {entry.needsReview
            ? <span className="badge warn">확인 필요</span>
            : entry.source === 'auto' ? <span className="badge auto" title="자동 입력">⚡</span> : null}
          {category?.name ?? '미분류'} · {author}
        </span>
      </span>
      <span className={`entry-amount ${entry.isIncome ? 'income' : ''}`}>{signedWon(entry.amount, entry.isIncome)}</span>
    </button>
  );
}

export function Empty({ icon, title, text }: { icon: string; title: string; text?: string }) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <strong>{title}</strong>
      {text && <p>{text}</p>}
    </div>
  );
}

// MARK: 집계

export function sum(entries: Entry[], isIncome: boolean) {
  return entries.filter((e) => e.isIncome === isIncome).reduce((s, e) => s + e.amount, 0);
}

export interface CategoryTotal { id: string; name: string; icon: string; color: string; amount: number }

export function categoryTotals(entries: Entry[], categories: Category[], isIncome: boolean): CategoryTotal[] {
  const map = new Map<string, CategoryTotal>();
  for (const e of entries.filter((x) => x.isIncome === isIncome)) {
    const c = categories.find((x) => x.id === e.categoryId);
    const key = c?.id ?? 'none';
    const cur = map.get(key) ?? { id: key, name: c?.name ?? '미분류', icon: c?.icon ?? '❔', color: c?.color ?? '#B2BEC3', amount: 0 };
    cur.amount += e.amount;
    map.set(key, cur);
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount);
}

export function authorTotals(entries: Entry[], isIncome: boolean) {
  const map = new Map<string, number>();
  for (const e of entries.filter((x) => x.isIncome === isIncome)) {
    const name = e.authorName || '알 수 없음';
    map.set(name, (map.get(name) ?? 0) + e.amount);
  }
  return [...map.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
}
