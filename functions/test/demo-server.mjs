// 시연용 API 서버. 에뮬레이터에 가상 사용자와 사용량을 넣고 5001번 포트에서 실행한다.
// AI 응답은 고정된 예시이며 실제 Gemini를 호출하지 않는다.
import { admin, start } from "./support/server.mjs";
import { gemini } from "./support/fakeGemini.mjs";
import { login, resetEmulators } from "./support/client.mjs";

gemini.delayMs = Number(process.env.DEMO_DELAY_MS ?? 3000);
const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

await resetEmulators();
const db = admin.firestore();
for (const [name, displayName, count, customLimit] of [
  ["owner", "시연 관리자", 1, null],
  ["user1", "시연 사용자 1", 3, null],
  ["user2", "시연 사용자 2", 5, null],
  ["user3", "시연 사용자 3", 7, 10],
]) {
  const { uid } = await login(name);
  await admin.auth().updateUser(uid, { displayName });
  await db.doc(`users/${uid}/usage/${today}`).set({ count });
  if (customLimit !== null) await db.doc(`users/${uid}/settings/data`).set({ customLimit });
  if (name === "owner") await admin.auth().setCustomUserClaims(uid, { admin: true });
}
await start(5001);
console.log("시연 API 서버: http://127.0.0.1:5001 (관리자 계정: owner@example.com)");
