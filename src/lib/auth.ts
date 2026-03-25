import { auth } from "./firebase";
import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  setPersistence,
  indexedDBLocalPersistence,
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
// - iOS Safari는 async 체인에서 window.open()을 차단해 signInWithPopup이 무음으로 걸림
// - signInWithRedirect 방식을 사용하되, ITP sessionStorage 소실 방지를 위해
//   redirect 직전 setPersistence(indexedDBLocalPersistence)로 전환
function isIOSSafari(): boolean {
  const ua = navigator.userAgent;
  return (
    /iPhone|iPad|iPod/.test(ua) &&
    /AppleWebKit/.test(ua) &&
    !/CriOS|FxiOS|OPiOS|mercury/.test(ua)
  );
}

export async function signInWithGoogle() {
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
    // iOS Safari: redirect 방식 사용
    // 페이지 이동 전에 IndexedDB persistence로 전환 → ITP로 인한 상태 소실 방지
    // (getAuth 기본값인 localStorage는 iOS ITP에 의해 redirect 중 소실될 수 있음)
    await setPersistence(auth, indexedDBLocalPersistence);
    await signInWithRedirect(auth, provider);
  } else {
    // 데스크톱 + Android: 팝업 방식 (기존 localStorage 세션 유지)
    await signInWithPopup(auth, provider);
  }
}

// 페이지 로드 시 리다이렉트 로그인 결과 처리 (iOS Safari redirect 방식 전용)
export async function handleRedirectResult(): Promise<void> {
  try {
    await getRedirectResult(auth);
  } catch {
    // 에러 무시 (결과 없는 경우 정상)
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
