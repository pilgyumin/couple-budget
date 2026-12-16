/** 가맹점 이름으로 기본 카테고리 이름을 추천한다. 순서가 중요하다(앞 규칙 우선). */

type Rule = { category: string; keywords: string[] };

export const EXPENSE_RULES: Rule[] = [
  { category: '카페·간식', keywords: ['스타벅스', 'starbucks', '커피', '카페', 'cafe', 'coffee', '이디야', '투썸', '메가엠지씨', '메가커피',
    '컴포즈', '빽다방', '할리스', '폴바셋', '블루보틀', '파리바게뜨', '뚜레쥬르', '베이커리', '배스킨', '던킨', '설빙', '공차', '디저트'] },
  { category: '의료·건강', keywords: ['병원', '의원', '약국', '치과', '한의원', '안과', '피부과', '정형외과', '소아과', '내과', '이비인후과',
    '헬스', '필라테스', '요가'] },
  { category: '교통', keywords: ['택시', '카카오t', '카카오모빌리티', '우티', '버스', '지하철', '철도', '코레일', 'korail', 'ktx', 'srt',
    '주유', 'sk에너지', 'gs칼텍스', 's-oil', '에쓰오일', '현대오일뱅크', '주차', '하이패스', '티머니', '쏘카', '그린카'] },
  { category: '식비', keywords: ['배달의민족', '배민', '요기요', '쿠팡이츠', '맥도날드', '버거킹', '롯데리아', '맘스터치', 'kfc', '치킨',
    '피자', '김밥', '식당', '분식', '국밥', '고기', '초밥', '스시', '마라', '서브웨이', '반점', '도시락', '토스트', '냉면', '칼국수', '갈비',
    '삼겹', '족발', '보쌈', '한식', '중식', '일식', '양식', '레스토랑', '포차', '주점'] },
  { category: '장보기', keywords: ['이마트', '홈플러스', '롯데마트', '코스트코', '트레이더스', '마트', '컬리', '오아시스', 'gs25', 'cu',
    '세븐일레븐', '편의점', '정육', '하나로', '청과', '반찬'] },
  { category: '문화·여가', keywords: ['cgv', '메가박스', '롯데시네마', '넷플릭스', 'netflix', '유튜브', 'youtube', '멜론', '스포티파이',
    '디즈니', '티빙', '웨이브', '쿠팡플레이', '왓챠', '노래', 'pc방', '볼링', '서점', '교보문고', 'yes24', '알라딘', '공연', '티켓'] },
  { category: '쇼핑', keywords: ['쿠팡', '11번가', 'g마켓', '지마켓', '옥션', '무신사', '29cm', '지그재그', '에이블리', '올리브영',
    '다이소', '이케아', '백화점', '아울렛', '유니클로', '자라', 'ssg', '알리익스프레스', '테무', '아이허브'] },
  { category: '통신', keywords: ['skt', 'sk텔레콤', 'kt', 'lg u+', 'lgu+', '엘지유플러스', '유플러스', '알뜰폰', '통신'] },
  { category: '주거·관리비', keywords: ['관리비', '한국전력', '한전', '도시가스', '가스', '수도', '월세'] },
  { category: '여행', keywords: ['호텔', '항공', '대한항공', '아시아나', '제주항공', '진에어', '티웨이', '에어비앤비', 'airbnb', '야놀자',
    '여기어때', '아고다', '익스피디아', '트립닷컴', '리조트', '펜션', '면세'] },
  { category: '육아', keywords: ['키즈', '유아', '아기', '베이비', '맘', '어린이집', '유치원'] },
];

export const INCOME_RULES: Rule[] = [
  { category: '월급', keywords: ['급여', '월급', '상여', '성과급'] },
  { category: '부수입', keywords: ['이자', '캐시백', '환급', '배당'] },
  { category: '용돈', keywords: ['용돈'] },
];

export function suggestCategory(merchant: string | null | undefined, isIncome: boolean): string | null {
  if (!merchant) return null;
  const name = merchant.toLowerCase();
  const tokens = name.split(/[ _-]+/).filter(Boolean);
  for (const rule of isIncome ? INCOME_RULES : EXPENSE_RULES) {
    if (rule.keywords.some((k) => matches(k, name, tokens))) return rule.category;
  }
  return null;
}

const isAscii = (s: string) => /^[\x00-\x7f]*$/.test(s);
const allLetters = (s: string) => /^\p{L}*$/u.test(s);

/** 짧은 영문 키워드(cu, kt 등)는 단어의 시작과 일치할 때만 인정한다. */
function matches(keyword: string, name: string, tokens: string[]): boolean {
  if (keyword.length <= 3 && isAscii(keyword)) {
    return tokens.some((t) => t === keyword || (t.startsWith(keyword) && !allLetters(t.slice(keyword.length))))
      || tokens.some((t) => t.startsWith(keyword) && t.length > keyword.length && !isAscii(t[keyword.length]));
  }
  return name.includes(keyword);
}
