# LYRA

얼굴 사진과 상황(TPO)을 입력하면 AI가 헤어·패션·아이템을 추천하고, 추천 스타일을 이미지로 보여 주는 웹 서비스입니다. (개인 프로젝트)

## 핵심 결과

비용이 드는 AI API를 **정해진 횟수만큼, 한 번씩만** 호출하도록 서버를 고쳤습니다. 수정 전후 코드에 같은 테스트를 실행한 결과입니다.

| 검증 항목 | 수정 전 | 수정 후 |
|---|---:|---:|
| 하루 한도 5회일 때, 동시 요청 10건 중 처리된 수 | 10건 | **5건** |
| 같은 요청이 동시에 2번 왔을 때 AI 호출 | 2회 | **1회** |
| 분석 1회 뒤 이미지 생성 30건 중 허용된 수 | 30건 | **8건** |
| 백엔드 테스트 통과 | 12 / 27 | **27 / 27** |
| ESLint 오류 | 50개 | **0개** |

## 대표 화면

![입력 화면과 분석 결과](docs/images/main.png)

> 화면은 모두 시연 모드입니다. 얼굴은 직접 그린 그림이고, 추천 문구와 이미지는 AI가 만든 것이 아닌 고정된 예시입니다.

**사진 선택부터 결과까지.** 이 녹화에서는 분석 도중 연결을 일부러 끊었습니다. 브라우저가 같은 요청 ID로 다시 요청해 결과를 받고, 사용 횟수는 1회만 줄어듭니다.

![분석 과정](docs/images/analyze-flow.gif)

**관리자 화면.** 사용자별 사용량을 보고, 하루 한도를 바꾸거나 계정을 차단합니다.

![관리자 화면](docs/images/admin.png)

## 주요 기능

- **스타일 분석**: 얼굴 사진(필수)과 전신 사진(선택), 선호 스타일, 상황을 받아 퍼스널 컬러·얼굴형과 3단계 추천을 돌려줍니다.
- **이미지 생성**: 내 사진에 추천 헤어와 코디를 합성합니다. 합성에 실패하면 참고 이미지를 대신 만듭니다.
- **프로필 반영**: 나이대, 모질, 피하고 싶은 시술 등을 저장해 다음 분석에 반영합니다.
- **기록**: 최근 분석 20건을 다시 볼 수 있습니다.
- **사용량 제한**: 기본 하루 5회이며, 관리자가 사용자별로 바꿀 수 있습니다.
- **관리자**: 사용자 목록, 차단·해제, 한도 변경.

## 기술 스택

| 구분 | 사용 기술 |
|---|---|
| 프론트엔드 | React 19, TypeScript, Vite, Tailwind CSS 4 |
| 백엔드 | Firebase Cloud Functions v2 (Node.js, TypeScript) |
| 데이터·인증 | Cloud Firestore, Firebase Storage, Firebase Auth (Google 로그인) |
| AI | Gemini 2.5 Flash (분석), Gemini 2.5 Flash Image (이미지) |
| 테스트 | Node.js 테스트 러너, Firebase 에뮬레이터 |
| 배포 | Firebase Hosting, GitHub Actions |

## 구조와 ERD

```mermaid
flowchart LR
  B[브라우저<br/>React] -->|ID 토큰 + requestId| F[Cloud Functions]
  B -->|본인 데이터만<br/>보안 규칙| D[(Firestore / Storage)]
  F -->|토큰·차단 여부 확인| A[Firebase Auth]
  F -->|횟수 차감·복구<br/>트랜잭션| D
  F -->|API 키는 서버에만 보관| G[Gemini API]
```

Firestore는 문서형 DB라 외래 키가 없습니다. 아래 관계는 `users/{uid}/...` 경로로 표현됩니다.

```mermaid
erDiagram
  USER ||--o| PROFILE : "profile/data"
  USER ||--o| SETTINGS : "settings/data"
  USER ||--o{ USAGE : "usage/{날짜}"
  USAGE ||--o{ IMAGE_SLOT : "images/{번호}"
  USER ||--o{ REQUEST : "requests/{requestId}"
  USER ||--o{ ANALYSIS : "analyses/{id}"
  USER {
    string uid PK
    boolean admin "Auth custom claim"
    boolean disabled
  }
  PROFILE {
    string personal_color
    string ageGroup
    string hairTexture
    array avoidHair
  }
  SETTINGS {
    int customLimit "없으면 5"
  }
  USAGE {
    string date PK "KST 기준"
    int count "분석 횟수"
  }
  IMAGE_SLOT {
    int slot PK "0부터 분석 횟수 x 8 미만"
  }
  REQUEST {
    string requestId PK
    string status "processing, done"
    string attemptId
    map response "재요청 때 돌려줄 결과"
  }
  ANALYSIS {
    timestamp createdAt
    map analysis
    map recommendations
    map imageUrls
  }
```

`usage`, `settings`, `requests`는 서버만 쓸 수 있습니다.

## 문제 해결

### 1. 동시에 요청하면 하루 한도를 넘김

- **증상**: 한도가 5회인데 동시에 보낸 10건이 모두 처리됐습니다.
- **원인**: 한도를 확인한 뒤 AI 응답을 기다리고, 그다음 횟수를 올렸습니다. 그 사이에 온 요청은 모두 "0회 사용"을 읽었습니다.
- **해결**: AI를 호출하기 **전에** 확인과 차감을 한 트랜잭션으로 처리하고, 분석에 실패하면 횟수를 돌려줍니다. ([usage.ts](functions/src/usage.ts))
- **결과**: 10건 중 5건만 처리되고 나머지 5건은 429를 받습니다.

### 2. 재전송하면 두 번 분석하고 두 번 차감함

- **증상**: 응답을 받기 전에 연결이 끊겨 다시 요청하면 AI를 2번 호출하고 횟수도 2회 줄었습니다.
- **원인**: 서버가 새 요청과 재전송을 구분할 방법이 없었습니다.
- **해결**: 요청마다 `requestId`를 붙였습니다. 처리 중이면 409, 끝났으면 저장된 결과를 돌려줍니다. 서버가 중간에 멈춘 요청은 3분 뒤 추가 차감 없이 다시 처리합니다.
- **결과**: AI 호출과 차감이 모두 1회입니다. 성공·실패·중복을 섞어도 사용 횟수와 완료 이력이 4건으로 일치했습니다.

### 3. AI가 오류를 내면 응답이 오지 않음

- **증상**: Gemini가 500이나 JSON이 아닌 글을 돌려주면, 테스트 제한 시간 20초 안에 아무 응답도 오지 않았습니다. 사진 없이 요청해도 같았습니다.
- **원인**: 입력값 검사가 없었고, 비동기 핸들러의 예외를 아무도 처리하지 않았습니다.
- **해결**: 입력을 먼저 검사하고, 모든 핸들러를 공통 예외 처리로 감쌌습니다.
- **결과**: 잘못된 입력은 400, AI 오류는 502와 안내 문구를 돌려주며 횟수는 줄지 않습니다.

### 4. 첫 관리자를 아무나 차지할 수 있음

- **증상**: 관리자가 아직 없을 때 로그인한 사용자 누구나 관리자가 될 수 있었습니다. 한도에 `"abc"`나 `-1`도 저장됐습니다.
- **원인**: "관리자가 없으면 요청자를 등록"하는 조건만 있었고, 서버가 한도 값을 검사하지 않았습니다.
- **해결**: 첫 관리자는 환경변수 `ADMIN_BOOTSTRAP_EMAIL`로 지정한 계정만 될 수 있고, 한도는 0 이상의 정수만 받습니다.
- **결과**: 다른 사용자는 403, 잘못된 한도는 400을 받습니다.

### 5. 이미지 상한을 넣자 이미지 생성이 느려짐

- **증상**: 상한을 추가한 첫 버전에서 이미지 5건을 포함한 테스트가 0.4초에서 3.9초로 늘었고, 30건 동시 테스트는 8초 제한을 넘겨 실패했습니다.
- **원인**: 모든 이미지 요청이 횟수 문서 하나를 트랜잭션으로 고치느라 서로 기다렸습니다.
- **해결**: 번호가 붙은 칸을 `create()`로 하나씩 차지하는 방식으로 바꿨습니다. 같은 칸은 한 요청만 만들 수 있어 기다리지 않아도 상한이 지켜집니다.
- **결과**: 같은 테스트가 0.4초로 돌아왔고, 30건 중 8건만 허용됩니다. (에뮬레이터 기준)

## API

모두 `POST`이며 `Authorization: Bearer <Firebase ID 토큰>`이 필요합니다. 오류는 `{ "error_message": "..." }` 형식입니다.

| 경로 | 권한 | 설명 |
|---|---|---|
| `/analyzeStyle` | 로그인 | 사진 분석과 추천. `requestId`로 중복 방지 |
| `/generateHairImage` | 당일 분석한 사용자 | 헤어 합성 이미지 |
| `/generateOutfitImage` | 당일 분석한 사용자 | 코디 이미지 |
| `/generateItemImageFn` | 당일 분석한 사용자 | 아이템 이미지 |
| `/setAdminClaim` | 관리자 또는 지정된 소유자 | 관리자 등록 |
| `/adminGetUsers` | 관리자 | 사용자와 오늘 사용량 (최대 200명) |
| `/adminSetUserDisabled` | 관리자 | 차단·해제 |
| `/adminSetUserLimit` | 관리자 | 하루 한도 변경 (`null`이면 기본값) |

| 상태 코드 | 의미 |
|---|---|
| 400 / 413 | 입력 오류 / 사진 10MB 초과 |
| 401 / 403 | 로그인 필요·차단된 계정 / 권한 없음 |
| 409 | 같은 `requestId`를 처리하는 중 |
| 429 | 하루 분석 또는 이미지 한도 초과 |
| 502 | AI 응답 오류 (횟수 차감 없음) |

## 실행 방법

Node.js 22 이상과 Java 17 이상(에뮬레이터용)이 필요합니다. **시연 모드는 운영 DB나 Gemini API에 연결하지 않으며** API 키도 필요 없습니다.

```bash
git clone https://github.com/yhs372610-arch/LYRA.git
cd LYRA
npm ci
npm ci --prefix functions
```

터미널 3개에서 순서대로 실행합니다.

```bash
npm run demo:emulators   # 1. 로컬 DB·인증·저장소
npm run demo:api         # 2. API 서버 + 가상 사용자 4명
npm run demo:web         # 3. http://localhost:5173/app
```

로그인 창에서 `user1@example.com`을 고르면 사용자 화면을, `owner@example.com`으로 `/admin`에 들어가면 관리자 화면을 볼 수 있습니다.

테스트는 에뮬레이터를 끈 상태에서 실행합니다.

```bash
npm test
```

## 검증 결과

| 영역 | 확인한 내용 | 수정 전 | 수정 후 |
|---|---|---:|---:|
| 정상 흐름 | 분석, 한도, 개인 한도, 이미지 5건 | 4 / 4 | 4 / 4 |
| 동시성 | 분석 10건, 이미지 30건 동시 요청 | 0 / 2 | 2 / 2 |
| 중복·재연결 | 동시 중복, 재요청, 연결 끊김, 이력 일치, 중단 복구 | 0 / 5 | 5 / 5 |
| 예외 처리 | AI 오류, 잘못된 응답, 입력 누락, 형식·크기 | 2 / 6 | 6 / 6 |
| 권한 | 위조 토큰, 관리자 API, 첫 관리자, 차단, 한도 값 | 5 / 9 | 9 / 9 |
| 보안 규칙 | 타인 데이터 접근, 사용량 직접 수정 | 1 / 1 | 1 / 1 |
| **합계** | | **12 / 27** | **27 / 27** |

- 환경: Windows 10, Node.js 26, Firebase 에뮬레이터, 가짜 Gemini 응답
- `requestId`와 이미지 상한은 이번에 추가한 기능이라 수정 전 코드에는 없었습니다.
- 테스트 코드: [functions/test/api.test.mjs](functions/test/api.test.mjs)

## 한계

- **AI 추천의 정확도는 재지 않았습니다.** 퍼스널 컬러와 얼굴형의 정답 데이터가 없고, 테스트는 가짜 AI 응답을 사용합니다.
- **운영 환경의 성능은 재지 않았습니다.** 분석 횟수는 한 문서에서 트랜잭션으로 세므로 같은 사용자의 동시 요청은 서로 기다립니다. 동시 10건 테스트는 에뮬레이터에서 약 4~8초 걸렸습니다.
- **차단 즉시 적용은 에뮬레이터로 전후 비교를 할 수 없었습니다.** 에뮬레이터는 차단 여부를 항상 검사합니다. 운영에서도 검사하도록 코드에 명시했지만 운영에서 확인하지는 않았습니다.
- 분석 기록은 브라우저가 저장합니다. 분석 직후 창을 닫으면 횟수는 줄고 기록은 남지 않을 수 있습니다.
- `requests`와 `images` 문서를 자동으로 지우는 설정이 아직 없습니다.
- 프론트엔드 자동 테스트가 없습니다. 화면은 시연 모드에서 브라우저를 자동 조작해 확인했습니다.
