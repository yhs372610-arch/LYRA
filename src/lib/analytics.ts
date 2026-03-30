// GA4 이벤트 트래킹 유틸리티
// index.html의 G-XXXXXXXXXX를 실제 Measurement ID로 교체하면 자동 활성화됩니다.

declare function gtag(...args: unknown[]): void;

function isGtagAvailable(): boolean {
  return typeof window !== "undefined" && typeof (window as Window & { gtag?: unknown }).gtag === "function";
}

// ── 이벤트 이름 상수 ──────────────────────────────────────────────────────────

export const GA_EVENTS = {
  UPLOAD_PHOTO: "upload_photo",
  SELECT_TPO: "select_tpo",
  ANALYZE_START: "analyze_start",
  ANALYZE_COMPLETE: "analyze_complete",
  ANALYZE_ERROR: "analyze_error",
  SHARE_CARD: "share_card",
  SHARE_X: "share_x",
  SHARE_LINK_COPY: "share_link_copy",
  PROFILE_OPEN: "profile_open",
  PROFILE_SAVE: "profile_save",
  PERSONAL_COLOR_CORRECT: "personal_color_correct",
  HAIR_IMAGE_LOADED: "hair_image_loaded",
  OUTFIT_IMAGE_LOADED: "outfit_image_loaded",
  HISTORY_OPEN: "history_open",
} as const;

// ── 공통 trackEvent ───────────────────────────────────────────────────────────

export function trackEvent(
  eventName: string,
  params?: Record<string, string | number | boolean>
): void {
  if (!isGtagAvailable()) return;
  gtag("event", eventName, params ?? {});
}

// ── 편의 함수들 ───────────────────────────────────────────────────────────────

/** 사진 업로드 완료 */
export function trackUploadPhoto(type: "face" | "body"): void {
  trackEvent(GA_EVENTS.UPLOAD_PHOTO, { photo_type: type });
}

/** TPO 선택 완료 */
export function trackSelectTPO(category: string, subCategory: string): void {
  trackEvent(GA_EVENTS.SELECT_TPO, { tpo_category: category, tpo_sub: subCategory });
}

/** 분석 버튼 클릭 */
export function trackAnalyzeStart(gender: string, hasBodyPhoto: boolean): void {
  trackEvent(GA_EVENTS.ANALYZE_START, { gender, has_body_photo: hasBodyPhoto });
}

/** 분석 결과 수신 성공 */
export function trackAnalyzeComplete(
  personalColor: string,
  faceShape: string,
  remainingToday: number
): void {
  trackEvent(GA_EVENTS.ANALYZE_COMPLETE, {
    personal_color: personalColor,
    face_shape: faceShape,
    remaining_today: remainingToday,
  });
}

/** 분석 오류 */
export function trackAnalyzeError(errorMessage: string): void {
  trackEvent(GA_EVENTS.ANALYZE_ERROR, { error_message: errorMessage.slice(0, 100) });
}

/** 결과 카드 저장/공유 */
export function trackShareCard(): void {
  trackEvent(GA_EVENTS.SHARE_CARD);
}

/** X(트위터) 공유 */
export function trackShareX(): void {
  trackEvent(GA_EVENTS.SHARE_X);
}

/** 링크 복사 */
export function trackShareLinkCopy(): void {
  trackEvent(GA_EVENTS.SHARE_LINK_COPY);
}

/** 프로필 설정 열기 */
export function trackProfileOpen(): void {
  trackEvent(GA_EVENTS.PROFILE_OPEN);
}

/** 프로필 저장 */
export function trackProfileSave(): void {
  trackEvent(GA_EVENTS.PROFILE_SAVE);
}

/** 퍼스널 컬러 수동 수정 */
export function trackPersonalColorCorrect(correctedColor: string): void {
  trackEvent(GA_EVENTS.PERSONAL_COLOR_CORRECT, { corrected_color: correctedColor });
}
