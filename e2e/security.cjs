// 보안 규칙 공격 시나리오 테스트 (Firebase 에뮬레이터 안에서 실행: npm run test:rules)
const PROJECT = 'demo-couplebudget';
const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
const FS = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents`;
const DOCS = `projects/${PROJECT}/databases/(default)/documents`;

let failures = 0;
function check(label, ok) {
  console.log(`${ok ? '✓' : '✗'} ${label}`);
  if (!ok) failures++;
}

async function signUp(email) {
  const r = await fetch(`${AUTH}/accounts:signUp?key=demo-key`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'test1234', returnSecureToken: true }),
  });
  const j = await r.json();
  return { uid: j.localId, token: j.idToken };
}

const str = (v) => ({ stringValue: v });
const ts = (d) => ({ timestampValue: d.toISOString() });
const arr = (xs) => ({ arrayValue: { values: xs.map(str) } });
const map = (o) => ({ mapValue: { fields: o } });

async function commit(user, writes) {
  const r = await fetch(`${FS}:commit`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(user ? { authorization: `Bearer ${user.token}` } : {}) },
    body: JSON.stringify({ writes }),
  });
  return r.status;
}
const set = (path, fields, mask) => ({
  update: { name: `${DOCS}/${path}`, fields },
  ...(mask ? { updateMask: { fieldPaths: mask } } : {}),
});
const create = (path, fields) => ({ ...set(path, fields), currentDocument: { exists: false } });
const del = (path) => ({ delete: `${DOCS}/${path}` });

(async () => {
  const A = await signUp('a@test.com');
  const B = await signUp('b@test.com');
  const C = await signUp('c@test.com');
  const L = 'ledgers/L1';
  const week = new Date(Date.now() + 7 * 864e5);

  check('A가 가계부 생성', await commit(A, [create(L, {
    name: str('우리'), ownerId: str(A.uid), members: arr([A.uid]), memberNames: map({ [A.uid]: str('A') }),
  })]) === 200);

  check('초대 코드 유효기간 30일 → 거부', await commit(A, [create('invites/LONG30', {
    ledgerId: str('L1'), createdBy: str(A.uid), expiresAt: ts(new Date(Date.now() + 30 * 864e5)),
  })]) === 403);
  check('멤버 아닌 C가 초대 코드 생성 → 거부', await commit(C, [create('invites/CCCCCC', {
    ledgerId: str('L1'), createdBy: str(C.uid), expiresAt: ts(week),
  })]) === 403);
  check('A가 초대 코드 2개 생성', await commit(A, [
    create('invites/AAAAAA', { ledgerId: str('L1'), createdBy: str(A.uid), expiresAt: ts(week) }),
    create('invites/BBBBBB', { ledgerId: str('L1'), createdBy: str(A.uid), expiresAt: ts(week) }),
  ]) === 200);

  const join = (user, code, withDelete) => commit(user, [
    set(L, {
      members: arr([A.uid, user.uid]), memberNames: map({ [user.uid]: str('X') }), joinCode: str(code),
    }, ['members', `memberNames.${user.uid}`, 'joinCode']),
    ...(withDelete ? [del(`invites/${code}`)] : []),
  ]);

  check('초대 코드를 지우지 않고 참여(코드 재사용 시도) → 거부', await join(C, 'BBBBBB', false) === 403);
  check('멤버 아닌 C가 초대 코드 삭제 → 거부', await commit(C, [del('invites/BBBBBB')]) === 403);
  check('B가 초대 코드로 참여(코드 삭제와 함께)', await join(B, 'AAAAAA', true) === 200);
  check('이미 쓴 코드로 C 참여 → 거부', await commit(C, [
    set(L, { members: arr([A.uid, B.uid, C.uid]), joinCode: str('AAAAAA') }, ['members', 'joinCode']),
    del('invites/AAAAAA'),
  ]) === 403);

  check('멤버 A가 C를 멋대로 추가 → 거부', await commit(A, [set(L, { members: arr([A.uid, B.uid, C.uid]) }, ['members'])]) === 403);
  check('멤버 B가 A를 내보내기 → 거부', await commit(B, [set(L, { members: arr([B.uid]) }, ['members'])]) === 403);
  check('B가 소유자를 자기로 변경 → 거부', await commit(B, [set(L, { ownerId: str(B.uid) }, ['ownerId'])]) === 403);
  check('B가 A의 표시 이름 변경 → 거부', await commit(B, [set(L, { memberNames: map({ [A.uid]: str('바보') }) }, [`memberNames.${A.uid}`])]) === 403);
  check('B가 자기 표시 이름 변경', await commit(B, [set(L, { memberNames: map({ [B.uid]: str('B2') }) }, [`memberNames.${B.uid}`])]) === 200);
  check('B가 가계부 이름 변경', await commit(B, [set(L, { name: str('우리집') }, ['name'])]) === 200);

  const keyA = 'KeyOfA_xxxxxxxxxxxxxxxx';
  const keyB = 'KeyOfB_xxxxxxxxxxxxxxxx';
  check('A가 자기 자동 입력 키 생성', await commit(A, [create(`${L}/inboxKeys/${keyA}`, { uid: str(A.uid), name: str('A') })]) === 200);
  check('B가 A 명의의 키 생성(작성자 위조) → 거부', await commit(B, [create(`${L}/inboxKeys/FakeKeyForA_xxxxxxxxx`, { uid: str(A.uid), name: str('A') })]) === 403);
  check('B가 짧은(추측 쉬운) 키 생성 → 거부', await commit(B, [create(`${L}/inboxKeys/short`, { uid: str(B.uid), name: str('B') })]) === 403);
  check('B가 자기 키 생성', await commit(B, [create(`${L}/inboxKeys/${keyB}`, { uid: str(B.uid), name: str('B') })]) === 200);
  check('B가 A의 키 삭제 → 거부', await commit(B, [del(`${L}/inboxKeys/${keyA}`)]) === 403);

  check('로그인 없이 잘못된 키로 알림 넣기 → 거부', await commit(null, [create(`${L}/inbox/x1`, {
    key: str('WrongKey_xxxxxxxxxxxxxxx'), body: str('1,000원 결제'), sentAt: ts(new Date()),
  })]) === 403);
  check('로그인 없이 올바른 키 + 허용 안 된 필드 → 거부', await commit(null, [create(`${L}/inbox/x2`, {
    key: str(keyA), body: str('1,000원 결제'), authorUid: str(B.uid),
  })]) === 403);
  check('로그인 없이 올바른 키로 알림 넣기', await commit(null, [create(`${L}/inbox/x3`, {
    key: str(keyA), title: str('토스'), body: str('1,000원 결제'), sentAt: ts(new Date()),
  })]) === 200);
  check('로그인 없이 받은 알림 읽기 → 거부', (await fetch(`${FS}/${L}/inbox/x3`)).status === 403);
  check('C(멤버 아님)가 가계부 읽기 → 거부', (await fetch(`${FS}/${L}`, { headers: { authorization: `Bearer ${C.token}` } })).status === 403);
  check('C가 남의 프로필 쓰기 → 거부', await commit(C, [set(`users/${A.uid}`, { name: str('해킹') })]) === 403);

  check('B가 스스로 나가기', await commit(B, [set(L, { members: arr([A.uid]) }, ['members', `memberNames.${B.uid}`])]) === 200);
  check('나간 B가 가계부 읽기 → 거부', (await fetch(`${FS}/${L}`, { headers: { authorization: `Bearer ${B.token}` } })).status === 403);
  check('B(소유자 아님)가 가계부 삭제 → 거부', await commit(B, [del(L)]) === 403);

  console.log(failures === 0 ? '\n보안 규칙 테스트 모두 통과' : `\n${failures}개 실패`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
