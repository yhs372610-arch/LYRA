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
// initializeAuth 사용 이유:
//   - IndexedDB를 1순위 persistence로 지정 → iOS Safari ITP가 sessionStorage/
//     localStorage를 페이지 이동 중 소실시키는 문제 방지
// popupRedirectResolver 필수:
//   - initializeAuth는 getAuth와 달리 resolver를 자동 포함하지 않음
//   - 지정하지 않으면 signInWithRedirect/signInWithPopup 호출 시 auth/argument-error 발생
export const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  popupRedirectResolver: browserPopupRedirectResolver,
});
export const db = getFirestore(app);
export const storage = getStorage(app);
