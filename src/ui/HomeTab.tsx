import { useEntries, useReviewEntries } from '../data/hooks';
import { addMonths, shortDay, won } from '../lib/format';
import { authorTotals, Card, categoryTotals, CategoryIcon, EntryRow, MonthSwitcher, Page, sum, useApp } from './common';

export function HomeTab() {
  const { ledger, categories, month, myName, openEntry } = useApp();
  const entries = useEntries(ledger.id, month, addMonths(month, 1)) ?? [];
  const review = useReviewEntries(ledger.id);

  const income = sum(entries, true);
  const expense = sum(entries, false);
  const budget = ledger.monthlyBudget;
  const ratio = budget > 0 ? expense / budget : 0;
  const authors = authorTotals(entries, false);
  const authorMax = Math.max(1, authors.reduce((s, a) => s + a.amount, 0));
  const top = categoryTotals(entries, categories, false).slice(0, 5);
  const topMax = Math.max(1, top[0]?.amount ?? 1);

  return (
    <Page title={ledger.name}>
      {review.length > 0 && (
        <Card className="review">
          <h3 className="warn-text">⚠️ 자동 입력 확인 필요 {review.length}건</h3>
          <p className="muted small">알림에서 가맹점을 읽지 못했어요. 눌러서 내용을 확인해 주세요.</p>
          {review.slice(0, 3).map((e) => <EntryRow key={e.id} entry={e} onClick={() => openEntry(e)} />)}
        </Card>
      )}

      <MonthSwitcher />

      <Card>
        <div className="muted small">지출</div>
        <div className="big-amount" data-testid="month-expense">{won(expense)}</div>
        <div className="stat-row">
          <div><div className="muted small">수입</div><strong className="income">{won(income)}</strong></div>
          <div><div className="muted small">잔액</div><strong className={income - expense >= 0 ? 'positive' : 'negative'}>{won(income - expense)}</strong></div>
        </div>
        {budget > 0 && (
          <div className="budget">
            <div className="budget-head muted small">
              <span>예산 {won(budget)}</span><span>{Math.round(ratio * 100)}%</span>
            </div>
            <div className="bar"><div className={`bar-fill ${ratio > 1 ? 'over' : ratio > 0.8 ? 'near' : ''}`} style={{ width: `${Math.min(ratio, 1) * 100}%` }} /></div>
            <strong className={budget >= expense ? '' : 'negative'}>
              {budget >= expense ? `남은 예산 ${won(budget - expense)}` : `예산 초과 ${won(expense - budget)}`}
            </strong>
          </div>
        )}
      </Card>

      {authors.length > 0 && (
        <Card>
          <h3>누가 썼을까?</h3>
          {authors.map((a) => (
            <div key={a.name} className="meter">
              <div className="meter-head"><span>{a.name === myName ? `🙋 ${a.name} (나)` : `👤 ${a.name}`}</span><span>{won(a.amount)}</span></div>
              <div className="bar"><div className={`bar-fill ${a.name === myName ? 'me' : 'other'}`} style={{ width: `${(a.amount / authorMax) * 100}%` }} /></div>
            </div>
          ))}
        </Card>
      )}

      {top.length > 0 && (
        <Card>
          <h3>많이 쓴 카테고리</h3>
          {top.map((t) => (
            <div key={t.id} className="meter with-icon">
              <CategoryIcon category={t} size={30} />
              <div className="meter-main">
                <div className="meter-head"><span>{t.name}</span><span>{won(t.amount)}</span></div>
                <div className="bar thin"><div className="bar-fill" style={{ width: `${(t.amount / topMax) * 100}%`, background: t.color }} /></div>
              </div>
            </div>
          ))}
        </Card>
      )}

      <Card>
        <h3>최근 기록</h3>
        {entries.length === 0
          ? <p className="muted small">아직 기록이 없어요. 아래 ＋ 버튼으로 첫 기록을 남겨보세요.</p>
          : entries.slice(0, 5).map((e) => (
            <div key={e.id}>
              <div className="tiny muted">{shortDay(e.date)}</div>
              <EntryRow entry={e} onClick={() => openEntry(e)} />
            </div>
          ))}
      </Card>
    </Page>
  );
}
