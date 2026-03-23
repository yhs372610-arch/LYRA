// ============================================================
// LYRA — Cloud Functions 호출 클라이언트
// API 키는 서버(Cloud Functions)에만 보관됩니다.
// ============================================================

import { getIdToken } from "./auth";

const BASE = "https://us-central1-lyra-491003.cloudfunctions.net";

async function post<T>(path: string, body: unknown): Promise<T> {
  const token = await getIdToken();
  if (!token) {
    throw new Error("인증 세션을 불러올 수 없습니다. 페이지를 새로고침 후 다시 로그인해 주세요.");
  }

  const doFetch = (authToken: string) =>
    fetch(`${BASE}/${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${authToken}`,
      },
      body: JSON.stringify(body),
    });

  let res = await doFetch(token);

  // 401이면 토큰 강제 갱신 후 1회 재시도 (캐시된 만료 토큰 대응)
  if (res.status === 401) {
    const freshToken = await getIdToken(true);
    if (freshToken) {
      res = await doFetch(freshToken);
    }
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error_message: res.statusText }));
    throw new Error(err.error_message ?? "서버 오류가 발생했습니다.");
  }
  return res.json() as Promise<T>;
}

export { post, BASE };
