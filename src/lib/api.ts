// ============================================================
// LYRA — Cloud Functions 호출 클라이언트
// API 키는 서버(Cloud Functions)에만 보관됩니다.
// ============================================================

import { getIdToken } from "./auth";

const BASE = import.meta.env.MODE === "demo"
  ? "/api" // vite 프록시 → 로컬 함수 서버
  : "https://us-central1-lyra-491003.cloudfunctions.net";

const RETRY_DELAY_MS = 2000;
const MAX_RETRIES = 30; // 최대 약 60초 (서버 함수 제한 시간과 동일)
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * @param options.idempotent 서버가 requestId로 중복을 걸러내는 요청이면 true.
 *   연결이 끊기거나(fetch 예외) 아직 처리 중(409)이면 같은 본문으로 다시 요청해 결과를 이어받는다.
 */
async function post<T>(path: string, body: unknown, options: { idempotent?: boolean } = {}): Promise<T> {
  const token = await getIdToken();
  if (!token) {
    throw new Error("인증 세션을 불러올 수 없습니다. 페이지를 새로고침 후 다시 로그인해 주세요.");
  }

  const send = (authToken: string) =>
    fetch(`${BASE}/${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${authToken}`,
      },
      body: JSON.stringify(body),
    });

  const doFetch = async (authToken: string): Promise<Response> => {
    for (let attempt = 0; ; attempt++) {
      const canRetry = options.idempotent && attempt < MAX_RETRIES;
      try {
        const res = await send(authToken);
        if (res.status !== 409 || !canRetry) return res;
      } catch (e) {
        if (!canRetry) throw e;
      }
      await wait(RETRY_DELAY_MS);
    }
  };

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
