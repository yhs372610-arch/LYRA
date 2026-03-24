import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "./firebase";
import type { UserProfileData } from "../types/profile";

export async function loadProfile(uid: string): Promise<UserProfileData | null> {
  const snap = await getDoc(doc(db, "users", uid, "profile", "data"));
  if (!snap.exists()) return null;
  return snap.data() as UserProfileData;
}

export async function saveProfile(uid: string, profile: UserProfileData): Promise<void> {
  await setDoc(doc(db, "users", uid, "profile", "data"), {
    ...profile,
    updatedAt: Date.now(),
  });
}
