// ============================================================
// LYRA — Gemini API 응답 타입 정의
// 3-레이어: 헤어(얼굴형) → 패션(TPO+컬러) → 아이템(컬러포인트)
// ============================================================

// ------------------------------------------------------------
// 3-레이어 추천 타입
// ------------------------------------------------------------

/** 대안 스타일 (2nd Best / Worst 공용) */
export interface LyraAlternative {
  style_name: string;
  why: string;  // 추천 이유(2nd) 또는 피해야 할 이유(worst)
}

/** 레이어 1: 헤어 — 얼굴형 단점 보완 */
export interface LyraHair {
  style_name: string;   // "세미 리프컷"
  action_plan: string;  // "옆머리 다운펌 + 가르마 볼륨"
  wow_reason: string;   // "둥근 얼굴형은 옆을 누르고 위를 살려야 턱선이 살아납니다."
  second_best?: LyraAlternative;   // 도전해볼 만한 2순위 스타일
  worst?: LyraAlternative;         // 피해야 할 스타일
}

/** 레이어 2: 패션 — TPO × 퍼스널 컬러 */
export interface LyraFashion {
  style_name: string;  // "스마트 캐주얼 오피스룩"
  items: string[];     // ["네이비 린넨 셔츠", "그레이 슬랙스", "더비슈즈"]
  wow_reason: string;  // "여름 쿨톤인 주인님께 네이비는 최고의 안색 보정제입니다."
  second_best?: LyraAlternative;   // 도전해볼 만한 2순위 코디
  worst?: LyraAlternative;         // 피해야 할 코디
}

/** 레이어 3: 포인트 아이템 — 퍼스널 컬러 완성 */
export interface LyraItems {
  point_items: string[];  // ["실버 프레임 안경", "네이비 가죽 스트랩 워치"]
  wow_reason: string;     // "골드보다는 실버의 차가운 광택이 피부를 더 깨끗해 보이게 합니다."
}

// ------------------------------------------------------------
// 분석 결과
// ------------------------------------------------------------

export interface LyraAnalysis {
  face_shape: string;             // "둥근형"
  personal_color: string;         // "여름 쿨톤"
  personal_color_desc: string;    // 위트 있는 소개 멘트
  body_type?: string | null;      // "슬림형" — 전신 사진 있을 때만, 없으면 null
  grooming_beauty_tips: {
    primary: string;    // 여성: "립: 뮤트 로즈" / 남성: "눈썹: 결 따라 정리"
    secondary: string;  // 여성: "섀도우: 브론즈" / 남성: "피부 케어: SPF50"
  };
}

// ------------------------------------------------------------
// 추천 결과
// ------------------------------------------------------------

export interface LyraRecommendations {
  lyra_intro: string;     // "오늘 [상황]을 위한 솔루션을 준비했습니다."
  hair: LyraHair;
  fashion: LyraFashion;
  items: LyraItems;
  imagen_prompt: string;  // 통합 영어 이미지 프롬프트
}

// ------------------------------------------------------------
// API 응답
// ------------------------------------------------------------

export interface LyraSuccessResponse {
  status: "success";
  error_message: null;
  analysis: LyraAnalysis;
  recommendations: LyraRecommendations;
  remainingToday?: number;
}

export interface LyraErrorResponse {
  status: "error";
  error_message: string;
}

export type LyraResponse = LyraSuccessResponse | LyraErrorResponse;

// ------------------------------------------------------------
// 입력 파라미터
// ------------------------------------------------------------

export interface AnalyzeParams {
  imageBase64: string;
  mimeType: "image/jpeg";      // compressToJpeg 이후 항상 jpeg
  bodyImageBase64?: string;    // 전신 사진 (선택)
  bodyMimeType?: "image/jpeg"; // compressToJpeg 이후 항상 jpeg
  scenario: {
    category: string;
    sub_category: string;
  };
  userProfile?: {
    gender?: string;
    face_shape?: string;
    body_type?: string;
    personal_color?: string;
    // 프로필 확장 필드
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
  fashionStyles?: string[];  // 사용자 선호 패션 스타일 (e.g. ["미니멀", "아메카지"])
}
