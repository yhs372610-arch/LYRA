import { auth } from "./firebase";
import {
  GoogleAuthProvider,
  signInWithPopup,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
} from "firebase/auth";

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
    const ua = navigator.userAgent;
    if (/KAKAOTALK|kakaotalk/i.test(ua)) {
      window.location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(currentUrl)}`;
      return;
    }
    throw new Error("IN_APP_BROWSER");
  }

  // 팝업 방식 통일 (데스크톱 + 모바일)
  // signInWithRedirect는 iOS Safari ITP로 인해 sessionStorage 상태가
  // 페이지 이동 중 소실되어 getRedirectResult()가 null을 반환하는 문제 있음.
  // signInWithPopup은 iOS Safari 14+에서 사용자 탭 직후 호출 시 정상 동작.
  await signInWithPopup(auth, provider);
}

// 이전 세션에서 리다이렉트 로그인이 진행 중이었다면 정리
// (구버전 호환 목적으로 유지, 신규 로그인은 팝업 방식 사용)
export async function handleRedirectResult(): Promise<void> {
  try {
    await getRedirectResult(auth);
  } catch {
    // 정리 목적이므로 에러는 무시
  }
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
