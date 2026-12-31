import { randomUUID } from "crypto";
import { FieldValue, type Firestore } from "firebase-admin/firestore";

export const DAILY_LIMIT = 5;
// 분석 1회의 정상 이미지 요청은 헤어 1 + 코디 1 + 아이템 3 = 5건. 재시도 여유를 더해 8건으로 제한한다.
export const IMAGE_CALLS_PER_ANALYSIS = 8;
// 이 시간이 지나도 끝나지 않은 요청은 인스턴스가 중단된 것으로 보고 다시 처리한다. (함수 제한 시간 60초보다 길게)
const STALE_AFTER_MS = 3 * 60 * 1000;

const ALREADY_EXISTS = 6; // gRPC 상태 코드

export function getTodayKST(): string {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export interface Reservation {
  uid: string;
  requestId: string;
  attemptId: string;
  date: string;
  remainingToday: number;
}

export type ReserveResult =
  | { kind: "reserved"; reservation: Reservation }
  | { kind: "replay"; response: unknown }
  | { kind: "inProgress" }
  | { kind: "limit"; limit: number };

const usageRef = (db: Firestore, uid: string, date: string) => db.doc(`users/${uid}/usage/${date}`);
const requestRef = (db: Firestore, uid: string, id: string) => db.doc(`users/${uid}/requests/${id}`);

/**
 * AI를 호출하기 "전에" 한도 확인과 차감을 한 트랜잭션으로 처리한다.
 * 확인과 차감이 나뉘어 있으면 동시에 온 요청이 모두 같은 횟수를 읽고 한도를 통과한다.
 */
export async function reserveAnalysis(db: Firestore, uid: string, requestId?: string): Promise<ReserveResult> {
  const id = requestId ?? randomUUID();
  const attemptId = randomUUID();
  const today = getTodayKST();

  return db.runTransaction<ReserveResult>(async (tx) => {
    const [request, usage, settings] = await tx.getAll(
      requestRef(db, uid, id),
      usageRef(db, uid, today),
      db.doc(`users/${uid}/settings/data`),
    );
    const used: number = usage.data()?.count ?? 0;
    const limit: number = settings.data()?.customLimit ?? DAILY_LIMIT;

    if (request.exists) {
      const saved = request.data()!;
      if (saved.status === "done") return { kind: "replay", response: saved.response };
      if (Date.now() - saved.startedAt < STALE_AFTER_MS) return { kind: "inProgress" };
      // 중단된 요청을 이어받는다. 이미 차감된 상태이므로 횟수는 그대로 둔다.
      tx.update(request.ref, { attemptId, startedAt: Date.now() });
      return {
        kind: "reserved",
        reservation: { uid, requestId: id, attemptId, date: saved.date, remainingToday: Math.max(0, limit - used) },
      };
    }

    if (used >= limit) return { kind: "limit", limit };
    tx.set(usage.ref, { count: FieldValue.increment(1) }, { merge: true });
    tx.set(request.ref, { status: "processing", attemptId, date: today, startedAt: Date.now() });
    return {
      kind: "reserved",
      reservation: { uid, requestId: id, attemptId, date: today, remainingToday: limit - used - 1 },
    };
  });
}

/** 결과를 저장해 같은 requestId가 다시 오면 AI 호출 없이 돌려준다. */
export async function completeAnalysis(db: Firestore, r: Reservation, response: unknown): Promise<void> {
  await requestRef(db, r.uid, r.requestId).update({ status: "done", response, finishedAt: Date.now() });
}

/** 분석에 실패하면 차감한 횟수를 되돌린다. 다른 시도가 이어받은 요청은 건드리지 않는다. */
export async function releaseAnalysis(db: Firestore, r: Reservation): Promise<void> {
  await db.runTransaction(async (tx) => {
    const request = await tx.get(requestRef(db, r.uid, r.requestId));
    const saved = request.data();
    if (saved?.status !== "processing" || saved.attemptId !== r.attemptId) return;
    tx.delete(request.ref);
    tx.update(usageRef(db, r.uid, r.date), { count: FieldValue.increment(-1) });
  });
}

/**
 * 오늘 분석 횟수에 비례한 이미지 생성 한도를 확인하고 한 칸을 차지한다.
 * 이미지 요청은 화면에서 5건씩 동시에 온다. 카운터 하나를 트랜잭션으로 올리면 서로 기다리므로,
 * 번호가 붙은 칸(문서)을 create()로 선점한다. 같은 칸은 한 요청만 만들 수 있다.
 */
export async function reserveImage(db: Firestore, uid: string): Promise<"ok" | "noAnalysis" | "limit"> {
  const usage = usageRef(db, uid, getTodayKST());
  const slots = usage.collection("images");
  const [usageSnap, usedSnap] = await Promise.all([usage.get(), slots.select().get()]);
  const analyses: number = usageSnap.data()?.count ?? 0;
  if (analyses === 0) return "noAnalysis";

  const used = new Set(usedSnap.docs.map((d) => d.id));
  const free = Array.from({ length: analyses * IMAGE_CALLS_PER_ANALYSIS }, (_, i) => String(i)).filter((id) => !used.has(id));
  // 동시에 온 요청이 같은 칸부터 시도하지 않도록 시작 위치를 흩어 놓는다.
  const start = Math.floor(Math.random() * free.length);
  for (let i = 0; i < free.length; i++) {
    try {
      await slots.doc(free[(start + i) % free.length]).create({ createdAt: FieldValue.serverTimestamp() });
      return "ok";
    } catch (e) {
      if ((e as { code?: number }).code !== ALREADY_EXISTS) throw e;
    }
  }
  return "limit";
}
