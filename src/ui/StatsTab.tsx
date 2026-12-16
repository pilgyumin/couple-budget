import { useState } from 'react';
import { useEntries } from '../data/hooks';
import type { Entry } from '../data/types';
import { addMonths, shortWon, won } from '../lib/format';
import { Card, categoryTotals, CategoryIcon, Empty, MonthSwitcher, Page, Segmented, sum, useApp, type CategoryTotal } from './common';

export function StatsTab() {
  const { ledger, categories, month } = useApp();
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const monthEntries = useEntries(ledger.id, month, addMonths(month, 1)) ?? [];
  const sixMonths = useEntries(ledger.id, addMonths(month, -5), addMonths(month, 1)) ?? [];
  const totals = categoryTotals(monthEntries, categories, type === 'income');

  return (
    <Page title="통계">
      <MonthSwitcher />
      <Segmented value={type} onChange={setType}
        options={[{ value: 'expense', label: '지출' }, { value: 'income', label: '수입' }]} />
      <Card>
        <h3>{type === 'income' ? '카테고리별 수입' : '카테고리별 지출'}</h3>
        {totals.length === 0 ? <Empty icon="🍩" title="기록이 없어요" /> : <Donut totals={totals} />}
      </Card>
      <Card>
        <h3>최근 6개월</h3>
        <TrendBars entries={sixMonths} endMonth={month} />
      </Card>
    </Page>
  );
}

function Donut({ totals }: { totals: CategoryTotal[] }) {
  const total = totals.reduce((s, t) => s + t.amount, 0);
  const r = 70;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <>
      <div className="donut">
        <svg viewBox="0 0 200 200" role="img" aria-label="카테고리별 비율 도넛 차트">
          <g transform="rotate(-90 100 100)">
            {totals.map((t) => {
              const len = (t.amount / total) * c;
              const gap = totals.length > 1 ? Math.min(2, len / 2) : 0;
              const el = (
                <circle key={t.id} cx="100" cy="100" r={r} fill="none" stroke={t.color} strokeWidth="28"
                  strokeDasharray={`${Math.max(len - gap, 0)} ${c}`} strokeDashoffset={-offset} />
              );
              offset += len;
              return el;
            })}
          </g>
        </svg>
        <div className="donut-center"><span className="muted small">합계</span><strong>{won(total)}</strong></div>
      </div>
      <div className="legend">
        {totals.map((t) => (
          <div key={t.id} className="legend-row">
            <CategoryIcon category={t} size={30} />
            <span className="legend-name">{t.name}</span>
            <span className="muted small">{Math.round((t.amount / total) * 100)}%</span>
            <span className="legend-amount">{won(t.amount)}</span>
          </div>
        ))}
      </div>
    </>
  );
}

function TrendBars({ entries, endMonth }: { entries: Entry[]; endMonth: Date }) {
  const months = Array.from({ length: 6 }, (_, i) => addMonths(endMonth, i - 5));
  const data = months.map((m) => {
    const end = addMonths(m, 1);
    const inMonth = entries.filter((e) => e.date >= m && e.date < end);
    return { label: `${m.getMonth() + 1}월`, expense: sum(inMonth, false), income: sum(inMonth, true) };
  });
  const max = Math.max(1, ...data.flatMap((d) => [d.expense, d.income]));
  const H = 150;
  return (
    <div className="trend">
      <div className="trend-legend small"><span className="dot expense" />지출 <span className="dot income" />수입 <span className="muted">· 최대 {shortWon(max)}</span></div>
      <svg viewBox={`0 0 300 ${H + 24}`} role="img" aria-label="최근 6개월 지출과 수입 막대 차트">
        {data.map((d, i) => {
          const x = i * 50 + 9;
          const he = (d.expense / max) * H;
          const hi = (d.income / max) * H;
          return (
            <g key={d.label}>
              <rect x={x} y={H - he} width="15" height={he} rx="3" className="bar-expense"><title>{`${d.label} 지출 ${won(d.expense)}`}</title></rect>
              <rect x={x + 17} y={H - hi} width="15" height={hi} rx="3" className="bar-income"><title>{`${d.label} 수입 ${won(d.income)}`}</title></rect>
              <text x={x + 16} y={H + 17} textAnchor="middle" className="axis">{d.label}</text>
            </g>
          );
        })}
        <line x1="0" x2="300" y1={H} y2={H} className="baseline" />
      </svg>
    </div>
  );
}
