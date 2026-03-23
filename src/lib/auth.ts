import { auth } from "./firebase";
import { GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "firebase/auth";

const provider = new GoogleAuthProvider();

export async function signInWithGoogle() {
  await signInWithPopup(auth, provider);
}

export async function signOutUser() {
  await signOut(auth);
}

export async function getIdToken(forceRefresh = false): Promise<string | null> {
  // 빠른 경로: 이미 로그인 상태이면 즉시 토큰 반환
  if (auth.currentUser) {
    return auth.currentUser.getIdToken(forceRefresh);
  }

  // 느린 경로: onAuthStateChanged로 auth 초기화 완료 대기
  return new Promise((resolve) => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      unsubscribe();
      if (!user) {
        resolve(null);
        return;
      }
      user.getIdToken(forceRefresh).then(resolve).catch(() => resolve(null));
    });
  });
}
