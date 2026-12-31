import {
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  limit,
  serverTimestamp,
  Timestamp,
  doc,
  updateDoc,
} from "firebase/firestore";
import { ref, uploadString, getDownloadURL } from "firebase/storage";
import { db, storage } from "./firebase";
import type { LyraAnalysis, LyraRecommendations } from "../types/gemini";

export interface AnalysisImageUrls {
  hair?: string;
  outfit?: string;
  items?: (string | null)[];
}

export interface AnalysisRecord {
  id: string;
  createdAt: Date;
  gender: string;
  scenarioLabel: string;
  analysis: LyraAnalysis;
  recommendations: Omit<LyraRecommendations, "imagen_prompt">;
  imageUrls?: AnalysisImageUrls;
}

export async function saveAnalysis(
  uid: string,
  data: {
    gender: string;
    scenarioLabel: string;
    analysis: LyraAnalysis;
    recommendations: LyraRecommendations;
  }
): Promise<string> {
  const recsWithoutPrompt: Partial<LyraRecommendations> = { ...data.recommendations };
  delete recsWithoutPrompt.imagen_prompt;
  const docRef = await addDoc(collection(db, "users", uid, "analyses"), {
    createdAt: serverTimestamp(),
    gender: data.gender,
    scenarioLabel: data.scenarioLabel,
    analysis: data.analysis,
    recommendations: recsWithoutPrompt,
  });
  return docRef.id;
}

export async function updateAnalysisImages(
  uid: string,
  analysisId: string,
  imageUrls: AnalysisImageUrls
): Promise<void> {
  await updateDoc(doc(db, "users", uid, "analyses", analysisId), { imageUrls });
}

export async function uploadAnalysisImages(
  uid: string,
  analysisId: string,
  images: { hair?: string | null; outfit?: string | null; items?: (string | null)[] }
): Promise<AnalysisImageUrls> {
  const result: AnalysisImageUrls = {};
  const storageRef = (path: string) =>
    ref(storage, `users/${uid}/analyses/${analysisId}/${path}`);

  const uploads: Promise<void>[] = [];

  if (images.hair?.startsWith("data:")) {
    uploads.push(
      uploadString(storageRef("hair.jpg"), images.hair, "data_url")
        .then((snap) => getDownloadURL(snap.ref))
        .then((url) => { result.hair = url; })
    );
  }

  if (images.outfit?.startsWith("data:")) {
    uploads.push(
      uploadString(storageRef("outfit.jpg"), images.outfit, "data_url")
        .then((snap) => getDownloadURL(snap.ref))
        .then((url) => { result.outfit = url; })
    );
  }

  if (images.items) {
    const itemUploads = images.items.map((item, i) => {
      if (!item?.startsWith("data:")) return Promise.resolve<string | null>(null);
      return uploadString(storageRef(`item${i}.jpg`), item, "data_url")
        .then((snap) => getDownloadURL(snap.ref));
    });
    uploads.push(
      Promise.all(itemUploads).then((urls) => { result.items = urls; })
    );
  }

  await Promise.all(uploads);
  return result;
}

export async function loadAnalysisHistory(uid: string): Promise<AnalysisRecord[]> {
  const q = query(
    collection(db, "users", uid, "analyses"),
    orderBy("createdAt", "desc"),
    limit(20)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    const ts = data.createdAt as Timestamp | null;
    return {
      id: d.id,
      createdAt: ts ? ts.toDate() : new Date(),
      gender: data.gender,
      scenarioLabel: data.scenarioLabel,
      analysis: data.analysis,
      recommendations: data.recommendations,
      imageUrls: data.imageUrls,
    };
  });
}
