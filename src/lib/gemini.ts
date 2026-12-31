import { post } from "./api";
import type { AnalyzeParams, LyraSuccessResponse } from "../types/gemini";

export async function analyzeStyleImage(params: AnalyzeParams): Promise<LyraSuccessResponse> {
  // 요청마다 고유 ID를 붙여, 재전송되어도 서버가 한 번만 분석하고 한 번만 차감하게 한다.
  const requestId = crypto.randomUUID();
  return post<LyraSuccessResponse>("analyzeStyle", { ...params, requestId }, { idempotent: true });
}
