import { initializeApp } from "firebase/app";
import {
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserPopupRedirectResolver,
} from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  projectId: "lyra-491003",
  appId: "1:299578511238:web:ec311a2021fda595fb2607",
  storageBucket: "lyra-491003.firebasestorage.app",
  apiKey: "AIzaSyBApmwIpRgxj7SWr42eszNFaJdJ3QNjLJA",
  authDomain: "lyra-491003.web.app",
  messagingSenderId: "299578511238",
};

export const app = initializeApp(firebaseConfig);

/**
 * initializeAuth 를 사용하는 이유
 *
 * getAuth 기본값(localStorage)은 iOS Safari ITP에 의해 redirect 중 소실됨.
 * → signInWithRedirect 후 페이지 복귀 시 getRedirectResult()가 null 반환.
 *
 * 해결: IndexedDB를 1순위 persistence로 고정.
 * - redirect 상태를 IndexedDB에 저장 → 페이지 이동/리로드 후에도 유지
 * - getRedirectResult()가 같은 IndexedDB에서 상태를 읽어 로그인 완료
 *
 * browserPopupRedirectResolver 필수:
 * - initializeAuth는 getAuth와 달리 resolver를 자동 포함하지 않음
 * - 없으면 signInWithPopup / signInWithRedirect 호출 시 auth/argument-error 발생
 */
export const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  popupRedirectResolver: browserPopupRedirectResolver,
});

export const db = getFirestore(app);
export const storage = getStorage(app);
