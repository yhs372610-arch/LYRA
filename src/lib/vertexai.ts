import { post } from "./api";

export async function generateHairStyleImage(
  hairStyleName: string,
  actionPlan: string,
  gender: string,
  personalColor: string,
  faceImageBase64?: string,
  faceMimeType?: string,
  ageGroup?: string,
  tpo?: { category: string; sub_category: string },
  avoidHair?: string[],
  hairTexture?: string,
  fashionStyles?: string[],
  bangsPref?: string,
  styleTendency?: string,
  groomingTips?: { primary: string; secondary: string },
): Promise<{ imageDataUrl: string | null; synthesized: boolean }> {
  const res = await post<{ imageDataUrl: string | null; synthesized: boolean }>("generateHairImage", {
    hairStyleName, actionPlan, gender, personalColor,
    ...(faceImageBase64 && faceMimeType ? { faceImageBase64, faceMimeType } : {}),
    ...(ageGroup ? { ageGroup } : {}),
    ...(tpo ? { tpo } : {}),
    ...(avoidHair?.length ? { avoidHair } : {}),
    ...(hairTexture ? { hairTexture } : {}),
    ...(fashionStyles?.length ? { fashionStyles } : {}),
    ...(bangsPref && bangsPref !== "상관없음" ? { bangsPref } : {}),
    ...(styleTendency ? { styleTendency } : {}),
    ...(gender === "여성" && groomingTips ? { groomingTips } : {}),
  });
  return res;
}

export async function generateOutfitImageVertexAI(
  prompt: string,
  bodyImageBase64?: string,
  bodyMimeType?: string,
  hairStyleName?: string,
  hairActionPlan?: string,
  accessories?: string[],
  bangsPref?: string,
  groomingTips?: { primary: string; secondary: string },
): Promise<string | null> {
  const res = await post<{ imageDataUrl: string | null }>("generateOutfitImage", {
    prompt,
    ...(bodyImageBase64 && bodyMimeType ? { bodyImageBase64, bodyMimeType } : {}),
    ...(hairStyleName ? { hairStyleName } : {}),
    ...(hairActionPlan ? { hairActionPlan } : {}),
    ...(accessories?.length ? { accessories } : {}),
    ...(bangsPref && bangsPref !== "상관없음" ? { bangsPref } : {}),
    ...(groomingTips ? { groomingTips } : {}),
  });
  return res.imageDataUrl;
}

export async function generateItemImage(itemDescription: string): Promise<string | null> {
  const res = await post<{ imageDataUrl: string | null }>("generateItemImageFn", { itemDescription });
  return res.imageDataUrl;
}
