export interface Profile {
  name: string;
  currentLedgerId?: string;
}

export interface Ledger {
  id: string;
  name: string;
  monthlyBudget: number;
  ownerId: string;
  members: string[];
  memberNames: Record<string, string>;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  isIncome: boolean;
  sortOrder: number;
}

export type EntrySource = 'manual' | 'auto';

export interface Entry {
  id: string;
  amount: number;
  isIncome: boolean;
  date: Date;
  memo: string;
  merchant: string | null;
  categoryId: string | null;
  authorUid: string;
  authorName: string;
  source: EntrySource;
  rawText: string | null;
  needsReview: boolean;
  createdAt: Date;
}

export interface InboxLog {
  id: string;
  processedAt: Date;
  sentAt: Date;
  authorName: string;
  title: string;
  body: string;
  result: string;
  status: 'recorded' | 'review' | 'ignored' | 'duplicate' | 'cancelled' | 'failed';
}
