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

// iOS Safari 감지 (Chrome/Firefox on iOS 제외)
function isIOSSafari(): boolean {
  const ua = navigator.userAgent;
  return (
    /iPhone|iPad|iPod/.test(ua) &&
    /AppleWebKit/.test(ua) &&
    !/CriOS|FxiOS|OPiOS|mercury/.test(ua)
  );
}

export async function signInWithGoogle(): Promise<void> {
  if (isInAppBrowser()) {
    const currentUrl = window.location.href;
    const ua = navigator.userAgent;
    if (/KAKAOTALK|kakaotalk/i.test(ua)) {
      window.location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(currentUrl)}`;
      return;
    }
    throw new Error("IN_APP_BROWSER");
  }

  if (isIOSSafari()) {
    // iOS Safari: signInWithRedirect 사용
    // authDomain이 앱과 동일 오리진(web.app)이므로 ITP 영향 없음.
    // firebase.json CSP/X-Frame-Options 수정으로 auth iframe 허용됨.
    await signInWithRedirect(auth, provider);
  } else {
    // 데스크톱 · Android Chrome: 팝업 방식
    await signInWithPopup(auth, provider);
  }
}

// 페이지 로드 시 iOS Safari redirect 결과 처리
export async function handleRedirectResult(): Promise<void> {
  try {
    await getRedirectResult(auth);
  } catch {
    // 결과 없음은 정상
  }
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function getIdToken(forceRefresh = false): Promise<string | null> {
  if (auth.currentUser) {
    return auth.currentUser.getIdToken(forceRefresh);
  }
  return new Promise((resolve) => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      unsubscribe();
      if (!user) { resolve(null); return; }
      user.getIdToken(forceRefresh).then(resolve).catch(() => resolve(null));
    });
  });
}
