import { useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth } from "../lib/firebase";
import { signInWithGoogle } from "../lib/auth";
import { post } from "../lib/api";

const DEFAULT_LIMIT = 5;

interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  disabled: boolean;
  isAdmin: boolean;
  todayCount: number;
  customLimit: number | null;
  createdAt: string;
}

// 한도 인라인 편집 컴포넌트
function LimitCell({
  u,
  defaultLimit,
  onSave,
}: {
  u: AdminUser;
  defaultLimit: number;
  onSave: (u: AdminUser, limit: number | null) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(u.customLimit ?? defaultLimit));
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    const parsed = value === "" ? null : Number(value);
    if (parsed !== null && (isNaN(parsed) || parsed < 0)) return;
    setSaving(true);
    await onSave(u, parsed);
    setSaving(false);
    setEditing(false);
  }

  if (editing) {
    return (
      <div className="flex items-center gap-1 justify-center">
        <input
          type="number"
          min={0}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="w-14 border border-gray-300 rounded px-1 py-0.5 text-xs text-center"
          autoFocus
        />
        <button
          onClick={handleSave}
          disabled={saving}
          className="text-[10px] bg-blue-600 text-white rounded px-1.5 py-0.5 disabled:opacity-40"
        >
          저장
        </button>
        <button
          onClick={() => setEditing(false)}
          className="text-[10px] text-gray-400 hover:text-gray-600"
        >
          취소
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={() => setEditing(true)}
      className="text-sm font-semibold text-gray-700 hover:underline"
      title="클릭하여 수정"
    >
      {u.customLimit !== null ? (
        <span className="text-blue-600">{u.customLimit} <span className="text-[10px] font-normal text-blue-400">(커스텀)</span></span>
      ) : (
        <span className="text-gray-500">{defaultLimit}</span>
      )}
    </button>
  );
}

export default function AdminPage() {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [defaultLimit, setDefaultLimit] = useState(DEFAULT_LIMIT);
  const [listLoading, setListLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: "ok" | "err" } | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        // forceRefresh=true 로 최신 Custom Claims 반영
        const tokenResult = await u.getIdTokenResult(true);
        setIsAdmin(tokenResult.claims["admin"] === true);
      } else {
        setIsAdmin(false);
      }
      setAuthLoading(false);
    });
    return unsub;
  }, []);

  function notify(text: string, type: "ok" | "err" = "ok") {
    setMessage({ text, type });
    setTimeout(() => setMessage(null), 4000);
  }

  async function handleMakeMeAdmin() {
    try {
      await post("setAdminClaim", {});
      // 토큰 강제 갱신
      const tokenResult = await auth.currentUser!.getIdTokenResult(true);
      setIsAdmin(tokenResult.claims["admin"] === true);
      notify("어드민 등록 완료! 페이지를 새로고침 해주세요.");
    } catch (e) {
      notify("실패: " + (e as Error).message, "err");
    }
  }

  async function loadUsers() {
    setListLoading(true);
    try {
      const data = await post<{ users: AdminUser[]; defaultLimit: number }>("adminGetUsers", {});
      setUsers(data.users);
      setDefaultLimit(data.defaultLimit);
    } catch (e) {
      notify("유저 목록 불러오기 실패: " + (e as Error).message, "err");
    } finally {
      setListLoading(false);
    }
  }

  async function toggleDisabled(u: AdminUser) {
    try {
      await post("adminSetUserDisabled", { targetUid: u.uid, disabled: !u.disabled });
      setUsers((prev) => prev.map((x) => (x.uid === u.uid ? { ...x, disabled: !u.disabled } : x)));
      notify(`${u.displayName || u.email} — ${!u.disabled ? "차단" : "해제"} 완료`);
    } catch (e) {
      notify("실패: " + (e as Error).message, "err");
    }
  }

  async function setLimit(u: AdminUser, limit: number | null) {
    await post("adminSetUserLimit", { targetUid: u.uid, customLimit: limit });
    setUsers((prev) => prev.map((x) => (x.uid === u.uid ? { ...x, customLimit: limit } : x)));
    notify(`${u.displayName || u.email} — 한도 ${limit === null ? "기본값 복원" : limit + "회로 변경"} 완료`);
  }

  // ── 로딩 중 ──
  if (authLoading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <p className="text-gray-400 text-sm animate-pulse">인증 확인 중...</p>
      </div>
    );
  }

  // ── 비로그인 ──
  if (!user) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="bg-white rounded-2xl p-8 shadow-sm text-center space-y-4 max-w-xs w-full">
          <p className="text-2xl font-bold text-gray-900">LYRA Admin</p>
          <p className="text-gray-400 text-sm">관리자 계정으로 로그인하세요</p>
          <button
            onClick={signInWithGoogle}
            className="flex items-center gap-2 mx-auto bg-white border border-gray-200 rounded-xl px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 shadow-sm transition-all"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            Google로 로그인
          </button>
        </div>
      </div>
    );
  }

  // ── 어드민 아님 ──
  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="bg-white rounded-2xl p-8 shadow-sm text-center space-y-4 max-w-sm w-full">
          <p className="text-4xl">🔒</p>
          <p className="text-xl font-bold text-gray-900">접근 권한 없음</p>
          <p className="text-sm text-gray-500">{user.email}</p>
          <p className="text-xs text-gray-400">이 계정에는 어드민 권한이 없습니다.</p>
          <div className="border-t border-gray-100 pt-4 space-y-2">
            <p className="text-[11px] text-gray-400">시스템에 어드민이 아직 없는 경우에만 최초 1회 등록 가능합니다.</p>
            <button
              onClick={handleMakeMeAdmin}
              className="text-xs text-blue-500 underline hover:text-blue-700"
            >
              최초 어드민으로 등록
            </button>
          </div>
          {message && (
            <p className={`text-xs font-semibold ${message.type === "err" ? "text-red-500" : "text-green-600"}`}>
              {message.text}
            </p>
          )}
          <button
            onClick={() => auth.signOut()}
            className="text-xs text-gray-400 hover:text-gray-600"
          >
            로그아웃
          </button>
        </div>
      </div>
    );
  }

  // ── 어드민 대시보드 ──
  return (
    <div className="min-h-screen bg-gray-100 p-6">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* 헤더 */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">LYRA Admin</h1>
            <p className="text-sm text-gray-400">{user.email}</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={loadUsers}
              disabled={listLoading}
              className="bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-blue-700 disabled:opacity-40 transition-colors"
            >
              {listLoading ? "불러오는 중..." : "유저 목록 새로고침"}
            </button>
            <button
              onClick={() => { auth.signOut(); window.location.href = "/"; }}
              className="bg-gray-200 text-gray-700 px-4 py-2 rounded-xl text-sm font-semibold hover:bg-gray-300 transition-colors"
            >
              로그아웃
            </button>
          </div>
        </div>

        {/* 알림 메시지 */}
        {message && (
          <div className={`rounded-xl p-3 text-sm font-semibold ${message.type === "err" ? "bg-red-50 border border-red-200 text-red-700" : "bg-green-50 border border-green-200 text-green-700"}`}>
            {message.text}
          </div>
        )}

        {/* 통계 요약 */}
        {users.length > 0 && (
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl p-4 shadow-sm text-center">
              <p className="text-2xl font-bold text-gray-900">{users.length}</p>
              <p className="text-xs text-gray-400 mt-1">전체 유저</p>
            </div>
            <div className="bg-white rounded-2xl p-4 shadow-sm text-center">
              <p className="text-2xl font-bold text-blue-600">
                {users.reduce((s, u) => s + u.todayCount, 0)}
              </p>
              <p className="text-xs text-gray-400 mt-1">오늘 분석 총합</p>
            </div>
            <div className="bg-white rounded-2xl p-4 shadow-sm text-center">
              <p className="text-2xl font-bold text-red-500">{users.filter((u) => u.disabled).length}</p>
              <p className="text-xs text-gray-400 mt-1">차단된 유저</p>
            </div>
          </div>
        )}

        {/* 유저 테이블 */}
        {users.length === 0 ? (
          <div className="bg-white rounded-2xl p-16 text-center shadow-sm space-y-3">
            <p className="text-4xl">👥</p>
            <p className="text-gray-400 text-sm">유저 목록 새로고침을 눌러주세요</p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500">유저</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-gray-500">오늘 사용</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-gray-500">일일 한도</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-gray-500">상태</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-gray-500">권한</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-gray-500">액션</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {users.map((u) => {
                  const effectiveLimit = u.customLimit !== null ? u.customLimit : defaultLimit;
                  const isOverLimit = u.todayCount >= effectiveLimit;
                  return (
                    <tr key={u.uid} className={u.disabled ? "bg-red-50 opacity-70" : ""}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {u.photoURL ? (
                            <img src={u.photoURL} alt="" className="w-8 h-8 rounded-full border border-gray-100" />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center text-gray-400 text-sm">
                              {(u.displayName || u.email)[0]?.toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-medium text-gray-900 text-xs leading-tight truncate max-w-[140px]">
                              {u.displayName || "이름 없음"}
                            </p>
                            <p className="text-[11px] text-gray-400 truncate max-w-[140px]">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`font-bold ${isOverLimit ? "text-red-500" : "text-gray-800"}`}>
                          {u.todayCount}
                        </span>
                        <span className="text-gray-300 text-xs"> / {effectiveLimit}</span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <LimitCell u={u} defaultLimit={defaultLimit} onSave={setLimit} />
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`text-[11px] px-2 py-1 rounded-full font-semibold ${u.disabled ? "bg-red-100 text-red-600" : "bg-green-100 text-green-600"}`}>
                          {u.disabled ? "차단" : "정상"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        {u.isAdmin && (
                          <span className="text-[11px] px-2 py-1 rounded-full font-semibold bg-purple-100 text-purple-600">
                            어드민
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {!u.isAdmin && (
                          <button
                            onClick={() => toggleDisabled(u)}
                            className={`text-xs px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                              u.disabled
                                ? "bg-green-100 text-green-700 hover:bg-green-200"
                                : "bg-red-100 text-red-700 hover:bg-red-200"
                            }`}
                          >
                            {u.disabled ? "해제" : "차단"}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
