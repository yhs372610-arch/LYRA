// ============================================================
// LYRA — Cloud Functions 호출 클라이언트
// API 키는 서버(Cloud Functions)에만 보관됩니다.
// ============================================================

const BASE = "https://asia-northeast3-lyra-491003.cloudfunctions.net";

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error_message: res.statusText }));
    throw new Error(err.error_message ?? "서버 오류가 발생했습니다.");
  }
  return res.json() as Promise<T>;
}

export { post, BASE };
