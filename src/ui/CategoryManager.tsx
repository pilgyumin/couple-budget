import { useState } from 'react';
import { deleteCategory, reorderCategories, saveCategory } from '../data/api';
import type { Category } from '../data/types';
import { ICONS, PALETTE } from '../lib/defaults';
import { Card, CategoryIcon, Page, Sheet, useApp } from './common';

export function CategoryManager({ onBack }: { onBack: () => void }) {
  const { categories } = useApp();
  const [editing, setEditing] = useState<{ category: Category | null; isIncome: boolean } | null>(null);

  return (
    <Page title="카테고리 관리" onBack={onBack}>
      {([false, true] as const).map((isIncome) => (
        <CategorySection key={String(isIncome)} isIncome={isIncome}
          items={categories.filter((c) => c.isIncome === isIncome)}
          onEdit={(c) => setEditing({ category: c, isIncome })}
          onAdd={() => setEditing({ category: null, isIncome })} />
      ))}
      <p className="footnote">카테고리를 지워도 기록은 남고 '미분류'로 표시돼요.</p>
      {editing && <CategoryEditor {...editing} onClose={() => setEditing(null)} />}
    </Page>
  );
}

function CategorySection({ isIncome, items, onEdit, onAdd }: {
  isIncome: boolean; items: Category[]; onEdit: (c: Category) => void; onAdd: () => void;
}) {
  const { ledger, toast } = useApp();
  const move = (index: number, delta: number) => {
    const next = [...items];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    reorderCategories(ledger.id, next).catch((e) => toast(e.message));
  };
  return (
    <>
      <div className="group-title">{isIncome ? '수입 카테고리' : '지출 카테고리'}</div>
      <Card className="list">
        {items.map((c, i) => (
          <div key={c.id} className="row">
            <button className="row-main" onClick={() => onEdit(c)}>
              <CategoryIcon category={c} size={32} /> <span>{c.name}</span>
            </button>
            <span className="reorder">
              <button aria-label={`${c.name} 위로`} disabled={i === 0} onClick={() => move(i, -1)}>▲</button>
              <button aria-label={`${c.name} 아래로`} disabled={i === items.length - 1} onClick={() => move(i, 1)}>▼</button>
            </span>
          </div>
        ))}
        <button className="row nav accent" onClick={onAdd}>＋ 카테고리 추가</button>
      </Card>
    </>
  );
}

function CategoryEditor({ category, isIncome, onClose }: { category: Category | null; isIncome: boolean; onClose: () => void }) {
  const { ledger, categories, toast } = useApp();
  const [name, setName] = useState(category?.name ?? '');
  const [icon, setIcon] = useState(category?.icon ?? '🏷️');
  const [color, setColor] = useState(category?.color ?? PALETTE[Math.floor(Math.random() * PALETTE.length)]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const save = () => {
    const sortOrder = category?.sortOrder
      ?? Math.max(-1, ...categories.filter((c) => c.isIncome === isIncome).map((c) => c.sortOrder)) + 1;
    saveCategory(ledger.id, { id: category?.id, name: name.trim(), icon, color, isIncome, sortOrder })
      .catch((e) => toast(e.message));
    onClose();
  };

  return (
    <Sheet title={category ? '카테고리 수정' : isIncome ? '수입 카테고리 추가' : '지출 카테고리 추가'} onClose={onClose}
      primary={{ label: '저장', onClick: save, disabled: !name.trim() }}>
      <div className="group">
        <div className="category-preview">
          <CategoryIcon category={{ icon, color }} size={48} />
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="카테고리 이름" aria-label="카테고리 이름" autoFocus />
        </div>
      </div>
      <div className="group">
        <div className="group-title">아이콘</div>
        <div className="icon-grid">
          {ICONS.map((i) => (
            <button key={i} className={i === icon ? 'on' : ''} style={i === icon ? { background: `${color}40` } : undefined}
              onClick={() => setIcon(i)}>{i}</button>
          ))}
        </div>
      </div>
      <div className="group">
        <div className="group-title">색상</div>
        <div className="color-grid">
          {PALETTE.map((c) => (
            <button key={c} aria-label={c} className={c === color ? 'on' : ''} style={{ background: c }} onClick={() => setColor(c)} />
          ))}
        </div>
      </div>
      {category && (
        <div className="group">
          {confirmDelete
            ? <button className="danger full" onClick={() => { deleteCategory(ledger.id, category.id).catch((e) => toast(e.message)); onClose(); }}>정말 삭제할까요?</button>
            : <button className="danger-text full" onClick={() => setConfirmDelete(true)}>카테고리 삭제</button>}
        </div>
      )}
    </Sheet>
  );
}
