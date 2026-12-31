import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { admin, start } from "./support/server.mjs";
import { gemini } from "./support/fakeGemini.mjs";
import { firestore, login, resetEmulators } from "./support/client.mjs";

let server, base;
const db = () => admin.firestore();
const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const IMAGE = Buffer.from("fake-jpeg").toString("base64");
const BODY = { imageBase64: IMAGE, mimeType: "image/jpeg", scenario: { category: "출근", sub_category: "일반 사무" } };

async function call(name, token, body = {}, opts = {}) {
  const res = await fetch(`${base}/${name}`, {
    method: opts.method ?? "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(opts.method === "GET" ? {} : { body: JSON.stringify(body) }),
    signal: opts.signal ?? AbortSignal.timeout(20_000),
  });
  const raw = await res.text();
  let json = null;
  try { json = JSON.parse(raw); } catch { /* JSON이 아닌 오류 응답 */ }
  return { status: res.status, json };
}
const analyze = (token, extra = {}, opts) => call("analyzeStyle", token, { ...BODY, ...extra }, opts);
const usage = async (uid) => (await db().doc(`users/${uid}/usage/${today()}`).get()).data()?.count ?? 0;
const makeAdmin = async (name) => {
  const u = await login(name);
  await admin.auth().setCustomUserClaims(u.uid, { admin: true });
  return login(name); // 새 claim이 담긴 토큰
};

before(async () => {
  server = await start();
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.closeAllConnections();
  server.close();
  await admin.app().delete();
});
beforeEach(async () => { gemini.reset(); await resetEmulators(); });

describe("정상 흐름", () => {
  test("분석에 성공하면 결과를 돌려주고 사용량이 1 오른다", async () => {
    const u = await login("alice");
    const r = await analyze(u.token);
    assert.equal(r.status, 200);
    assert.equal(r.json.status, "success");
    assert.equal(r.json.remainingToday, 4);
    assert.equal(await usage(u.uid), 1);
  });

  test("한도를 다 쓰면 429를 돌려주고 Gemini를 부르지 않는다", async () => {
    const u = await login("alice");
    await db().doc(`users/${u.uid}/usage/${today()}`).set({ count: 5 });
    assert.equal((await analyze(u.token)).status, 429);
    assert.equal(gemini.textCalls, 0);
  });

  test("관리자가 정한 개인 한도가 기본 한도보다 우선한다", async () => {
    const u = await login("alice");
    await db().doc(`users/${u.uid}/settings/data`).set({ customLimit: 1 });
    assert.equal((await analyze(u.token)).status, 200);
    assert.equal((await analyze(u.token)).status, 429);
  });

  test("분석 후 헤어·코디·아이템 이미지 5건이 모두 생성된다", async () => {
    const u = await login("alice");
    await analyze(u.token);
    const rs = await Promise.all([
      call("generateHairImage", u.token, { hairStyleName: "크롭", actionPlan: "드라이", gender: "남성", personalColor: "여름 쿨" }),
      call("generateOutfitImage", u.token, { prompt: "navy blazer" }),
      ...["안경", "시계", "가방"].map((itemDescription) => call("generateItemImageFn", u.token, { itemDescription })),
    ]);
    assert.deepEqual(rs.map((r) => r.status), [200, 200, 200, 200, 200]);
    assert.ok(rs.every((r) => r.json.imageDataUrl.startsWith("data:")));
  });
});

describe("동시성", () => {
  test("동시에 10건을 보내도 한도 5건만 처리된다", async () => {
    const u = await login("alice");
    const rs = await Promise.all(Array.from({ length: 10 }, () => analyze(u.token)));
    assert.equal(rs.filter((r) => r.status === 200).length, 5);
    assert.equal(rs.filter((r) => r.status === 429).length, 5);
    assert.equal(gemini.textCalls, 5);
    assert.equal(await usage(u.uid), 5);
  });

  test("분석 1회 뒤 이미지 생성을 30번 보내면 상한 8건에서 막힌다", async () => {
    const u = await login("alice");
    await analyze(u.token);
    const rs = await Promise.all(Array.from({ length: 30 }, () => call("generateItemImageFn", u.token, { itemDescription: "가방" })));
    assert.equal(rs.filter((r) => r.status === 200).length, 8);
    assert.equal(gemini.imageCalls, 8);
  });
});

describe("중복 요청과 재연결", () => {
  test("같은 requestId가 동시에 두 번 와도 한 번만 처리된다", async () => {
    const u = await login("alice");
    const requestId = crypto.randomUUID();
    await Promise.all([analyze(u.token, { requestId }), analyze(u.token, { requestId })]);
    assert.equal(gemini.textCalls, 1);
    assert.equal(await usage(u.uid), 1);
  });

  test("완료된 requestId를 다시 보내면 저장된 같은 결과를 돌려준다", async () => {
    const u = await login("alice");
    const requestId = crypto.randomUUID();
    const first = await analyze(u.token, { requestId });
    const second = await analyze(u.token, { requestId });
    assert.equal(second.status, 200);
    assert.deepEqual(second.json, first.json);
    assert.equal(gemini.textCalls, 1);
    assert.equal(await usage(u.uid), 1);
  });

  test("응답 전에 연결이 끊긴 뒤 다시 보내도 사용량은 1이다", async () => {
    const u = await login("alice");
    gemini.delayMs = 500;
    const requestId = crypto.randomUUID();
    await assert.rejects(analyze(u.token, { requestId }, { signal: AbortSignal.timeout(250) }));
    let r;
    for (let i = 0; i < 20; i++) {
      r = await analyze(u.token, { requestId });
      if (r.status !== 409) break;
      await new Promise((ok) => setTimeout(ok, 100));
    }
    assert.equal(r.status, 200);
    assert.equal(gemini.textCalls, 1);
    assert.equal(await usage(u.uid), 1);
  });

  test("성공·실패·중복이 섞여도 사용량과 완료 이력 건수가 일치한다", async () => {
    const u = await login("alice");
    const dup = crypto.randomUUID();
    await analyze(u.token, { requestId: dup });
    await analyze(u.token, { requestId: dup });
    gemini.mode = "http500";
    await analyze(u.token, { requestId: crypto.randomUUID() });
    gemini.mode = "ok";
    await Promise.all([1, 2, 3].map(() => analyze(u.token, { requestId: crypto.randomUUID() })));
    const done = await db().collection(`users/${u.uid}/requests`).where("status", "==", "done").get();
    assert.equal(await usage(u.uid), 4);
    assert.equal(done.size, 4);
  });

  test("처리 중 서버가 멈춘 요청은 시간이 지나면 추가 차감 없이 다시 처리된다", async () => {
    const u = await login("alice");
    const requestId = crypto.randomUUID();
    await db().doc(`users/${u.uid}/usage/${today()}`).set({ count: 1 });
    await db().doc(`users/${u.uid}/requests/${requestId}`).set({
      status: "processing", attemptId: "dead", date: today(), startedAt: Date.now() - 10 * 60_000,
    });
    assert.equal((await analyze(u.token, { requestId })).status, 200);
    assert.equal(await usage(u.uid), 1);
  });
});

describe("예외 처리", () => {
  for (const [mode, label] of [["http500", "Gemini가 500을 주면"], ["notJson", "Gemini가 JSON이 아닌 글을 주면"]]) {
    test(`${label} 502 안내를 돌려주고 사용량을 차감하지 않는다`, async () => {
      const u = await login("alice");
      gemini.mode = mode;
      const r = await analyze(u.token);
      assert.equal(r.status, 502);
      assert.ok(r.json?.error_message);
      assert.equal(await usage(u.uid), 0);
    });
  }

  test("얼굴 인식 실패 응답은 사용량을 차감하지 않는다", async () => {
    const u = await login("alice");
    gemini.mode = "rejected";
    assert.equal((await analyze(u.token)).status, 400);
    assert.equal(await usage(u.uid), 0);
  });

  for (const [label, patch] of [["사진", { imageBase64: undefined }], ["상황(TPO)", { scenario: undefined }]]) {
    test(`${label} 없이 보내면 400을 돌려주고 Gemini를 부르지 않는다`, async () => {
      const u = await login("alice");
      const r = await analyze(u.token, patch);
      assert.equal(r.status, 400);
      assert.ok(r.json?.error_message);
      assert.equal(gemini.textCalls, 0);
    });
  }

  test("허용하지 않은 형식은 400, 10MB 초과는 413", async () => {
    const u = await login("alice");
    assert.equal((await analyze(u.token, { mimeType: "image/gif" })).status, 400);
    assert.equal((await analyze(u.token, { imageBase64: "A".repeat(14 * 1024 * 1024) })).status, 413);
  });
});

describe("권한", () => {
  test("토큰이 없거나 위조되면 401, GET은 405", async () => {
    assert.equal((await analyze(null)).status, 401);
    assert.equal((await analyze("not-a-token")).status, 401);
    assert.equal((await call("analyzeStyle", null, {}, { method: "GET" })).status, 405);
  });

  test("오늘 분석하지 않은 사용자는 이미지 생성을 할 수 없다", async () => {
    const u = await login("alice");
    const r = await call("generateItemImageFn", u.token, { itemDescription: "가방" });
    assert.ok([401, 403].includes(r.status));
    assert.equal(gemini.imageCalls, 0);
  });

  test("일반 사용자는 관리자 API를 쓸 수 없다", async () => {
    const u = await login("alice");
    for (const [name, body] of [
      ["adminGetUsers", {}],
      ["adminSetUserDisabled", { targetUid: u.uid, disabled: true }],
      ["adminSetUserLimit", { targetUid: u.uid, customLimit: 999 }],
    ]) assert.equal((await call(name, u.token, body)).status, 403, name);
  });

  test("관리자가 없을 때 아무 사용자나 첫 관리자가 될 수 없다", async () => {
    const u = await login("stranger");
    assert.equal((await call("setAdminClaim", u.token)).status, 403);
    assert.notEqual((await admin.auth().getUser(u.uid)).customClaims?.admin, true);
  });

  test("지정한 소유자는 첫 관리자가 되고, 이후에는 관리자만 다른 관리자를 등록한다", async () => {
    const owner = await login("owner");
    assert.equal((await call("setAdminClaim", owner.token)).status, 200);
    const u = await login("alice");
    assert.equal((await call("setAdminClaim", u.token)).status, 403);
    const fresh = await login("owner");
    assert.equal((await call("setAdminClaim", fresh.token, { targetUid: u.uid })).status, 200);
  });

  test("차단된 사용자는 이미 발급된 토큰으로도 분석할 수 없다", async () => {
    const boss = await makeAdmin("owner");
    const u = await login("alice");
    assert.equal((await call("adminSetUserDisabled", boss.token, { targetUid: u.uid, disabled: true })).status, 200);
    assert.equal((await analyze(u.token)).status, 401);
    assert.equal(gemini.textCalls, 0);
  });

  for (const bad of ["abc", -1, 1.5]) {
    test(`한도에 잘못된 값(${JSON.stringify(bad)})을 저장할 수 없다`, async () => {
      const boss = await makeAdmin("owner");
      const u = await login("alice");
      assert.equal((await call("adminSetUserLimit", boss.token, { targetUid: u.uid, customLimit: bad })).status, 400);
    });
  }
});

describe("Firestore 보안 규칙", () => {
  test("본인 프로필만 읽고 쓸 수 있고, 사용량·한도·요청 이력은 직접 쓸 수 없다", async () => {
    const [a, b] = [await login("alice"), await login("bob")];
    const one = { count: { integerValue: "0" } };
    assert.equal(await firestore("PATCH", `users/${a.uid}/profile/data`, a.token, { ageGroup: { stringValue: "30대" } }), 200);
    assert.equal(await firestore("GET", `users/${a.uid}/profile/data`, a.token), 200);
    assert.equal(await firestore("GET", `users/${a.uid}/profile/data`, b.token), 403);
    assert.equal(await firestore("GET", `users/${a.uid}/profile/data`, null), 403);
    assert.equal(await firestore("PATCH", `users/${a.uid}/usage/${today()}`, a.token, one), 403);
    assert.equal(await firestore("PATCH", `users/${a.uid}/settings/data`, a.token, one), 403);
    assert.equal(await firestore("PATCH", `users/${a.uid}/requests/x`, a.token, one), 403);
  });
});
