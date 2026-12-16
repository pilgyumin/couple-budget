import { useState } from 'react';
import { useEntries } from '../data/hooks';
import type { Entry } from '../data/types';
import { addMonths, dayTitle, startOfDay, won } from '../lib/format';
import { Empty, EntryRow, MonthSwitcher, Page, Segmented, sum, useApp } from './common';

type Filter = 'all' | 'expense' | 'income';

export function ListTab() {
  const { ledger, categories, month, openEntry } = useApp();
  const entries = useEntries(ledger.id, month, addMonths(month, 1));
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');

  const q = search.trim().toLowerCase();
  const filtered = (entries ?? []).filter((e) => {
    if (filter === 'expense' && e.isIncome) return false;
    if (filter === 'income' && !e.isIncome) return false;
    if (!q) return true;
    const cat = categories.find((c) => c.id === e.categoryId)?.name ?? '';
    return [e.memo, e.merchant ?? '', cat, e.authorName].some((t) => t.toLowerCase().includes(q));
  });

  const groups = new Map<number, Entry[]>();
  for (const e of filtered) {
    const key = startOfDay(e.date).getTime();
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }

  return (
    <Page title="내역">
      <input className="search" type="search" placeholder="🔍 메모, 카테고리, 작성자 검색" value={search}
        onChange={(e) => setSearch(e.target.value)} aria-label="검색" />
      <MonthSwitcher />
      <Segmented value={filter} onChange={setFilter}
        options={[{ value: 'all', label: '전체' }, { value: 'expense', label: '지출' }, { value: 'income', label: '수입' }]} />
      <div className="totals small">
        <span>지출 {won(sum(filtered, false))}</span>
        <span className="income">수입 {won(sum(filtered, true))}</span>
      </div>

      {entries !== undefined && groups.size === 0 && (
        <Empty icon="📭" title="기록이 없어요" text={search ? '검색 결과가 없어요.' : '＋ 버튼으로 기록을 추가하세요.'} />
      )}

      {[...groups.entries()].map(([day, items]) => {
        const exp = sum(items, false);
        const inc = sum(items, true);
        return (
          <section key={day} className="day-group">
            <header className="day-header">
              <span>{dayTitle(new Date(day))}</span>
              <span>
                {exp > 0 && <span>-{won(exp)}</span>}
                {inc > 0 && <span className="income"> +{won(inc)}</span>}
              </span>
            </header>
            <div className="card flush">
              {items.map((e) => <EntryRow key={e.id} entry={e} onClick={() => openEntry(e)} />)}
            </div>
          </section>
        );
      })}
    </Page>
  );
}
