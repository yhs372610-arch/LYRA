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
// authDomain을 lyra-491003.web.app(앱과 동일 오리진)으로 설정:
//   - Firebase Auth 내부 iframe(/__/auth/iframe)이 동일 오리진에서 로드됨
//   - iOS Safari ITP가 cross-origin 스토리지를 차단하는 문제 없음
// firebase.json에서 X-Frame-Options: SAMEORIGIN + frame-src에 'self' 추가로
// 동일 오리진 iframe 허용 완료.
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
