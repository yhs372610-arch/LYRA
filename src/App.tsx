import React, { useEffect, useRef, useState } from "react";
import { analyzeStyleImage } from "./lib/gemini";
import {
  generateOutfitImageVertexAI,
  generateHairStyleImage,
  generateItemImage,
} from "./lib/vertexai";
import type {
  LyraSuccessResponse,
  LyraHair,
  LyraFashion,
  LyraItems,
  AnalyzeParams,
} from "./types/gemini";
import { auth, db } from "./lib/firebase";
import { signInWithGoogle, signOutUser, isInAppBrowser, handleRedirectResult } from "./lib/auth";
import { onAuthStateChanged, type User } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import {
  saveAnalysis,
  loadAnalysisHistory,
  updateAnalysisImages,
  uploadAnalysisImages,
  type AnalysisRecord,
} from "./lib/history";
import { loadProfile, saveProfile } from "./lib/profile";
import type { UserProfileData } from "./types/profile";
import {
  AGE_GROUPS, LIFESTYLES, HAIR_LENGTH_MAP,
  HAIR_TEXTURES, HAIR_DAMAGES, STYLING_EFFORTS, BANGS_PREF_OPTIONS,
  type BangsPref,
  STYLE_TENDENCY_OPTIONS, type StyleTendency,
  AVOID_HAIR_OPTIONS, AVOID_FASHION_OPTIONS,
  type AgeGroup, type Lifestyle, type HairTexture, type HairDamage, type StylingEffort,
} from "./types/profile";
import {
  trackUploadPhoto,
  trackSelectTPO,
  trackAnalyzeStart,
  trackAnalyzeComplete,
  trackAnalyzeError,
  trackShareCard,
  trackShareX,
  trackShareLinkCopy,
  trackProfileOpen,
  trackProfileSave,
  trackPersonalColorCorrect,
} from "./lib/analytics";

const DAILY_LIMIT = 5;

// ------------------------------------------------------------
// LYRA 코드 생성 — 퍼스널 컬러 × 얼굴형 × 체형
// Z세대 "패션 DNA" 코드 (예: #SC-E-SL)
// ------------------------------------------------------------
const PC_CODE: Record<string, string> = {
  "봄 웜": "SW", "여름 쿨": "SC", "가을 웜": "AW", "겨울 쿨": "WC",
};
const FACE_CODE: Record<string, string> = {
  "달걀형": "E", "둥근형": "R", "각진형": "S", "긴형": "L", "하트형": "H",
};
const BODY_CODE: Record<string, string> = {
  "슬림형": "SL", "통통형": "PL", "근육형": "MS",
  "상체발달형": "UB", "하체발달형": "LB", "평균형": "AV",
};

function generateLyraCode(
  personalColor: string,
  faceShape: string,
  bodyType?: string | null
): string {
  const pc = PC_CODE[personalColor] ?? personalColor.slice(0, 2).toUpperCase();
  const face = FACE_CODE[faceShape] ?? faceShape.slice(0, 1).toUpperCase();
  const body = bodyType ? `-${BODY_CODE[bodyType] ?? bodyType.slice(0, 2).toUpperCase()}` : "";
  return `#${pc}-${face}${body}`;
}

function getTodayKST(): string {
  const now = new Date();
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

// ------------------------------------------------------------
// 시나리오 목록
// ------------------------------------------------------------
const SCENARIOS: { label: string; category: string; sub_category: string }[] = [
  // 출근
  { label: "출근 — 레벨 1 (보수적)",    category: "출근",       sub_category: "레벨 1 (보수적)" },
  { label: "출근 — 레벨 2 (세미 보수)", category: "출근",       sub_category: "레벨 2 (세미 보수)" },
  { label: "출근 — 레벨 3 (자율적)",    category: "출근",       sub_category: "레벨 3 (자율적)" },
  { label: "출근 — 중요 미팅/발표",     category: "출근",       sub_category: "중요 미팅/발표" },
  // 데이트
  { label: "데이트 — 소개팅 첫 만남 (카페)", category: "데이트", sub_category: "소개팅 첫 만남" },
  { label: "데이트 — 소개팅 재회",           category: "데이트", sub_category: "소개팅 재회" },
  { label: "데이트 — 저녁 레스토랑",         category: "데이트", sub_category: "저녁 레스토랑 데이트" },
  { label: "데이트 — 커플 나들이 (야외/공원)", category: "데이트", sub_category: "커플 나들이" },
  { label: "데이트 — 기념일/특별한 날",       category: "데이트", sub_category: "기념일/특별한 날" },
  // 데일리
  { label: "데일리 — 주말 외출",         category: "데일리",     sub_category: "주말 데일리룩" },
  { label: "데일리 — 홈웨어/카페 재택",  category: "데일리",     sub_category: "홈웨어/카페 재택" },
  // 파티/이벤트
  { label: "파티/이벤트 — 친구 생일파티",  category: "파티/이벤트", sub_category: "친구 생일파티" },
  { label: "파티/이벤트 — 클럽/나이트라이프", category: "파티/이벤트", sub_category: "클럽/나이트라이프" },
  { label: "파티/이벤트 — 웨딩 하객룩",    category: "파티/이벤트", sub_category: "웨딩 하객룩" },
  // 야외/액티비티
  { label: "야외/액티비티 — 캠핑/피크닉",      category: "야외/액티비티", sub_category: "캠핑/피크닉" },
  { label: "야외/액티비티 — 스포츠/운동 데이트", category: "야외/액티비티", sub_category: "스포츠/운동 데이트" },
  { label: "야외/액티비티 — 페스티벌/콘서트",   category: "야외/액티비티", sub_category: "페스티벌/콘서트" },
  // 격식/공식
  { label: "격식 — 면접/첫 출근",              category: "격식/공식", sub_category: "면접/첫 출근" },
  { label: "격식 — 비즈니스 접대/클라이언트",   category: "격식/공식", sub_category: "비즈니스 접대" },
  { label: "격식 — 졸업식/입학식",             category: "격식/공식", sub_category: "졸업식/입학식" },
  // 여행
  { label: "여행 — 해외여행/공항패션", category: "여행", sub_category: "공항패션" },
  { label: "여행 — 리조트/바캉스",     category: "여행", sub_category: "리조트/바캉스" },
  // SNS/콘텐츠
  { label: "SNS — 인스타 피드/사진 촬영", category: "SNS/콘텐츠", sub_category: "인스타 피드/사진 촬영" },
  { label: "SNS — 유튜브/영상 출연",     category: "SNS/콘텐츠", sub_category: "유튜브/영상 출연" },
];

// TPO 카테고리 (2-Step UI용)
const TPO_CATEGORIES = [
  { id: "출근",       label: "출근",   emoji: "💼" },
  { id: "데이트",     label: "데이트", emoji: "💕" },
  { id: "데일리",     label: "데일리", emoji: "☀️" },
  { id: "파티/이벤트", label: "파티",  emoji: "🎉" },
  { id: "야외/액티비티", label: "야외활동", emoji: "🌿" },
  { id: "격식/공식",  label: "격식",   emoji: "🎓" },
  { id: "여행",       label: "여행",   emoji: "✈️" },
  { id: "SNS/콘텐츠", label: "SNS",    emoji: "📸" },
];

// ------------------------------------------------------------
// 패션 스타일 취향 목록 (성별별)
// ------------------------------------------------------------
const FASHION_STYLES: Record<
  "남성" | "여성",
  { id: string; label: string; emoji: string; desc: string }[]
> = {
  남성: [
    { id: "minimal",          label: "미니멀",        emoji: "🤍", desc: "심플·클린라인" },
    { id: "casual",           label: "캐주얼",        emoji: "👟", desc: "편안·자연스러운" },
    { id: "americasual",      label: "아메카지",      emoji: "🧢", desc: "미국식 빈티지 캐주얼" },
    { id: "street",           label: "스트릿",        emoji: "🔥", desc: "트렌디·그래픽" },
    { id: "business_casual",  label: "비즈니스 캐주얼", emoji: "💼", desc: "세련된 오피스룩" },
    { id: "cleanfit",         label: "클린핏",        emoji: "✨", desc: "타이트·정갈한 라인" },
    { id: "workwear",         label: "워크웨어",      emoji: "🛠️", desc: "실용적·유틸리티" },
    { id: "sporty",           label: "스포티",        emoji: "⚡", desc: "액티브·아스레저" },
  ],
  여성: [
    { id: "minimal",   label: "미니멀",   emoji: "🤍", desc: "심플·모던" },
    { id: "feminine",  label: "페미닌",   emoji: "🌸", desc: "우아·여성스러운" },
    { id: "casual",    label: "캐주얼",   emoji: "👟", desc: "편안·자연스러운" },
    { id: "street",    label: "스트릿",   emoji: "🔥", desc: "트렌디·개성있는" },
    { id: "romantic",  label: "로맨틱",   emoji: "🌹", desc: "달콤·사랑스러운" },
    { id: "vintage",   label: "빈티지",   emoji: "📷", desc: "레트로·클래식" },
    { id: "chic",      label: "시크",     emoji: "🖤", desc: "도회적·세련된" },
    { id: "girlish",   label: "걸리시",   emoji: "🎀", desc: "큐트·발랄한" },
  ],
};

// ------------------------------------------------------------
// 성별 테마
// ------------------------------------------------------------
const GENDER_THEME = {
  남성: {
    bg: "bg-[#7A8FA6]", bgHover: "hover:bg-[#6A7F96]",
    bgLight: "bg-[#7A8FA6]/10", border: "border-[#7A8FA6]/40",
    text: "text-[#7A8FA6]", textDark: "text-[#4A6070]",
    ring: "focus:ring-[#7A8FA6]/40",
    selectedBtn: "bg-[#7A8FA6] text-white border-[#7A8FA6]",
    styleChip: "bg-[#7A8FA6] text-white border-[#7A8FA6]",
    uploadHover: "hover:border-[#7A8FA6]",
    fashionIcon: "👔",
  },
  여성: {
    bg: "bg-[#C8847A]", bgHover: "hover:bg-[#B87470]",
    bgLight: "bg-[#C8847A]/10", border: "border-[#C8847A]/40",
    text: "text-[#C8847A]", textDark: "text-[#8A5450]",
    ring: "focus:ring-[#C8847A]/40",
    selectedBtn: "bg-[#C8847A] text-white border-[#C8847A]",
    styleChip: "bg-[#C8847A] text-white border-[#C8847A]",
    uploadHover: "hover:border-[#C8847A]",
    fashionIcon: "👗",
  },
} as const;

const DEFAULT_THEME = GENDER_THEME["남성"];

// ------------------------------------------------------------
// 유틸
// ------------------------------------------------------------
function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * 이미지를 Canvas로 JPEG 변환 + 리사이즈 (API 전송용)
 * - HEIC/PNG/WebP → image/jpeg 정규화 (iOS file.type="" 버그 대응)
 * - EXIF Orientation 자동 보정 (모바일 카메라 사진 90° 회전 버그 수정)
 * - 최대 1600px로 축소 (모바일 대용량 사진 대응)
 * - 반환: { base64, mimeType: "image/jpeg" }
 */
async function compressToJpeg(file: File, maxSide = 1600, quality = 0.85): Promise<{ base64: string; mimeType: "image/jpeg" }> {
  try {
    // createImageBitmap with imageOrientation:'from-image' → EXIF 회전 자동 반영
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    let { width: w, height: h } = bitmap;
    if (Math.max(w, h) > maxSide) {
      const r = maxSide / Math.max(w, h);
      w = Math.round(w * r);
      h = Math.round(h * r);
    }
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    return { base64: dataUrl.split(",")[1], mimeType: "image/jpeg" };
  } catch {
    // createImageBitmap 미지원 환경 폴백 (구형 브라우저)
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        let { width: w, height: h } = img;
        if (Math.max(w, h) > maxSide) {
          const r = maxSide / Math.max(w, h);
          w = Math.round(w * r);
          h = Math.round(h * r);
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d")!.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        resolve({ base64: dataUrl.split(",")[1], mimeType: "image/jpeg" });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        fileToBase64(file).then(b64 => resolve({ base64: b64, mimeType: "image/jpeg" })).catch(reject);
      };
      img.src = url;
    });
  }
}

// ------------------------------------------------------------
// 공통 스켈레톤
// ------------------------------------------------------------
function ImageSkeleton({
  aspectRatio = "aspect-[3/4]",
  message = "이미지 생성 중...",
}: {
  aspectRatio?: string;
  message?: string;
}) {
  return (
    <div
      className={`w-full ${aspectRatio} bg-gray-100 animate-pulse rounded-xl flex items-center justify-center`}
    >
      <p className="text-xs text-gray-400">{message}</p>
    </div>
  );
}

// ------------------------------------------------------------
// LYRA 코드 배지 — 복사 기능 포함
// ------------------------------------------------------------
function LyraCodeBadge({ code }: { code: string }) {
  const [copied, setCopied] = React.useState(false);
  function handleCopy() {
    navigator.clipboard?.writeText(`나의 패션 DNA: ${code} ✨ lyra-491003.web.app`).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }
  return (
    <button
      onClick={handleCopy}
      title="클릭해서 코드 복사"
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border-2 border-dashed border-[#C9A96E] bg-[#C9A96E]/10 hover:bg-[#C9A96E]/20 transition-all group"
    >
      <span className="text-xs font-bold text-[#8A6A30] tracking-wider">{code}</span>
      <span className="text-[10px] text-[#C9A96E] group-hover:text-[#8A6A30] transition-colors">
        {copied ? "✓ 복사됨" : "복사"}
      </span>
    </button>
  );
}

// ------------------------------------------------------------
// 섹션 헤더
// ------------------------------------------------------------
function SectionHeader({
  icon,
  title,
  accent,
  badge,
}: {
  icon: string;
  title: string;
  accent: string;
  badge?: string;
}) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <span className="text-xl">{icon}</span>
      <h3 className={`font-bold text-base ${accent}`}>{title}</h3>
      {badge && (
        <span className="ml-auto text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">
          {badge}
        </span>
      )}
    </div>
  );
}

// ------------------------------------------------------------
// 레이어 1 — 헤어 카드
// ------------------------------------------------------------
function HairCard({
  hair,
  imageUrl,
  imageLoading,
  synthesized,
}: {
  hair: LyraHair;
  imageUrl: string | null;
  imageLoading: boolean;
  synthesized: boolean;
}) {
  const [tab, setTab] = React.useState<"best" | "second" | "worst">("best");
  const tabs = [
    { key: "best" as const, label: "BEST" },
    ...(hair.second_best ? [{ key: "second" as const, label: "2ND" }] : []),
    ...(hair.worst ? [{ key: "worst" as const, label: "AVOID" }] : []),
  ];
  return (
    <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm">
      {/* 헤어 이미지 영역 */}
      {(imageLoading || imageUrl) && (
        <div className="p-4 pb-0 relative">
          {imageLoading ? (
            <ImageSkeleton aspectRatio="aspect-[4/5]" message="헤어스타일 이미지 생성 중..." />
          ) : (
            imageUrl && (
              <>
                <img
                  src={imageUrl}
                  alt="추천 헤어스타일 참고 이미지"
                  className="w-full rounded-xl object-cover"
                />
                <span className="absolute top-3 right-3 bg-black/50 text-white text-[10px] px-2 py-1 rounded-full">
                  {synthesized ? "헤어 합성 미리보기" : "추천 헤어스타일 참고"}
                </span>
              </>
            )
          )}
        </div>
      )}
      <div className="p-5">
        <SectionHeader icon="✂️" title="헤어스타일 레이어" accent="text-amber-600" badge="Layer 1" />
        {/* 탭 버튼 */}
        {tabs.length > 1 && (
          <div className="flex gap-1 mb-3">
            {tabs.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`px-3 py-1 rounded-full text-xs font-bold border transition-all ${
                  tab === t.key
                    ? t.key === "worst"
                      ? "bg-red-100 border-red-300 text-red-700"
                      : t.key === "second"
                      ? "bg-blue-100 border-blue-300 text-blue-700"
                      : "bg-amber-100 border-amber-300 text-amber-700"
                    : "bg-gray-50 border-gray-200 text-gray-400"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
        {/* BEST */}
        {tab === "best" && (
          <>
            <p className="font-semibold text-gray-900 mb-1">{hair.style_name}</p>
            <p className="text-sm text-gray-600 mb-3">{hair.action_plan}</p>
            <p className="text-sm text-amber-700 italic bg-amber-50 rounded-xl px-3 py-2">
              💡 {hair.wow_reason}
            </p>
          </>
        )}
        {/* 2ND BEST */}
        {tab === "second" && hair.second_best && (
          <>
            <p className="font-semibold text-blue-800 mb-1">{hair.second_best.style_name}</p>
            <p className="text-sm text-blue-700 italic bg-blue-50 rounded-xl px-3 py-2">
              ✨ {hair.second_best.why}
            </p>
          </>
        )}
        {/* WORST (AVOID) */}
        {tab === "worst" && hair.worst && (
          <>
            <p className="font-semibold text-red-800 mb-1 line-through decoration-red-400">{hair.worst.style_name}</p>
            <p className="text-sm text-red-700 italic bg-red-50 rounded-xl px-3 py-2">
              ⚠️ {hair.worst.why}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// 레이어 2 — 패션 카드
// ------------------------------------------------------------
function FashionCard({
  fashion,
  fashionIcon,
  imageUrl,
  imageLoading,
  synthesized,
}: {
  fashion: LyraFashion;
  fashionIcon: string;
  imageUrl: string | null;
  imageLoading: boolean;
  synthesized: boolean;
}) {
  const [tab, setTab] = React.useState<"best" | "second" | "worst">("best");
  const tabs = [
    { key: "best" as const, label: "BEST" },
    ...(fashion.second_best ? [{ key: "second" as const, label: "2ND" }] : []),
    ...(fashion.worst ? [{ key: "worst" as const, label: "AVOID" }] : []),
  ];
  return (
    <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm">
      {/* 코디 이미지 */}
      {(imageLoading || imageUrl) && (
        <div className="relative">
          {imageLoading ? (
            <div className="p-4 pb-0">
              <ImageSkeleton aspectRatio="aspect-[3/4]" message="코디 이미지 생성 중..." />
            </div>
          ) : (
            imageUrl && (
              <>
                <img src={imageUrl} alt="코디 참고 이미지" className="w-full object-contain" />
                <span className="absolute top-3 right-3 bg-black/50 text-white text-[10px] px-2 py-1 rounded-full">
                  {synthesized ? "내 사진 기반 패션 합성" : "참고 코디 이미지"}
                </span>
              </>
            )
          )}
        </div>
      )}
      <div className="p-5">
        <SectionHeader
          icon={fashionIcon}
          title="메인 패션 레이어"
          accent="text-gray-700"
          badge="Layer 2"
        />
        {/* 탭 버튼 */}
        {tabs.length > 1 && (
          <div className="flex gap-1 mb-3">
            {tabs.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`px-3 py-1 rounded-full text-xs font-bold border transition-all ${
                  tab === t.key
                    ? t.key === "worst"
                      ? "bg-red-100 border-red-300 text-red-700"
                      : t.key === "second"
                      ? "bg-blue-100 border-blue-300 text-blue-700"
                      : "bg-[#C9A96E]/20 border-[#C9A96E] text-[#8A6A30]"
                    : "bg-gray-50 border-gray-200 text-gray-400"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}
        {/* BEST */}
        {tab === "best" && (
          <>
            <p className="font-semibold text-gray-900 mb-3">{fashion.style_name}</p>
            <ul className="space-y-1.5 mb-3">
              {fashion.items.map((item, i) => (
                <li key={i} className="text-sm text-gray-700 flex gap-2">
                  <span className="text-gray-300 mt-px">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <p className="text-sm text-[#8A6A30] italic bg-[#C9A96E]/10 rounded-xl px-3 py-2">
              ✨ {fashion.wow_reason}
            </p>
          </>
        )}
        {/* 2ND BEST */}
        {tab === "second" && fashion.second_best && (
          <>
            <p className="font-semibold text-blue-800 mb-1">{fashion.second_best.style_name}</p>
            <p className="text-sm text-blue-700 italic bg-blue-50 rounded-xl px-3 py-2">
              ✨ {fashion.second_best.why}
            </p>
          </>
        )}
        {/* WORST (AVOID) */}
        {tab === "worst" && fashion.worst && (
          <>
            <p className="font-semibold text-red-800 mb-1 line-through decoration-red-400">{fashion.worst.style_name}</p>
            <p className="text-sm text-red-700 italic bg-red-50 rounded-xl px-3 py-2">
              ⚠️ {fashion.worst.why}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// 레이어 3 — 아이템 카드 (개별 이미지 그리드)
// ------------------------------------------------------------
function ItemsCard({
  items,
  itemImages,
  itemImagesLoading,
}: {
  items: LyraItems;
  itemImages: (string | null)[];
  itemImagesLoading: boolean;
}) {
  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm">
      <SectionHeader icon="💎" title="포인트 아이템 레이어" accent="text-emerald-600" badge="Layer 3" />

      {/* 아이템 이미지 그리드 */}
      <div className="grid grid-cols-3 gap-3 mb-4">
        {items.point_items.map((item, i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <div className="rounded-xl overflow-hidden bg-gray-50 border border-gray-100 aspect-square">
              {itemImagesLoading ? (
                <div className="w-full h-full flex items-center justify-center animate-pulse">
                  <span className="text-gray-300 text-xs">생성 중</span>
                </div>
              ) : itemImages[i] ? (
                <img
                  src={itemImages[i]!}
                  alt={item}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <span className="text-2xl">💎</span>
                </div>
              )}
            </div>
            <p className="text-[11px] text-gray-600 leading-tight text-center">{item}</p>
          </div>
        ))}
      </div>

      <p className="text-sm text-emerald-700 italic bg-emerald-50 rounded-xl px-3 py-2">
        💡 {items.wow_reason}
      </p>
    </div>
  );
}

// ------------------------------------------------------------
// 퍼스널 컬러 자가진단 퀴즈
// ------------------------------------------------------------
const MAIN_QUESTIONS = [
  {
    q: "손목 안쪽 혈관이 어떤 색인가요?",
    hint: "손목을 뒤집어 혈관 색을 자세히 확인해 주세요",
    warm: { label: "초록빛", emoji: "🟢" },
    cool: { label: "파란·보라빛", emoji: "🔵" },
  },
  {
    q: "금·은 액세서리 중 더 잘 어울리는 건?",
    hint: "얼굴 옆에 대거나 착용해 비교해 보세요",
    warm: { label: "골드가 잘 어울려요", emoji: "✨" },
    cool: { label: "실버가 잘 어울려요", emoji: "💎" },
  },
  {
    q: "햇볕에 오래 있으면?",
    hint: "여름 야외 활동 후를 떠올려 보세요",
    warm: { label: "갈색으로 잘 탄다", emoji: "🤎" },
    cool: { label: "빨갛게 타거나 잘 안 탄다", emoji: "❤️" },
  },
];

const SUB_QUESTIONS = {
  warm: {
    q: "피부 톤이 어떤 느낌인가요?",
    hint: "평소 피부 베이스 톤을 생각해 보세요",
    options: [
      { label: "밝고 투명한 복숭아·살구빛", emoji: "🍑", result: "봄 웜" },
      { label: "깊고 풍부한 황금·올리브빛", emoji: "🍂", result: "가을 웜" },
    ],
  },
  cool: {
    q: "피부 인상이 어떤 편인가요?",
    hint: "전체적인 피부 이미지를 떠올려 보세요",
    options: [
      { label: "밝고 부드러운 핑크·라벤더빛", emoji: "🌸", result: "여름 쿨" },
      { label: "차갑고 선명한 강한 대비", emoji: "❄️", result: "겨울 쿨" },
    ],
  },
};

// ------------------------------------------------------------
// 로그인 전 샘플 미리보기
// ------------------------------------------------------------
const SAMPLE_RESULT = {
  lyraCode: "#SC-E-SL",
  personalColor: "여름 쿨",
  faceShape: "달걀형",
  bodyType: "슬림형",
  personalColorDesc: "주인님의 피부는 블루베이스 쿨톤. 라벤더·파우더 블루·로즈가 안색을 한층 맑게 만들어 줍니다.",
  hair: { style_name: "버터플라이 컷", action_plan: "앞머리 없이 이마를 열고, 레이어드로 얼굴 옆선을 날렵하게" },
  fashion: { style_name: "오버핏 블레이저 + 미니 코디", items: ["크림 화이트 오버핏 블레이저", "블랙 미니 스커트", "화이트 로퍼"] },
  items: ["실버 얇은 체인 목걸이", "파우더 블루 미니 백", "선명한 로즈 립"],
};

function SamplePreview({ onLogin, signingIn }: { onLogin: () => void; signingIn: boolean }) {
  return (
    <div className="space-y-3">
      {/* 샘플 배지 */}
      <div className="flex items-center gap-2 px-4 py-2.5 bg-[#C9A96E]/10 border border-[#C9A96E]/40 rounded-2xl">
        <span className="text-sm">✨</span>
        <p className="text-xs font-semibold text-[#8A6A30] flex-1">아래는 LYRA 분석 샘플입니다. 내 사진으로 분석하면 나만의 결과가 나와요.</p>
      </div>

      {/* 샘플 리포트 카드 */}
      <div className="bg-white border-2 border-dashed border-[#C9A96E]/40 rounded-2xl p-5 space-y-4 relative overflow-hidden">
        {/* 블러 오버레이 — 하단 1/3 */}
        <div className="absolute bottom-0 left-0 right-0 h-28 bg-gradient-to-t from-white via-white/90 to-transparent z-10 flex items-end justify-center pb-4">
          <button
            onClick={onLogin}
            disabled={signingIn}
            className="flex items-center gap-2 bg-[#1C1C1E] hover:bg-[#C9A96E] text-white text-sm font-bold px-5 py-2.5 rounded-xl shadow-md transition-all disabled:opacity-60"
          >
            {signingIn ? (
              <span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : "✦"}
            {signingIn ? "로그인 중..." : "내 결과 보기 — 무료 시작"}
          </button>
        </div>

        {/* LYRA 코드 */}
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest">샘플 분석 리포트</p>
          <span className="px-3 py-1 rounded-full border-2 border-dashed border-[#C9A96E] bg-[#C9A96E]/10 text-xs font-bold text-[#8A6A30] tracking-wider">
            {SAMPLE_RESULT.lyraCode}
          </span>
        </div>

        {/* 분석 결과 */}
        <div className="flex flex-wrap gap-3">
          {[
            { label: "퍼스널 컬러", value: SAMPLE_RESULT.personalColor },
            { label: "얼굴형", value: SAMPLE_RESULT.faceShape },
            { label: "체형", value: SAMPLE_RESULT.bodyType },
          ].map(({ label, value }) => (
            <div key={label} className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-gray-400">{label}</span>
              <span className="text-sm font-bold text-gray-800">{value}</span>
            </div>
          ))}
        </div>
        <p className="text-sm text-gray-500 italic">{SAMPLE_RESULT.personalColorDesc}</p>

        {/* 헤어 */}
        <div className="border-t border-gray-100 pt-3 space-y-1">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">✂ HAIR — Layer 1</p>
          <p className="font-bold text-gray-800">{SAMPLE_RESULT.hair.style_name}</p>
          <p className="text-xs text-gray-500">{SAMPLE_RESULT.hair.action_plan}</p>
        </div>

        {/* 패션 */}
        <div className="border-t border-gray-100 pt-3 space-y-1">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">👗 FASHION — Layer 2</p>
          <p className="font-bold text-gray-800">{SAMPLE_RESULT.fashion.style_name}</p>
          <ul className="space-y-0.5">
            {SAMPLE_RESULT.fashion.items.map((item, i) => (
              <li key={i} className="text-xs text-gray-500 flex gap-1.5"><span className="text-gray-300">•</span>{item}</li>
            ))}
          </ul>
        </div>

        {/* 아이템 */}
        <div className="border-t border-gray-100 pt-3 space-y-1">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">💎 ITEMS — Layer 3</p>
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_RESULT.items.map((item, i) => (
              <span key={i} className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">{item}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function PersonalColorQuiz({
  onComplete,
  onClose,
}: {
  onComplete: (color: string) => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState(0);
  const [scores, setScores] = useState({ warm: 0, cool: 0 });

  function handleMain(type: "warm" | "cool") {
    const next = { ...scores, [type]: scores[type] + 1 };
    setScores(next);
    setStep(step + 1);
  }

  function handleSub(result: string) {
    onComplete(result);
  }

  const progress = Math.round(((step) / 4) * 100);

  return (
    <div className="border border-blue-100 bg-blue-50 rounded-2xl p-4 space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-blue-600">퍼스널 컬러 자가진단</p>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-sm">✕</button>
      </div>

      {/* 진행 바 */}
      <div className="w-full bg-blue-100 rounded-full h-1.5">
        <div
          className="bg-blue-400 h-1.5 rounded-full transition-all duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>
      <p className="text-[10px] text-blue-400 text-right -mt-2">{step} / 4</p>

      {step < 3 ? (
        /* 1~3번 질문: 웜/쿨 판정 */
        <div className="space-y-3">
          <div>
            <p className="font-semibold text-gray-800 text-sm">{MAIN_QUESTIONS[step].q}</p>
            <p className="text-xs text-gray-400 mt-0.5">{MAIN_QUESTIONS[step].hint}</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => handleMain("warm")}
              className="flex flex-col items-center gap-1 bg-white border-2 border-gray-200 rounded-xl py-3 hover:border-orange-300 hover:bg-orange-50 transition-colors"
            >
              <span className="text-2xl">{MAIN_QUESTIONS[step].warm.emoji}</span>
              <span className="text-xs font-medium text-gray-700">{MAIN_QUESTIONS[step].warm.label}</span>
            </button>
            <button
              onClick={() => handleMain("cool")}
              className="flex flex-col items-center gap-1 bg-white border-2 border-gray-200 rounded-xl py-3 hover:border-blue-300 hover:bg-blue-50 transition-colors"
            >
              <span className="text-2xl">{MAIN_QUESTIONS[step].cool.emoji}</span>
              <span className="text-xs font-medium text-gray-700">{MAIN_QUESTIONS[step].cool.label}</span>
            </button>
          </div>
        </div>
      ) : (
        /* 4번 질문: 봄/가을 또는 여름/겨울 세분화 */
        (() => {
          const toneType = scores.warm >= scores.cool ? "warm" : "cool";
          const sub = SUB_QUESTIONS[toneType];
          return (
            <div className="space-y-3">
              <div>
                <p className="text-xs font-semibold text-center mb-1">
                  {toneType === "warm" ? "☀️ 웜톤으로 나타났어요! 조금 더 확인해 볼게요." : "❄️ 쿨톤으로 나타났어요! 조금 더 확인해 볼게요."}
                </p>
                <p className="font-semibold text-gray-800 text-sm">{sub.q}</p>
                <p className="text-xs text-gray-400 mt-0.5">{sub.hint}</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {sub.options.map((opt) => (
                  <button
                    key={opt.result}
                    onClick={() => handleSub(opt.result)}
                    className="flex flex-col items-center gap-1 bg-white border-2 border-gray-200 rounded-xl py-3 hover:border-[#C9A96E] hover:bg-[#C9A96E]/5 transition-colors"
                  >
                    <span className="text-2xl">{opt.emoji}</span>
                    <span className="text-xs font-medium text-gray-700 text-center leading-tight px-1">{opt.label}</span>
                    <span className="text-[10px] font-semibold text-[#8A6A30]">{opt.result}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })()
      )}
    </div>
  );
}

// ------------------------------------------------------------
// ProfileModal — 프로필 설정 모달
// ------------------------------------------------------------
const PERSONAL_COLOR_OPTIONS = ["봄 웜", "여름 쿨", "가을 웜", "겨울 쿨"] as const;
const PERSONAL_COLOR_STYLE: Record<string, string> = {
  "봄 웜":  "bg-orange-100 border-orange-300 text-orange-700",
  "여름 쿨": "bg-blue-100 border-blue-300 text-blue-700",
  "가을 웜": "bg-amber-100 border-amber-400 text-amber-800",
  "겨울 쿨": "bg-slate-100 border-slate-400 text-slate-700",
};

function ProfileModal({
  initial,
  gender,
  onSave,
  onClose,
}: {
  initial: UserProfileData | null;
  gender: "남성" | "여성" | null;
  onSave: (p: UserProfileData) => void;
  onClose: () => void;
}) {
  const [personalColor, setPersonalColor] = useState<string | undefined>(initial?.personal_color);
  const [ageGroup, setAgeGroup] = useState<AgeGroup | undefined>(initial?.ageGroup);
  const [lifestyle, setLifestyle] = useState<Lifestyle | undefined>(initial?.lifestyle);
  const [hairLengthPref, setHairLengthPref] = useState<string | undefined>(initial?.hairLengthPref);
  const [bangsPref, setBangsPref] = useState<BangsPref | undefined>(initial?.bangsPref);
  const [styleTendency, setStyleTendency] = useState<StyleTendency | undefined>(initial?.styleTendency);
  const [hairTexture, setHairTexture] = useState<HairTexture | undefined>(initial?.hairTexture);
  const [hairDamage, setHairDamage] = useState<HairDamage | undefined>(initial?.hairDamage);
  const [stylingEffort, setStylingEffort] = useState<StylingEffort | undefined>(initial?.stylingEffort);
  const [avoidHair, setAvoidHair] = useState<string[]>(initial?.avoidHair ?? []);
  const [avoidFashion, setAvoidFashion] = useState<string[]>(initial?.avoidFashion ?? []);

  // 모달 열려 있는 동안 배경 스크롤 잠금
  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  const hairLengthOptions = HAIR_LENGTH_MAP[gender ?? "default"];

  function toggleAvoid(list: string[], setList: (v: string[]) => void, item: string) {
    setList(list.includes(item) ? list.filter((i) => i !== item) : [...list, item]);
  }

  // 칩 버튼 공용 스타일
  function chipCls(active: boolean, color: "gray" | "amber" | "red" = "gray") {
    const base = "px-3 py-1.5 rounded-full text-xs font-semibold border-2 transition-all";
    if (color === "amber")
      return `${base} ${active ? "bg-amber-500 border-amber-500 text-white" : "bg-white border-gray-200 text-gray-600 hover:border-amber-300"}`;
    if (color === "red")
      return `${base} ${active ? "bg-red-500 border-red-500 text-white" : "bg-white border-gray-200 text-gray-600 hover:border-red-300"}`;
    return `${base} ${active ? "bg-gray-900 border-gray-900 text-white" : "bg-white border-gray-200 text-gray-600 hover:border-gray-400"}`;
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl max-h-[90vh] flex flex-col shadow-2xl">

        {/* 헤더 */}
        <div className="flex items-start justify-between px-5 pt-5 pb-4 border-b border-gray-100">
          <div>
            <h2 className="font-bold text-gray-900 text-base">내 프로필</h2>
            <p className="text-xs text-gray-400 mt-0.5">설정한 내용이 분석에 자동 반영됩니다 · 언제든 수정 가능</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none mt-0.5">✕</button>
        </div>

        {/* 스크롤 영역 */}
        <div className="overflow-y-auto overscroll-contain flex-1 px-5 py-5 space-y-6">

          {/* ── 퍼스널 분석 결과 ── */}
          {(initial?.personal_color || initial?.face_shape) && (
            <div className="space-y-4">
              <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest">🎨 퍼스널 분석 결과</h3>

              {initial.personal_color !== undefined && (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-gray-600">퍼스널 컬러 <span className="font-normal text-gray-400">(분석 결과 · 직접 수정 가능)</span></p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PERSONAL_COLOR_OPTIONS.map((color) => {
                      const active = personalColor === color;
                      return (
                        <button
                          key={color}
                          onClick={() => setPersonalColor(active ? undefined : color)}
                          className={`px-3 py-2 rounded-xl border-2 text-xs font-semibold transition-all duration-150
                            ${active ? PERSONAL_COLOR_STYLE[color] + " shadow-sm" : "bg-gray-50 border-gray-200 text-gray-400 hover:border-gray-300"}`}
                        >
                          {active ? "✓ " : ""}{color}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {initial.face_shape && (
                <div className="flex items-center gap-2">
                  <p className="text-xs font-medium text-gray-600">얼굴형</p>
                  <span className="px-3 py-1 rounded-full bg-gray-100 text-gray-700 text-xs font-semibold border border-gray-200">
                    {initial.face_shape}
                  </span>
                  <span className="text-[10px] text-gray-400">마지막 분석 기준</span>
                </div>
              )}

              <div className="border-t border-gray-100" />
            </div>
          )}

          {/* ── 기본 정보 ── */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest">👤 기본 정보</h3>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-gray-600">나이대</p>
              <div className="flex flex-wrap gap-2">
                {AGE_GROUPS.map((age) => (
                  <button key={age} onClick={() => setAgeGroup(ageGroup === age ? undefined : age)}
                    className={chipCls(ageGroup === age)}>
                    {age}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-gray-600">직업 / 라이프스타일</p>
              <div className="grid grid-cols-3 gap-2">
                {LIFESTYLES.map((ls) => (
                  <button key={ls} onClick={() => setLifestyle(lifestyle === ls ? undefined : ls)}
                    className={`py-2 px-1 rounded-xl text-xs font-semibold border-2 transition-all text-center
                      ${lifestyle === ls ? "bg-gray-900 border-gray-900 text-white" : "bg-white border-gray-200 text-gray-600 hover:border-gray-400"}`}>
                    {ls}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-gray-600">스타일 성향 <span className="font-normal text-gray-400">(추천 방향)</span></p>
              <div className="flex gap-2">
                {STYLE_TENDENCY_OPTIONS.map((opt) => (
                  <button key={opt} onClick={() => setStyleTendency(styleTendency === opt ? undefined : opt)}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold border-2 transition-all
                      ${styleTendency === opt ? "bg-violet-500 border-violet-500 text-white" : "bg-white border-gray-200 text-gray-600 hover:border-violet-300"}`}>
                    {opt === "트렌디" ? "🔥 트렌디" : opt === "무난" ? "😊 무난" : "⚖️ 밸런스"}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-gray-400 mt-0.5">
                {styleTendency === "트렌디" ? "2026 최신 트렌드 스타일 위주로 추천합니다" :
                 styleTendency === "무난" ? "나이대에 잘 어울리는 안정적인 스타일로 추천합니다" :
                 styleTendency === "밸런스" ? "트렌디함과 무난함을 균형있게 추천합니다" :
                 "미선택 시 나이대·TPO 기준으로 자동 판단합니다"}
              </p>
            </div>
          </div>

          <div className="border-t border-gray-100" />

          {/* ── 헤어 선호 ── */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest">✂️ 헤어 선호</h3>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-gray-600">선호 머리 길이</p>
              {!gender && <p className="text-[10px] text-gray-400">분석 화면에서 성별을 선택하면 더 정확한 옵션이 표시됩니다</p>}
              <div className="flex flex-wrap gap-2">
                {hairLengthOptions.map((len) => (
                  <button key={len} onClick={() => setHairLengthPref(hairLengthPref === len ? undefined : len)}
                    className={chipCls(hairLengthPref === len, "amber")}>
                    {len}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-gray-600">앞머리 선호</p>
              <div className="flex gap-2">
                {BANGS_PREF_OPTIONS.map((opt) => (
                  <button key={opt} onClick={() => setBangsPref(bangsPref === opt ? undefined : opt)}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold border-2 transition-all
                      ${bangsPref === opt ? "bg-amber-500 border-amber-500 text-white" : "bg-white border-gray-200 text-gray-600 hover:border-amber-300"}`}>
                    {opt === "있음" ? "앞머리 있음" : opt === "없음" ? "앞머리 없음" : "상관없음"}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-gray-600">현재 모질</p>
              <div className="flex gap-2">
                {HAIR_TEXTURES.map((t) => (
                  <button key={t} onClick={() => setHairTexture(hairTexture === t ? undefined : t)}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold border-2 transition-all
                      ${hairTexture === t ? "bg-amber-500 border-amber-500 text-white" : "bg-white border-gray-200 text-gray-600 hover:border-amber-300"}`}>
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-gray-600">모발 상태</p>
              <div className="flex gap-2">
                {HAIR_DAMAGES.map((d) => (
                  <button key={d} onClick={() => setHairDamage(hairDamage === d ? undefined : d)}
                    className={`flex-1 py-1.5 rounded-xl text-xs font-semibold border-2 transition-all text-center leading-tight px-1
                      ${hairDamage === d ? "bg-amber-500 border-amber-500 text-white" : "bg-white border-gray-200 text-gray-600 hover:border-amber-300"}`}>
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-gray-600">스타일링 관리 난이도</p>
              <div className="grid grid-cols-3 gap-2">
                {STYLING_EFFORTS.map(({ label, desc }) => (
                  <button key={label} onClick={() => setStylingEffort(stylingEffort === label ? undefined : label)}
                    className={`py-2.5 px-1 rounded-xl border-2 transition-all text-center
                      ${stylingEffort === label ? "bg-amber-500 border-amber-500 text-white" : "bg-white border-gray-200 text-gray-600 hover:border-amber-300"}`}>
                    <p className="text-xs font-semibold leading-tight">{label}</p>
                    <p className={`text-[10px] mt-0.5 leading-tight ${stylingEffort === label ? "text-white/80" : "text-gray-400"}`}>{desc}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="border-t border-gray-100" />

          {/* ── 추천 제외 ── */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest">🚫 추천에서 제외할 것</h3>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-gray-600">헤어</p>
              <div className="flex flex-wrap gap-2">
                {AVOID_HAIR_OPTIONS.map((item) => (
                  <button key={item} onClick={() => toggleAvoid(avoidHair, setAvoidHair, item)}
                    className={chipCls(avoidHair.includes(item), "red")}>
                    {avoidHair.includes(item) ? "✓ " : ""}{item}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-gray-600">패션</p>
              <div className="flex flex-wrap gap-2">
                {AVOID_FASHION_OPTIONS.map((item) => (
                  <button key={item} onClick={() => toggleAvoid(avoidFashion, setAvoidFashion, item)}
                    className={chipCls(avoidFashion.includes(item), "red")}>
                    {avoidFashion.includes(item) ? "✓ " : ""}{item}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="h-2" /> {/* 하단 여백 */}
        </div>

        {/* 저장 버튼 */}
        <div className="px-5 py-4 border-t border-gray-100">
          <button
            onClick={() => onSave({
              ageGroup, lifestyle, styleTendency, hairLengthPref, bangsPref, hairTexture, hairDamage, stylingEffort,
              avoidHair: avoidHair.length > 0 ? avoidHair : undefined,
              avoidFashion: avoidFashion.length > 0 ? avoidFashion : undefined,
              personal_color: personalColor || undefined,
              face_shape: initial?.face_shape || undefined,
            })}
            className="w-full py-3 rounded-xl bg-gray-900 text-white font-bold text-sm hover:bg-gray-700 transition-colors"
          >
            저장하기
          </button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// Canvas 텍스트 줄바꿈 헬퍼 (한글 문자 단위 처리)
// ------------------------------------------------------------
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 3,
): number {
  let line = "";
  let currentY = y;
  let lineCount = 0;
  for (const char of text) {
    const test = line + char;
    if (ctx.measureText(test).width > maxWidth) {
      if (lineCount >= maxLines - 1) {
        while (ctx.measureText(line + "…").width > maxWidth && line.length > 0)
          line = line.slice(0, -1);
        ctx.fillText(line + "…", x, currentY);
        return currentY + lineHeight;
      }
      ctx.fillText(line, x, currentY);
      line = char;
      currentY += lineHeight;
      lineCount++;
    } else {
      line = test;
    }
  }
  if (line) { ctx.fillText(line, x, currentY); currentY += lineHeight; }
  return currentY;
}

// ------------------------------------------------------------
// OnboardingModal — 최초 로그인 시 3단계 온보딩
// ------------------------------------------------------------
const ONBOARDING_STEPS = [
  {
    emoji: "✨",
    title: "LYRA에 오신 걸 환영합니다",
    desc: "사진 한 장으로 퍼스널 컬러·얼굴형을 분석하고\n헤어·패션·아이템까지 3-레이어로 추천해드려요.",
    sub: "AI 이미지 컨설턴트",
  },
  {
    emoji: "📸",
    title: "이렇게 찍으면 더 정확해요",
    desc: "자연광 앞에서 필터 없이 정면 사진을 찍어주세요.\n진한 색조 화장이나 역광은 정확도를 떨어뜨려요.",
    sub: "퍼스널 컬러 분석 팁",
  },
  {
    emoji: "⚡",
    title: "프로필을 설정하면 더 좋아요",
    desc: "나이대·선호 헤어·라이프스타일을 입력하면\nAI가 나에게 딱 맞는 추천을 해드립니다.",
    sub: "프로필 설정은 언제든 수정 가능",
  },
];

function OnboardingModal({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(0);
  const isLast = step === ONBOARDING_STEPS.length - 1;
  const { emoji, title, desc, sub } = ONBOARDING_STEPS[step];

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-6">
      <div className="bg-white w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden">
        {/* 상단 컬러 영역 */}
        <div className="bg-gradient-to-br from-gray-900 to-gray-700 px-8 pt-10 pb-8 text-center space-y-3">
          <p className="text-5xl">{emoji}</p>
          <p className="text-white font-bold text-lg leading-tight">{title}</p>
          <p className="text-gray-400 text-xs">{sub}</p>
        </div>

        {/* 설명 */}
        <div className="px-8 py-6 text-center">
          <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-line">{desc}</p>
        </div>

        {/* 진행 점 */}
        <div className="flex justify-center gap-1.5 pb-4">
          {ONBOARDING_STEPS.map((_, i) => (
            <div key={i} className={`rounded-full transition-all ${i === step ? "w-4 h-1.5 bg-gray-900" : "w-1.5 h-1.5 bg-gray-200"}`} />
          ))}
        </div>

        {/* 버튼 */}
        <div className="px-6 pb-6 flex gap-2">
          {step > 0 && (
            <button onClick={() => setStep(step - 1)}
              className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
              이전
            </button>
          )}
          <button
            onClick={() => { if (isLast) onClose(); else setStep(step + 1); }}
            className="flex-1 py-3 rounded-xl bg-gray-900 text-white text-sm font-bold hover:bg-gray-700 transition-colors"
          >
            {isLast ? "시작하기 →" : "다음"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// Toast
// ------------------------------------------------------------
function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  return (
    <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[100] flex items-center gap-3 bg-gray-900 text-white px-5 py-3 rounded-xl shadow-lg text-sm max-w-xs">
      <span className="whitespace-pre-line">⚠️ {message}</span>
      <button onClick={onClose} className="text-gray-400 hover:text-white shrink-0">
        ✕
      </button>
    </div>
  );
}

// ------------------------------------------------------------
// InAppBrowserWall — 카카오톡 등 인앱브라우저 전용 안내 화면
// ------------------------------------------------------------
function InAppBrowserWall() {
  const ua = navigator.userAgent;
  const isKakao = /KAKAOTALK|kakaotalk/i.test(ua);
  const isLine = /Line\//i.test(ua);
  const isInstagram = /Instagram|FBAN|FBAV/i.test(ua);
  const isNaver = /NaverApp/i.test(ua);
  const [tried, setTried] = React.useState(false);

  // 카카오톡: 딥링크로 자동 외부 브라우저 실행 시도
  React.useEffect(() => {
    if (isKakao) {
      const url = window.location.href;
      window.location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`;
      const timer = setTimeout(() => setTried(true), 1500);
      return () => clearTimeout(timer);
    }
    setTried(true);
  }, [isKakao]);

  function handleOpenExternal() {
    if (isKakao) {
      const url = window.location.href;
      window.location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`;
    }
  }

  // 앱별 수동 안내 메시지
  const appName = isKakao ? "카카오톡" : isLine ? "LINE" : isInstagram ? "인스타그램" : isNaver ? "네이버" : "현재 앱";

  return (
    <div className="min-h-screen bg-white flex flex-col items-center justify-center px-6 text-center">
      {/* 아이콘 */}
      <div className="text-6xl mb-6">🔒</div>

      {/* 타이틀 */}
      <h1 className="text-xl font-bold text-gray-900 mb-2">
        {appName} 내에서는<br />로그인이 불가합니다
      </h1>
      <p className="text-sm text-gray-500 leading-relaxed mb-8">
        Google 로그인 보안 정책으로 인해<br />
        {appName} 내부 브라우저에서는 로그인을 지원하지 않습니다.<br />
        <strong className="text-gray-700">Chrome 또는 Safari</strong>에서 이용해 주세요.
      </p>

      {/* 카카오톡: 자동 딥링크 버튼 */}
      {isKakao && (
        <div className="w-full max-w-xs space-y-3 mb-8">
          <button
            onClick={handleOpenExternal}
            className="w-full py-4 rounded-2xl bg-[#FEE500] text-[#3C1E1E] font-bold text-base shadow-md active:opacity-80 transition-opacity flex items-center justify-center gap-2"
          >
            <span className="text-xl">🌐</span>
            외부 브라우저로 열기
          </button>
          {tried && (
            <p className="text-xs text-gray-400">
              버튼이 작동하지 않으면 아래 방법을 시도해 주세요.
            </p>
          )}
        </div>
      )}

      {/* 수동 안내 */}
      <div className="w-full max-w-xs bg-gray-50 rounded-2xl p-5 text-left space-y-3">
        <p className="text-xs font-bold text-gray-600 uppercase tracking-wide">수동으로 여는 방법</p>

        {isKakao && (
          <ol className="text-sm text-gray-600 space-y-2.5">
            <li className="flex gap-3">
              <span className="shrink-0 w-6 h-6 rounded-full bg-[#FEE500] text-[#3C1E1E] text-xs font-bold flex items-center justify-center">1</span>
              <span>화면 우측 하단 <strong>'⋯'</strong> 버튼 누르기</span>
            </li>
            <li className="flex gap-3">
              <span className="shrink-0 w-6 h-6 rounded-full bg-[#FEE500] text-[#3C1E1E] text-xs font-bold flex items-center justify-center">2</span>
              <span><strong>'기본 브라우저로 열기'</strong> 선택</span>
            </li>
            <li className="flex gap-3">
              <span className="shrink-0 w-6 h-6 rounded-full bg-[#FEE500] text-[#3C1E1E] text-xs font-bold flex items-center justify-center">3</span>
              <span>열린 브라우저에서 Google 로그인 후 이용</span>
            </li>
          </ol>
        )}

        {!isKakao && (
          <ol className="text-sm text-gray-600 space-y-2.5">
            <li className="flex gap-3">
              <span className="shrink-0 w-6 h-6 rounded-full bg-gray-200 text-gray-700 text-xs font-bold flex items-center justify-center">1</span>
              <span>주소창(URL)을 길게 눌러 <strong>전체 주소 복사</strong></span>
            </li>
            <li className="flex gap-3">
              <span className="shrink-0 w-6 h-6 rounded-full bg-gray-200 text-gray-700 text-xs font-bold flex items-center justify-center">2</span>
              <span><strong>Chrome 또는 Safari</strong> 앱을 직접 열기</span>
            </li>
            <li className="flex gap-3">
              <span className="shrink-0 w-6 h-6 rounded-full bg-gray-200 text-gray-700 text-xs font-bold flex items-center justify-center">3</span>
              <span>주소창에 복사한 URL 붙여넣기</span>
            </li>
          </ol>
        )}
      </div>

      {/* URL 직접 표시 (복사용) */}
      <div className="mt-5 w-full max-w-xs">
        <p className="text-xs text-gray-400 mb-1.5">서비스 주소</p>
        <button
          onClick={() => {
            navigator.clipboard?.writeText("https://lyra-491003.web.app").catch(() => {});
          }}
          className="w-full bg-gray-100 rounded-xl px-4 py-3 text-xs text-gray-600 font-mono text-center active:bg-gray-200 transition-colors"
        >
          lyra-491003.web.app
          <span className="ml-2 text-gray-400">탭하여 복사</span>
        </button>
      </div>

      <p className="mt-8 text-xs text-gray-300">LYRA — AI 이미지 컨설턴트</p>
    </div>
  );
}

// ------------------------------------------------------------
// App
// ------------------------------------------------------------
// 인앱브라우저면 안내 화면만 표시한다. Hook 호출 순서가 바뀌지 않도록 본문과 분리했다.
export default function App() {
  return isInAppBrowser() ? <InAppBrowserWall /> : <StyleApp />;
}

function StyleApp() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bodyFileInputRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef<HTMLDivElement>(null);

  // ── 인증 상태 ──
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [todayCount, setTodayCount] = useState(0);
  const [effectiveLimit, setEffectiveLimit] = useState(DAILY_LIMIT);

  useEffect(() => {
    // 모바일 리다이렉트 로그인 후 결과 처리 (signInWithRedirect → 페이지 복귀 시)
    handleRedirectResult();

    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        const [usageSnap, profile, settingsSnap] = await Promise.all([
          getDoc(doc(db, "users", u.uid, "usage", getTodayKST())),
          loadProfile(u.uid),
          getDoc(doc(db, "users", u.uid, "settings", "data")),
        ]);
        setTodayCount(usageSnap.exists() ? (usageSnap.data()?.count ?? 0) : 0);
        const customLimit = settingsSnap.exists() ? (settingsSnap.data()?.customLimit ?? null) : null;
        setEffectiveLimit(customLimit !== null ? customLimit : DAILY_LIMIT);
        setSavedProfile(profile);
        setCorrectedPersonalColor(profile?.personal_color ?? null);
        if (!profile) setShowProfileBanner(true);
        // 최초 로그인 시 온보딩 표시
        if (!localStorage.getItem("lyra_onboarded")) setShowOnboarding(true);
      } else {
        setTodayCount(0);
        setEffectiveLimit(DAILY_LIMIT);
        setSavedProfile(null);
        setShowProfileBanner(false);
      }
      setAuthLoading(false);
    });
    return unsub;
  }, []);

  const [gender, setGender] = useState<"남성" | "여성" | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [bodyPreviewUrl, setBodyPreviewUrl] = useState<string | null>(null);
  const [bodySelectedFile, setBodySelectedFile] = useState<File | null>(null);
  const [showPhotoGuide, setShowPhotoGuide] = useState(false);
  const [correctedPersonalColor, setCorrectedPersonalColor] = useState<string | null>(null);
  const [showQuiz, setShowQuiz] = useState(false);
  const [selectedStyles, setSelectedStyles] = useState<Set<string>>(new Set());
  const [scenarioIndex, setScenarioIndex] = useState(0);
  const [tpoCategory, setTpoCategory] = useState("출근");
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0); // 0=대기 1=퍼스널컬러 2=헤어 3=패션 4=아이템
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [result, setResult] = useState<LyraSuccessResponse | null>(null);

  // ── 프로필 상태 ──
  const [savedProfile, setSavedProfile] = useState<UserProfileData | null>(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showProfileBanner, setShowProfileBanner] = useState(false);

  // ── 공유 카드 / 온보딩 상태 ──
  const [cardGenerating, setCardGenerating] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showServiceShareMenu, setShowServiceShareMenu] = useState(false);
  const [showResultShareMenu, setShowResultShareMenu] = useState(false);

  // ── 히스토리 상태 ──
  const [showHistory, setShowHistory] = useState(false);
  const [historyList, setHistoryList] = useState<AnalysisRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<AnalysisRecord | null>(null);

  // 섹션별 독립 이미지 상태
  const [hairImageUrl, setHairImageUrl] = useState<string | null>(null);
  const [hairImageLoading, setHairImageLoading] = useState(false);
  const [hairImageSynthesized, setHairImageSynthesized] = useState(false);
  const [outfitImageUrl, setOutfitImageUrl] = useState<string | null>(null);
  const [outfitImageLoading, setOutfitImageLoading] = useState(false);
  const [outfitImageSynthesized, setOutfitImageSynthesized] = useState(false);
  const [itemImages, setItemImages] = useState<(string | null)[]>([]);
  const [itemImagesLoading, setItemImagesLoading] = useState(false);

  const theme = gender ? GENDER_THEME[gender] : DEFAULT_THEME;
  const styleList = gender ? FASHION_STYLES[gender] : [];

  // 분석 결과 나오면 결과 섹션으로 자동 스크롤
  useEffect(() => {
    if (result) {
      setTimeout(() => {
        resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    }
  }, [result]);

  // 기록 패널 열리면 기록 섹션으로 자동 스크롤
  useEffect(() => {
    if (showHistory) {
      setTimeout(() => {
        historyRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    }
  }, [showHistory]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }

  const [signingIn, setSigningIn] = useState(false);

  async function handleSignIn() {
    if (signingIn) return; // 더블탭 방지
    setSigningIn(true);
    // iOS Safari는 signInWithRedirect로 페이지 이탈하므로 finally는 실행되지 않음.
    // 팝업 방식(다른 브라우저)에서 팝업이 차단/오류 시 signingIn이 영구적으로 true가
    // 되는 것을 막기 위한 fallback 타임아웃
    const fallback = setTimeout(() => setSigningIn(false), 30_000);
    try {
      await signInWithGoogle();
    } catch (e: unknown) {
      const code = (e as { code?: string })?.code ?? "";
      console.error("[Auth] 로그인 실패:", code, e instanceof Error ? e.message : e);
      if (
        code === "auth/popup-closed-by-user" ||
        code === "auth/cancelled-popup-request"
      ) {
        // 사용자가 팝업을 닫거나 중복 요청 → 에러 표시 불필요
      } else if (code === "auth/popup-blocked") {
        showToast("팝업이 차단되었습니다. 브라우저에서 팝업을 허용한 뒤 다시 시도해 주세요.");
      } else if (e instanceof Error && e.message !== "IN_APP_BROWSER") {
        showToast("로그인에 실패했습니다. 다시 시도해 주세요.");
      }
    } finally {
      clearTimeout(fallback);
      setSigningIn(false);
    }
  }

  async function handleSaveProfile(profile: UserProfileData) {
    if (!user) return;
    try {
      await saveProfile(user.uid, profile);
      setSavedProfile(profile);
      trackProfileSave();
      // 프로필에서 퍼스널 컬러 수정 시 현재 세션에도 즉시 반영
      if (profile.personal_color !== undefined) {
        setCorrectedPersonalColor(profile.personal_color || null);
      }
      setShowProfileModal(false);
      setShowProfileBanner(false);
      showToast("프로필이 저장되었습니다. 다음 분석부터 자동 반영됩니다.");
    } catch (e) {
      console.error("[profile] 저장 실패:", e);
      showToast("프로필 저장에 실패했습니다. 다시 시도해 주세요.");
    }
  }

  async function openHistory() {
    if (!user) { showToast("로그인이 필요합니다."); return; }
    setShowHistory(true);
    setSelectedRecord(null);
    setHistoryLoading(true);
    try {
      const records = await loadAnalysisHistory(user.uid);
      setHistoryList(records);
    } catch (e) {
      console.error("[history] 불러오기 실패:", e);
    } finally {
      setHistoryLoading(false);
    }
  }

  function toggleStyle(id: string) {
    setSelectedStyles((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        if (next.size >= 3) {
          showToast("스타일은 최대 3개까지 선택할 수 있어요.");
          return prev;
        }
        next.add(id);
      }
      return next;
    });
  }

  function handleGenderChange(g: "남성" | "여성") {
    setGender(g);
    setSelectedStyles(new Set());
    setResult(null);
    setError(null);
    setPreviewUrl(null);
    setSelectedFile(null);
    setBodyPreviewUrl(null);
    setBodySelectedFile(null);
    setCorrectedPersonalColor(null);
    setShowQuiz(false);
    resetImages();
  }

  function resetImages() {
    setHairImageUrl(null);
    setHairImageLoading(false);
    setHairImageSynthesized(false);
    setOutfitImageUrl(null);
    setOutfitImageLoading(false);
    setOutfitImageSynthesized(false);
    setItemImages([]);
    setItemImagesLoading(false);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setResult(null);
    setError(null);
    resetImages();
    trackUploadPhoto("face");
  }

  function handleBodyFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBodySelectedFile(file);
    setBodyPreviewUrl(URL.createObjectURL(file));
    setResult(null);
    setError(null);
    resetImages();
    trackUploadPhoto("body");
  }

  // 분석 완료 후 이미지 생성 (모두 병렬, non-blocking) + Storage 업로드
  function launchImageGenerations(
    response: LyraSuccessResponse,
    uid?: string,
    analysisId?: string | null,
    faceImageBase64?: string,
    faceMimeType?: string,
    bodyImageBase64?: string,
    bodyMimeType?: string,
    ageGroup?: string,
    tpo?: { category: string; sub_category: string },
    avoidHair?: string[],
    hairTexture?: string,
    fashionStyles?: string[],
    bangsPref?: string,
    styleTendency?: string,
    groomingTips?: { primary: string; secondary: string },
  ) {
    const { hair, items, imagen_prompt } = response.recommendations;

    // 1) 헤어스타일 이미지 (사용자 얼굴 사진 기반 합성 → 텍스트→이미지 폴백)
    // synthesized 성공 시 Canvas로 얼굴 이목구비 복원 (Gemini가 미세하게 바꾼 얼굴 특징 원상복구)
    setHairImageLoading(true);
    const hairP = generateHairStyleImage(
      hair.style_name,
      hair.action_plan,
      gender ?? "남성",
      response.analysis.personal_color,
      faceImageBase64,
      faceMimeType,
      ageGroup,
      tpo,
      avoidHair,
      hairTexture,
      fashionStyles,
      bangsPref,
      styleTendency,
      groomingTips,
    )
      .then(async ({ imageDataUrl, synthesized }) => {
        if (!imageDataUrl) return null;
        setHairImageSynthesized(synthesized);
        // Gemini 결과를 그대로 표시 (Canvas 합성 제거 — 구조적 신뢰성 문제로 비활성화)
        setHairImageUrl(imageDataUrl);
        return imageDataUrl;
      })
      .catch(() => null as string | null)
      .finally(() => setHairImageLoading(false));

    // 2) 코디 이미지 (전신 사진 있으면 합성 → Canvas 얼굴 복원, 없으면 랜덤 모델)
    // 전신 사진 있는 경우: imagen_prompt에서 Hair 섹션 제거 (헤어는 hairInstruction으로 별도 처리)
    // → imagen_prompt의 Hair 설명이 Gemini에게 헤어 색상 자유 해석 권한을 주는 문제 방지
    const outfitOnlyPrompt = imagen_prompt.replace(/\.?\s*Hair:\s*[^.]+\./i, '').trim();
    // 전신 사진 없는 경우: imagen_prompt의 Hair 섹션을 추천된 헤어 상세 설명으로 교체
    const modelOutfitPrompt = (() => {
      const detail = `Hair: ${hair.style_name} — ${hair.action_plan}`;
      const replaced = imagen_prompt.replace(/Hair:\s*[^.\n,;]+/i, detail);
      return replaced !== imagen_prompt ? replaced : `${imagen_prompt} ${detail}.`;
    })();

    setOutfitImageLoading(true);
    const outfitP = (bodyImageBase64 && bodyMimeType
      ? generateOutfitImageVertexAI(
          outfitOnlyPrompt,
          bodyImageBase64,
          bodyMimeType,
          hair.style_name,
          hair.action_plan,
          items.point_items,
          bangsPref,
          groomingTips,
        ).then((url) => {
          if (url) setOutfitImageSynthesized(true);
          return url;
        })
      : generateOutfitImageVertexAI(modelOutfitPrompt, undefined, undefined, undefined, undefined, items.point_items, bangsPref, groomingTips)
    )
      .then((url) => { if (url) setOutfitImageUrl(url); return url ?? null; })
      .catch(() => null as string | null)
      .finally(() => setOutfitImageLoading(false));

    // 3) 아이템 개별 이미지 (병렬)
    setItemImagesLoading(true);
    setItemImages(new Array(items.point_items.length).fill(null));
    const itemsP = Promise.all(items.point_items.map((item) => generateItemImage(item)))
      .then((urls) => { setItemImages(urls); return urls; })
      .catch(() => new Array(items.point_items.length).fill(null) as (string | null)[])
      .finally(() => setItemImagesLoading(false));

    // 4) 모든 이미지 완료 후 Storage 업로드 & Firestore 기록 업데이트 (fire-and-forget)
    if (uid && analysisId) {
      Promise.all([hairP, outfitP, itemsP])
        .then(([hairUrl, outfitUrl, itemUrls]) =>
          uploadAnalysisImages(uid, analysisId, {
            hair: hairUrl ?? undefined,
            outfit: outfitUrl ?? undefined,
            items: itemUrls,
          })
        )
        .then((uploadedUrls) => updateAnalysisImages(uid, analysisId, uploadedUrls))
        .catch((e) => console.warn("[images] Storage 업로드 실패:", e));
    }
  }

  const SERVICE_URL = "https://lyra-491003.web.app";

  function shareToX(text: string, url: string) {
    const encoded = encodeURIComponent(text);
    const encodedUrl = encodeURIComponent(url);
    window.open(`https://x.com/intent/tweet?text=${encoded}&url=${encodedUrl}`, "_blank", "noopener");
    trackShareX();
  }

  // 서비스 URL 공유 — 항상 메뉴 표시 (모바일/PC 동일)
  function handleShareService() {
    setShowServiceShareMenu((v) => !v);
    setShowResultShareMenu(false);
  }

  async function shareServiceViaApp() {
    setShowServiceShareMenu(false);
    if (!navigator.share) { showToast("이 브라우저에서는 앱 공유가 지원되지 않습니다."); return; }
    try {
      await navigator.share({
        title: "LYRA — AI 이미지 컨설턴트",
        text: "AI가 퍼스널 컬러·얼굴형·체형을 분석해서 헤어·패션·아이템을 3-레이어로 추천해줘요 ✨",
        url: SERVICE_URL,
      });
    } catch { /* 취소 */ }
  }

  function copyServiceLink() {
    navigator.clipboard?.writeText(SERVICE_URL)
      .then(() => showToast("링크가 복사되었습니다 ✓"))
      .catch(() => showToast("복사에 실패했습니다."));
    setShowServiceShareMenu(false);
    trackShareLinkCopy();
  }

  // 결과 공유 — 항상 메뉴 표시 후 옵션 선택 (모바일/PC 동일)
  async function handleShareResult() {
    if (!result) return;
    setShowResultShareMenu((v) => !v);
    setShowServiceShareMenu(false);
  }

  async function shareResultViaApp() {
    if (!result) return;
    setShowResultShareMenu(false);
    setCardGenerating(true);
    try {
      const pngDataUrl = await buildShareCardDataUrl();
      if (!pngDataUrl) { showToast("카드 생성에 실패했습니다."); return; }
      if (!navigator.share) { showToast("이 브라우저에서는 앱 공유가 지원되지 않습니다."); return; }

      const blob = await (await fetch(pngDataUrl)).blob();
      const file = new File([blob], "LYRA_스타일리포트.png", { type: "image/png" });
      const canShareFile = navigator.canShare?.({ files: [file] });
      if (canShareFile) {
        try {
          await navigator.share({
            title: "LYRA 스타일 분석 결과",
            text: `${result.analysis.personal_color} · ${result.analysis.face_shape} — LYRA가 분석한 나의 스타일 ✨`,
            files: [file],
          });
          return;
        } catch { /* 취소 또는 실패 → URL 공유로 폴백 */ }
      }
      // 파일 공유 미지원 → URL만 공유
      try {
        await navigator.share({
          title: "LYRA 스타일 분석 결과",
          text: `${result.analysis.personal_color} · ${result.analysis.face_shape} — LYRA가 분석한 나의 스타일 ✨`,
          url: SERVICE_URL,
        });
        return;
      } catch { /* 취소 */ }
    } catch (e) {
      console.error("[shareResult]", e);
      showToast("공유에 실패했습니다.");
    } finally {
      setCardGenerating(false);
    }
  }

  // canvas PNG DataURL 빌더 (generateShareCard와 공통)
  async function buildShareCardDataUrl(): Promise<string | null> {
    if (!result) return null;
    try {
      // 9:16 인스타그램 스토리 규격
      const W = 1080, H = 1920, PAD = 72;
      const canvas = document.createElement("canvas");
      canvas.width = W; canvas.height = H;
      const ctx = canvas.getContext("2d")!;
      const FONT = "Pretendard, -apple-system, BlinkMacSystemFont, sans-serif";

      // ── 퍼스널 컬러별 배경 팔레트 ──
      const pc = result.analysis.personal_color;
      const pcPalette: Record<string, { bg1: string; bg2: string; accent: string; tag: string }> = {
        "봄 웜":  { bg1: "#ff8c42", bg2: "#f7d89a", accent: "#d45a00", tag: "#fff3e0" },
        "여름 쿨": { bg1: "#7c9bd6", bg2: "#d8e6f7", accent: "#1a4fa0", tag: "#e8f0fb" },
        "가을 웜": { bg1: "#b5541c", bg2: "#e8c07a", accent: "#7a3010", tag: "#fff0e0" },
        "겨울 쿨": { bg1: "#1e3a5f", bg2: "#7fa8d4", accent: "#0a1f3a", tag: "#e6edf6" },
      };
      const pal = pcPalette[pc] ?? { bg1: "#6b7280", bg2: "#d1d5db", accent: "#374151", tag: "#f3f4f6" };

      // ── 배경: 상단 그라디언트 + 하단 다크카드 ──
      const bgGrad = ctx.createLinearGradient(0, 0, 0, H * 0.55);
      bgGrad.addColorStop(0, pal.bg1);
      bgGrad.addColorStop(1, pal.bg2);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // 하단 라운드 카드 (다크)
      const cardY = H * 0.52;
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.roundRect(0, cardY, W, H - cardY, [60, 60, 0, 0]);
      ctx.fill();

      // ── 헤어 이미지 (상단 중앙) ──
      const imgAreaH = H * 0.50;
      if (hairImageUrl) {
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            const aspect = img.naturalWidth / img.naturalHeight;
            const drawH = imgAreaH;
            const drawW = drawH * aspect;
            const dx = (W - drawW) / 2;
            // 원형 클리핑
            const cx = W / 2, cy = imgAreaH * 0.48;
            const r = Math.min(drawW, drawH) * 0.46;
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.clip();
            ctx.drawImage(img, dx, cy - r, drawW, drawW / aspect);
            ctx.restore();
            // 원형 테두리
            ctx.strokeStyle = "rgba(255,255,255,0.7)";
            ctx.lineWidth = 8;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.stroke();
            resolve();
          };
          img.onerror = () => resolve();
          img.src = hairImageUrl;
        });
      }

      // ── 상단: LYRA 로고 + 날짜 ──
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.font = `bold 72px ${FONT}`;
      ctx.fillText("LYRA", PAD, 110);
      ctx.font = `32px ${FONT}`;
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.fillText("AI 스타일 분석 리포트", PAD, 158);

      // ── 퍼스널 컬러 배지 (상단 우측) ──
      ctx.font = `bold 28px ${FONT}`;
      const badgeTw = ctx.measureText(pc).width;
      const bx = W - PAD - badgeTw - 32, by = 68, bw = badgeTw + 32, bh = 52;
      ctx.fillStyle = "rgba(255,255,255,0.25)";
      ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 26); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.fillText(pc, bx + 16, by + 36);

      // ── 하단 카드 내용 ──
      const INNER = W - PAD * 2;
      let y = cardY + 72;

      // 섹션 레이블 헬퍼
      const sectionLabel = (label: string, yPos: number) => {
        ctx.font = `bold 28px ${FONT}`;
        ctx.fillStyle = pal.bg2;
        ctx.fillText(label, PAD, yPos);
        return yPos + 38;
      };
      // 본문 텍스트 헬퍼
      const bodyText = (text: string, yPos: number, size = 34) => {
        ctx.font = `${size}px ${FONT}`;
        ctx.fillStyle = "#f1f5f9";
        return wrapText(ctx, text, PAD, yPos, INNER, size + 8) + 12;
      };
      // 구분선 헬퍼
      const divider = (yPos: number) => {
        ctx.fillStyle = "rgba(255,255,255,0.1)";
        ctx.fillRect(PAD, yPos, INNER, 1);
        return yPos + 32;
      };

      // 얼굴형 + 체형 칩
      ctx.font = `bold 28px ${FONT}`;
      const drawChip = (text: string, cx2: number, cy2: number) => {
        const tw = ctx.measureText(text).width;
        ctx.fillStyle = "rgba(255,255,255,0.12)";
        ctx.beginPath(); ctx.roundRect(cx2, cy2 - 20, tw + 28, 40, 20); ctx.fill();
        ctx.fillStyle = "#e2e8f0";
        ctx.fillText(text, cx2 + 14, cy2 + 10);
        return tw + 28 + 12;
      };
      let chipX = PAD;
      chipX += drawChip(result.analysis.face_shape, chipX, y + 6);
      if (result.analysis.body_type) drawChip(result.analysis.body_type, chipX, y + 6);
      y += 58;

      y = divider(y);

      // Layer 1 헤어
      y = sectionLabel("✂ HAIR STYLE", y);
      ctx.font = `bold 42px ${FONT}`; ctx.fillStyle = "#fff";
      ctx.fillText(result.recommendations.hair.style_name, PAD, y); y += 52;
      y = bodyText(result.recommendations.hair.action_plan, y, 30);

      y = divider(y);

      // Layer 2 패션
      y = sectionLabel("👗 FASHION", y);
      ctx.font = `bold 42px ${FONT}`; ctx.fillStyle = "#fff";
      ctx.fillText(result.recommendations.fashion.style_name, PAD, y); y += 52;
      y = bodyText(result.recommendations.fashion.items.slice(0, 3).join(" · "), y, 30);

      y = divider(y);

      // Layer 3 아이템
      y = sectionLabel("💎 POINT ITEMS", y);
      y = bodyText(result.recommendations.items.point_items.join(" · "), y, 30);

      // ── LYRA 코드 배지 (카드 하단 분리선 위) ──
      const lyraCode = generateLyraCode(
        correctedPersonalColor ?? result.analysis.personal_color,
        result.analysis.face_shape,
        result.analysis.body_type
      );
      const codeY = H - 200;
      ctx.font = `bold 36px ${FONT}`;
      const codeTw = ctx.measureText(`나의 패션 DNA  ${lyraCode}`).width;
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.beginPath(); ctx.roundRect(PAD, codeY - 28, codeTw + 40, 56, 28); ctx.fill();
      ctx.fillStyle = pal.bg2;
      ctx.fillText("나의 패션 DNA  ", PAD + 20, codeY + 14);
      ctx.font = `bold 36px ${FONT}`;
      ctx.fillStyle = "#fff";
      ctx.fillText(lyraCode, PAD + 20 + ctx.measureText("나의 패션 DNA  ").width, codeY + 14);

      // ── 하단 푸터: 해시태그 + URL ──
      const footerY = H - 100;
      ctx.font = `bold 32px ${FONT}`;
      ctx.fillStyle = pal.bg2;
      ctx.fillText("#LYRA스타일분석", PAD, footerY);
      ctx.font = `28px ${FONT}`;
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      const urlText = "lyra-491003.web.app";
      const urlW = ctx.measureText(urlText).width;
      ctx.fillText(urlText, W - PAD - urlW, footerY);

      return canvas.toDataURL("image/png");
    } catch {
      return null;
    }
  }

  async function generateShareCard() {
    if (!result) return;
    setCardGenerating(true);
    try {
      const pngDataUrl = await buildShareCardDataUrl();
      if (!pngDataUrl) { showToast("카드 생성에 실패했습니다."); return; }
      const link = document.createElement("a");
      link.download = `LYRA_스타일리포트_${new Date().toISOString().slice(0, 10)}.png`;
      link.href = pngDataUrl;
      link.click();
      showToast("이미지로 저장되었습니다 ✓");
      trackShareCard();
    } catch (e) {
      console.error("[shareCard]", e);
      showToast("카드 생성에 실패했습니다.");
    } finally {
      setCardGenerating(false);
    }
  }

  async function handleAnalyze() {
    if (!user) { showToast("Google 로그인이 필요합니다."); return; }
    if (todayCount >= effectiveLimit) { showToast(`오늘 무료 분석 횟수(${effectiveLimit}회)를 모두 사용했습니다.`); return; }
    if (!gender) { showToast("성별을 먼저 선택해주세요."); return; }
    if (!selectedFile) { showToast("사진을 먼저 선택해 주세요."); return; }

    setLoading(true);
    setLoadingStep(1);
    setError(null);
    setResult(null);
    resetImages();
    trackAnalyzeStart(gender, !!bodySelectedFile);

    const t1 = setTimeout(() => setLoadingStep(2), 3500);
    const t2 = setTimeout(() => setLoadingStep(3), 7000);
    const t3 = setTimeout(() => setLoadingStep(4), 10500);

    try {
      // compressToJpeg: HEIC/PNG/WebP → JPEG 정규화 + 리사이즈 (iOS mimeType 버그 방어)
      const { base64: imageBase64, mimeType } = await compressToJpeg(selectedFile);
      const scenario = SCENARIOS[scenarioIndex];
      const fashionStyles = styleList
        .filter((s) => selectedStyles.has(s.id))
        .map((s) => s.label);

      const params: AnalyzeParams = {
        imageBase64,
        mimeType,
        scenario: { category: scenario.category, sub_category: scenario.sub_category },
        userProfile: {
          gender,
          personal_color: correctedPersonalColor ?? savedProfile?.personal_color ?? undefined,
          ...(savedProfile?.ageGroup      && { ageGroup:       savedProfile.ageGroup }),
          ...(savedProfile?.lifestyle     && { lifestyle:      savedProfile.lifestyle }),
          ...(savedProfile?.hairLengthPref && { hairLengthPref: savedProfile.hairLengthPref }),
          ...(savedProfile?.hairTexture   && { hairTexture:    savedProfile.hairTexture }),
          ...(savedProfile?.hairDamage    && { hairDamage:     savedProfile.hairDamage }),
          ...(savedProfile?.stylingEffort && { stylingEffort:  savedProfile.stylingEffort }),
          ...(savedProfile?.avoidHair?.length  && { avoidHair:    savedProfile.avoidHair }),
          ...(savedProfile?.avoidFashion?.length && { avoidFashion: savedProfile.avoidFashion }),
          ...(savedProfile?.styleTendency && { styleTendency: savedProfile.styleTendency }),
        },
        fashionStyles,
      };

      if (bodySelectedFile) {
        const { base64: bodyBase64, mimeType: bodyMime } = await compressToJpeg(bodySelectedFile);
        params.bodyImageBase64 = bodyBase64;
        params.bodyMimeType = bodyMime;
      }

      const response = await analyzeStyleImage(params);
      setResult(response);
      setTodayCount((c) => c + 1);
      trackAnalyzeComplete(
        response.analysis.personal_color,
        response.analysis.face_shape,
        response.remainingToday ?? (effectiveLimit - todayCount - 1)
      );

      // 퍼스널 컬러 확정값 (수동 수정 > AI 결과)
      const confirmedColor = correctedPersonalColor ?? response.analysis.personal_color;
      setCorrectedPersonalColor(confirmedColor);

      // 프로필에 퍼스널 컬러/얼굴형 자동 저장 (변경된 경우만)
      if (
        confirmedColor !== savedProfile?.personal_color ||
        response.analysis.face_shape !== savedProfile?.face_shape
      ) {
        const updatedProfile: UserProfileData = {
          ...(savedProfile ?? {}),
          personal_color: confirmedColor,
          face_shape: response.analysis.face_shape,
        };
        saveProfile(user.uid, updatedProfile)
          .then(() => {
            setSavedProfile(updatedProfile);
            if (!savedProfile?.personal_color) {
              showToast("퍼스널 컬러·얼굴형이 프로필에 저장되었습니다 ✓");
            }
          })
          .catch((e) => console.warn("[profile] 업데이트 실패:", e));
      }

      // Firestore에 분석 기록 저장 (비동기)
      let analysisId: string | null = null;
      try {
        analysisId = await saveAnalysis(user.uid, {
          gender: gender ?? "남성",
          scenarioLabel: SCENARIOS[scenarioIndex].label,
          analysis: response.analysis,
          recommendations: response.recommendations,
        });
      } catch (e) { console.warn("[history] 저장 실패:", e); }

      // 이미지 생성 + Storage 업로드 (UI 블로킹 없음)
      launchImageGenerations(
        response, user.uid, analysisId,
        imageBase64, mimeType,
        params.bodyImageBase64, params.bodyMimeType,
        savedProfile?.ageGroup,
        params.scenario,
        savedProfile?.avoidHair,
        savedProfile?.hairTexture,
        fashionStyles,
        savedProfile?.bangsPref,
        savedProfile?.styleTendency,
        response.analysis.grooming_beauty_tips,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "알 수 없는 오류가 발생했습니다.";
      setError(msg);
      console.error("LYRA 오류:", err);
      trackAnalyzeError(msg);
    } finally {
      clearTimeout(t1); clearTimeout(t2); clearTimeout(t3);
      setLoading(false);
      setLoadingStep(0);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F4EF] py-10 px-4">
      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
      {showOnboarding && (
        <OnboardingModal onClose={() => {
          localStorage.setItem("lyra_onboarded", "1");
          setShowOnboarding(false);
        }} />
      )}
      {showProfileModal && (
        <ProfileModal
          initial={savedProfile}
          gender={gender}
          onSave={handleSaveProfile}
          onClose={() => setShowProfileModal(false)}
        />
      )}

      <div className="max-w-2xl mx-auto space-y-5">
        {/* 헤더 — flex 3열: [기록] [LYRA 타이틀] [유저정보] */}
        <div className="flex items-center gap-2">
          {/* 좌측: 기록 + 공유 버튼 */}
          <div className="flex-none flex flex-col gap-1 relative">
            {!authLoading && user && (
              <button
                onClick={openHistory}
                className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-700 border border-gray-200 rounded-lg px-2 py-1.5 bg-white transition-colors whitespace-nowrap"
              >
                🕐 기록
              </button>
            )}
            {/* 서비스 공유 버튼 — 항상 표시 */}
            <button
              onClick={handleShareService}
              className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-700 border border-gray-200 rounded-lg px-2 py-1.5 bg-white transition-colors whitespace-nowrap"
            >
              📤 공유
            </button>
            {/* 서비스 공유 드롭다운 */}
            {showServiceShareMenu && (
              <div className="absolute top-full left-0 mt-1 z-50 bg-white border border-gray-200 rounded-xl shadow-lg py-1 min-w-[160px]">
                {('share' in navigator) && (
                  <button
                    onClick={shareServiceViaApp}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs text-gray-700 hover:bg-gray-50"
                  >
                    📲 앱으로 공유
                  </button>
                )}
                <button
                  onClick={copyServiceLink}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-gray-700 hover:bg-gray-50"
                >
                  🔗 링크 복사
                </button>
                <button
                  onClick={() => { shareToX("LYRA — AI 퍼스널 컬러·스타일 분석을 받아보세요 ✨", SERVICE_URL); setShowServiceShareMenu(false); }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-gray-700 hover:bg-gray-50"
                >
                  𝕏 X(트위터)에 공유
                </button>
                <button
                  onClick={() => setShowServiceShareMenu(false)}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-gray-400 hover:bg-gray-50"
                >
                  ✕ 닫기
                </button>
              </div>
            )}
          </div>

          {/* 중앙: LYRA 타이틀 */}
          <div className="flex-1 text-center min-w-0">
            <h1
              className="text-3xl font-black tracking-tight text-[#1C1C1E] cursor-pointer hover:text-[#C9A96E] transition-colors duration-300"
              onClick={() => window.location.href = "/"}
              title="홈으로"
            >
              LYRA
            </h1>
            <p className="text-[11px] font-semibold tracking-[0.15em] uppercase text-[#6B6560]">AI STYLE CONSULTANT</p>
          </div>

          {/* 우측: 로그인 영역 */}
          <div className="flex-none flex justify-end">
            {authLoading ? null : user ? (
              <div className="flex flex-col items-end gap-1">
                <div className="flex items-center gap-1">
                  {/* 아바타 — 클릭 시 프로필 모달 */}
                  <button
                    onClick={() => { setShowProfileModal(true); trackProfileOpen(); }}
                    className="relative shrink-0"
                    title="프로필 설정"
                  >
                    {user.photoURL
                      ? <img src={user.photoURL} alt="profile" className="w-7 h-7 rounded-full border border-gray-200" />
                      : <div className="w-7 h-7 rounded-full bg-gray-200 flex items-center justify-center text-xs text-gray-500">👤</div>
                    }
                    {/* 프로필 미설정 시 빨간 점 표시 */}
                    {!savedProfile && (
                      <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-red-400 rounded-full border border-white" />
                    )}
                  </button>
                  <button
                    onClick={signOutUser}
                    className="text-[10px] text-gray-400 hover:text-gray-600 border border-gray-200 rounded-lg px-1.5 py-1 whitespace-nowrap"
                  >
                    로그아웃
                  </button>
                </div>
                <p className={`text-[10px] font-semibold whitespace-nowrap ${todayCount >= effectiveLimit ? "text-red-500" : "text-gray-400"}`}>
                  {todayCount}/{effectiveLimit} 사용
                </p>
              </div>
            ) : (
              <button
                onClick={handleSignIn}
                disabled={signingIn}
                className="flex items-center gap-1 bg-white border border-gray-200 rounded-xl px-2 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 shadow-sm transition-all whitespace-nowrap disabled:opacity-60"
              >
                {signingIn ? (
                  <span className="inline-block w-4 h-4 border-2 border-gray-300 border-t-gray-600 rounded-full animate-spin" />
                ) : (
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                  </svg>
                )}
                {signingIn ? "로그인 중..." : "로그인"}
              </button>
            )}
          </div>
        </div>

        {/* 프로필 미설정 배너 (최초 로그인 시) */}
        {showProfileBanner && user && !savedProfile && (
          <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-800">프로필을 설정하면 더 정확한 추천을 받을 수 있어요</p>
              <p className="text-xs text-gray-500 mt-0.5">나이대 · 선호 헤어 길이 · 피하고 싶은 것 등</p>
            </div>
            <div className="flex gap-2 shrink-0">
              <button onClick={() => setShowProfileBanner(false)} className="text-xs text-gray-400 whitespace-nowrap">나중에</button>
              <button onClick={() => setShowProfileModal(true)} className="text-xs font-bold text-amber-600 whitespace-nowrap">설정하기 →</button>
            </div>
          </div>
        )}

        {/* 로그인 안내 배너 + 샘플 미리보기 (비로그인 시) */}
        {!authLoading && !user && (
          <>
            <SamplePreview onLogin={handleSignIn} signingIn={signingIn} />
          </>
        )}

        {/* ① 성별 선택 */}
        <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest">Step 1 · 성별</p>
          <div className="flex gap-3">
            {(["남성", "여성"] as const).map((g) => {
              const isSelected = gender === g;
              const t = GENDER_THEME[g];
              return (
                <button
                  key={g}
                  onClick={() => handleGenderChange(g)}
                  className={`flex-1 py-3 rounded-xl font-bold border-2 transition-all duration-200 text-sm
                    ${isSelected ? t.selectedBtn : "bg-white text-gray-400 border-gray-200 hover:border-gray-300"}`}
                >
                  {t.fashionIcon} {g}
                </button>
              );
            })}
          </div>
        </div>

        {/* ② 사진 업로드 */}
        <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest">Step 2 · 사진 업로드</p>

          <div className="grid grid-cols-2 gap-3">
            {/* 얼굴/상반신 사진 (필수) */}
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-gray-500 text-center">
                얼굴 / 상반신 <span className="text-red-400">*필수</span>
              </p>
              <div
                className={`border-2 border-dashed border-gray-200 rounded-xl p-3 text-center cursor-pointer transition-colors ${theme.uploadHover}`}
                onClick={() => fileInputRef.current?.click()}
              >
                {previewUrl ? (
                  <img src={previewUrl} alt="얼굴/상반신 미리보기" className="mx-auto max-h-48 rounded-lg object-contain" />
                ) : (
                  <div className="space-y-1.5 text-gray-400 py-5">
                    <p className="text-3xl">🤳</p>
                    <p className="text-xs font-medium">클릭하여 업로드</p>
                    <p className="text-[10px] text-gray-300">퍼스널 컬러·얼굴형 분석<br />헤어 합성 이미지 제공</p>
                  </div>
                )}
                <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleFileChange} />
              </div>
            </div>

            {/* 전신 사진 (선택) */}
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-gray-500 text-center">
                전신 사진 <span className="text-gray-300">(선택)</span>
              </p>
              <div
                className={`border-2 border-dashed rounded-xl p-3 text-center cursor-pointer transition-colors ${bodyPreviewUrl ? "border-gray-200" : "border-dashed border-gray-200"} ${theme.uploadHover}`}
                onClick={() => bodyFileInputRef.current?.click()}
              >
                {bodyPreviewUrl ? (
                  <img src={bodyPreviewUrl} alt="전신 미리보기" className="mx-auto max-h-48 rounded-lg object-contain" />
                ) : (
                  <div className="space-y-1.5 text-gray-400 py-5">
                    <p className="text-3xl">🧍</p>
                    <p className="text-xs font-medium">클릭하여 업로드</p>
                    <p className="text-[10px] text-gray-300">체형 분석으로<br />더 정확한 패션 추천</p>
                  </div>
                )}
                <input ref={bodyFileInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleBodyFileChange} />
              </div>
            </div>
          </div>

          <div className="bg-gray-50 rounded-xl p-3 text-xs text-gray-500">
            <p>💡 <span className="font-medium text-gray-700">두 사진을 모두 업로드</span>하면 퍼스널 컬러·얼굴형·체형을 함께 분석하여 가장 정확한 코디를 추천합니다.</p>
          </div>

          {/* 올바른 사진 가이드 */}
          <div className="border border-gray-100 rounded-xl overflow-hidden">
            <button
              onClick={() => setShowPhotoGuide((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-3 text-xs font-semibold text-gray-500 hover:bg-gray-50 transition-colors"
            >
              <span>📷 더 정확한 퍼스널 컬러 분석을 위한 사진 가이드</span>
              <span className="text-gray-300">{showPhotoGuide ? "▲" : "▼"}</span>
            </button>
            {showPhotoGuide && (
              <div className="px-4 pb-4 space-y-2 text-xs text-gray-500 border-t border-gray-100">
                <p className="pt-3 text-gray-400">사진 환경에 따라 퍼스널 컬러 분석 결과가 달라질 수 있습니다. 아래 조건을 지키면 정확도가 높아집니다.</p>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="bg-green-50 rounded-lg p-2.5 space-y-1">
                    <p className="font-semibold text-green-700">✅ 이렇게 찍어주세요</p>
                    <p>• 창가 자연광 앞에서</p>
                    <p>• 필터·보정 없이</p>
                    <p>• 정면, 그림자 없이</p>
                    <p>• 민낯 또는 가벼운 베이스</p>
                    <p>• 흰색·회색 배경 권장</p>
                  </div>
                  <div className="bg-red-50 rounded-lg p-2.5 space-y-1">
                    <p className="font-semibold text-red-600">❌ 피해주세요</p>
                    <p>• 형광등·노란 조명 아래</p>
                    <p>• 강한 필터·색보정</p>
                    <p>• 역광·그림자</p>
                    <p>• 진한 색조 화장</p>
                    <p>• 썬탠 직후 사진</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ③ 패션 스타일 취향 선택 */}
        {gender && (
          <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest">
                Step 3 · 선호 스타일 <span className="normal-case font-normal text-gray-300">(최대 3개)</span>
              </p>
              {selectedStyles.size > 0 && (
                <button
                  onClick={() => setSelectedStyles(new Set())}
                  className="text-xs text-gray-400 hover:text-gray-600"
                >
                  초기화
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {styleList.map((style) => {
                const isSelected = selectedStyles.has(style.id);
                return (
                  <button
                    key={style.id}
                    onClick={() => toggleStyle(style.id)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border-2 text-left transition-all duration-150
                      ${isSelected
                        ? theme.styleChip + " shadow-sm"
                        : "bg-gray-50 border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-white"
                      }`}
                  >
                    <span className="text-lg leading-none">{style.emoji}</span>
                    <div className="min-w-0">
                      <p className={`text-sm font-semibold leading-tight ${isSelected ? "" : "text-gray-800"}`}>
                        {style.label}
                      </p>
                      <p className={`text-[11px] leading-tight mt-0.5 ${isSelected ? "opacity-80" : "text-gray-400"}`}>
                        {style.desc}
                      </p>
                    </div>
                    {isSelected && (
                      <span className="ml-auto text-white text-xs font-bold shrink-0">✓</span>
                    )}
                  </button>
                );
              })}
            </div>
            {selectedStyles.size === 0 && (
              <p className="text-xs text-gray-400 text-center pt-1">
                선택하지 않으면 LYRA가 퍼스널 컬러에 최적화된 스타일로 추천합니다
              </p>
            )}
          </div>
        )}

        {/* ④ TPO 선택 */}
        <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest">
            Step {gender ? "4" : "3"} · 상황(TPO) 선택
          </p>
          {/* 카테고리 그리드 */}
          <div className="grid grid-cols-4 gap-1.5">
            {TPO_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                onClick={() => {
                  setTpoCategory(cat.id);
                  const first = SCENARIOS.findIndex((s) => s.category === cat.id);
                  if (first !== -1) setScenarioIndex(first);
                }}
                className={`flex flex-col items-center gap-0.5 py-2 px-1 rounded-xl text-xs font-semibold border transition-all ${
                  tpoCategory === cat.id
                    ? `${theme.bg} text-white border-transparent shadow-sm`
                    : "bg-gray-50 text-gray-500 border-gray-200 hover:bg-gray-100"
                }`}
              >
                <span className="text-base leading-none">{cat.emoji}</span>
                <span>{cat.label}</span>
              </button>
            ))}
          </div>
          {/* 서브 항목 칩 */}
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {SCENARIOS.map((s, i) =>
              s.category !== tpoCategory ? null : (
                <button
                  key={i}
                  onClick={() => { setScenarioIndex(i); trackSelectTPO(SCENARIOS[i].category, SCENARIOS[i].sub_category); }}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                    scenarioIndex === i
                      ? `${theme.bg} text-white border-transparent shadow-sm`
                      : "bg-gray-50 text-gray-500 border-gray-200 hover:bg-gray-100"
                  }`}
                >
                  {s.sub_category}
                </button>
              )
            )}
          </div>
        </div>

        {/* 프로필 적용 요약 (설정된 경우) */}
        {savedProfile && (() => {
          const tags: string[] = [];
          if (savedProfile.personal_color) tags.push(savedProfile.personal_color);
          if (savedProfile.face_shape) tags.push(savedProfile.face_shape);
          if (savedProfile.ageGroup) tags.push(savedProfile.ageGroup);
          if (savedProfile.lifestyle) tags.push(savedProfile.lifestyle);
          if (savedProfile.hairLengthPref && savedProfile.hairLengthPref !== "상관없음") tags.push(`${savedProfile.hairLengthPref} 선호`);
          if (savedProfile.avoidHair?.length || savedProfile.avoidFashion?.length)
            tags.push(`제외 ${(savedProfile.avoidHair?.length ?? 0) + (savedProfile.avoidFashion?.length ?? 0)}개`);
          if (tags.length === 0) return null;
          return (
            <div className="flex items-center justify-between bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-bold text-amber-600">✦ 프로필 적용 중</span>
                {tags.map((t) => (
                  <span key={t} className="text-[10px] bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">{t}</span>
                ))}
              </div>
              <button onClick={() => setShowProfileModal(true)} className="text-[10px] text-amber-500 hover:text-amber-700 font-medium whitespace-nowrap ml-2">수정</button>
            </div>
          );
        })()}

        {/* 분석 버튼 */}
        <button
          onClick={handleAnalyze}
          disabled={loading || !user || todayCount >= effectiveLimit}
          className={`w-full py-4 rounded-xl font-bold text-white text-base transition-all duration-300 disabled:opacity-40 disabled:cursor-not-allowed ${theme.bg} ${theme.bgHover} shadow-sm`}
        >
          {loading ? (
            <span className="flex items-center justify-center gap-2">
              <span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              {loadingStep === 1 && "퍼스널 컬러 분석 중..."}
              {loadingStep === 2 && "헤어 스타일 추천 중..."}
              {loadingStep === 3 && "패션 스타일 추천 중..."}
              {loadingStep === 4 && "아이템 큐레이션 중..."}
              {loadingStep === 0 && "LYRA가 분석 중..."}
            </span>
          ) : !user ? (
            "로그인 후 이용 가능합니다"
          ) : todayCount >= effectiveLimit ? (
            `오늘 분석 횟수 초과 (${todayCount}/${effectiveLimit})`
          ) : (
            `✦ AI 분석 시작 (오늘 ${effectiveLimit - todayCount}회 남음)`
          )}
        </button>

        {/* ─── 히스토리 패널 ─── */}
        {showHistory && (
          <div ref={historyRef} className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <p className="font-bold text-gray-800 text-sm">🕐 내 분석 기록</p>
              <button
                onClick={() => { setShowHistory(false); setSelectedRecord(null); }}
                className="text-gray-400 hover:text-gray-600 text-lg leading-none"
              >
                ✕
              </button>
            </div>

            {historyLoading ? (
              <div className="py-12 text-center text-gray-400 text-sm animate-pulse">불러오는 중...</div>
            ) : historyList.length === 0 ? (
              <div className="py-12 text-center text-gray-400 text-sm">
                <p className="text-3xl mb-2">📭</p>
                <p>아직 분석 기록이 없습니다.</p>
              </div>
            ) : selectedRecord ? (
              /* 선택된 기록 상세 보기 */
              <div className="p-5 space-y-4">
                <button
                  onClick={() => setSelectedRecord(null)}
                  className="text-xs text-gray-400 hover:text-gray-600 flex items-center gap-1"
                >
                  ← 목록으로
                </button>
                <div className="space-y-1">
                  <p className="text-xs text-gray-400">
                    {selectedRecord.createdAt.toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                  </p>
                  <p className="font-semibold text-gray-800 text-sm">{selectedRecord.scenarioLabel} · {selectedRecord.gender}</p>
                </div>

                {/* 생성 이미지 썸네일 */}
                {selectedRecord.imageUrls && (() => {
                  const { hair, outfit, items } = selectedRecord.imageUrls;
                  const firstItem = items?.find(Boolean) ?? null;
                  if (!hair && !outfit && !firstItem) return null;
                  return (
                    <div className="grid grid-cols-3 gap-2">
                      {hair && (
                        <div className="space-y-1">
                          <div className="rounded-xl overflow-hidden bg-gray-50 aspect-square">
                            <img src={hair} alt="헤어" className="w-full h-full object-cover" />
                          </div>
                          <p className="text-[10px] text-gray-400 text-center">헤어 합성</p>
                        </div>
                      )}
                      {outfit && (
                        <div className="space-y-1">
                          <div className="rounded-xl overflow-hidden bg-gray-50 aspect-square">
                            <img src={outfit} alt="코디" className="w-full h-full object-contain" />
                          </div>
                          <p className="text-[10px] text-gray-400 text-center">코디</p>
                        </div>
                      )}
                      {firstItem && (
                        <div className="space-y-1">
                          <div className="rounded-xl overflow-hidden bg-gray-50 aspect-square">
                            <img src={firstItem} alt="아이템" className="w-full h-full object-cover" />
                          </div>
                          <p className="text-[10px] text-gray-400 text-center">아이템</p>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* 분석 결과 */}
                <div className="bg-gray-50 rounded-xl p-4 space-y-2 text-sm">
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-gray-400 text-xs">퍼스널 컬러</span>
                      <span className="font-semibold text-gray-800 text-sm">{selectedRecord.analysis.personal_color}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-gray-400 text-xs">얼굴형</span>
                      <span className="font-semibold text-gray-800 text-sm">{selectedRecord.analysis.face_shape}</span>
                    </div>
                    {selectedRecord.analysis.body_type && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-gray-400 text-xs">체형</span>
                        <span className="font-semibold text-gray-800 text-sm">{selectedRecord.analysis.body_type}</span>
                      </div>
                    )}
                  </div>
                  <p className="text-gray-500 italic text-xs">{selectedRecord.analysis.personal_color_desc}</p>
                </div>
                {/* 인트로 */}
                <div className={`${theme.bgLight} border ${theme.border} rounded-xl p-3 text-sm ${theme.textDark}`}>
                  <span className="font-bold">LYRA: </span>{selectedRecord.recommendations.lyra_intro}
                </div>
                {/* 헤어 */}
                <div className="border border-amber-100 bg-amber-50 rounded-xl p-4 space-y-2">
                  <p className="text-xs font-semibold text-amber-600">✂️ 헤어스타일 레이어</p>
                  <p className="font-semibold text-gray-900 text-sm">{selectedRecord.recommendations.hair.style_name}</p>
                  <p className="text-xs text-gray-600">{selectedRecord.recommendations.hair.action_plan}</p>
                  <p className="text-xs text-amber-700 italic">{selectedRecord.recommendations.hair.wow_reason}</p>
                </div>
                {/* 패션 */}
                <div className="border border-gray-100 bg-gray-50 rounded-xl p-4 space-y-2">
                  <p className="text-xs font-semibold text-gray-600">{theme.fashionIcon} 메인 패션 레이어</p>
                  <p className="font-semibold text-gray-900 text-sm">{selectedRecord.recommendations.fashion.style_name}</p>
                  <ul className="space-y-1">
                    {selectedRecord.recommendations.fashion.items.map((item, i) => (
                      <li key={i} className="text-xs text-gray-600 flex gap-2">
                        <span className="text-gray-300">•</span><span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-purple-600 italic">{selectedRecord.recommendations.fashion.wow_reason}</p>
                </div>
                {/* 아이템 */}
                <div className="border border-emerald-100 bg-emerald-50 rounded-xl p-4 space-y-2">
                  <p className="text-xs font-semibold text-emerald-600">💎 포인트 아이템 레이어</p>
                  <ul className="space-y-1">
                    {selectedRecord.recommendations.items.point_items.map((item, i) => (
                      <li key={i} className="text-xs text-gray-600 flex gap-2">
                        <span className="text-emerald-400">•</span><span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-emerald-700 italic">{selectedRecord.recommendations.items.wow_reason}</p>
                </div>
              </div>
            ) : (
              /* 기록 목록 */
              <div className="divide-y divide-gray-50">
                {historyList.map((record) => (
                  <button
                    key={record.id}
                    onClick={() => setSelectedRecord(record)}
                    className="w-full flex items-start gap-3 px-5 py-4 text-left hover:bg-gray-50 transition-colors"
                  >
                    <div className="mt-0.5 text-lg shrink-0">
                      {record.gender === "여성" ? "👗" : "👔"}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-gray-800 leading-tight">
                        {record.analysis.personal_color} · {record.analysis.face_shape}
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5">{record.scenarioLabel}</p>
                      <p className="text-xs text-gray-400 mt-0.5">
                        {record.createdAt.toLocaleDateString("ko-KR", { month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                      </p>
                    </div>
                    <span className="text-gray-300 shrink-0 mt-1">›</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 에러 */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700 whitespace-pre-wrap">
            {error}
          </div>
        )}

        {/* ─── 분석 결과 ─── */}
        {result && (
          <div ref={resultRef} className="space-y-5 pt-2">
            {/* 퍼스널 분석 리포트 */}
            <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <SectionHeader icon="🔍" title="퍼스널 분석 리포트" accent="text-gray-800" />
                {/* LYRA 코드 배지 */}
                <LyraCodeBadge
                  code={generateLyraCode(
                    correctedPersonalColor ?? result.analysis.personal_color,
                    result.analysis.face_shape,
                    result.analysis.body_type
                  )}
                />
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-gray-400">퍼스널 컬러</span>
                  <span className="font-semibold text-gray-900 text-sm">
                    {correctedPersonalColor ?? result.analysis.personal_color}
                    {correctedPersonalColor && correctedPersonalColor !== result.analysis.personal_color && (
                      <span className="ml-1.5 text-[10px] font-normal text-blue-500">(직접 선택)</span>
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-gray-400">얼굴형</span>
                  <span className="font-semibold text-gray-900 text-sm">{result.analysis.face_shape}</span>
                </div>
                {result.analysis.body_type && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-gray-400">체형</span>
                    <span className="font-semibold text-gray-900 text-sm">{result.analysis.body_type}</span>
                  </div>
                )}
              </div>
              {/* 계절 컨텍스트 배지 */}
              {(() => {
                const month = new Date().getMonth() + 1;
                const season =
                  month >= 3 && month <= 5 ? "봄 🌸" :
                  month >= 6 && month <= 8 ? "여름 ☀️" :
                  month >= 9 && month <= 11 ? "가을 🍂" : "겨울 ❄️";
                return (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 font-medium">
                      {season} 시즌 소재 기준
                    </span>
                    {result.analysis.body_type && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-teal-50 text-teal-600 font-medium border border-teal-100">
                        체형 분석 반영됨
                      </span>
                    )}
                  </div>
                );
              })()}
              <p className="text-sm text-gray-500 italic">{result.analysis.personal_color_desc}</p>

              {/* 퍼스널 컬러 직접 수정 */}
              <div className="border-t border-gray-100 pt-3 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-gray-400">결과가 다르게 느껴지시면 직접 선택해 주세요.</p>
                  <button
                    onClick={() => setShowQuiz((v) => !v)}
                    className="text-[11px] text-blue-500 hover:text-blue-700 font-medium shrink-0 ml-2"
                  >
                    {showQuiz ? "닫기" : "🔍 잘 모르겠어요"}
                  </button>
                </div>

                {/* 자가진단 퀴즈 */}
                {showQuiz && (
                  <PersonalColorQuiz
                    onComplete={(color) => {
                      setCorrectedPersonalColor(color);
                      setShowQuiz(false);
                    }}
                    onClose={() => setShowQuiz(false)}
                  />
                )}

                <div className="grid grid-cols-2 gap-1.5">
                  {(["봄 웜", "여름 쿨", "가을 웜", "겨울 쿨"] as const).map((color) => {
                    const active = (correctedPersonalColor ?? result.analysis.personal_color) === color;
                    const colorMap: Record<string, string> = {
                      "봄 웜": "bg-orange-100 border-orange-300 text-orange-700",
                      "여름 쿨": "bg-blue-100 border-blue-300 text-blue-700",
                      "가을 웜": "bg-amber-100 border-amber-400 text-amber-800",
                      "겨울 쿨": "bg-slate-100 border-slate-400 text-slate-700",
                    };
                    return (
                      <button
                        key={color}
                        onClick={() => { setCorrectedPersonalColor(color); if (!active) trackPersonalColorCorrect(color); }}
                        className={`px-3 py-2 rounded-xl border-2 text-xs font-semibold transition-all duration-150
                          ${active ? colorMap[color] + " shadow-sm" : "bg-gray-50 border-gray-200 text-gray-400 hover:border-gray-300"}`}
                      >
                        {active ? "✓ " : ""}{color}
                      </button>
                    );
                  })}
                </div>
                {correctedPersonalColor && correctedPersonalColor !== result.analysis.personal_color && (
                  <button
                    onClick={handleAnalyze}
                    disabled={loading}
                    className={`w-full py-2.5 rounded-xl text-sm font-bold text-white transition-all ${theme.bg} ${theme.bgHover} disabled:opacity-40`}
                  >
                    {loading ? "재분석 중..." : `✦ '${correctedPersonalColor}'로 재분석`}
                  </button>
                )}
              </div>

              <div className="text-sm text-gray-600 space-y-1 pt-2 border-t border-gray-100">
                <p>✨ {result.analysis.grooming_beauty_tips.primary}</p>
                <p>✨ {result.analysis.grooming_beauty_tips.secondary}</p>
              </div>
            </div>

            {/* LYRA 인트로 */}
            <div
              className={`${theme.bgLight} border ${theme.border} rounded-2xl p-4 text-sm ${theme.textDark} leading-relaxed`}
            >
              <span className="font-bold">LYRA: </span>
              {result.recommendations.lyra_intro}
            </div>

            {/* Layer 1 — 헤어 (합성 이미지 포함) */}
            <HairCard
              hair={result.recommendations.hair}
              imageUrl={hairImageUrl}
              imageLoading={hairImageLoading}
              synthesized={hairImageSynthesized}
            />

            {/* Layer 2 — 패션 (코디 이미지 포함) */}
            <FashionCard
              fashion={result.recommendations.fashion}
              fashionIcon={theme.fashionIcon}
              imageUrl={outfitImageUrl}
              imageLoading={outfitImageLoading}
              synthesized={outfitImageSynthesized}
            />

            {/* Layer 3 — 아이템 (개별 이미지 그리드) */}
            <ItemsCard
              items={result.recommendations.items}
              itemImages={itemImages}
              itemImagesLoading={itemImagesLoading}
            />

            {/* 결과 공유/저장 버튼 그룹 */}
            <div className="relative">
              <div className="grid grid-cols-2 gap-2">
                {/* 이미지 저장 */}
                <button
                  onClick={generateShareCard}
                  disabled={cardGenerating}
                  className="py-3.5 rounded-xl border-2 border-gray-200 bg-white text-sm font-semibold text-gray-600 hover:border-gray-400 hover:bg-gray-50 transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {cardGenerating ? (
                    <span className="inline-block w-4 h-4 border-2 border-gray-300 border-t-gray-600 rounded-full animate-spin" />
                  ) : (
                    <span>📥</span>
                  )}
                  이미지 저장
                </button>
                {/* 공유하기 */}
                <button
                  onClick={handleShareResult}
                  disabled={cardGenerating}
                  className={`py-3.5 rounded-xl border-2 text-sm font-semibold transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 ${theme.border} ${theme.bgLight} ${theme.textDark}`}
                >
                  <span>📤</span> 공유하기
                </button>
              </div>
              {/* PC용 결과 공유 드롭다운 */}
              {showResultShareMenu && result && (
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-50 bg-white border border-gray-200 rounded-xl shadow-lg py-1 min-w-[180px]">
                  <p className="px-3 py-1.5 text-[10px] text-gray-400 font-semibold uppercase tracking-wide border-b border-gray-100">공유 방법 선택</p>
                  {('share' in navigator) && (
                    <button
                      onClick={shareResultViaApp}
                      className="w-full flex items-center gap-2 px-3 py-2.5 text-xs text-gray-700 hover:bg-gray-50"
                    >
                      📲 앱으로 공유
                    </button>
                  )}
                  <button
                    onClick={() => {
                      const text = `퍼스널컬러 ${result.analysis.personal_color} · ${result.analysis.face_shape} — LYRA가 분석한 나의 스타일 ✨`;
                      shareToX(text, SERVICE_URL);
                      setShowResultShareMenu(false);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2.5 text-xs text-gray-700 hover:bg-gray-50"
                  >
                    𝕏 X(트위터)에 공유
                  </button>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(SERVICE_URL)
                        .then(() => showToast("링크가 복사되었습니다 ✓"))
                        .catch(() => {});
                      setShowResultShareMenu(false);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2.5 text-xs text-gray-700 hover:bg-gray-50"
                  >
                    🔗 링크 복사
                  </button>
                  <button
                    onClick={() => { generateShareCard(); setShowResultShareMenu(false); }}
                    className="w-full flex items-center gap-2 px-3 py-2.5 text-xs text-gray-700 hover:bg-gray-50"
                  >
                    📥 이미지 다운로드
                  </button>
                  <button
                    onClick={() => setShowResultShareMenu(false)}
                    className="w-full flex items-center gap-2 px-3 py-2.5 text-xs text-gray-400 hover:bg-gray-50 border-t border-gray-100"
                  >
                    ✕ 닫기
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 푸터 */}
        <div className="pt-4 pb-2 text-center border-t border-gray-100">
          <a
            href="/privacy"
            className="text-xs text-gray-400 hover:text-gray-600 transition-colors underline"
          >
            개인정보처리방침
          </a>
        </div>
      </div>
    </div>
  );
}
