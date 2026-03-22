// ============================================================
// LYRA — Imagen Image Generation
// Google AI REST API (imagen-4.0-fast-generate-001)
// @google-cloud/vertexai SDK는 브라우저 환경에서 동작 불가하므로
// REST API를 직접 fetch합니다. VITE_GEMINI_API_KEY 재사용.
// ============================================================

const IMAGEN_MODEL = "imagen-4.0-fast-generate-001";
const IMAGEN_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${IMAGEN_MODEL}:predict`;

interface ImagenResponse {
  predictions?: Array<{
    bytesBase64Encoded: string;
    mimeType: string;
  }>;
  error?: {
    code: number;
    message: string;
  };
}

/**
 * 패션 코디 이미지를 생성합니다.
 * @param prompt  Gemini가 생성한 영어 이미지 묘사 프롬프트
 * @returns       "data:image/png;base64,..." 형식의 Data URL, 실패 시 null
 */
export async function generateOutfitImage(prompt: string): Promise<string | null> {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY as string | undefined;
  if (!apiKey) {
    console.warn("[Imagen] VITE_GEMINI_API_KEY가 설정되지 않았습니다.");
    return null;
  }

  try {
    const response = await fetch(`${IMAGEN_ENDPOINT}?key=${apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        instances: [{ prompt }],
        parameters: {
          sampleCount: 1,
          aspectRatio: "3:4",       // 세로형 패션 사진
          safetyFilterLevel: "block_few",
          personGeneration: "allow_adult",
        },
      }),
    });

    const data: ImagenResponse = await response.json();

    if (!response.ok || data.error) {
      console.warn("[Imagen] API 오류:", data.error?.message ?? response.statusText);
      return null;
    }

    const prediction = data.predictions?.[0];
    if (!prediction?.bytesBase64Encoded) {
      console.warn("[Imagen] 이미지 데이터 없음");
      return null;
    }

    const mimeType = prediction.mimeType ?? "image/png";
    return `data:${mimeType};base64,${prediction.bytesBase64Encoded}`;
  } catch (err) {
    console.warn("[Imagen] 네트워크 오류:", err);
    return null;
  }
}
