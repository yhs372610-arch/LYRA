// ============================================================
// LYRA — 사용자 프로필 타입 정의
// ============================================================

export const AGE_GROUPS = [
  "10대", "20대 초중반", "20대 후반~30대", "40대", "50대 이상",
] as const;
export type AgeGroup = typeof AGE_GROUPS[number];

export const LIFESTYLES = [
  "학생", "사무직", "전문직", "크리에이티브직", "프리랜서·재택", "서비스직",
] as const;
export type Lifestyle = typeof LIFESTYLES[number];

// 성별에 따라 다른 머리 길이 옵션
export const HAIR_LENGTH_MAP: Record<"남성" | "여성" | "default", readonly string[]> = {
  여성:    ["숏컷", "단발 (턱~어깨)", "미디엄 (어깨~쇄골)", "롱", "상관없음"],
  남성:    ["투블록형 (짧은)", "미디엄", "상관없음"],
  default: ["숏컷", "단발 (턱~어깨)", "미디엄 (어깨~쇄골)", "롱", "상관없음"],
};

export const HAIR_TEXTURES = ["직모", "웨이브", "컬리"] as const;
export type HairTexture = typeof HAIR_TEXTURES[number];

export const HAIR_DAMAGES = ["건강", "약간 손상", "심하게 손상·염색"] as const;
export type HairDamage = typeof HAIR_DAMAGES[number];

export const STYLING_EFFORTS = [
  { label: "로우 메인터넌스" as const, desc: "자연건조, 5분 이내" },
  { label: "보통" as const,           desc: "가끔 드라이어 사용" },
  { label: "하이 메인터넌스" as const, desc: "매일 드라이어·고데기" },
];
export type StylingEffort = "로우 메인터넌스" | "보통" | "하이 메인터넌스";

export const BANGS_PREF_OPTIONS = ["있음", "없음", "상관없음"] as const;
export type BangsPref = typeof BANGS_PREF_OPTIONS[number];

export const STYLE_TENDENCY_OPTIONS = ["트렌디", "무난", "밸런스"] as const;
export type StyleTendency = typeof STYLE_TENDENCY_OPTIONS[number];

export const AVOID_HAIR_OPTIONS = ["펌 불가", "염색 불가"] as const;
export const AVOID_FASHION_OPTIONS = [
  "치마·원피스 불가", "하이힐 불가", "민소매 불가", "반바지 불가",
] as const;

export interface UserProfileData {
  ageGroup?: AgeGroup;
  lifestyle?: Lifestyle;
  hairLengthPref?: string;
  bangsPref?: BangsPref;
  styleTendency?: StyleTendency;
  hairTexture?: HairTexture;
  hairDamage?: HairDamage;
  stylingEffort?: StylingEffort;
  avoidHair?: string[];
  avoidFashion?: string[];
  // 분석 결과 저장 (퍼스널 컬러 직접 수정 포함)
  personal_color?: string;  // e.g., "여름 쿨" — 분석 결과 또는 직접 수정값
  face_shape?: string;       // e.g., "둥근형" — 마지막 분석 결과
  updatedAt?: number;
}
