// 테스트·시연에서 외부 Gemini API를 대신하는 가짜 서버.
// 전역 fetch 중 generativelanguage.googleapis.com 요청만 가로채며, 실제 네트워크로는 나가지 않는다.
const HOST = "https://generativelanguage.googleapis.com/";

export const SAMPLE = {
  status: "success",
  error_message: null,
  analysis: {
    face_shape: "달걀형",
    personal_color: "여름 쿨",
    personal_color_desc: "[시연용 고정 응답] 차분하고 시원한 색이 잘 어울립니다.",
    body_type: null,
    grooming_beauty_tips: { primary: "눈썹: 결 따라 정리", secondary: "피부 케어: SPF50" },
  },
  recommendations: {
    lyra_intro: "[시연용 고정 응답] 오늘 일정에 맞춘 3-레이어 스타일을 준비했습니다.",
    hair: {
      style_name: "모던 미디엄 센터파트",
      action_plan: "가운데 가르마 + 자연 볼륨 드라이",
      wow_reason: "이마 중앙을 열어 얼굴선이 또렷해 보입니다.",
      second_best: { style_name: "에어리 텍스처드 크롭", why: "가볍고 관리가 쉽습니다." },
      worst: { style_name: "무거운 올백", why: "인상이 딱딱해 보일 수 있습니다." },
    },
    fashion: {
      style_name: "네이비 스마트 캐주얼",
      items: ["상의: 라이트 블루 셔츠", "하의: 그레이 슬랙스", "아우터: 네이비 블레이저", "신발: 블랙 더비슈즈"],
      wow_reason: "쿨톤 계열로 통일해 깔끔합니다.",
      second_best: { style_name: "그레이 니트 레이어드", why: "편안한 분위기로 확장됩니다." },
      worst: { style_name: "머스터드 톤온톤", why: "따뜻한 노란색이 안색과 부딪힙니다." },
    },
    items: {
      point_items: ["실버 프레임 안경", "네이비 스트랩 워치", "블랙 레더 토트백"],
      wow_reason: "실버와 네이비로 색을 연결했습니다.",
    },
    imagen_prompt: "Full-body fashion photo. Outfit: navy blazer. Hair: center part. Setting: studio.",
  },
};

function placeholder(label) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="#E9E3D8"/>` +
    `<rect x="24" y="24" width="552" height="752" fill="none" stroke="#C9A96E" stroke-width="3"/>` +
    `<text x="300" y="380" font-size="40" text-anchor="middle" fill="#1C1C1E" font-family="sans-serif">${label}</text>` +
    `<text x="300" y="440" font-size="26" text-anchor="middle" fill="#6B6560" font-family="sans-serif">시연용 대체 이미지 (AI 생성 아님)</text></svg>`;
  return { mimeType: "image/svg+xml", data: Buffer.from(svg).toString("base64") };
}

export const gemini = {
  textCalls: 0,
  imageCalls: 0,
  delayMs: 150,
  /** "ok" | "http500" | "notJson" | "rejected" */
  mode: "ok",
  reset() {
    Object.assign(this, { textCalls: 0, imageCalls: 0, delayMs: 150, mode: "ok" });
  },
};

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const text = (t) => json({ candidates: [{ content: { role: "model", parts: [{ text: t }] }, finishReason: "STOP" }] });

export function installFakeGemini() {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : (input.url ?? String(input));
    if (!url.startsWith(HOST)) return realFetch(input, init);

    const isImage = url.includes("flash-image");
    if (isImage) gemini.imageCalls++;
    else gemini.textCalls++;
    const { mode, delayMs } = gemini;
    await new Promise((r) => setTimeout(r, delayMs));

    if (mode === "http500") return json({ error: { code: 500, message: "fake upstream failure" } }, 500);
    if (isImage) {
      const prompt = String(init?.body ?? "");
      const label = prompt.includes("product photography") ? "ITEM" : prompt.includes("lookbook photograph") || prompt.includes("Outfit: replace") ? "OUTFIT" : "HAIR";
      return json({ candidates: [{ content: { parts: [{ inlineData: placeholder(label) }] } }] });
    }
    if (mode === "notJson") return text("죄송하지만 요청하신 형식으로 답할 수 없습니다.");
    if (mode === "rejected") return text(JSON.stringify({ status: "error", error_message: "얼굴을 인식할 수 없습니다." }));
    return text("```json\n" + JSON.stringify(SAMPLE) + "\n```");
  };
}
