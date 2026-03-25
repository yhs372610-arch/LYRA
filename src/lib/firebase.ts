import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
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
// getAuth 사용: browserLocalPersistence + browserPopupRedirectResolver 자동 포함.
// iOS Safari의 IndexedDB persistence 전환은 signInWithRedirect 직전에
// setPersistence()로 처리 (auth.ts 참고).
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
