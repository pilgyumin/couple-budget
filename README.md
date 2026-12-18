# 우가우가 (부부 가계부 웹앱)

부부가 각자 아이폰에서 **하나의 가계부를 실시간으로 함께** 쓰는 웹앱(PWA)입니다.
Safari에서 **홈 화면에 추가**하면 앱처럼 쓸 수 있고, Apple Developer Program 없이 **무료로 계속** 쓸 수 있습니다.

- 화면: React + TypeScript (Vite)
- 서버: Firebase 무료 플랜(Spark): 로그인, 데이터베이스(Firestore). 카드 등록 없음
- 앱 주소(웹 호스팅): GitHub Pages(무료, 아이패드만으로 설정 가능) 또는 Firebase Hosting
- 알림 자동 입력: 아이폰 단축어(iOS 27 알림 자동화) → Firestore에 원문 전송 → 앱이 해석해서 기록

## 기능
| 화면 | 내용 |
|---|---|
| 홈 | 월 지출·수입·잔액, 월 예산 진행바, 누가 얼마 썼는지, 많이 쓴 카테고리, 최근 기록, 자동 입력 "확인 필요" |
| 내역 | 날짜별 묶음과 날짜별 합계, 전체/지출/수입 필터, 검색 |
| 통계 | 카테고리 도넛 차트, 최근 6개월 지출·수입 |
| 설정 | 내 이름, 가계부 이름·예산, **초대 코드로 배우자 초대**, 카테고리 관리, 여러 가계부, CSV 내보내기, 나가기·삭제 |
| 알림 자동 입력 | 개인 키·URL, 단축어 설정 안내, 단축어와 같은 방식의 테스트 전송, 문구 미리보기, 처리 기록(두 분 공용) |

## 처음 설치 (한 번만, 약 20분)

**컴퓨터 없이 아이패드(또는 아이폰) Safari만으로** 할 수 있습니다: 1단계 → 2단계 → 4단계.
컴퓨터가 있다면 2단계 대신 3단계(Firebase Hosting)로 해도 됩니다.

### 1. Firebase 프로젝트 만들기
1. [console.firebase.google.com](https://console.firebase.google.com)에 구글 계정으로 로그인 → **프로젝트 추가**
   - 이름은 자유(예: `our-budget`). Google 애널리틱스는 꺼도 됩니다.
2. 왼쪽 메뉴 **빌드 → Authentication → 시작하기 → 이메일/비밀번호** → 사용 설정 → 저장
3. **빌드 → Firestore Database → 데이터베이스 만들기**
   - 위치: **asia-northeast3 (서울)**
   - **프로덕션 모드**로 시작 (보안 규칙은 2단계 또는 3단계에서 넣습니다)
4. **프로젝트 설정(톱니바퀴) → 내 앱 → 웹(</>)** → 앱 등록 (호스팅 체크는 안 해도 됨)
   - 화면에 나오는 `firebaseConfig` 값을 복사해 둡니다.

### 2. 아이패드만으로 배포: GitHub Pages (추천)
앱 주소는 `https://<깃허브아이디>.github.io/couple-budget/` 형태가 됩니다. 코드를 올리면 GitHub가 알아서 빌드해서 올려 줍니다.

**2-1. 코드가 들어 있는 GitHub 저장소**
- [github.com](https://github.com)에 가입하고, 이 코드를 `couple-budget` 같은 이름의 저장소에 올립니다(Claude가 올려 드리는 경우 이 단계는 끝난 상태입니다).
- 저장소 이름을 바꿔도 됩니다. 주소의 마지막 부분이 저장소 이름이 됩니다.

**2-2. GitHub Pages 켜기**
저장소 → **Settings → Pages → Build and deployment → Source: `GitHub Actions`** 선택.

**2-3. Firebase 설정값 6개 넣기**
저장소 → **Settings → Secrets and variables → Actions → `Variables` 탭 → New repository variable**로 아래 6개를 하나씩 추가합니다. 값은 1단계 4번에서 복사한 `firebaseConfig`에서 가져옵니다.

| Name | firebaseConfig 항목 | 예시 |
|---|---|---|
| `VITE_FIREBASE_API_KEY` | apiKey | `AIza...` |
| `VITE_FIREBASE_AUTH_DOMAIN` | authDomain | `our-budget.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | projectId | `our-budget` |
| `VITE_FIREBASE_STORAGE_BUCKET` | storageBucket | `our-budget.firebasestorage.app` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | messagingSenderId | `1234567890` |
| `VITE_FIREBASE_APP_ID` | appId | `1:1234567890:web:abc123` |

> 값에 따옴표(`"`)는 빼고 넣으세요. API 키는 앱에 공개되는 값이라 비밀이 아닙니다(Secrets 탭이 아니라 Variables 탭에 넣어도 됩니다). 데이터 보호는 보안 규칙이 합니다.

**2-4. 배포 실행**
저장소 → **Actions → 배포 → Run workflow**. 2~3분 뒤 초록색 체크가 뜨면 끝입니다. 체크 옆 `deploy` 아래에 앱 주소가 나옵니다.
- 빨간색 X가 뜨면 눌러서 내용을 보세요. "Firebase 설정값이 없습니다"면 2-3단계 이름 철자를 확인합니다.
- 이후 코드가 `main`에 올라올 때마다 자동으로 다시 배포됩니다.

**2-5. 보안 규칙 넣기 (중요)**
1. 저장소에서 `firestore.rules` 파일을 열고 오른쪽 위 **복사 버튼**(Copy raw file)을 누릅니다.
2. Firebase 콘솔 → **Firestore Database → 규칙(Rules)** 탭 → 기존 내용을 모두 지우고 붙여넣기 → **게시**.
3. 나중에 `firestore.rules`가 바뀌면 이 과정을 다시 해야 합니다(자동 배포에 포함되지 않음).

**2-6. 로그인 허용 도메인 추가**
Firebase 콘솔 → **Authentication → 설정(Settings) → 승인된 도메인 → 도메인 추가** → `<깃허브아이디>.github.io` 입력 → 추가.

> 저장소를 **Private**로 만들면 무료 계정에서는 GitHub Pages를 쓸 수 없습니다. **Public**으로 두세요. 코드에는 비밀번호나 가계부 데이터가 없습니다(데이터는 Firebase에만 저장됩니다).

### 3. (컴퓨터가 있다면) Firebase Hosting으로 배포
**3-1. 설정값 넣기**  
압축을 푼 폴더에서 `.env.example`을 복사해 `.env`로 만들고, 위 값을 채웁니다.
```
VITE_FIREBASE_API_KEY=AIza...
VITE_FIREBASE_AUTH_DOMAIN=our-budget.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=our-budget
VITE_FIREBASE_STORAGE_BUCKET=our-budget.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=1234567890
VITE_FIREBASE_APP_ID=1:1234567890:web:abc123
```
> API 키는 앱에 공개되는 값이라 비밀이 아닙니다. 데이터 보호는 `firestore.rules`(보안 규칙)가 합니다.

**3-2. 배포**  
[Node.js](https://nodejs.org) LTS를 설치한 뒤, 터미널(Windows는 PowerShell)에서 폴더로 이동해 실행합니다.
```bash
npm install
npx firebase login                  # 브라우저가 열리면 같은 구글 계정으로 로그인
npx firebase use --add              # 1단계에서 만든 프로젝트 선택 (별칭은 default)
npm run deploy                      # 빌드 + 웹사이트 + 보안 규칙 배포
```
끝나면 `https://<프로젝트ID>.web.app` 주소가 나옵니다. 이게 앱 주소입니다.

### 4. 아이폰에 설치 (두 분 각자)
1. **Safari**로 앱 주소 열기 (크롬 앱에서는 안 됩니다). 주소 끝의 `/`까지 포함하세요.
2. 아래 **공유 버튼(□↑)** → **홈 화면에 추가**
3. 홈 화면 아이콘으로 실행 → 각자 이메일로 가입
4. 한 분이 가계부를 만들고 **설정 → 함께 쓰기 → 배우자 초대 코드 만들기** → 메시지로 보내기
5. 다른 분이 시작 화면에서 **초대 코드로 참여하기**

이후 코드를 수정하면 GitHub Pages는 `main`에 올리기만 하면, Firebase Hosting은 `npm run deploy`를 다시 하면 됩니다. 폰에는 자동으로 반영됩니다.

## 우리 둘만 쓰게 막기 (선택)
기본은 앱 주소를 아는 누구나 가입할 수 있습니다(남의 가계부는 볼 수 없음). 두 분 계정만 쓰게 하려면:
1. **두 분 모두 먼저 가입**합니다.
2. Firebase 콘솔 → **Firestore Database → 규칙** 탭에서 `allowedEmails` 부분을 찾아 두 분 이메일을 **소문자로** 넣고 **게시**합니다.
   ```
   function allowedEmails() {
     return ['husband@example.com', 'wife@example.com'];
   }
   ```
3. 목록에 없는 계정은 가입은 되지만 "사용할 수 없는 계정이에요" 화면만 보이고, 어떤 데이터도 읽거나 쓸 수 없습니다.
   - 모르는 계정이 생겼다면 **Authentication → Users**에서 삭제하면 됩니다.
4. 나중에 저장소의 `firestore.rules`를 다시 복사해 붙여넣을 때는 이 목록이 빈 값으로 돌아가니 다시 넣어 주세요.

> 이메일은 Firebase 콘솔에만 넣고 저장소 파일에는 넣지 마세요(저장소는 공개라서).

## 알림 자동 입력 설정 (iOS 27 이상, 각자 한 번)
앱의 **설정 → ⚡ 알림으로 자동 입력** 화면에 URL·키 복사 버튼과 단계별 안내가 있습니다.

1. 단축어 → 자동화 → ＋ → **알림** → 앱: **토스** → **즉시 실행**
2. **날짜 형식 지정**: 현재 날짜, ISO 8601, 시간 포함
3. **URL 내용 가져오기**: 앱에서 복사한 URL, 방법 **POST**, 요청 본문 **JSON**:
   ```
   fields (사전)
    ├ title  (사전) └ stringValue    = [알림 제목]
    ├ body   (사전) └ stringValue    = [알림 본문]
    ├ key    (사전) └ stringValue    = 내 자동 입력 키
    └ sentAt (사전) └ timestampValue = [형식이 지정된 날짜]
   ```
4. 카드사 앱, 카카오톡(알림톡)도 같은 방식으로 추가합니다. 승인 **문자**는 '메시지' 자동화에 연결합니다.
5. 앱의 **테스트 알림 보내기**로 확인하고, **최근 받은 알림**에서 결과를 봅니다.

**동작:** 단축어가 알림 원문을 Firestore의 "받은 알림함"에 넣습니다. 올바른 키가 있어야만 넣을 수 있고, 읽거나 지울 수는 없습니다. 앱이 열려 있으면 바로, 아니면 다음에 열 때 처리합니다. 두 분 중 누가 열어도 되고, 동시에 열려 있어도 한 번만 처리됩니다.

**처리 규칙**
- 금액: 잔액·누적·한도 금액은 결제 금액으로 보지 않습니다.
- 종류: 지출, 수입(입금·송금 받음), 결제 취소(최근 60일의 같은 결제 기록 삭제)
- 가맹점: 같은 가맹점을 전에 분류한 카테고리를 우선 쓰고(학습), 없으면 키워드 규칙을 씁니다.
- 중복: 5분 안에 같은 금액·가맹점이 있으면 건너뜁니다.
- 가맹점을 못 읽으면 "확인 필요"로 저장하고 홈 화면 맨 위에 표시합니다.
- 광고·일반 메시지는 무시합니다.

## 무료 한도
| 항목 | 무료 한도 | 부부 사용량(대략) |
|---|---|---|
| 저장 공간 | 1GB | 기록 1만 건이어도 수 MB |
| 읽기 | 하루 5만 건 | 앱을 여러 번 열어도 수백~수천 건 |
| 쓰기 | 하루 2만 건 | 수십 건 |
| 호스팅 | GitHub Pages: 사이트 1GB, 월 100GB 전송 / Firebase Hosting: 저장 10GB, 하루 360MB | 앱 파일 약 0.3MB, 한 번 받으면 폰에 저장됨 |

한도를 넘어도 요금이 청구되지 않고, 그날 사용만 멈춥니다(무료 플랜은 카드 등록이 없음).

## 개발자용
```bash
npm test             # 알림 해석 단위 테스트 (19개)
npm run e2e          # 에뮬레이터 + 두 대의 폰 흉내로 전체 흐름 테스트 (16개, Java 필요)
npm run emulators    # 로컬 Firebase 에뮬레이터
npm run dev:emulator # 에뮬레이터에 연결한 개발 서버
```

| 폴더 | 내용 |
|---|---|
| `src/lib/parser.ts` | 알림 해석 (아이폰 앱 버전과 같은 규칙) |
| `src/lib/categoryRules.ts` | 가맹점 → 카테고리 키워드 |
| `src/data/inbox.ts` | 받은 알림함 처리 (중복·취소·학습·트랜잭션) |
| `src/data/api.ts`, `hooks.ts` | Firestore 읽기·쓰기, 실시간 구독 |
| `src/ui/` | 화면 |
| `firestore.rules` | 보안 규칙 |
| `e2e/run.cjs` | 전체 흐름 테스트 |

**데이터 구조 (Firestore)**
```
users/{uid}                         이름, 현재 가계부
invites/{코드}                       가계부 ID, 만료(7일)
ledgers/{id}                        이름, 예산, 소유자, 멤버, 멤버 이름
  ├ entries/{id}                    금액, 지출/수입, 날짜, 메모, 가맹점, 카테고리, 작성자, 자동 여부, 원문, 확인 필요
  ├ categories/{id}                 이름, 아이콘(이모지), 색, 지출/수입, 순서
  ├ inboxKeys/{키}                  키 주인(uid, 이름)
  ├ inbox/{id}                      단축어가 보낸 원문 (처리 후 삭제)
  └ inboxLog/{id}                   처리 결과 기록
```

## 보안 메모
- **데이터 접근**: 가계부 멤버만 읽고 쓸 수 있습니다. 멤버는 다른 사람을 추가·내보내거나 소유자·남의 이름·남의 자동 입력 키를 바꿀 수 없고, 스스로 나가기만 할 수 있습니다.
- **초대 코드**: 7일 동안 **한 번만** 쓸 수 있습니다. 누군가 참여하면 그 코드는 바로 사라집니다.
- **자동 입력 키**: 키가 있으면 알림을 *넣기만* 할 수 있습니다(읽기·삭제 불가). 노출됐다면 앱에서 **키 바꾸기**를 누르세요.
- **취소 알림**은 *같은 사람의 키로 자동 기록된* 결제만, 가맹점·금액이 같을 때만 지웁니다. 직접 입력한 기록은 알림으로 지워지지 않습니다.
- **카카오톡을 트리거에 넣을 때 주의**: 아무나 "스타벅스 5,000원 결제" 같은 메시지를 보내 가짜 기록을 만들 수 있습니다. 단축어 트리거에 **필터(제목이 카카오페이·카드사 알림톡일 때만)**를 걸어 주세요.
- **CSV 내보내기**는 엑셀 수식 주입(`=`, `+`, `-`, `@`로 시작하는 글자)을 막아 둡니다.
- 규칙 테스트: `npm run test:rules` (에뮬레이터에서 공격 시나리오 28가지 확인)

## 알아두실 점
- **인터넷이 없을 때:** 직접 입력은 기기에 저장됐다가 연결되면 올라갑니다. 단축어 전송은 실패하며 다시 시도하지 않습니다.
- **잠금 화면:** 화면이 잠긴 상태에서 알림 자동화가 실행되는지는 실기기 확인이 필요합니다.
- **토스 알림 형식:** 실제 예시 없이 일반적인 형태로 가정했습니다. "최근 받은 알림"에 원문이 남으니, 잘못 읽히면 원문을 `src/lib/parser.test.ts`에 추가하고 고치면 됩니다.
- **가족카드:** 같은 결제 알림이 두 분 폰에 모두 오면 중복 방지가 대부분 걸러주지만, 한 분만 자동화를 켜 두는 것이 가장 확실합니다.
