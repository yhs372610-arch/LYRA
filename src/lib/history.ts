import {
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  limit,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { db } from "./firebase";
import type { LyraAnalysis, LyraRecommendations } from "../types/gemini";

export interface AnalysisRecord {
  id: string;
  createdAt: Date;
  gender: string;
  scenarioLabel: string;
  analysis: LyraAnalysis;
  recommendations: Omit<LyraRecommendations, "imagen_prompt">;
}

export async function saveAnalysis(
  uid: string,
  data: {
    gender: string;
    scenarioLabel: string;
    analysis: LyraAnalysis;
    recommendations: LyraRecommendations;
  }
): Promise<void> {
  const { imagen_prompt: _omit, ...recsWithoutPrompt } = data.recommendations;
  await addDoc(collection(db, "users", uid, "analyses"), {
    createdAt: serverTimestamp(),
    gender: data.gender,
    scenarioLabel: data.scenarioLabel,
    analysis: data.analysis,
    recommendations: recsWithoutPrompt,
  });
}

export async function loadAnalysisHistory(uid: string): Promise<AnalysisRecord[]> {
  const q = query(
    collection(db, "users", uid, "analyses"),
    orderBy("createdAt", "desc"),
    limit(20)
  );
  const snap = await getDocs(q);
  return snap.docs.map((doc) => {
    const d = doc.data();
    const ts = d.createdAt as Timestamp | null;
    return {
      id: doc.id,
      createdAt: ts ? ts.toDate() : new Date(),
      gender: d.gender,
      scenarioLabel: d.scenarioLabel,
      analysis: d.analysis,
      recommendations: d.recommendations,
    };
  });
}
