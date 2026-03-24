import { auth } from "./firebase";
import { GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "firebase/auth";

const provider = new GoogleAuthProvider();

// 카카오톡, 인스타그램, 페이스북 등 인앱브라우저 감지
export function isInAppBrowser(): boolean {
  const ua = navigator.userAgent;
  return /KAKAOTALK|kakaotalk|Instagram|FBAN|FBAV|Line\/|NaverApp|DaumApp/i.test(ua);
}

export async function signInWithGoogle() {
  if (isInAppBrowser()) {
    // 인앱브라우저에서는 팝업/리다이렉트 모두 실패하므로 외부 브라우저로 유도
    const currentUrl = window.location.href;
    // 카카오톡에서 외부 브라우저로 열기 (intent URL)
    const ua = navigator.userAgent;
    if (/KAKAOTALK|kakaotalk/i.test(ua)) {
      // 카카오톡 인앱브라우저 → 외부 브라우저로 열기
      window.location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(currentUrl)}`;
      return;
    }
    // 기타 인앱브라우저: 사용자에게 안내 (호출부에서 에러 메시지 표시)
    throw new Error("IN_APP_BROWSER");
  }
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
