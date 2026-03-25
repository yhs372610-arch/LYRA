import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  projectId: "lyra-491003",
  appId: "1:299578511238:web:ec311a2021fda595fb2607",
  storageBucket: "lyra-491003.firebasestorage.app",
  apiKey: "AIzaSyBApmwIpRgxj7SWr42eszNFaJdJ3QNjLJA",
  authDomain: "lyra-491003.firebaseapp.com",
  messagingSenderId: "299578511238",
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
