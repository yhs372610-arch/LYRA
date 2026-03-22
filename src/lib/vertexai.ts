import { post } from "./api";

export async function generateHairStyleImage(
  hairStyleName: string,
  actionPlan: string,
  gender: string,
  personalColor: string,
  imageBase64: string,
  mimeType: string,
): Promise<{ imageDataUrl: string | null; synthesized: boolean }> {
  const res = await post<{ imageDataUrl: string | null; synthesized: boolean }>("generateHairImage", {
    hairStyleName, actionPlan, gender, personalColor, imageBase64, mimeType,
  });
  return res;
}

export async function generateOutfitImageVertexAI(prompt: string): Promise<string | null> {
  const res = await post<{ imageDataUrl: string | null }>("generateOutfitImage", { prompt });
  return res.imageDataUrl;
}

export async function generateItemImage(itemDescription: string): Promise<string | null> {
  const res = await post<{ imageDataUrl: string | null }>("generateItemImageFn", { itemDescription });
  return res.imageDataUrl;
}
