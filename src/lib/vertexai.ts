// ============================================================
// LYRA — Vertex AI / Gemini 3 Flash Image 이미지 생성
// 모델: gemini-3.1-flash-image-preview (코드명: Nano Banana 2)
//
// @google-cloud/vertexai SDK는 브라우저에서 OAuth2 인증이 필요해
// 동작 불가하므로, Gemini API REST 엔드포인트를 직접 호출합니다.
// VITE_GCP_PROJECT_ID / VITE_GCP_LOCATION은 환경 식별 및
// 향후 서버사이드 Vertex AI 전환 시 재사용을 위해 보관합니다.
// ============================================================

// Nano Banana 2 = gemini-3.1-flash-image-preview
const NANO_BANANA_2_MODEL = "gemini-3.1-flash-image-preview";
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

interface GeminiImagePart {
  inlineData?: {
    mimeType: string;
    data: string;
  };
  text?: string;
}

interface GeminiImageResponse {
  candidates?: Array<{
    content: {
      parts: GeminiImagePart[];
    };
  }>;
  error?: {
    code: number;
    message: string;
    status: string;
  };
}

function getConfig() {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY as string | undefined;
  const projectId = import.meta.env.VITE_GCP_PROJECT_ID as string | undefined;
  const location = import.meta.env.VITE_GCP_LOCATION as string | undefined;

  if (!apiKey) throw new Error("VITE_GEMINI_API_KEY가 설정되지 않았습니다.");

  return { apiKey, projectId: projectId ?? "lyra-491003", location: location ?? "us-central1" };
}

// ============================================================
// 공통 내부 헬퍼 — 단일 텍스트 프롬프트로 이미지 생성
// ============================================================
async function callImageGen(
  apiKey: string,
  parts: GeminiImagePart[],
): Promise<string | null> {
  const endpoint = `${GEMINI_API_BASE}/${NANO_BANANA_2_MODEL}:generateContent?key=${apiKey}`;
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: { responseModalities: ["IMAGE"] },
      }),
    });
    const data: GeminiImageResponse = await response.json();
    if (!response.ok || data.error) {
      console.warn("[NanoBanana2] API 오류:", data.error?.message ?? response.statusText);
      return null;
    }
    const imagePart = (data.candidates?.[0]?.content?.parts ?? []).find((p) => p.inlineData?.data);
    if (!imagePart?.inlineData) return null;
    const { mimeType, data: base64 } = imagePart.inlineData;
    return `data:${mimeType};base64,${base64}`;
  } catch (err) {
    console.warn("[NanoBanana2] 네트워크 오류:", err);
    return null;
  }
}

/**
 * 사용자 얼굴 사진 + 헤어스타일 정보 → 헤어 합성 이미지 생성.
 * 얼굴은 최대한 유지하고 헤어스타일만 교체합니다.
 */
export async function generateHairStyleImage(
  hairStyleName: string,
  actionPlan: string,
  gender: string,
  personalColor: string,
): Promise<string | null> {
  let config: ReturnType<typeof getConfig>;
  try { config = getConfig(); } catch { return null; }

  const genderStr = gender === "여성" ? "female" : "male";
  console.log("[NanoBanana2] 헤어 스타일 이미지 요청:", hairStyleName);
  return callImageGen(config.apiKey, [
    {
      text:
        `Korean hair salon portfolio photograph. A ${genderStr} Korean model with a "${hairStyleName}" hairstyle. ` +
        `${actionPlan}. ${personalColor} personal color tone. ` +
        `Clean white studio background, professional beauty photography lighting, ` +
        `sharp focus on hair texture and style details, high quality fashion magazine style.`,
    },
  ]);
}

/**
 * 패션 아이템 한 개의 제품 사진을 생성합니다.
 * 클린 배경의 상품 화보 스타일.
 */
export async function generateItemImage(itemDescription: string): Promise<string | null> {
  let config: ReturnType<typeof getConfig>;
  try { config = getConfig(); } catch { return null; }

  console.log("[NanoBanana2] 아이템 이미지 요청:", itemDescription);
  return callImageGen(config.apiKey, [
    {
      text:
        `Professional product photography of a fashion accessory: ${itemDescription}. ` +
        `Clean white background, soft studio lighting, no model, isolated item, ` +
        `Korean fashion brand style, high resolution, sharp focus.`,
    },
  ]);
}

/**
 * Gemini 3 Flash Image (Nano Banana 2) 모델로 패션 코디 이미지를 생성합니다.
 *
 * @param prompt  Gemini가 생성한 영어 이미지 묘사 프롬프트
 * @returns       "data:image/png;base64,..." Data URL, 실패 시 null
 */
export async function generateOutfitImageVertexAI(prompt: string): Promise<string | null> {
  let config: ReturnType<typeof getConfig>;
  try { config = getConfig(); } catch (err) {
    console.warn("[NanoBanana2] 설정 오류:", err);
    return null;
  }
  console.log(`[NanoBanana2] 코디 이미지 생성 요청 (project: ${config.projectId})`);
  return callImageGen(config.apiKey, [
    { text: `Generate a high-quality fashion editorial photograph. ${prompt}` },
  ]);
}
