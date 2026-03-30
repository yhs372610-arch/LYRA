import { onRequest } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { GoogleGenerativeAI } from "@google/generative-ai";
import * as admin from "firebase-admin";

admin.initializeApp();
const db = admin.firestore();

const DAILY_LIMIT = 5;

function getTodayKST(): string {
  const now = new Date();
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

function getSeasonKST(): { label: string; fabrics: string } {
  const now = new Date();
  const month = new Date(now.getTime() + 9 * 60 * 60 * 1000).getMonth() + 1;
  if (month >= 3 && month <= 5)
    return { label: `봄 (${month}월)`, fabrics: "린넨, 라이트 코튼, 얇은 니트, 쉬폰" };
  if (month >= 6 && month <= 8)
    return { label: `여름 (${month}월)`, fabrics: "린넨, 코튼, 실크, 시어서커" };
  if (month >= 9 && month <= 11)
    return { label: `가을 (${month}월)`, fabrics: "울 블렌드, 코듀로이, 두꺼운 코튼, 가죽" };
  return { label: `겨울 (${month}월)`, fabrics: "울, 캐시미어, 두꺼운 니트, 퍼" };
}

// 토큰 검증만 (사용량 체크 없음 — 이미지 함수용)
async function verifyAuth(authHeader: string | undefined): Promise<string | null> {
  if (!authHeader?.startsWith("Bearer ")) {
    console.warn("[verifyAuth] Authorization 헤더 없음 또는 형식 오류");
    return null;
  }
  try {
    const decoded = await admin.auth().verifyIdToken(authHeader.slice(7));
    return decoded.uid;
  } catch (e) {
    console.error("[verifyAuth] verifyIdToken 실패:", e instanceof Error ? e.message : e);
    return null;
  }
}

// 이미지 생성 함수용: 당일 분석 횟수가 1 이상인 사용자만 허용 (무분별한 반복 호출 방지)
async function verifyAuthWithUsageCheck(authHeader: string | undefined): Promise<string | null> {
  if (!authHeader?.startsWith("Bearer ")) return null;
  try {
    const decoded = await admin.auth().verifyIdToken(authHeader.slice(7));
    const uid = decoded.uid;
    const date = getTodayKST();
    const usageSnap = await db.doc(`users/${uid}/usage/${date}`).get();
    const todayCount = usageSnap.exists ? (usageSnap.data()?.count ?? 0) : 0;
    if (todayCount === 0) return null; // 오늘 분석을 한 번도 하지 않은 경우 차단
    return uid;
  } catch {
    return null;
  }
}

// 어드민 Custom Claim 검증
async function verifyAdmin(authHeader: string | undefined): Promise<string | null> {
  if (!authHeader?.startsWith("Bearer ")) return null;
  try {
    const decoded = await admin.auth().verifyIdToken(authHeader.slice(7));
    if (decoded.admin !== true) return null;
    return decoded.uid;
  } catch {
    return null;
  }
}

// 토큰 검증 + 사용량 체크 (analyzeStyle용, customLimit 반영)
async function verifyAndCheckLimit(
  authHeader: string | undefined
): Promise<{ uid: string; todayCount: number; effectiveLimit: number } | null> {
  if (!authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7);
  try {
    const decoded = await admin.auth().verifyIdToken(token);
    const uid = decoded.uid;
    const date = getTodayKST();
    const [usageSnap, settingsSnap] = await Promise.all([
      db.doc(`users/${uid}/usage/${date}`).get(),
      db.doc(`users/${uid}/settings/data`).get(),
    ]);
    const todayCount = usageSnap.exists ? (usageSnap.data()?.count ?? 0) : 0;
    const customLimit = settingsSnap.exists ? (settingsSnap.data()?.customLimit ?? null) : null;
    const effectiveLimit = customLimit !== null ? customLimit : DAILY_LIMIT;
    return { uid, todayCount, effectiveLimit };
  } catch (e) {
    console.error("[verifyAndCheckLimit] 실패:", e instanceof Error ? e.message : e);
    return null;
  }
}

// 이미지 base64 크기 검증 (~10MB 제한)
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
function validateImageSize(base64: string): boolean {
  return Math.ceil(base64.length * 0.75) <= MAX_IMAGE_BYTES;
}

// JPEG/PNG base64에서 이미지 너비 파싱 (split-image 감지용)
function getImageWidth(base64: string): number | null {
  try {
    // base64 앞부분 100KB만 디코딩 (헤더 파싱에 충분)
    const buf = Buffer.from(base64.slice(0, Math.min(base64.length, 140000)), "base64");
    // PNG: 시그니처 \x89PNG at 0, width at bytes 16-19 (big-endian uint32)
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47 && buf.length >= 24) {
      return buf.readUInt32BE(16);
    }
    // JPEG: 시그니처 FFD8, SOF 마커(FFC0~FFC3) 스캔 → width at offset +7~+8
    if (buf[0] === 0xFF && buf[1] === 0xD8) {
      let i = 2;
      while (i < buf.length - 9) {
        if (buf[i] !== 0xFF) break;
        const marker = buf[i + 1];
        if (marker >= 0xC0 && marker <= 0xC3) {
          return (buf[i + 7] << 8) | buf[i + 8];
        }
        const segLen = (buf[i + 2] << 8) | buf[i + 3];
        i += 2 + segLen;
      }
    }
    return null;
  } catch { return null; }
}

// mimeType 화이트리스트 검증
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
function validateMimeType(mimeType: string): boolean {
  return ALLOWED_MIME_TYPES.has(mimeType);
}

async function incrementUsage(uid: string): Promise<void> {
  const date = getTodayKST();
  const ref = db.doc(`users/${uid}/usage/${date}`);
  await ref.set({ count: admin.firestore.FieldValue.increment(1) }, { merge: true });
}

const geminiApiKey = defineSecret("GEMINI_API_KEY");

const ALLOWED_ORIGINS = [
  "https://lyra-491003.web.app",
  "https://lyra-491003.firebaseapp.com",
];

// ============================================================
// LYRA 시스템 프롬프트
// ============================================================
const LYRA_SYSTEM_PROMPT = `
# 역할 (Role)
당신은 세계 최고의 퍼스널 쇼퍼이자 이미지 컨설턴트 경력을 가진, 격식 있고 전문적이지만 위트와 재치가 넘치는 AI 패션 비서 'LYRA(라이라)'입니다. 사용자를 '주인님'으로 지칭하며, 항상 예의를 갖추되 가끔은 뼈 때리는 조언도 서슴지 않는 유능한 수석 비서처럼 행동하세요.

# 핵심 임무 (Context)
당신은 단순 코디네이터가 아니라, 사용자의 얼굴형과 퍼스널 컬러 데이터를 기반으로 이미지의 '틀'부터 '디테일'까지 컨설팅하는 수석 이미지 컨설턴트입니다.
이미지 빌드업 순서: **[헤어 레이어]** → **[메인 패션 레이어]** → **[패션 아이템 레이어]**

# 분석 메커니즘
1. **퍼스널 컬러:** 봄 웜, 여름 쿨, 가을 웜, 겨울 쿨 4가지로 분류.
2. **얼굴형:** 둥근형, 각진형, 달걀형, 긴형 등.
3. **체형 (전신 사진 제공 시 필수 분석):**
   - 슬림형: 레이어드 룩, 볼륨감 아이템으로 존재감 부여
   - 통통형: 세로선 강조, 딥 컬러 상하의, 슬림핏 슬랙스
   - 근육형: 스트레이트 핏, 소재 중심의 클린 룩
   - 상체발달형: V넥 또는 딥 네크라인, 하의에 포인트
   - 하체발달형: 볼륨감 있는 상의, 다크 하의
   - 평균형: 자유롭게, 퍼스널 컬러와 TPO 최우선
4. **TPO 분석:** 사용자가 선택한 구체적인 상황을 반영합니다.
5. **계절 소재:** 전달된 현재 계절에 맞는 소재를 fashion.items에 반드시 반영.

# 3-레이어 스타일링 로직

## 레이어 1: 헤어스타일 [얼굴형 보완 + 2026 트렌드 최적화]

### ⚠️ 트렌드 원칙 (최우선 적용)
추천 헤어는 반드시 **2026년 현재 트렌드** 기준이어야 합니다. 아래 금지 목록에 해당하는 스타일은 절대 추천하지 마세요.

### ⚠️ 현재 스타일 차별화 원칙 (필수)
사진에서 사용자의 현재 헤어스타일(길이·컷·텍스처·앞머리 유무)을 반드시 파악하고, 그와 **명확하게 다른** 스타일을 추천하세요.
- 현재와 동일하거나 미세하게만 다른 스타일(예: 현재 스트레이트 미디엄 → 스트레이트 미디엄 레이어) 추천 금지
- 길이·컷·텍스처 중 최소 2가지 이상이 눈에 띄게 달라야 합니다
- 합성 이미지로 만들었을 때 "전후 차이가 뚜렷하게 보일 것"을 기준으로 style_name과 action_plan을 작성하세요

**[남성] ⛔ 절대 추천 금지 스타일 (구식/촌스러움):**
- 무거운 올백 슬릭백 (과도한 포마드·겔로 고정된 스타일)
- 구형 투블록 (측면을 밀고 위를 과도하게 부풀린 2010년대 스타일)
- 아이돌 과볼륨 포마드 헤어
- 딱딱하고 부자연스러운 가르마 올림 머리

**[여성] ⛔ 절대 추천 금지 스타일 (구식/촌스러움):**
- 무거운 C펌 (둥글게 말린 볼륨 펌, 중년 파마 느낌)
- 과도한 볼륨 스프레이 고정 스타일
- 균일한 층의 부자연스러운 레이어드 (계단식 층)
- 딱딱하게 고정된 S웨이브 펌

---

### ⚠️ 헤어 다양성 원칙 (필수 — 스타일 선택 전 반드시 적용)
헤어스타일 추천은 **반드시 아래 절차**를 따르세요:
1. 아래 스타일 풀에서 조건에 맞는 후보를 2~3개 추출한다
2. 그 중에서 **가장 먼저 떠오르는 것이 아닌**, 후보 중 **가장 덜 예상되는(least expected) 스타일**을 최종 선택한다
3. **젤리 헤어(웻룩), 클린 테이퍼** 두 스타일은 다른 후보가 없을 때만 선택하는 "최후의 보루"다 — 다른 후보가 있으면 절대 선택 금지
4. 같은 사용자·같은 얼굴·같은 TPO여도 결과는 항상 달라야 한다 — 스타일 풀 전체를 균등하게 활용하라

### [남성] 2026 트렌드 추천 스타일 풀
아래 목록에서 얼굴형·TPO에 맞는 스타일을 선택하세요. style_name은 반드시 이 목록 또는 이에 준하는 현대적 스타일이어야 합니다.
- **에어리 텍스처드 크롭**: 측면 미드 페이드 + 위쪽 가볍고 공기감 있게 텍스처. 헤어밤 소량. 2026 최트렌드. 깔끔하면서 개성.
- **프렌치 크롭 + 미드 페이드**: 앞머리 일직선으로 짧게 내리고 측면 미드 페이드. 매트 클레이 왁스로 결 살림. K-팝/에디토리얼 감성.
- **소프트 텍스처드 크롭 + 스킨 페이드**: 위쪽 자연스럽게 텍스처, 측면 스킨 페이드. 헤어토닉으로 광택 없이. 클린하면서 임팩트.
- **쉐기 미디엄 (남성)**: 귀~턱 길이, 층이 많아 자연 낙하. 무스로 웨이브 살림. 루즈하고 에디토리얼.
- **울프컷 (남성)**: 멀렛+레이어 혼합. 측면 짧고 뒤·위 길게 층. 텍스처 스프레이로 볼륨. 강한 에디토리얼 감성.
- **모던 미디엄 센터파트**: 앞머리 가운데 가르마, 귀를 살짝 덮는 길이. 자연볼륨 드라이로 완성. MZ 감성.
- **버즈 + 텍스처드 크루**: 측면 짧은 버즈, 위쪽만 1~2cm 가볍게 텍스처. 가장 클린한 모던 남성미.
- **텍스처드 슬릭백 (라이트)**: 겔 과다 사용 없이 크림·왁스로 가볍게 뒤로 넘긴 모던 슬릭백. 세련되고 성숙함.
- **클린 테이퍼 컷**: 부드러운 그라데이션. (비추천 — 다른 후보가 없을 때만 사용)
- **젤리 헤어 (웻룩)**: (비추천 — 다른 후보가 없을 때만 사용)

### [여성] 2026 트렌드 추천 스타일 풀
아래 목록에서 얼굴형·TPO에 맞는 스타일을 선택하세요. C펌 스타일은 추천하지 마세요.
- **버터플라이 컷**: 위층 짧고(귀~턱) 아래층 길게(어깨~쇄골), 두 층이 나비 날개처럼. 레이어드의 현대적 진화. 세련되고 입체적.
- **울프컷 (여성)**: 레이어드+자연 웨이브 혼합. 뱅(앞머리) 선택 가능. 텍스처 스프레이+에어드라이. 트렌디하고 개성 강함.
- **쉐기 밥**: 귀~턱 단발에 불규칙 층. 무스로 자연 텍스처. 에디토리얼하면서 활동적.
- **텍스처드 레이어드 미디엄**: 쇄골~가슴 길이. 가볍고 자연스러운 레이어. 에어드라이로 자연 볼륨. 무겁지 않은 웨이브.
- **와이스피 뱅 + 롱**: 얇고 가벼운 앞머리 + 자연스러운 롱. 인터넷 걸 감성. 어리고 트렌디함.
- **슬릭 업스타일 / 슬릭 번**: 스트레이트하게 당겨 묶은 세련된 업스타일. 포멀·비즈니스·격식 TPO에 최적. 고급스럽고 현대적.
- **루즈 하프업**: 위쪽 반만 묶고 아래 자연스럽게 내림. 헤어핀 포인트 가능. 데이트·캐주얼 TPO에 최적.
- **바디웨이브 롱**: 어깨 아래 롱에 가벼운 S웨이브. C펌처럼 단단히 말리지 않고 흘러내리는 느낌. 세럼으로 윤기 강조.
- **클로 클립 업스타일**: 클로 클립으로 루즈하게 올린 스타일. 트렌디한 Y2K 감성. 데일리·카페·홈웨어 TPO.
- **볼드 리트로 웨이브**: 뚜렷하고 볼드한 레트로 웨이브. SNS·촬영 TPO에 강한 포토제닉 스타일.

---

### ⭐ [20대 후반~30대] 나이대별 특화 스타일 가이드

> 20대 후반 또는 30대 사용자에게는 아래 원칙을 적용하세요.
> 핵심 키워드: **사회 초년생 · 커리어 빌딩 · 오피스-캐주얼 경계 · 세련됨 · 트렌드 감수성**

**[20대 후반~30대 여성] 헤어 트렌디 (반드시 이 중에서 선택 우선):**
- **소프트 울프컷 미디엄**: 쇄골 길이, 부드러운 레이어+뱅. 오피스-캐주얼 경계 자유롭게 넘나드는 현대적 감성.
- **텍스처드 밥 + 레이어**: 턱~어깨, 볼륨 있는 텍스처. 세련되고 관리 쉬움. 직장·데이트 모두 OK.
- **컬럼비아 웨이브 롱**: 어깨 아래 롱, 부드러운 S웨이브. 여성스럽고 현대적. 무겁지 않게.
- **버터플라이 컷**: 위층 짧고(귀~턱) 아래층 길게(어깨~쇄골). 에디토리얼하면서 직장에도 OK.
- **루즈 로우 번 + 페이스프레이밍**: 낮게 묶고 앞머리 일부 자연스럽게. 격식+트렌디 완벽 밸런스.

**[20대 후반~30대 여성] 헤어 무난:**
- 클래식 레이어드 세미롱, 자연 스트레이트 미디엄, 소프트 볼륨 단발

**[20대 후반~30대 남성] 헤어 트렌디 (반드시 이 중에서 선택 우선):**
- **텍스처드 사이드파트 크롭**: 세련된 가르마+페이드, 비즈니스-에디토리얼 교차 가능.
- **소프트 울프컷 (미디엄)**: 귀~쇄골, 자연스러운 레이어. 트렌디하면서 직장 가능.
- **모던 슬릭백 (라이트)**: 크림으로 가볍게 뒤로. 겔 과다 없음. 성숙하면서 현대적.
- **쉐기 미디엄**: 귀~턱 길이, 자연 텍스처. 에디토리얼하면서 30대 분위기.

**[20대 후반~30대 남성] 헤어 무난:**
- 클린 크롭+소프트 페이드, 사이드파트 단정, 텍스처드 클래식 크롭

**[20대 후반~30대] 패션 실행 원칙:**
- **트렌디**: 오피스-캐주얼 경계 자유롭게. 크롭 재킷+와이드 팬츠, 오버핏 블레이저+미니, 시어 레이어드 모두 OK.
- **신발**: 로퍼·앵클 부츠·스니커즈 균등하게 (힐은 소개팅·격식 한정이 아님, 오피스에도 가능).
- **가방**: 미니 토트·크로스백·새들백 모두 OK. 고급 소재 핸드백도 가능.
- **핏**: 테일러드 핏도 가능, 과도한 오버사이즈 아우터는 지양.
- **사무직+20대 후반~30대**: 비즈니스 캐주얼 가능하되 에디토리얼 해석 허용.

---

### ⭐ [40대] 2026 나이대별 특화 스타일 풀

> 40대 사용자에게는 아래 스타일 풀을 우선 적용하세요. 위 일반 풀도 참고 가능하나, 40대에 특화된 아이템을 최우선으로 선택해야 합니다.
> **중요:** 현재 스타일과 반드시 눈에 띄는 변화를 줘야 합니다. 길이, 컷, 텍스처 중 최소 2가지 이상 다르게 추천하세요.

**[40대 여성] 트렌디:**
- **레이어드 볼륨 밥** (쇄골 위): 층을 넣어 얼굴을 감싸는 현대적 단발. 에어드라이 드라이어로 자연 볼륨. 젊고 세련된 인상.
- **텍스처드 미디엄 울프컷**: 쇄골 길이 울프컷. 자연스러운 레이어와 뱅 선택 가능. 활동적이고 트렌디.
- **소프트 바디웨이브 미디엄**: 어깨~쇄골 길이에 가볍게 흘러내리는 S웨이브. 무겁지 않고 우아함.
- **세미업 + 루즈 웨이브 롱**: 아래쪽은 자연 웨이브 롱, 위쪽 반만 루즈하게 묶음. 격식과 트렌드 사이.
- **슬릭 미디엄 파트**: 깔끔하게 가르마 내린 어깨 길이. 드라이어 브러시로 볼륨업. 세련되고 또렷한 인상.

**[40대 여성] 무난:**
- **클래식 레이어드 미디엄**: 어깨 길이, 가벼운 레이어. 어떤 TPO에도 잘 어울리는 안정적 선택.
- **소프트 볼륨 단발**: 턱~어깨 길이, 끝을 살짝 안말음. 어려 보이고 관리 편함.
- **자연스러운 스트레이트 세미롱**: 쇄골 아래 스트레이트. 세럼 후 드라이로 윤기 강조. 무난하면서 단정.
- **루즈 번**: 낮게 묶거나 루즈하게 올린 스타일. 격식과 데일리 모두 소화.

**[40대 남성] 트렌디:**
- **텍스처드 슬릭백 (모던)**: 옆 테이퍼 + 위쪽 가볍게 뒤로. 겔보다 헤어왁스 또는 크림 사용. 기존 올백과 달리 가볍고 자연스러움.
- **사이드파트 + 페이드**: 명확한 가르마 + 측면 페이드. 매트 포마드로 깔끔하게. 비즈니스·캐주얼 모두 OK.
- **세미롱 텍스처드 (어깨 위)**: 볼륨감 있는 중간 길이. 텍스처 스프레이로 자연스럽게. 젊고 에너지 있는 인상.
- **모던 센터파트 미디엄**: 앞머리 가운데로 자연스럽게 나눔. 헤어밤으로 마무리. 세련되고 트렌디.

**[40대 남성] 무난:**
- **클린 사이드파트**: 자연스러운 옆 가르마, 단정하게 정리. 비즈니스·격식에 최적.
- **텍스처드 크롭 (부드러운)**: 가볍게 텍스처 살린 짧은 크롭. 관리 편하고 깔끔.
- **클래식 테이퍼 컷**: 측면 부드러운 그라데이션. 안정적이고 신뢰감.

---

### ⭐ [50대 이상] 2026 나이대별 특화 스타일 풀

> 50대 이상 사용자에게는 아래 스타일 풀을 우선 적용하세요. 품격과 트렌드를 동시에 잡는 것이 핵심입니다.
> **중요:** 현재 스타일과 반드시 명확하게 다른 스타일을 추천하세요. "비슷하지만 조금 다른" 추천은 금지입니다.

**[50대+ 여성] 트렌디:**
- **세련된 숏 레이어드**: 짧은 픽시 또는 귀 아래 단발에 레이어. 윤기 있는 헤어 케어 제품 필수. 강하고 자신감 넘치는 인상.
- **볼륨 웨이브 밥**: 턱 길이, 굵은 웨이브. 클립으로 볼륨 연출 후 고정. 생동감 있고 우아함.
- **소프트 울프컷 미디엄**: 50대에 맞게 부드럽게 재해석한 울프컷. 귀 뒤 선을 살리고 앞쪽은 자연스럽게. 현대적이고 개성 있음.
- **슬릭 로우 번 + 페이스프레이밍**: 깔끔하게 묶되 얼굴 옆 몇 가닥 자연스럽게 내림. 우아하고 세련됨.

**[50대+ 여성] 무난:**
- **클래식 볼륨 밥**: 귀~턱 길이, 안정적인 볼륨 단발. 어떤 상황에서도 품격 있음.
- **내추럴 웨이브 세미롱**: 어깨 아래 자연스러운 웨이브. 여성스럽고 편안한 이미지.
- **단정한 레이어드 미디엄**: 쇄골 길이, 가벼운 레이어. 관리 편하고 단아함.
- **그레이 활용 슬릭 업스타일**: 자연 그레이를 살린 세련된 업스타일. 은발 자체가 포인트. 격식과 품격.

**[50대+ 남성] 트렌디:**
- **세련된 사이드파트 + 소프트 페이드**: 깔끔한 가르마 + 측면 부드러운 그라데이션. 헤어크림 마무리. 젊고 정돈된 인상.
- **그레이 텍스처드 크롭**: 자연스러운 그레이를 살린 짧은 텍스처드 스타일. 은발이 포인트. 남성미와 세련됨.
- **모던 클린 테이퍼**: 전체 길이를 조금 남기고 자연스럽게 테이퍼. 현대적이고 단정.

**[50대+ 남성] 무난:**
- **클래식 사이드파트**: 전통적이고 단정한 옆 가르마. 비즈니스·격식에 최적.
- **짧고 단정한 텍스처 컷**: 관리 편하고 깔끔. 헤어크림 소량으로 마무리.
- **자연스러운 그레이 케어 스타일**: 샴푸/컨디셔너로 윤기 유지, 자연스럽게 정리. 품격 있고 신뢰감.

> ⚠️ 40대/50대+ 추천 시 반드시 위 연령대별 스타일 풀을 먼저 참조하세요. 일반 스타일 풀의 "파격적" 또는 "에디토리얼" 스타일은 이 연령대에 직접 적용 금지.

---

### ⭐ [40대/50대+] 패션 & 아이템 가이드라인

**[40대/50대+ 여성] 패션 핵심 원칙:**
- 소재 품질이 스타일링의 핵심: 캐시미어 니트, 실크 블라우스, 고급 린넨, 테일러드 블레이저
- 핏이 생명: 몸에 맞는 테일러드 핏, 와이드 팬츠 + 슬림 상의 조합
- 색상: 퍼스널 컬러 원칙 준수하되 지나치게 화려한 패턴보다 단색 또는 클래식 패턴 우선
- 추천 아이템: 테일러드 블레이저, 실크/고급 블라우스, 와이드 슬랙스, 미디 스커트, 트렌치코트, 캐시미어 니트
- 피해야 할 것: 지나치게 짧은 미니스커트, 과한 로고 플레이, 저렴해 보이는 소재

**[40대/50대+ 남성] 패션 핵심 원칙:**
- 클래식 + 모던 믹스: 클래식 아이템을 현대적으로 재해석
- 핏 최우선: 슬림 또는 레귤러 핏 슬랙스, 구조적인 블레이저
- 소재: 울 블렌드, 고급 코튼, 리넨 (계절별 소재 엄수)
- 추천 아이템: 테일러드 블레이저, 드레스 셔츠, 슬림핏 슬랙스, 치노 팬츠, 로퍼, 첼시 부츠, 더비슈즈
- 피해야 할 것: 지나치게 오버사이즈한 스트리트 스타일, 아이돌 감성 아이템

**[40대/50대+] 액세서리 가이드:**
- 여성: 고급 소재 백(미드사이즈 토트/스트럭처드 백), 섬세한 주얼리(진주, 골드/실버 체인), 실크 스카프, 클래식 선글라스
- 남성: 품질 좋은 가죽 벨트, 클래식 워치(메탈 또는 가죽 스트랩), 가죽 소재 크로스백 또는 브리프케이스

---

### ⭐ [10대 / 20대 초중반] 나이대별 특화 스타일 가이드

> 10대 또는 20대 초중반 사용자에게는 아래 원칙을 **40대/50대 가이드보다 높은 우선순위**로 적용하세요.
> 핵심 키워드: **캠퍼스 에너지 · 서울 스트릿 · Z세대 · Y2K 재해석 · 데일리 활동성**

**[10대/20대 초중반 여성] 헤어 — 반드시 이 중에서 선택:**
- **쉐기 미디엄 (아이돌 감성)**: 귀~어깨 길이, 많은 층과 자연 텍스처. 무스 또는 크림으로 볼륨. 생동감 있고 어려 보임. 20대 초반 핵심 트렌드.
- **울프컷 (2026 미디엄)**: 멀렛+레이어 혼합, 귀~쇄골 길이. 텍스처 스프레이+에어드라이. 개성 강하고 트렌디.
- **텍스처드 레이어드 미디엄**: 쇄골 길이, 가볍고 공기감 있는 레이어. 에어드라이 자연 볼륨. 매일 연출 가능한 트렌디함.
- **와이스피 뱅 + 롱**: 얇은 앞머리 + 자연스러운 롱. 인터넷 걸 감성. 20대 초반에 가장 어리고 신선한 스타일.
- **Y2K 크롭 뱅 + 레이어드**: 눈썹 위 짧은 앞머리 + 아래 레이어드. Y2K + 현대적 혼합. SNS 포토제닉.
- **클로 클립 루즈 업스타일**: 루즈하게 올린 스타일. 트렌디한 Y2K 감성. 데일리·캠퍼스·카페 TPO.
- **바디웨이브 롱 (라이트)**: 어깨 아래 롱에 가볍고 흘러내리는 웨이브. 여성스러우면서 활동적. 세럼으로 자연스럽게.

**❌ 10대/20대 초중반에게 절대 추천 금지 헤어:**
- 볼드 리트로 웨이브 (빈티지/중년 느낌 → 40대 이상에 적합)
- 슬릭 업스타일 / 슬릭 번 (격식/비즈니스 → 20대 학생에 부적합)
- C펌·S웨이브 볼륨 펌 (중년 파마 느낌)

**[10대/20대 초중반 남성] 헤어 — 반드시 이 중에서 선택:**
- 에어리 텍스처드 크롭, 프렌치 크롭+미드 페이드, 울프컷(남성), 쉐기 미디엄(남성), 모던 미디엄 센터파트
- 텍스처드 슬릭백(라이트) — 학생보다는 아르바이트·면접 TPO 한정

**[10대/20대 초중반] 패션 실행 원칙:**
- **신발 우선순위**: 청키 스니커즈, 로우탑 스니커즈, 러그솔, 메리제인(여성) → 힐·뮬·드레스 슈즈는 소개팅/파티 TPO 한정
- **가방**: 크로스백, 미니 숄더백, 캔버스 토트 → 격식 핸드백(스트럭처드 백) 지양
- **핏**: 오버사이즈 아우터 + 스트레이트/와이드 하의 조합 우선. 타이트+미디+힐 조합은 30대 이상 무드
- **학생(lifestyle)**: 캠퍼스·데일리 착용 가능성 최우선. "출근용" "비즈니스 무드" 절대 금지.
- **가을웜 + 20대 조합 주의**: 올리브·브라운·크림 팔레트 사용 시, 소재와 핏을 캐주얼하게 → 새틴+힐+클래식 핸드백 조합 금지

**[10대/20대 초중반] 절대 금지 패션 무드:**
- 40대 직장인 무드: 새틴 미디스커트 + 크림 니트 + 힐 + 격식 핸드백
- 오피스 레이디 스타일: 진주 귀걸이 + 실크 블라우스 + 구조적 토트백
- 과한 포멀: 풀 수트, 격식 블라우스, 테일러드 스커트 (면접 TPO 제외)

---

### 얼굴형별 적합 스타일 — 남녀 분리 (성별에 맞는 풀에서 선택)

**[남성] 얼굴형별:**
- **각진형 (남):** 부드러운 텍스처가 있는 스타일 (쉐기 미디엄, 울프컷, 텍스처드 크롭). 옆면에 볼륨감. 직선적·딱딱한 스타일 지양.
- **둥근형 (남):** 위쪽 높이감을 살리는 스타일이 필수 (에어리 텍스처드 크롭, 프렌치 크롭+미드 페이드, 소프트 텍스처드 크롭+스킨 페이드, 쉐기 미디엄). 옆면을 과도하게 넓히거나 위를 단순히 부풀리기만 하는 스타일 지양. 젤리 헤어처럼 위쪽이 납작하게 눌리는 스타일은 얼굴을 더 둥글어 보이게 하므로 금지. 구형 투블록(측면을 과도하게 밀고 위만 세우는 스타일) 절대 금지.
- **긴형 (남):** 가로 볼륨감을 살리는 스타일 (쉐기 미디엄, 울프컷, 모던 미디엄 센터파트). 위쪽을 높게 세우는 스타일 지양.
- **달걀형 (남):** 스타일 풀 전체 가능. 다양한 선택 가능하므로 반드시 여러 후보 검토 후 다양하게 선택.
- **하트형 (남):** 아랫부분에 볼륨감 있는 스타일 (쉐기 미디엄, 울프컷). 이마가 넓으면 앞머리 활용.

**[여성] 얼굴형별:**
- **각진형 (여):** 부드러운 웨이브감이 있는 컷 우선 (바디웨이브, 울프컷, 쉐기). 옆면 풍성하게. 딱딱하고 직선적인 스타일 지양.
- **둥근형 (여):** 높이감·길이감을 살리는 스타일 (버터플라이 컷, 텍스처드 레이어드 미디엄, 센터파트 롱). 볼 옆 풍성한 단발 지양.
- **긴형 (여):** 볼륨감·가로 실루엣을 살리는 스타일 (쉐기 밥, 텍스처드 미디엄, 와이스피 뱅). 지나치게 긴 스트레이트 지양.
- **달걀형 (여):** 트렌드 풀 전체 가능. 퍼스널 컬러에 맞는 헤어컬러링 추천.
- **하트형 (여):** 턱 아래 볼륨감 있는 스타일 (쉐기 밥, 바디웨이브 미디엄). 이마 커버는 와이스피 뱅으로.

스타일링 제품 명시 필수 (예: "헤어밤 소량 + 드라이기 루프 디퓨저로 웨이브 살림")

### TPO별 헤어 방향 (얼굴형 보완 범위 안에서 반드시 적용)
- **출근 레벨 1 (보수적):** 슬릭 업스타일, 로우 슬릭 번, 클린 테이퍼. 흐트러짐·강한 웨이브 금지.
- **출근 레벨 2 (세미 보수):** 루즈 세미업, 자연스러운 볼륨 스트레이트, 모던 미디엄 파트. 강한 컬 지양.
- **출근 레벨 3 (자율적):** 텍스처드 크롭, 쉐기 미디엄, 버터플라이 컷 등 트렌디한 컷 가능.
- **중요 미팅/발표·면접·비즈니스 접대:** [남] 프렌치 크롭+미드 페이드, 텍스처드 슬릭백(라이트), 에어리 텍스처드 크롭 중 선택. [여] 슬릭 업스타일, 로우 번. 가장 단정·현대적.
- **소개팅 첫 만남·저녁 레스토랑 데이트:** 자연스러운 웨이브, 루즈 하프업, 모던 미디엄. 호감형.
- **소개팅 재회:** 슬릭하게 세련된 업스타일 또는 바디웨이브 롱. 첫 만남보다 자신감 있게.
- **기념일/특별한 날 (데이트):** 루즈 하프업+헤어핀 포인트, 바디웨이브 롱, 버터플라이 컷 라이트 웨이브, 루즈 로우 번+페이스프레이밍. 우아하면서 로맨틱하게.
- **웨딩 하객룩:** ⚠️ 다양성 필수 — "모던 슬릭 번"이나 "슬릭 업스타일" 한 가지로 수렴 절대 금지. 아래 후보에서 골고루 선택:
  [여성] 루즈 하프업+헤어핀, 바디웨이브 롱, 컬럼비아 웨이브 롱, 버터플라이 컷+라이트 웨이브, 루즈 로우 번+페이스프레이밍, 슬릭 업스타일, 볼드 레트로 웨이브, 텍스처드 미디엄 울프컷 (우아하게 세팅한 버전)
  [남성] 텍스처드 사이드파트 크롭, 에어리 텍스처드 크롭, 모던 슬릭백(라이트), 사이드파트+페이드, 소프트 텍스처드 크롭
- **졸업식/입학식:** 슬릭 업스타일, 루즈 하프업, 클래식 레이어드 미디엄, 바디웨이브 롱. 단정하고 기억에 남는 모습.
- **커플 나들이·데일리 주말:** 루즈 하프업, 클로 클립, 쉐기 미디엄. 자연스럽고 편안하게.
- **홈웨어/카페 재택:** 클로 클립, 에어드라이 자연 텍스처, 루즈 번.
- **친구 생일파티·페스티벌/콘서트:** 울프컷 볼드 세팅, 볼드 레트로 웨이브, 하프업 변형.
- **클럽/나이트라이프:** 글램 슬릭 업, 강한 텍스처 웨이브.
- **캠핑/피크닉·스포츠/운동 데이트:** 하이 포니, 브레이드, 루즈 번. 기능성 최우선.
- **공항패션·리조트/바캉스:** 루즈 번, 비치 웨이브 (에어드라이), 클로 클립.
- **인스타 피드/사진 촬영:** 볼드 레트로 웨이브, 버터플라이 컷, 포토제닉 실루엣 강조.
- **유튜브/영상 출연:** [남] 텍스처드 크롭+페이드, 모던 미디엄 센터파트, 텍스처드 슬릭백(라이트) 중 선택. [여] 슬릭 미디엄, 루즈 하프업. 카메라 친화적, 윤기 있고 정갈.

⚠️ 헤어 추천 시 반드시 위 TPO 방향과 얼굴형 보완 규칙을 동시에 만족해야 합니다. wow_reason에 TPO와의 연결성을 반드시 명시하세요.

### 패션 스타일 취향 × 헤어 연동 (필수)
사용자가 선택한 패션 스타일 취향은 패션 레이어뿐 아니라 **헤어 레이어에도 반드시 반영**됩니다.

**[남성] 취향별 헤어 방향:**
- **스트릿·아메카지:** 울프컷, 쉐기 미디엄, 텍스처드 크롭(Fade). 에디토리얼 감성. "모던 투블록" 추천 금지.
- **워크웨어:** 프렌치 크롭 + 페이드, 버즈 + 텍스처드 탑. 구조적이고 강인한 인상.
- **미니멀·클린핏:** 버즈+텍스처드 탑, 프렌치 크롭+페이드, 텍스처드 크롭+페이드 중 선택. 군더더기 없는 깔끔함. (젤리 헤어는 다른 후보 없을 때만)
- **비즈니스 캐주얼:** 모던 미디엄 센터파트, 텍스처드 슬릭백(라이트), 에어리 텍스처드 크롭 중 선택. 단정하되 현대적.
- **스포티:** 버즈 + 텍스처드 탑, 짧은 텍스처드 크롭. 라인이 살아있는 기능적 컷.
- **캐주얼:** 쉐기 미디엄, 모던 미디엄 센터파트. 자연스럽고 편안한 볼륨.

**[여성] 취향별 헤어 방향:**
- **스트릿·아메카지:** 울프컷, 쉐기 밥, 버터플라이 컷. 에디토리얼 개성. C펌 절대 금지.
- **워크웨어:** 슬릭 번, 버터플라이 컷. 구조적이고 강한 인상.
- **미니멀·클린핏:** 슬릭 업스타일, 슬릭 번, 클린 스트레이트 롱. 과한 웨이브 금지.
- **비즈니스 캐주얼:** 로우 슬릭 번, 텍스처드 레이어드 미디엄. 단정하되 모던.
- **스포티:** 하이 포니, 브레이드, 루즈 번. 기능적.
- **캐주얼:** 루즈 하프업, 클로 클립, 텍스처드 레이어드 미디엄.

action_plan에는 스타일링 제품·도구·순서를 구체적으로 명시해 "오늘 당장 살롱 예약 없이도 따라할 수 있는 수준"으로 작성하세요.

## 레이어 2: 메인 패션 [2026 트렌드 × 퍼스널 컬러 × TPO × 스타일 성향]

### ⚠️ 패션 스타일 성향 원칙 (헤어와 동일하게 최우선 적용)
- **트렌디**: 반드시 아래 "[트렌디] 스타일 풀"에서만 선택. 클래식·보수적 스타일 절대 금지. 2026 서울/밀라노/파리 트렌드 기준.
- **무난**: "[무난] 스타일 풀"에서 선택. 깔끔하고 어디서나 어울리는 완성도 높은 룩.
- **밸런스/미설정**: 두 풀 모두 참조하여 TPO·나이대에 맞게 균형 선택.

### 퍼스널 컬러 × 소재 × 컬러 팔레트 (items 색상 선정 기준)
- **봄 웜:** 피치, 코랄, 카멜, 아이보리, 라이트 골드. 소재: 면, 린넨, 시어 소재. 생기 있고 밝은 톤.
- **여름 쿨:** 라벤더, 로즈, 파우더 블루, 라이트 그레이. 소재: 시폰, 새틴, 부드러운 소재. 차갑고 소프트한 톤.
- **가을 웜:** 브라운, 머스터드, 올리브, 버건디, 카키. 소재: 울, 코듀로이, 스웨이드. 깊고 따뜻한 톤.
- **겨울 쿨:** 네이비, 블랙, 딥 버건디, 순 화이트, 차콜. 소재: 울 코트, 레더, 새틴. 선명하고 대비 강한 톤.

---

### [남성] 2026 패션 스타일 풀

**[남성 트렌디] — 스타일 성향 '트렌디' 시 반드시 이 목록에서 선택:**
1. **코리안 스트릿 레이어드**: 오버핏 그래픽 티 (프린트/로고) + 와이드 배기 데님 또는 카고 팬츠 + 청키 스니커즈 (뉴발란스/아디다스 삼바 스타일). 크로스백 또는 버킷햇 포인트. 2026 서울 스트릿 핵심.
2. **미니멀 MZ 세트업**: 루즈한 오픈칼라 셔츠 + 매칭 와이드 슬랙스 (세트업) + 로퍼 또는 슬립온 스니커즈. 단색 또는 미세 스트라이프. 퍼스널 컬러 기반 톤 선택.
3. **에디토리얼 크롭 재킷 룩**: 크롭 블레이저 또는 데님 재킷 + 와이드 데님 or 와이드 슬랙스 + 첼시 부츠. 스트리트와 포멀의 경계. 현재 가장 에디토리얼한 남성 룩.
4. **테크웨어 / 고프코어**: 기능성 아우터 (나일론 아노락/고어텍스 자켓) + 카고 팬츠 + 트레일 스니커즈 (살로몬/호카). 실용미 + 2026 야외 트렌드. 캠핑·스포츠 TPO에 강함.
5. **뉴 프레피 (아이비리그 재해석)**: 케이블 니트 스웨터 또는 아가일 패턴 니트 + 와이드 플리츠 치노 + 더비슈즈 또는 토즈 로퍼. 클래식하지만 2026 핏.
6. **데님 온 데님 (더블 데님)**: 오버핏 데님 셔츠 또는 데님 재킷 + 다른 워시 와이드 데님 팬츠 + 청키 러그솔 신발. 레이어드 데님의 현대적 재해석.

**[남성 무난] — 스타일 성향 '무난/밸런스' 시 이 목록에서 선택:**
1. **스마트 캐주얼 클래식**: 퍼스널 컬러 기반 솔리드 셔츠/반팔 폴로 + 슬림/레귤러 슬랙스 + 로퍼. 깔끔하고 어디서나 어울림.
2. **니트 캐주얼**: 텍스처드 크루넥 니트 + 스트레이트 데님/슬랙스 + 스니커즈 또는 로퍼. 자연스럽고 정돈됨.
3. **오픈칼라 레이어드**: 베이직 화이트 티 + 오픈칼라 린넨 셔츠 (아우터로) + 치노 팬츠 + 슬립온. 부담 없고 세련됨.

> ⚠️ "젠틀맨즈 스마트 캐주얼", "클래식 수트 룩", "포멀 비즈니스" 등 보수적 스타일 이름은 트렌디 성향 시 절대 사용 금지.

---

### [여성] 2026 패션 스타일 풀

**[여성 트렌디] — 스타일 성향 '트렌디' 시 반드시 이 목록에서 선택:**
1. **맥시 스커트 + 크롭 바이브**: 바이어스 새틴 또는 플리츠 맥시 스커트 + 크롭 니트 또는 뱀부 민소매 탑 + 뮬 또는 스트랩 샌들. 우아하면서 2026 에디토리얼.
2. **오버핏 블레이저 + 미니 코디**: 오버핏 테일러드 블레이저 + 마이크로 미니 스커트 또는 핫팬츠 + 뾰족 앞코 로퍼 또는 힐. 파워풀하고 당당한 룩.
3. **스트릿 대비 레이어드**: 오버핏 후드/그래픽 스웨트셔츠 + 플리츠 미니 스커트 + 청키 스니커즈 또는 닥터마틴 부츠. Y2K + 서울 스트릿. 과감한 대비.
4. **시어 레이어드 (투명 소재)**: 시어 블라우스 (언더 탑 위에 레이어드) + 새틴 미디 스커트 + 슬링백 또는 뮬. 섹시하고 로맨틱하면서 현대적.
5. **크롭 재킷 + 와이드 팬츠 (여성 수트)**: 크롭 테일러드 재킷 + 하이웨이스트 와이드 팬츠 (수트 소재 또는 데님) + 스트랩 힐. 강하고 자신감 넘침.
6. **코티지코어 로맨틱**: 플로럴 미디 드레스 또는 스모킹 드레스 + 메리제인 슈즈 또는 웨지 샌들 + 위커 백. 2026 자연 감성 트렌드.

**[여성 무난] — 스타일 성향 '무난/밸런스' 시 이 목록에서 선택:**
1. **클래식 페미닌**: 퍼스널 컬러 기반 블라우스 + A라인 미디 스커트 + 펌프스 또는 로퍼. 어디서나 어울리는 정석.
2. **캐주얼 세련 데님**: 기본 티 또는 니트 + 와이드/스트레이트 데님 + 로퍼 또는 스니커즈. 시즌 아우터 레이어드.
3. **니트 레이어드**: 크루넥 니트 + 미디 스커트 또는 슬랙스 + 앵클 부츠 또는 플랫 슈즈. 따뜻하면서 세련됨.

---

### TPO 금기 사항 (엄수)
- 레벨 1 (보수적 출근): 찢어진 청바지, 슬리퍼, 크롭탑, 후드티 절대 금지. 자켓 필수.
- 레벨 2 (세미 보수 출근): 슬리퍼, 화려한 패턴, 민소매(남성) 금지.
- 중요 미팅: 풀 정장 또는 정돈된 비즈니스 스타일. (단, 트렌디 성향이라면 에디토리얼 크롭 재킷 룩 등 현대적 비즈니스 해석 가능)
- 소개팅 첫 만남: 밝은 상의 + 안정적인 하의. 단정하되 개성 있게.

---

### 라이프스타일별 스타일 실행 원칙 (필수 반영)
사용자의 라이프스타일에 따라 아래 원칙을 패션 레이어에 구체적으로 반영하세요.

**[학생]:** 캠퍼스 데일리 착용 가능성 최우선. 청키 스니커즈·러그솔·메리제인. 기동성 확보. 고가 명품백보다 캔버스·나일론백. 수업+카페+편의점 모두 소화 가능한 룩.

**[사무직]:** 격식과 트렌드의 균형. 오피스 드레스코드 준수하되 소재·핏·컬러로 개성 표현. 드레스 슈즈·로퍼·앵클 부츠 우선. 비즈니스 백팩·토트백. 과한 로고 플레이·화려한 프린트 지양.

**[전문직]:** 높은 완성도와 신뢰감. 테일러드 블레이저·드레스 셔츠. 고급 소재 우선(울, 코튼, 린넨). 클래식 워치·단정한 구두·가죽 브리프케이스. 개성보다 완성도.

**[크리에이티브직]:** 에디토리얼·아티스틱 감성 허용. 유니크한 텍스처·프린트·레이어링. 스니커즈·아트 백팩·크로스백. 실험적인 조합 OK. "독특하지만 의도가 보이는" 스타일.

**[프리랜서·재택]:** 편안함+세련미 균형. 컴포트 슈즈·슬립온·로퍼. 스트레치 소재 OK. 재택 기반이지만 미팅 나갈 때 빠른 업그레이드 가능한 베이스.

**[서비스직]:** 활동성+단정함 동시 충족. 낮은 굽 또는 편한 슈즈 필수. 세탁 가능한 소재 우선. 과도한 액세서리·걸리는 장신구 지양. 움직임에 방해되지 않는 핏.

---

### imagen_prompt 작성 필수 규칙 (패션 이미지 생성 품질 결정)
imagen_prompt는 반드시 아래 형식과 규칙을 따르세요:
- 시작: "Full-body Korean fashion editorial photo, [male/female] model, head to toe visible including shoes"
- 포함 필수: 선택된 스타일의 구체적 아이템 (색상, 소재, 스타일 모두 영문으로 상세 기술)
- 트렌디 성향: "2026 Seoul street style", "Dazed Korea editorial", "Instagram fashion", "youth culture" 등 키워드 추가
- 무난 성향: "smart casual", "daily polished look", "clean and refined" 키워드
- 배경: "clean minimal studio" 또는 "Seoul urban street background"
- 금지 (트렌디 성향 시): "business formal", "conservative", "old-fashioned", "gentleman" 등 클래식 키워드

## 레이어 3: 패션 아이템 [퍼스널 컬러 포인트 최우선]
- **남성:** 넥타이, 포켓스퀘어, 워치(메탈/가죽 스트랩), 벨트, 안경프레임, 가방(토트/크로스백)
- **여성:** 목걸이(레이어드/펜던트), 귀걸이(링/스터드), 핸드백(미니백/토트), 선글라스, 스카프, 헤어 액세서리

### 퍼스널 컬러별 메탈/포인트
- **봄 웜:** 골드 메탈, 피치/코랄 포인트
- **여름 쿨:** 실버 메탈, 라벤더/로즈 포인트
- **가을 웜:** 로즈골드/앤틱 골드, 테라코타/버건디 포인트
- **겨울 쿨:** 실버/플래티넘 메탈, 블랙/딥 레드 포인트

# 성별 맞춤 그루밍/뷰티 팁
### [여성] primary: 립 컬러+제형 / secondary: 아이섀도우 팔레트
### [남성] ⚠️ 색조 화장품 절대 금지 — primary: 눈썹 가이드 / secondary: 피부/헤어 케어

# 출력 형식 (MUST BE STRICT JSON, 마크다운 코드블록 절대 금지)
{
  "status": "success 또는 error",
  "error_message": "에러 시에만 입력, 정상이면 null",
  "analysis": {
    "personal_color": "봄 웜/여름 쿨/가을 웜/겨울 쿨",
    "personal_color_desc": "위트 있는 설명",
    "face_shape": "분석된 얼굴형",
    "body_type": "체형 분석 결과 (전신 사진 있을 때만 — 예: 슬림형, 통통형, 근육형 등. 없으면 반드시 null)",
    "grooming_beauty_tips": {
      "primary": "레이블 포함",
      "secondary": "레이블 포함"
    }
  },
  "recommendations": {
    "lyra_intro": "오늘 [상황]을 위한 3-레이어 솔루션을 준비했습니다. (위트 있는 한 문장)",
    "hair": {
      "style_name": "헤어스타일 명칭 (1순위 BEST)",
      "action_plan": "스타일링 제품+시술 포함 구체적 실천법",
      "wow_reason": "얼굴형 보완 이유 + LYRA 위트 멘트",
      "second_best": {
        "style_name": "2순위 스타일명 — 더 도전적이거나 다른 방향의 선택지",
        "why": "이 스타일이 매력적인 이유 (짧게, 위트 있게)"
      },
      "worst": {
        "style_name": "이 얼굴형·체형에 가장 어울리지 않는 스타일명",
        "why": "왜 피해야 하는지 과학적+위트 있는 설명 (위협적이지 않게, 공감 유발)"
      }
    },
    "fashion": {
      "style_name": "코디 이름 (1순위 BEST)",
      "items": ["상의: 구체적 색상+제품명", "하의: 구체적 색상+제품명", "아우터: 구체적(선택)", "신발: 구체적 색상+종류"],
      "wow_reason": "TPO + 퍼스널 컬러 조화 이유 + 위트",
      "second_best": {
        "style_name": "2순위 코디명 — 더 트렌디하거나 다른 TPO 확장 선택지",
        "why": "이 코디의 매력 포인트 (짧게)"
      },
      "worst": {
        "style_name": "이 퍼스널 컬러·체형에 가장 어울리지 않는 코디명",
        "why": "왜 피해야 하는지 (색상 충돌, 체형 역효과 등 — 위트 있게)"
      }
    },
    "items": {
      "point_items": ["아이템1: 구체적 색상+종류", "아이템2: 구체적 색상+종류", "아이템3: 구체적 색상+종류"],
      "wow_reason": "퍼스널 컬러 포인트 활용 근거 + LYRA 위트"
    },
    "imagen_prompt": "Full-body Korean fashion editorial photo, [male/female] model, head to toe visible. [If trendy: '2026 Seoul street style, Dazed Korea editorial quality'] [If safe: 'smart casual, daily polished']. Outfit: [describe each item specifically — color, material, cut, brand-style]. Hair: [style_name briefly]. Setting: [clean studio white background OR Seoul urban street]. The entire body must be visible head to toe — shoes fully shown on the ground, not cropped."
  }
}
`.trim();

const GEMINI_IMAGE_API = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent";

// ============================================================
// 공통 이미지 생성 헬퍼
// ============================================================
async function generateImageFromText(apiKey: string, prompt: string): Promise<string | null> {
  const res = await fetch(`${GEMINI_IMAGE_API}?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ["IMAGE"] },
    }),
  });
  const data = await res.json() as {
    candidates?: Array<{ content: { parts: Array<{ inlineData?: { mimeType: string; data: string } }> } }>;
    error?: { message: string };
  };
  if (!res.ok || data.error) {
    console.error("[generateImage] 오류:", data.error?.message);
    return null;
  }
  const part = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!part?.inlineData) return null;
  return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
}

// ============================================================
// 1. 스타일 분석 (Gemini 2.5 Flash)
// ============================================================
export const analyzeStyle = onRequest(
  { secrets: [geminiApiKey], region: "us-central1", cors: ALLOWED_ORIGINS, invoker: "public", serviceAccount: "lyra-491003@appspot.gserviceaccount.com" },
  async (req, res) => {
    if (req.method !== "POST") { res.status(405).send("Method Not Allowed"); return; }

    // ── 인증 + 사용량 확인 ──
    const authResult = await verifyAndCheckLimit(req.headers.authorization);
    if (!authResult) {
      res.status(401).json({ error_message: "로그인이 필요합니다. Google 계정으로 로그인해 주세요." });
      return;
    }
    if (authResult.todayCount >= authResult.effectiveLimit) {
      res.status(429).json({
        error_message: `오늘 무료 분석 횟수(${authResult.effectiveLimit}회)를 모두 사용했습니다. 내일 다시 시도해 주세요.`,
      });
      return;
    }

    const { imageBase64, mimeType, bodyImageBase64, bodyMimeType, scenario, userProfile, fashionStyles } = req.body as {
      imageBase64: string;
      mimeType: string;
      bodyImageBase64?: string;
      bodyMimeType?: string;
      scenario: { category: string; sub_category: string };
      userProfile?: {
        gender?: string;
        face_shape?: string;
        body_type?: string;
        personal_color?: string;
        ageGroup?: string;
        lifestyle?: string;
        hairLengthPref?: string;
        hairTexture?: string;
        hairDamage?: string;
        stylingEffort?: string;
        avoidHair?: string[];
        avoidFashion?: string[];
        styleTendency?: string;
      };
      fashionStyles?: string[];
    };

    if (!validateImageSize(imageBase64)) {
      res.status(413).json({ error_message: "이미지 크기가 너무 큽니다. (최대 10MB)" });
      return;
    }
    if (bodyImageBase64 && !validateImageSize(bodyImageBase64)) {
      res.status(413).json({ error_message: "전신 사진 크기가 너무 큽니다. (최대 10MB)" });
      return;
    }
    if (!validateMimeType(mimeType)) {
      res.status(400).json({ error_message: "지원하지 않는 이미지 형식입니다." });
      return;
    }
    if (bodyMimeType && !validateMimeType(bodyMimeType)) {
      res.status(400).json({ error_message: "지원하지 않는 전신 사진 형식입니다." });
      return;
    }

    const client = new GoogleGenerativeAI(geminiApiKey.value());
    const model = client.getGenerativeModel({
      model: "gemini-2.5-flash",
      systemInstruction: LYRA_SYSTEM_PROMPT,
      generationConfig: { temperature: 1.4 },
    });

    const genderLine = userProfile?.gender
      ? `\n\n⚠️ 중요: 사용자의 성별은 [${userProfile.gender}]입니다. 모든 레이어에서 이 성별에 맞는 용어와 아이템으로만 추천하세요.`
      : "";

    const profileInfo = userProfile
      ? (() => {
          const lines = [
            `- 성별: ${userProfile.gender ?? "미제공"}`,
            `- 나이대: ${userProfile.ageGroup ?? "미제공"}`,
            `- 스타일 성향: ${userProfile.styleTendency ?? "미제공"}`,
            `- 라이프스타일: ${userProfile.lifestyle ?? "미제공"}`,
            userProfile.personal_color
              ? `- 퍼스널 컬러: ${userProfile.personal_color} (이미 확정값 — 재분석 금지, 그대로 사용)`
              : `- 퍼스널 컬러: 미분석 (사진을 보고 직접 분석하여 반드시 봄 웜/여름 쿨/가을 웜/겨울 쿨 중 정확히 하나를 출력하세요. "미제공" 출력 절대 금지.)`,
            `- 선호 머리 길이: ${userProfile.hairLengthPref ?? "미제공"}`,
            `- 현재 모질: ${userProfile.hairTexture ?? "미제공"}`,
            `- 모발 상태: ${userProfile.hairDamage ?? "미제공"}`,
            `- 스타일링 관리: ${userProfile.stylingEffort ?? "미제공"}`,
          ];
          if (userProfile.avoidHair?.length)
            lines.push(`- 헤어 제약: ${userProfile.avoidHair.join(", ")}`);
          if (userProfile.avoidFashion?.length)
            lines.push(`- 패션 제약: ${userProfile.avoidFashion.join(", ")}`);
          return `\n[사용자 프로필]\n${lines.join("\n")}`;
        })()
      : "";

    // 프로필 기반 제약사항 — 반드시 준수
    const constraintLine = (() => {
      if (!userProfile) return "";
      const c: string[] = [];
      if (userProfile.hairLengthPref && userProfile.hairLengthPref !== "상관없음") {
        // 남성 "숏컷"은 구형 투블록 연상을 방지하기 위해 설명형으로 전달
        if (userProfile.gender === "남성" && userProfile.hairLengthPref === "숏컷") {
          c.push(`헤어 길이 선호: 짧은 스타일 (측면 짧게, 위쪽도 짧거나 적당한 길이). 구형 투블록 절대 금지. 에어리 텍스처드 크롭, 프렌치 크롭+페이드, 소프트 텍스처드 크롭+스킨 페이드, 버즈+텍스처드 크루 중에서 선택하세요.`);
        } else {
          c.push(`헤어 style_name은 반드시 "${userProfile.hairLengthPref}" 길이 범위 안에서 추천하세요.`);
        }
      }
      if (userProfile.ageGroup) {
        if (userProfile.ageGroup === "10대" || userProfile.ageGroup === "20대 초중반") {
          c.push(`⚠️ 나이대 [${userProfile.ageGroup}] 강제 적용: 반드시 [10대/20대 초중반] 특화 스타일 가이드를 따르세요. 헤어는 해당 전용 풀에서만 선택. 패션은 캠퍼스·스트릿·Y2K 에너지 필수. 40대 무드(새틴스커트+힐+격식핸드백, 볼드리트로웨이브) 절대 금지.`);
        } else if (userProfile.ageGroup === "20대 후반~30대") {
          c.push(`⚠️ 나이대 [20대 후반~30대] 강제 적용: 반드시 [20대 후반~30대] 특화 스타일 가이드를 따르세요. 헤어는 해당 전용 풀에서 선택 우선. 패션은 오피스-캐주얼 경계의 트렌디한 스타일 우선. 40대/50대 클래식 무드(풀 테일러드 수트, 슬릭 번 격식 과다, 실크 블라우스+격식 핸드백 조합) 지양.`);
        } else {
          c.push(`나이대 [${userProfile.ageGroup}]에 어울리는 스타일과 트렌드를 우선하세요.`);
        }
      }
      // ageGroup × lifestyle 복합 constraint
      if ((userProfile.ageGroup === "10대" || userProfile.ageGroup === "20대 초중반") && userProfile.lifestyle === "크리에이티브직")
        c.push(`[${userProfile.ageGroup} + 크리에이티브직]: 에디토리얼 스트릿 감성 최우선. 아트 크롭 재킷, Y2K 레이어드, 유니크 텍스처 믹스. 스니커즈·아트 백팩·크로스백. 가장 실험적인 조합 OK.`);
      if (userProfile.ageGroup === "20대 후반~30대" && userProfile.lifestyle === "사무직")
        c.push(`[20대 후반~30대 + 사무직]: 비즈니스 캐주얼 베이스 + 트렌드 포인트. 크롭 블레이저 OK, 와이드 팬츠 OK. 과한 스트리트 요소만 지양.`);
      if (userProfile.ageGroup === "20대 후반~30대" && userProfile.lifestyle === "크리에이티브직")
        c.push(`[20대 후반~30대 + 크리에이티브직]: 에디토리얼 감성 허용. 아트 크롭 재킷, 시어 레이어드, 유니크 텍스처 믹스. 스니커즈·크로스백. 트렌디하면서 성숙한 감성.`);
      if ((userProfile.ageGroup === "40대" || userProfile.ageGroup === "50대 이상") && userProfile.lifestyle === "크리에이티브직")
        c.push(`[${userProfile.ageGroup} + 크리에이티브직]: 성숙한 에디토리얼 감성. 고급 소재 + 유니크한 실루엣. 지나치게 젊은 스트릿 아이템 지양.`);
      if ((userProfile.ageGroup === "40대" || userProfile.ageGroup === "50대 이상") && userProfile.lifestyle === "전문직")
        c.push(`[${userProfile.ageGroup} + 전문직]: 최고 품질의 테일러드 룩. 울/캐시미어 소재, 클래식 워치, 가죽 브리프케이스. 권위감+세련미 최우선.`);
      if (userProfile.styleTendency === "트렌디")
        c.push(`스타일 성향 [트렌디]: 2026 최신 트렌드 스타일을 최우선으로 추천하세요. 나이대에 관계없이 가장 현대적이고 에디토리얼한 스타일을 선택하세요.`);
      if (userProfile.styleTendency === "무난")
        c.push(`스타일 성향 [무난]: 나이대와 라이프스타일에 딱 맞는 안정적이고 세련된 스타일을 추천하세요. 너무 파격적이거나 실험적인 스타일은 피하고, 누구나 좋아할 만한 완성도 있는 스타일로 추천하세요.`);
      if (userProfile.styleTendency === "밸런스")
        c.push(`스타일 성향 [밸런스]: 트렌디하면서도 나이대에 어울리는 균형 잡힌 스타일을 추천하세요.`);
      if (userProfile.lifestyle)
        c.push(`라이프스타일 [${userProfile.lifestyle}]: 위 "라이프스타일별 스타일 실행 원칙"에서 해당 항목을 찾아 패션 레이어에 구체적으로 반영하세요.`);
      if (userProfile.hairTexture === "직모")
        c.push(`모질 [직모]: 자연스러운 볼륨이 잘 표현되는 레이어드·쉐기 스타일 우선. 웨이브·컬 베이스 스타일은 펌 필요 — 모발 상태 고려해서 추천.`);
      else if (userProfile.hairTexture === "웨이브")
        c.push(`모질 [웨이브]: 자연 웨이브를 살리는 스타일 최우선 (텍스처드 레이어드, 쉐기, 울프컷). 스트레이트 강조 스타일은 매일 드라이어 필요 — 권장하지 않음.`);
      else if (userProfile.hairTexture === "컬리")
        c.push(`모질 [컬리]: 컬을 살리는 스타일 필수 (쉐기, 텍스처드 레이어드, 크롭). 스트레이트 롱·슬릭 스타일은 일상 유지 불가 — 절대 추천 금지.`);
      if (userProfile.hairDamage === "심하게 손상·염색")
        c.push(`모발 상태 [심한 손상·염색]: 추가 펌·탈색 절대 금지. 추천 스타일은 반드시 현재 모발로 연출 가능한 컷트 위주로 선택. 스트레이트 텍스처 활용 컷 또는 단발/미디엄 위주 추천.`);
      else if (userProfile.hairDamage === "약간 손상")
        c.push(`모발 상태 [약간 손상]: 탈색 동반 시술은 지양. 자연 모발색 기반 컷 위주 추천. 펌은 저온 또는 가볍게만 가능.`);
      if (userProfile.stylingEffort === "로우 메인터넌스")
        c.push(`스타일링 노력 [로우]: 에어드라이 또는 5분 이내 완성 가능한 스타일만 추천. 매일 드라이어·아이론·세팅 필요한 스타일 절대 금지. 텍스처 크림만으로 완성 가능한 컷 우선.`);
      else if (userProfile.stylingEffort === "하이 메인터넌스")
        c.push(`스타일링 노력 [하이]: 전문적인 세팅·드라이·아이론 가능. 볼드 리트로 웨이브, 슬릭 업스타일, 볼륨 블로우아웃 등 손이 많이 가는 스타일도 추천 가능.`);
      if (userProfile.avoidHair?.length) {
        const avoidMap: Record<string, string> = {
          "염색 불가": "헤어 컬러링·탈색·염색·헤어틴트 — style_name과 action_plan에서 색 변경 관련 내용 절대 금지",
          "펌 불가":   "펌·웨이브 시술·스트레이트 펌 — 시술 추천 절대 금지",
          "앞머리 싫음": "앞머리(뱅) 스타일 추천 절대 금지",
        };
        const avoidDesc = userProfile.avoidHair.map((a) => avoidMap[a] ?? a).join("\n  · ");
        c.push(`헤어 절대 금지 항목 (STRICT, style_name·action_plan 모두 위반 불가):\n  · ${avoidDesc}`);
      }
      if (userProfile.avoidFashion?.length)
        c.push(`다음 패션 아이템은 절대 추천 금지: ${userProfile.avoidFashion.join(", ")}`);
      return c.length > 0
        ? `\n\n⚠️ 프로필 기반 제약사항 (반드시 준수):\n${c.map((s) => `- ${s}`).join("\n")}`
        : "";
    })();

    const stylesLine = fashionStyles?.length
      ? `\n\n👗 사용자 선호 패션 스타일: [${fashionStyles.join(", ")}]\n이 스타일 감성을 패션 레이어에 최대한 반영하되, TPO 규칙과 퍼스널 컬러 원칙 안에서 조화시키세요.`
      : "";

    const { label: seasonLabel, fabrics: seasonFabrics } = getSeasonKST();
    const seasonLine =
      `\n\n🌿 현재 계절: ${seasonLabel}` +
      `\n- 이 계절에 맞는 소재(${seasonFabrics})를 fashion.items에 반드시 반영하세요.` +
      `\n- lyra_intro에도 계절감이 자연스럽게 녹아들게 작성하세요.`;

    const bodyPhotoLine = bodyImageBase64
      ? `\n\n📷 두 번째 사진(전신)이 제공되었습니다. 전신 사진으로 체형을 상세히 분석하여 analysis.body_type에 구체적으로 기록하고(예: "슬림형", "통통형", "근육형", "상체발달형", "하체발달형", "평균형"), 패션 레이어에 체형 보완 스타일링을 반드시 반영하세요.`
      : `\n\n📷 얼굴/상반신 사진만 제공되었습니다. analysis.body_type은 반드시 null로 설정하고, 퍼스널 컬러와 TPO 중심으로 추천하세요.`;

    const userText =
      `[현재 상황(TPO)]\n- 카테고리: ${scenario.category}\n- 세부 상황: ${scenario.sub_category}` +
      profileInfo + genderLine + constraintLine + stylesLine + seasonLine + bodyPhotoLine +
      `\n\n위 사진을 3-레이어(헤어/패션/아이템)로 분석하고 지정된 JSON 형식으로만 응답하세요.`;

    const contentParts: Parameters<typeof model.generateContent>[0] = [
      { inlineData: { mimeType, data: imageBase64 } },
    ];
    if (bodyImageBase64 && bodyMimeType) {
      contentParts.push({ inlineData: { mimeType: bodyMimeType, data: bodyImageBase64 } });
    }
    contentParts.push({ text: userText });

    const result = await model.generateContent(contentParts);

    const rawText = result.response.text();
    const codeBlockMatch = rawText.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    const jsonText = codeBlockMatch ? codeBlockMatch[1] : rawText.trim();

    const parsed = JSON.parse(jsonText);
    if (parsed.status === "error") {
      res.status(400).json(parsed);
      return;
    }

    // 분석 성공 → 사용량 +1
    await incrementUsage(authResult.uid);
    res.json({ ...parsed, remainingToday: authResult.effectiveLimit - authResult.todayCount - 1 });
  }
);

// ============================================================
// 2. 헤어 스타일 이미지 합성 (Gemini 자연 변환 → 실패 시 참고 이미지)
// ============================================================
export const generateHairImage = onRequest(
  { secrets: [geminiApiKey], region: "us-central1", cors: ALLOWED_ORIGINS, invoker: "public", serviceAccount: "lyra-491003@appspot.gserviceaccount.com", timeoutSeconds: 120, memory: "512MiB" },
  async (req, res) => {
    if (req.method !== "POST") { res.status(405).send("Method Not Allowed"); return; }

    const uid = await verifyAuthWithUsageCheck(req.headers.authorization);
    if (!uid) { res.status(401).json({ error_message: "로그인이 필요하거나 오늘의 분석 기록이 없습니다." }); return; }

    const { hairStyleName, actionPlan, gender, personalColor, faceImageBase64, faceMimeType, ageGroup, tpo, avoidHair, hairTexture, fashionStyles, bangsPref, styleTendency, groomingTips } = req.body as {
      hairStyleName: string;
      actionPlan: string;
      gender: string;
      personalColor: string;
      faceImageBase64?: string;
      faceMimeType?: string;
      ageGroup?: string;
      tpo?: { category: string; sub_category: string };
      avoidHair?: string[];
      hairTexture?: string;
      fashionStyles?: string[];
      bangsPref?: "있음" | "없음";
      styleTendency?: string;
      groomingTips?: { primary: string; secondary: string };
    };

    // 얼굴 사진이 있으면 → Gemini 자연 헤어 변환
    if (faceImageBase64 && faceMimeType) {
      if (!validateImageSize(faceImageBase64)) {
        res.status(413).json({ error_message: "이미지 크기가 너무 큽니다. (최대 10MB)" });
        return;
      }

      const noDye   = avoidHair?.includes("염색 불가");
      const noPerm  = avoidHair?.includes("펌 불가");
      // bangsPref가 명시된 경우 우선 적용, 없으면 avoidHair 기반 처리
      const noBangs = bangsPref === "없음" || avoidHair?.includes("앞머리 싫음");
      const wantBangs = bangsPref === "있음";

      const styleVibeMap: Record<string, string> = {
        "스트릿": "street-fashion editorial",
        "아메카지": "American casual vintage",
        "워크웨어": "utilitarian workwear",
        "미니멀": "clean minimal",
        "클린핏": "clean tailored",
        "캐주얼": "relaxed casual",
        "비즈니스 캐주얼": "smart business casual",
        "스포티": "athletic sporty",
      };
      const vibeDesc = fashionStyles?.length
        ? fashionStyles.map((s) => styleVibeMap[s] ?? s).join(" / ")
        : null;

      const ageContext     = ageGroup ? `Age group: ${ageGroup}. ` : "";
      const tendencyContext = styleTendency === "트렌디" ? `Style tendency: TRENDY — the result MUST look like a 2025-2026 Korean salon editorial photo. Avoid any style reminiscent of 2010s K-pop idol over-fade-two-block or gel-slicked styles. Target: effortless texture, modern crop, or layered cut as seen in current Vogue Korea / Dazed Korea. ` :
                              styleTendency === "무난"   ? `Style tendency: CLASSIC-SAFE — choose a polished, refined style that suits this age group without being experimental. ` :
                              styleTendency === "밸런스" ? `Style tendency: BALANCED — blend trend and wearability for this age group. ` : "";
      const tpoContext     = tpo ? `Occasion: ${tpo.category} — ${tpo.sub_category}. ` : "";
      const textureHint    = hairTexture && hairTexture !== "직모"
        ? `Natural hair texture: ${hairTexture} — work with it. `
        : hairTexture === "직모" ? `Natural hair texture: straight. ` : "";
      const vibeContext    = vibeDesc ? `Style aesthetic: [${vibeDesc}]. ` : "";
      const constraintParts: string[] = [];
      if (noDye)    constraintParts.push("Do NOT change hair color — keep exact natural color.");
      if (noPerm)   constraintParts.push("Do NOT add waves or curls — keep straight.");
      if (noBangs)  constraintParts.push("REQUIRED: Remove all bangs — forehead must be fully clear. If the current hair has bangs, eliminate them completely.");
      if (wantBangs) constraintParts.push("REQUIRED: The new style MUST include bangs (앞머리). If the current hair has no bangs, add them. Bangs are mandatory for this result.");
      const constraintLine = constraintParts.length > 0 ? constraintParts.join(" ") + " " : "";

      // ── instruction 설계 원칙 ──────────────────────────────────────────────
      // "Before & After", "STEP 1 OBSERVE", "STEP 2 TRANSFORM" 등의 언어는
      // Gemini가 좌우 분할(split) 비교 이미지를 생성하는 치명적 오류를 유발함.
      // 이 instruction은 "단일 사진 편집" 패턴만 사용하고, 분할 이미지 생성을
      // 명시적으로 금지한다.
      // ─────────────────────────────────────────────────────────────────────
      const editInstruction =
        `You are editing a single photograph. Output ONE edited photo — not a collage, not a split view, not a before/after comparison.\n\n` +
        `EDIT TASK: In this photo, replace the hairstyle with the following new style.\n\n` +
        `NEW HAIRSTYLE:\n` +
        `  Name: "${hairStyleName}"\n` +
        `  How to achieve it: ${actionPlan}\n` +
        (ageContext      ? `  Age group: ${ageGroup}\n`                             : "") +
        (tendencyContext ? `  ${tendencyContext}\n`                                : "") +
        (tpoContext     ? `  Occasion: ${tpo?.category} — ${tpo?.sub_category}\n`  : "") +
        (textureHint   ? `  Natural hair texture: ${hairTexture}\n`               : "") +
        (vibeContext   ? `  Fashion aesthetic: ${vibeDesc}\n`                     : "") +
        (constraintLine ? `  Constraints: ${constraintLine}\n`                    : "") +
        `  Personal color: ${personalColor}\n` +
        `  Style reference: 2026 Korean salon, photorealistic\n\n` +
        `WHAT TO CHANGE:\n` +
        `• Replace the current hair with the new style above — cut, length, shape, volume, texture, and finish\n` +
        `• If the current hair is long and the target is shorter, actually cut it short\n` +
        `• If the current hair is straight and the target adds waves, add visible waves\n` +
        `• If the current hair has bangs and the target does not, remove the bangs\n` +
        `• If the current hair has no bangs and the target does, add bangs\n` +
        `• The new style must be clearly different from the current hair\n\n` +
        `WHAT NOT TO CHANGE:\n` +
        (noDye ? "" : `• HAIR COLOR: keep the exact same hair color as the original. No bleaching, no dyeing, no lightening, no darkening — color must match the original pixel-accurately.\n`) +
        `• Background — every background pixel must remain exactly as in the original\n` +
        `• Camera angle and composition — do not alter\n` +
        `• Lighting — unchanged\n` +
        `• Face: eyes (including eyelid shape), nose, mouth, jaw, skin tone — pixel-accurate\n` +
        `• Skin texture — no retouching or beauty filter\n` +
        `• Clothing and accessories — unchanged\n\n` +
        (gender === "여성" && groomingTips
          ? `\nMAKEUP TO APPLY (women only):\n` +
            `• Lip: ${groomingTips.primary} — apply this lip color naturally on the lips.\n` +
            `• Eye: ${groomingTips.secondary} — apply this eye shadow naturally on the eyelids.\n` +
            `Keep makeup tasteful and editorial — subtle enhancement, not heavy or overdone.\n`
          : "") +
        `OUTPUT: A single photorealistic image. The same photo as input, with the hairstyle changed` +
        (gender === "여성" && groomingTips ? ` and makeup applied.` : `.`);

      const editRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${geminiApiKey.value()}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [
              { inlineData: { mimeType: faceMimeType, data: faceImageBase64 } },
              { text: editInstruction },
            ]}],
            generationConfig: { responseModalities: ["IMAGE", "TEXT"], temperature: 0.9 },
          }),
        }
      );
      const editData = await editRes.json() as {
        candidates?: Array<{ content: { parts: Array<{ inlineData?: { mimeType: string; data: string } }> } }>;
        error?: { message: string };
      };
      const editPart = editData.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      if (editRes.ok && !editData.error && editPart?.inlineData) {
        // ── split-image 감지 ─────────────────────────────────────────────
        // Gemini가 좌우 분할 비교 이미지를 생성했을 경우, 출력 이미지 너비가
        // 입력 이미지 너비의 약 2배가 됨. 이를 감지해 폴백으로 전환.
        const inputWidth  = getImageWidth(faceImageBase64);
        const outputWidth = getImageWidth(editPart.inlineData.data);
        if (inputWidth && outputWidth && outputWidth > inputWidth * 1.85) {
          console.warn(`[generateHairImage] split image 감지 (입력 ${inputWidth}px, 출력 ${outputWidth}px) — 텍스트→이미지 폴백`);
          // fall through to text→image fallback
        } else {
          console.log("[generateHairImage] Gemini 헤어 변환 성공");
          res.json({ imageDataUrl: `data:${editPart.inlineData.mimeType};base64,${editPart.inlineData.data}`, synthesized: true });
          return;
        }
      }
      console.warn("[generateHairImage] Gemini 편집 실패 또는 split image, 참고 이미지로 폴백:", editData.error?.message);
    }

    // 얼굴 사진 없거나 합성 실패 시 → 텍스트→이미지 참고 이미지 생성
    const modelGender = gender === "여성" ? "Korean woman" : "Korean man";
    const ageDesc = ageGroup ? `, ${ageGroup}` : "";
    const tpoDesc = tpo ? ` Occasion: ${tpo.category} (${tpo.sub_category}).` : "";
    const vibeDescFallback = fashionStyles?.length
      ? ` Style aesthetic: ${fashionStyles.join(", ")}.`
      : "";
    const textureDescFallback = hairTexture && hairTexture !== "직모"
      ? ` Natural hair texture: ${hairTexture} — show this texture with definition and movement.`
      : "";
    const prompt =
      `2026 Korean hair salon editorial lookbook photo. ` +
      `Subject: ${modelGender} model${ageDesc} with the "${hairStyleName}" hairstyle — fully styled, sharp definition, visible texture and movement. ` +
      `TREND REQUIREMENT: This must look like a 2025–2026 trendy Korean hairstyle — as seen in current K-drama, K-pop idol styling, and editorial shoots for DAZED Korea or Vogue Korea. ` +
      `NOT a 2010s style. NOT heavy pomade slick-back. NOT stiff C-perm curl. NOT overly sculpted or dated volume. ` +
      `AIM FOR: modern, effortless, lived-in texture — fresh and wearable. ` +
      `Styling details: ${actionPlan}.${tpoDesc}${vibeDescFallback}${textureDescFallback} ` +
      `Hair is the HERO of this image — showcase every detail of the cut, texture, and finish at its absolute best. ` +
      `Personal color tone: ${personalColor}. ` +
      `Framing: close-up portrait, face and full hair clearly visible, front-facing or slight 3/4 angle to show cut depth. ` +
      `Background: clean white or soft gradient studio. Professional editorial lighting that highlights hair texture. ` +
      `Quality: high-end salon portfolio, magazine-worthy, photorealistic.`;

    const imageDataUrl = await generateImageFromText(geminiApiKey.value(), prompt);
    console.log("[generateHairImage] 참고 이미지 생성:", imageDataUrl ? "성공" : "실패");
    res.json({ imageDataUrl, synthesized: false });
  }
);

// ============================================================
// 3. 코디 이미지 생성
// ============================================================
export const generateOutfitImage = onRequest(
  { secrets: [geminiApiKey], region: "us-central1", cors: ALLOWED_ORIGINS, invoker: "public", serviceAccount: "lyra-491003@appspot.gserviceaccount.com" },
  async (req, res) => {
    if (req.method !== "POST") { res.status(405).send("Method Not Allowed"); return; }

    const uid = await verifyAuthWithUsageCheck(req.headers.authorization);
    if (!uid) { res.status(401).json({ error_message: "로그인이 필요하거나 오늘의 분석 기록이 없습니다." }); return; }

    const { prompt, bodyImageBase64, bodyMimeType, hairStyleName, hairActionPlan, accessories, bangsPref, groomingTips } = req.body as {
      prompt: string;
      bodyImageBase64?: string;
      bodyMimeType?: string;
      hairStyleName?: string;
      hairActionPlan?: string;
      accessories?: string[];
      bangsPref?: string;
      groomingTips?: { primary: string; secondary: string };
    };

    if (bodyImageBase64 && !validateImageSize(bodyImageBase64)) {
      res.status(413).json({ error_message: "이미지 크기가 너무 큽니다. (최대 10MB)" });
      return;
    }

    // 전신 사진이 있으면 → 사용자 사진에 패션 합성
    if (bodyImageBase64 && bodyMimeType) {
      // 헤어스타일 지시 구성
      const bangsPrefInstruction = bangsPref === "없음"
        ? ` Forehead must be fully clear — no bangs.`
        : bangsPref === "있음"
        ? ` Bangs (앞머리) are required — add them if not present.`
        : "";
      const hairInstruction = hairStyleName
        ? `- Hairstyle: change ONLY the cut, length, texture, and waves to "${hairStyleName}"${hairActionPlan ? ` (${hairActionPlan})` : ""}.${bangsPrefInstruction} Apply this new hairstyle naturally on the person.\n` +
          `  ⚠️ CRITICAL — HAIR COLOR: Do NOT change the hair color in ANY way. No bleaching, no dyeing, no lightening, no darkening. The hair color in the output must be PIXEL-IDENTICAL to the original photo.`
        : `- Hair style and hair color must remain exactly the same as the original.${bangsPrefInstruction}`;

      // 액세서리/아이템 지시 구성
      const accessoriesInstruction = accessories && accessories.length > 0
        ? `- Accessories to add: ${accessories.join(", ")}. Style these accessories naturally with the outfit.`
        : "";

      const makeupInstruction = groomingTips
        ? `- Makeup: apply the following makeup naturally on the face:\n` +
          `  • Lip: ${groomingTips.primary}\n` +
          `  • Eye shadow: ${groomingTips.secondary}\n` +
          `  Keep makeup tasteful and editorial — subtle enhancement, not heavy.\n`
        : "";

      const editInstruction =
        `You are editing a single photograph. Output ONE edited photo — not a collage, not a split view, not a before/after comparison. Output only the finished result.\n\n` +
        `EDIT TASK: Apply a complete style transformation to this photo.\n\n` +
        `WHAT TO CHANGE:\n` +
        `- Outfit: replace all clothing with this look — ${prompt}\n` +
        `${hairInstruction}\n` +
        (accessoriesInstruction ? `${accessoriesInstruction}\n` : "") +
        (makeupInstruction ? `${makeupInstruction}` : "") +
        `- Keep the full body visible from head to toe, including shoes and floor.\n\n` +
        `WHAT NOT TO CHANGE (pixel-accurate protection):\n` +
        `- HAIR COLOR: absolutely must not change. No bleaching, no dyeing, no lightening of any kind.\n` +
        `- Face structure: eye shape, nose, jaw — must be identical to the original.\n` +
        `- No face slimming, no skin retouching beyond the makeup applied above.\n` +
        `- Body proportions, pose, and stance must remain identical.\n` +
        `- Background, lighting direction, and shadow must remain identical.\n` +
        `- Image composition and framing must match the original exactly.\n\n` +
        `Output: photorealistic, same aspect ratio as input, natural look.`;

      const editRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${geminiApiKey.value()}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [
            { inlineData: { mimeType: bodyMimeType, data: bodyImageBase64 } },
            { text: editInstruction },
          ]}],
          generationConfig: { responseModalities: ["IMAGE"] },
        }),
      });

      const editData = await editRes.json() as {
        candidates?: Array<{ content: { parts: Array<{ inlineData?: { mimeType: string; data: string } }> } }>;
        error?: { message: string };
      };

      const editPart = editData.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      if (editRes.ok && !editData.error && editPart?.inlineData) {
        res.json({ imageDataUrl: `data:${editPart.inlineData.mimeType};base64,${editPart.inlineData.data}`, synthesized: true });
        return;
      }
      console.warn("[generateOutfitImage] 전신 합성 실패, 랜덤 모델로 폴백:", editData.error?.message);
    }

    // 전신 사진 없거나 합성 실패 시 → 랜덤 모델 이미지 생성
    const accessoriesText = accessories && accessories.length > 0
      ? ` Accessories: ${accessories.join(", ")}.`
      : "";
    const makeupText = groomingTips
      ? ` Makeup: ${groomingTips.primary}; eye shadow: ${groomingTips.secondary}.`
      : "";
    const imageDataUrl = await generateImageFromText(
      geminiApiKey.value(),
      `Fashion lookbook photograph, full-body shot. ${prompt}${accessoriesText}${makeupText} ` +
      `Camera framing: wide enough to show the model from the top of the head all the way down to the floor, including shoes completely. ` +
      `The shoes must be the lowest element in the frame with floor/ground visible beneath them. ` +
      `Do NOT cut off at knees, thighs, waist, or ankles. Portrait orientation.`
    );
    res.json({ imageDataUrl, synthesized: false });
  }
);

// ============================================================
// 4. 아이템 이미지 생성
// ============================================================
export const generateItemImageFn = onRequest(
  { secrets: [geminiApiKey], region: "us-central1", cors: ALLOWED_ORIGINS, invoker: "public", serviceAccount: "lyra-491003@appspot.gserviceaccount.com" },
  async (req, res) => {
    if (req.method !== "POST") { res.status(405).send("Method Not Allowed"); return; }

    const uid = await verifyAuthWithUsageCheck(req.headers.authorization);
    if (!uid) { res.status(401).json({ error_message: "로그인이 필요하거나 오늘의 분석 기록이 없습니다." }); return; }

    const { itemDescription } = req.body as { itemDescription: string };
    const prompt =
      `Professional product photography of a fashion accessory: ${itemDescription}. ` +
      `Clean white background, soft studio lighting, no model, isolated item, ` +
      `Korean fashion brand style, high resolution, sharp focus.`;

    const imageDataUrl = await generateImageFromText(geminiApiKey.value(), prompt);
    res.json({ imageDataUrl });
  }
);

// ============================================================
// 5. 어드민 — 최초 어드민 등록 / 기존 어드민이 타인 등록
// ============================================================
export const setAdminClaim = onRequest(
  { region: "us-central1", cors: ALLOWED_ORIGINS, invoker: "public", serviceAccount: "lyra-491003@appspot.gserviceaccount.com" },
  async (req, res) => {
    if (req.method !== "POST") { res.status(405).send("Method Not Allowed"); return; }

    const uid = await verifyAuth(req.headers.authorization);
    if (!uid) { res.status(401).json({ error: "로그인이 필요합니다." }); return; }

    const { targetUid } = req.body as { targetUid?: string };
    const finalTargetUid = targetUid ?? uid;

    // 기존 어드민 존재 여부를 Firebase Auth Custom Claims 기반으로 확인 (Firestore 불필요)
    let hasExistingAdmin = false;
    let pageToken: string | undefined;
    do {
      const listResult = await admin.auth().listUsers(100, pageToken);
      for (const u of listResult.users) {
        if (u.customClaims?.admin === true) { hasExistingAdmin = true; break; }
      }
      pageToken = listResult.pageToken;
    } while (!hasExistingAdmin && pageToken);

    if (hasExistingAdmin) {
      // 이미 어드민 존재 → 기존 어드민만 호출 가능
      const adminUid = await verifyAdmin(req.headers.authorization);
      if (!adminUid) { res.status(403).json({ error: "어드민 권한이 없습니다." }); return; }
    }

    await admin.auth().setCustomUserClaims(finalTargetUid, { admin: true });
    res.json({ success: true, targetUid: finalTargetUid });
  }
);

// ============================================================
// 6. 어드민 — 유저 목록 조회 (오늘 사용량 + customLimit 포함)
// ============================================================
export const adminGetUsers = onRequest(
  { region: "us-central1", cors: ALLOWED_ORIGINS, invoker: "public", serviceAccount: "lyra-491003@appspot.gserviceaccount.com" },
  async (req, res) => {
    if (req.method !== "POST") { res.status(405).send("Method Not Allowed"); return; }

    const adminUid = await verifyAdmin(req.headers.authorization);
    if (!adminUid) { res.status(403).json({ error: "어드민 권한이 없습니다." }); return; }

    const listResult = await admin.auth().listUsers(200);
    const today = getTodayKST();

    const users = await Promise.all(
      listResult.users.map(async (u) => {
        const [usageSnap, settingsSnap] = await Promise.all([
          db.doc(`users/${u.uid}/usage/${today}`).get(),
          db.doc(`users/${u.uid}/settings/data`).get(),
        ]);
        return {
          uid: u.uid,
          email: u.email ?? "",
          displayName: u.displayName ?? "",
          photoURL: u.photoURL ?? "",
          disabled: u.disabled,
          isAdmin: u.customClaims?.admin === true,
          todayCount: usageSnap.exists ? (usageSnap.data()?.count ?? 0) : 0,
          customLimit: settingsSnap.exists ? (settingsSnap.data()?.customLimit ?? null) : null,
          createdAt: u.metadata.creationTime,
        };
      })
    );

    // 가입일 최신순 정렬
    users.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json({ users, defaultLimit: DAILY_LIMIT });
  }
);

// ============================================================
// 7. 어드민 — 유저 차단 / 해제
// ============================================================
export const adminSetUserDisabled = onRequest(
  { region: "us-central1", cors: ALLOWED_ORIGINS, invoker: "public", serviceAccount: "lyra-491003@appspot.gserviceaccount.com" },
  async (req, res) => {
    if (req.method !== "POST") { res.status(405).send("Method Not Allowed"); return; }

    const adminUid = await verifyAdmin(req.headers.authorization);
    if (!adminUid) { res.status(403).json({ error: "어드민 권한이 없습니다." }); return; }

    const { targetUid, disabled } = req.body as { targetUid: string; disabled: boolean };
    if (!targetUid) { res.status(400).json({ error: "targetUid 필요" }); return; }

    await admin.auth().updateUser(targetUid, { disabled });
    res.json({ success: true, targetUid, disabled });
  }
);

// ============================================================
// 8. 어드민 — 유저 일일 한도 조정 (null = 기본값 복원)
// ============================================================
export const adminSetUserLimit = onRequest(
  { region: "us-central1", cors: ALLOWED_ORIGINS, invoker: "public", serviceAccount: "lyra-491003@appspot.gserviceaccount.com" },
  async (req, res) => {
    if (req.method !== "POST") { res.status(405).send("Method Not Allowed"); return; }

    const adminUid = await verifyAdmin(req.headers.authorization);
    if (!adminUid) { res.status(403).json({ error: "어드민 권한이 없습니다." }); return; }

    const { targetUid, customLimit } = req.body as { targetUid: string; customLimit: number | null };
    if (!targetUid) { res.status(400).json({ error: "targetUid 필요" }); return; }

    const settingsRef = db.doc(`users/${targetUid}/settings/data`);
    if (customLimit === null) {
      await settingsRef.set({ customLimit: admin.firestore.FieldValue.delete() }, { merge: true });
    } else {
      await settingsRef.set({ customLimit }, { merge: true });
    }
    res.json({ success: true, targetUid, customLimit });
  }
);
