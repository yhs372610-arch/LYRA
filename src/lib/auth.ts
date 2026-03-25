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

/**
 * iOS Safari 감지 (Chrome/Firefox on iOS 제외)
 *
 * iOS Safari는 async 체인 안에서 window.open()을 무음으로 차단함.
 * → signInWithPopup 호출 시 팝업이 열리지 않고 Promise가 영구 hang.
 * → signInWithRedirect 를 사용해야 함.
 *
 * firebase.ts 의 initializeAuth + indexedDBLocalPersistence 덕분에
 * redirect 상태가 IndexedDB에 저장되어 페이지 복귀 후 정상 처리됨.
 */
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
    // iOS Safari: redirect 방식
    // firebase.ts 에서 indexedDBLocalPersistence 를 전역으로 설정했으므로
    // 여기서 별도 setPersistence 호출 불필요 — 이미 IndexedDB 로 동작 중
    await signInWithRedirect(auth, provider);
  } else {
    // 데스크톱 · Android Chrome: 팝업 방식
    await signInWithPopup(auth, provider);
  }
}

// 페이지 로드 시 호출 — iOS Safari redirect 복귀 후 로그인 상태 확정
// firebase.ts 의 IndexedDB persistence 덕분에 redirect 상태가 유지되어 정상 처리됨
export async function handleRedirectResult(): Promise<void> {
  try {
    await getRedirectResult(auth);
  } catch {
    // 결과 없음은 정상 (redirect 없이 로드된 경우)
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
