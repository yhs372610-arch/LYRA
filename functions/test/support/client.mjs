import { PROJECT } from "./server.mjs";

const AUTH = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`;
const STORE = `http://${process.env.FIRESTORE_EMULATOR_HOST}`;

export async function resetEmulators() {
  const headers = { Authorization: "Bearer owner" };
  await Promise.all([
    fetch(`${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: "DELETE", headers }),
    fetch(`${STORE}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: "DELETE", headers }),
  ]);
}

/** 에뮬레이터에 Google 로그인 사용자를 만들고 ID 토큰을 돌려준다. */
export async function login(name) {
  const email = `${name}@example.com`;
  const idToken = JSON.stringify({ sub: name, email, email_verified: true });
  const res = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=fake`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      postBody: `providerId=google.com&id_token=${encodeURIComponent(idToken)}`,
      requestUri: "http://localhost", returnSecureToken: true, returnIdpCredential: true,
    }),
  });
  const data = await res.json();
  if (!data.idToken) throw new Error(JSON.stringify(data));
  return { uid: data.localId, token: data.idToken, email };
}

/** 관리자/사용자 권한이 아닌 "클라이언트"로 Firestore 규칙을 통과하는지 확인한다. */
export function firestore(method, docPath, token, fields) {
  return fetch(`${STORE}/v1/projects/${PROJECT}/databases/(default)/documents/${docPath}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(fields ? { body: JSON.stringify({ fields }) } : {}),
  }).then((r) => r.status);
}
