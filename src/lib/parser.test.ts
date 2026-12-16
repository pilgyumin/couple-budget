import { describe, expect, it } from 'vitest';
import { parseNotification, type Kind, type ParseResult } from './parser';
import { suggestCategory } from './categoryRules';

const tx = (kind: Kind, amount: number, merchant: string | null): ParseResult =>
  ({ type: 'transaction', tx: { kind, amount, merchant } });

// 아이폰 앱(Swift) 버전과 같은 18개 사례
const cases: [string, string | null, string, ParseResult, string | null][] = [
  ['토스 결제 (에서형)', '토스뱅크 체크카드', '스타벅스 강남R점에서 6,500원 결제했어요', tx('expense', 6500, '스타벅스 강남R점'), '카페·간식'],
  ['토스 결제 (제목 금액형)', '6,500원 결제', '스타벅스 강남R점 | 토스뱅크 체크카드', tx('expense', 6500, '스타벅스 강남R점'), '카페·간식'],
  ['토스페이 결제', '토스페이', '토스페이로 쿠팡이츠에서 23,900원 결제', tx('expense', 23900, '쿠팡이츠'), '식비'],
  ['토스 송금 보냄', '토스', '홍길동님에게 30,000원을 보냈어요', tx('expense', 30000, '홍길동 송금'), null],
  ['토스 송금 받음', '토스', '김영희님이 50,000원을 보냈어요', tx('income', 50000, '김영희'), null],
  ['급여 입금', '토스뱅크', '급여 3,200,000원 입금', tx('income', 3200000, '급여'), '월급'],
  ['결제 취소', '토스뱅크 체크카드', '스타벅스 강남R점 6,500원 결제 취소', tx('cancel', 6500, '스타벅스 강남R점'), '카페·간식'],
  ['잔액 제외', '토스뱅크', '이마트 성수점에서 45,200원 결제\n잔액 120,000원', tx('expense', 45200, '이마트 성수점'), '장보기'],
  ['카드사 문자', null, '[Web발신]\n신한카드(1234)승인 홍*동\n12,000원 일시불\n12/16 21:07 이마트 성수점\n누적1,234,000원', tx('expense', 12000, '이마트 성수점'), '장보기'],
  ['카톡 알림톡', 'KB국민카드', 'KB국민카드1234승인\n홍*동님\n4,500원 일시불\n12/16 21:07\nGS25 역삼점\n누적 500,000원', tx('expense', 4500, 'GS25 역삼점'), '장보기'],
  ['할부 결제', '현대카드', '현대카드 승인\n홍*동\n1,290,000원 3개월\n12/16 14:02\n하이마트', tx('expense', 1290000, '하이마트'), '장보기'],
  ['CU 편의점', '토스뱅크 체크카드', 'CU 역삼점에서 3,200원 결제했어요', tx('expense', 3200, 'CU 역삼점'), '장보기'],
  ['병원 (원 포함 이름)', '토스뱅크 체크카드', '서울정형외과의원에서 15,000원 결제했어요', tx('expense', 15000, '서울정형외과의원'), '의료·건강'],
  ['토스트 가게(토스 오탐 방지)', '토스뱅크 체크카드', '이삭토스트 역삼점에서 4,000원 결제했어요', tx('expense', 4000, '이삭토스트 역삼점'), '식비'],
  ['광고', '토스', '(광고) 지금 가입하면 1,000원 받기', { type: 'ignored', reason: '광고 알림' }, null],
  ['일반 카톡', 'ㅋㅋ', '하하이', { type: 'ignored', reason: '금액 없음' }, null],
  ['금액 있는 잡담', '엄마', '이번에 사과 2만원 주고 샀어 10000원 아니고', { type: 'ignored', reason: '결제·입금 알림이 아님' }, null],
  ['가맹점 없음', '토스뱅크 체크카드', '9,900원 결제했어요', tx('expense', 9900, null), null],
];

describe('parseNotification', () => {
  it.each(cases)('%s', (_name, title, body, expected, category) => {
    const result = parseNotification(title, body);
    expect(result).toEqual(expected);
    const suggested = result.type === 'transaction'
      ? suggestCategory(result.tx.merchant, result.tx.kind === 'income')
      : null;
    expect(suggested).toBe(category);
  });
});

describe('suggestCategory', () => {
  it('짧은 영문 키워드는 단어 시작에서만 인정', () => {
    expect(suggestCategory('cucumber shop', false)).toBeNull();
    expect(suggestCategory('CU역삼점', false)).toBe('장보기');
    expect(suggestCategory('KTX 서울역', false)).toBe('교통');
  });
});
