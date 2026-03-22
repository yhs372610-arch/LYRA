import { post } from "./api";
import type { AnalyzeParams, LyraSuccessResponse } from "../types/gemini";

export async function analyzeStyleImage(params: AnalyzeParams): Promise<LyraSuccessResponse> {
  return post<LyraSuccessResponse>("analyzeStyle", params);
}
