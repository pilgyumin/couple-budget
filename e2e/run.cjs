// 두 대의 아이폰(남편·아내)을 흉내 내 전체 흐름을 검증한다.
// 실행: npm run e2e (Firebase 에뮬레이터 + 빌드된 앱 필요)
const { chromium, devices } = require('playwright');
const path = require('path');
const fs = require('fs');

const APP = process.env.APP_URL ?? 'http://127.0.0.1:4173';
const SHOTS = process.env.SHOTS_DIR ?? path.join(__dirname, 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

let failures = 0;
const results = [];
function check(name, ok, detail = '') {
  results.push(`${ok ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

const iphone = { ...devices['iPhone 15'], serviceWorkers: 'block', locale: 'ko-KR', timezoneId: 'Asia/Seoul' };

async function signUp(page, name, email) {
  await page.goto(APP);
  await page.getByPlaceholder('예: 남편, 아내, 지민').fill(name);
  await page.locator('input[type=email]').fill(email);
  await page.locator('input[type=password]').fill('test1234');
  await page.getByRole('button', { name: '가입하고 시작하기' }).click();
  await page.getByText('시작하기', { exact: true }).waitFor();
}

const tab = (page, label) => page.locator('.tabbar button', { hasText: label }).click();
const expenseText = (page) => page.getByTestId('month-expense').innerText();

async function waitForText(locator, expected, timeout = 15000) {
  const start = Date.now();
  let last = '';
  while (Date.now() - start < timeout) {
    last = (await locator.innerText().catch(() => '')).trim();
    if (last === expected) return true;
    await new Promise((r) => setTimeout(r, 200));
  }
  return last;
}

async function addEntry(page, { amount, category, memo }) {
  await page.getByRole('button', { name: '기록 추가' }).click();
  await page.getByLabel('금액').fill(String(amount));
  await page.locator('.category-cell', { hasText: category }).click();
  await page.getByPlaceholder('예: 마트, 점심').fill(memo);
  await page.locator('.sheet-header').getByRole('button', { name: '저장' }).click();
}

function shortcutBody({ title, body, key, sentAt = new Date() }) {
  return JSON.stringify({ fields: {
    title: { stringValue: title }, body: { stringValue: body }, key: { stringValue: key },
    sentAt: { timestampValue: sentAt.toISOString() },
  } });
}

async function sendLikeShortcut(url, payload) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: shortcutBody(payload) });
  return res.status;
}

(async () => {
  const browser = await chromium.launch();
  const husbandCtx = await browser.newContext(iphone);
  const wifeCtx = await browser.newContext(iphone);
  const husband = await husbandCtx.newPage();
  const wife = await wifeCtx.newPage();
  for (const [who, p] of [['남편', husband], ['아내', wife]]) {
    p.on('pageerror', (e) => check(`${who} 화면 오류 없음`, false, e.message));
  }

  try {
    // 1. 남편 가입 → 가계부 생성
    await signUp(husband, '남편', 'husband@test.com');
    await husband.screenshot({ path: path.join(SHOTS, '01-onboarding.png') });
    await husband.getByRole('button', { name: '만들기' }).click();
    await husband.getByTestId('month-expense').waitFor();
    check('가입 후 가계부 생성', true);

    // 2. 직접 기록
    await addEntry(husband, { amount: 12000, category: '식비', memo: '점심' });
    check('직접 기록 → 홈 지출 합계', (await waitForText(husband.getByTestId('month-expense'), '12,000원')) === true, await expenseText(husband));

    // 3. 초대 코드
    await tab(husband, '설정');
    await husband.getByRole('button', { name: '💌 배우자 초대 코드 만들기' }).click();
    const code = (await husband.getByTestId('invite-code').innerText()).trim();
    check('초대 코드 생성', /^[A-Z0-9]{6}$/.test(code), code);
    await husband.screenshot({ path: path.join(SHOTS, '05-settings-invite.png'), fullPage: false });

    // 4. 아내 가입 → 초대 코드로 참여 → 같은 데이터
    await signUp(wife, '아내', 'wife@test.com');
    await wife.getByLabel('초대 코드').fill(code);
    await wife.getByRole('button', { name: '참여하기' }).click();
    check('아내가 초대 코드로 참여 → 남편 기록이 보임', (await waitForText(wife.getByTestId('month-expense'), '12,000원')) === true);

    // 5. 아내 기록 → 남편 화면에 실시간 반영
    await addEntry(wife, { amount: 30000, category: '카페·간식', memo: '케이크' });
    await tab(husband, '홈');
    check('아내 기록이 남편 폰에 실시간 반영', (await waitForText(husband.getByTestId('month-expense'), '42,000원')) === true, await expenseText(husband));

    // 6. 알림 자동 입력: 단축어와 똑같은 요청
    await tab(husband, '설정');
    await husband.getByRole('button', { name: '⚡ 알림으로 자동 입력' }).click();
    await husband.getByTestId('inbox-key').filter({ hasNotText: '만드는 중' }).waitFor();
    const url = (await husband.getByTestId('inbox-url').innerText()).trim();
    const key = (await husband.getByTestId('inbox-key').innerText()).trim();
    check('자동 입력 URL·키 표시', url.includes('/inbox?key=') && key.length === 24);

    const wrongKey = await sendLikeShortcut(url, { title: '토스', body: '해킹 1,000원 결제', key: 'X'.repeat(24) });
    check('잘못된 키는 서버가 거부', wrongKey === 403, `HTTP ${wrongKey}`);

    const ok = await sendLikeShortcut(url, { title: '토스뱅크 체크카드', body: '스타벅스 강남R점에서 6,500원 결제했어요', key });
    check('올바른 키로 전송 성공', ok === 200, `HTTP ${ok}`);
    await tab(husband, '홈');
    check('토스 알림 → 자동 기록 (두 폰 모두)', (await waitForText(husband.getByTestId('month-expense'), '48,500원')) === true
      && (await waitForText(wife.getByTestId('month-expense'), '48,500원')) === true, await expenseText(husband));
    const autoRow = husband.locator('.entry-row', { hasText: '스타벅스 강남R점' }).first();
    check('자동 기록의 카테고리·작성자', (await autoRow.innerText()).includes('카페·간식 · 남편(나)'), (await autoRow.innerText()).replace(/\n/g, ' '));

    // 7. 같은 알림이 또 오면 중복으로 건너뜀
    await sendLikeShortcut(url, { title: '토스뱅크 체크카드', body: '스타벅스 강남R점에서 6,500원 결제했어요', key });
    await new Promise((r) => setTimeout(r, 2500));
    check('중복 알림은 한 번만 기록', (await expenseText(husband)).trim() === '48,500원', await expenseText(husband));

    // 8. 결제 취소 → 원래 기록 삭제
    await sendLikeShortcut(url, { title: '토스뱅크 체크카드', body: '스타벅스 강남R점 6,500원 결제 취소', key });
    check('결제 취소 알림 → 기록 삭제', (await waitForText(husband.getByTestId('month-expense'), '42,000원')) === true, await expenseText(husband));

    // 9. 가맹점을 못 읽으면 확인 필요
    await sendLikeShortcut(url, { title: '토스뱅크 체크카드', body: '9,900원 결제했어요', key });
    await husband.locator('.card.review').waitFor({ timeout: 15000 }).catch(() => undefined);
    check('가맹점 미확인 → 홈에 확인 필요 표시', await husband.locator('.card.review').isVisible());

    // 10. 광고·잡담은 무시
    await sendLikeShortcut(url, { title: 'ㅋㅋ', body: '하하이', key });
    await new Promise((r) => setTimeout(r, 2000));
    check('결제 아닌 알림은 무시', (await expenseText(husband)).trim() === '51,900원', await expenseText(husband));
    await husband.screenshot({ path: path.join(SHOTS, '02-home.png') });

    // 11. 처리 기록
    await tab(husband, '설정');
    await husband.getByRole('button', { name: '⚡ 알림으로 자동 입력' }).click();
    await husband.getByTestId('inbox-log').filter({ hasText: '무시: 금액 없음' }).waitFor({ timeout: 15000 }).catch(() => undefined);
    const logs = await husband.getByTestId('inbox-log').allInnerTexts();
    const joined = logs.join('\n');
    check('수신 기록에 처리 결과', ['기록: 지출 스타벅스 강남R점 6,500원', '중복:', '취소: 스타벅스 강남R점 6,500원', '기록(확인 필요)', '무시: 금액 없음']
      .every((s) => joined.includes(s)), `${logs.length}건`);
    await husband.screenshot({ path: path.join(SHOTS, '06-auto-input.png') });

    // 12. 로그인 없이 가계부 읽기 시도 → 거부
    const ledgerPath = url.split('/documents/')[1].split('/inbox')[0];
    const peek = await fetch(url.replace('/inbox?', '/entries?'));
    check('로그인 없이 가계부 읽기는 거부', peek.status === 403, `HTTP ${peek.status} (${ledgerPath})`);

    // 13. 화면 캡처 (내역, 통계, 기록 입력)
    await tab(husband, '내역');
    await husband.waitForTimeout(500);
    await husband.screenshot({ path: path.join(SHOTS, '03-list.png') });
    await tab(husband, '통계');
    await husband.waitForTimeout(500);
    await husband.screenshot({ path: path.join(SHOTS, '04-stats.png') });
    await tab(husband, '홈');
    await husband.getByRole('button', { name: '기록 추가' }).click();
    await husband.getByLabel('금액').fill('15000');
    await husband.locator('.category-cell', { hasText: '장보기' }).click();
    await husband.screenshot({ path: path.join(SHOTS, '07-add-entry.png') });
  } catch (e) {
    check('테스트 진행', false, e.message);
    await husband.screenshot({ path: path.join(SHOTS, 'error-husband.png') }).catch(() => undefined);
    await wife.screenshot({ path: path.join(SHOTS, 'error-wife.png') }).catch(() => undefined);
  } finally {
    await browser.close();
  }

  console.log(results.join('\n'));
  console.log(`\n${results.length - failures}/${results.length} 통과`);
  process.exit(failures ? 1 : 0);
})();
