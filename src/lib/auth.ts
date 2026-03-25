import { auth } from "./firebase";
import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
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

// iOS Safari는 팝업을 차단 → 모바일은 리다이렉트 방식 사용
function isMobileBrowser(): boolean {
  return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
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

  if (isMobileBrowser()) {
    // 모바일: 리다이렉트 방식 (팝업 차단 우회)
    // 페이지가 Google로 이동했다가 돌아오면 handleRedirectResult()가 결과를 처리
    await signInWithRedirect(auth, provider);
  } else {
    // 데스크톱: 팝업 방식
    await signInWithPopup(auth, provider);
  }
}

// 모바일 리다이렉트 로그인 후 페이지 복귀 시 결과 처리
// App.tsx의 auth useEffect 최상단에서 호출
export async function handleRedirectResult(): Promise<void> {
  try {
    await getRedirectResult(auth);
  } catch (e) {
    console.warn("[handleRedirectResult]", e);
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
