import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Sparkles,
  Star,
  Shield,
  Check,
  ArrowRight,
  Palette,
  Scissors,
  ShoppingBag,
  ChevronRight,
  Lock,
} from "lucide-react";

// ── 섹션 등장 애니메이션 훅 ──────────────────────────────────────────────────
function useReveal() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.classList.add("visible");
          observer.disconnect();
        }
      },
      { threshold: 0.12 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return ref;
}

// ── 메인 컴포넌트 ────────────────────────────────────────────────────────────
export default function LandingPage() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 30);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const goToApp = () => {
    window.location.href = "/app";
  };

  // section refs
  const proofRef = useReveal();
  const howRef = useReveal();
  const featRef = useReveal();
  const privacyRef = useReveal();
  const ctaRef = useReveal();

  return (
    <div
      style={{ fontFamily: "'Pretendard', -apple-system, BlinkMacSystemFont, sans-serif", wordBreak: "keep-all" }}
      className="bg-[#080810] text-white min-h-screen overflow-x-hidden"
    >
      {/* ── 커스텀 CSS ────────────────────────────────────────────────────── */}
      <style>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(36px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes float {
          0%,100% { transform: translateY(0px) rotate(0deg); }
          33%      { transform: translateY(-14px) rotate(1deg); }
          66%      { transform: translateY(-6px) rotate(-1deg); }
        }
        @keyframes arrowPulse {
          0%,100% { transform: translateX(0); }
          50%     { transform: translateX(5px); }
        }
        @keyframes orbPulse {
          0%,100% { transform: scale(1); opacity: 0.55; }
          50%     { transform: scale(1.08); opacity: 0.75; }
        }
        @keyframes shimmer {
          0%   { background-position: -200% center; }
          100% { background-position: 200% center; }
        }
        @keyframes badgePop {
          from { opacity:0; transform: scale(0.7) translateY(8px); }
          to   { opacity:1; transform: scale(1) translateY(0); }
        }

        .fade-up-1 { opacity:0; animation: fadeUp .8s cubic-bezier(.34,1.56,.64,1) .1s forwards; }
        .fade-up-2 { opacity:0; animation: fadeUp .8s cubic-bezier(.34,1.56,.64,1) .25s forwards; }
        .fade-up-3 { opacity:0; animation: fadeUp .8s cubic-bezier(.34,1.56,.64,1) .4s forwards; }
        .fade-up-4 { opacity:0; animation: fadeUp .8s cubic-bezier(.34,1.56,.64,1) .55s forwards; }
        .fade-up-5 { opacity:0; animation: fadeUp .8s cubic-bezier(.34,1.56,.64,1) .7s forwards; }

        .float-card { animation: float 6s ease-in-out infinite; }
        .arrow-anim { animation: arrowPulse 1.4s ease-in-out infinite; }

        .gradient-text {
          background: linear-gradient(135deg, #c084fc 0%, #f472b6 50%, #fb923c 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
        }
        .gradient-btn {
          background: linear-gradient(135deg, #8b5cf6 0%, #ec4899 100%);
          transition: all 0.35s cubic-bezier(.34,1.56,.64,1);
          position: relative;
          overflow: hidden;
        }
        .gradient-btn::after {
          content: '';
          position: absolute;
          inset: 0;
          background: linear-gradient(135deg, #a78bfa, #f472b6, #8b5cf6);
          opacity: 0;
          transition: opacity 0.3s;
        }
        .gradient-btn:hover { transform: scale(1.04) translateY(-2px); box-shadow: 0 0 35px rgba(139,92,246,.55); }
        .gradient-btn:hover::after { opacity: 1; }
        .gradient-btn > span { position: relative; z-index: 1; }

        .ghost-btn {
          border: 1px solid rgba(255,255,255,.2);
          background: rgba(255,255,255,.05);
          backdrop-filter: blur(8px);
          transition: all 0.3s cubic-bezier(.34,1.56,.64,1);
        }
        .ghost-btn:hover { border-color: rgba(168,139,250,.6); background: rgba(139,92,246,.15); transform: translateY(-2px); }

        .glass-card {
          background: rgba(255,255,255,.04);
          backdrop-filter: blur(16px);
          border: 1px solid rgba(255,255,255,.08);
          transition: all 0.35s cubic-bezier(.34,1.56,.64,1);
        }
        .glass-card:hover { border-color: rgba(139,92,246,.4); background: rgba(139,92,246,.07); transform: translateY(-4px); box-shadow: 0 16px 48px rgba(139,92,246,.15); }

        .double-bezel {
          background: rgba(255,255,255,.04);
          backdrop-filter: blur(16px);
          border: 1px solid rgba(255,255,255,.14);
          box-shadow: inset 0 0 0 1px rgba(139,92,246,.18), 0 24px 64px rgba(0,0,0,.6);
        }

        .nav-glass {
          background: rgba(8,8,16,.85);
          backdrop-filter: blur(24px);
          border-bottom: 1px solid rgba(255,255,255,.07);
        }

        .orb {
          border-radius: 50%;
          filter: blur(80px);
          animation: orbPulse 5s ease-in-out infinite;
          pointer-events: none;
        }

        .section-reveal {
          opacity: 0;
          transform: translateY(44px);
          transition: opacity 0.9s cubic-bezier(.34,1.56,.64,1), transform 0.9s cubic-bezier(.34,1.56,.64,1);
        }
        .section-reveal.visible { opacity: 1; transform: translateY(0); }

        .badge-pop { animation: badgePop .5s cubic-bezier(.34,1.56,.64,1) forwards; }
        .badge-pop-d1 { opacity:0; animation: badgePop .5s cubic-bezier(.34,1.56,.64,1) .8s forwards; }
        .badge-pop-d2 { opacity:0; animation: badgePop .5s cubic-bezier(.34,1.56,.64,1) 1.1s forwards; }
        .badge-pop-d3 { opacity:0; animation: badgePop .5s cubic-bezier(.34,1.56,.64,1) 1.4s forwards; }
        .badge-pop-d4 { opacity:0; animation: badgePop .5s cubic-bezier(.34,1.56,.64,1) 1.7s forwards; }

        .feature-row:nth-child(even) { flex-direction: row-reverse; }
        @media (max-width: 768px) { .feature-row { flex-direction: column !important; } }
      `}</style>

      {/* ── 1. 플로팅 글래스 NAV ─────────────────────────────────────────── */}
      <nav className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${scrolled ? "nav-glass" : ""}`}>
        <div className="max-w-6xl mx-auto px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xl font-black tracking-tight gradient-text">✦ LYRA</span>
            <span className="hidden sm:block text-xs text-white/30 font-medium ml-1">AI 스타일리스트</span>
          </div>
          <button
            onClick={goToApp}
            className="gradient-btn text-white text-sm font-semibold px-5 py-2.5 rounded-full flex items-center gap-1.5"
          >
            <span>무료로 시작하기</span>
            <span className="arrow-anim"><ArrowRight size={14} /></span>
          </button>
        </div>
      </nav>

      {/* ── 2. HERO ───────────────────────────────────────────────────────── */}
      <section className="relative min-h-screen flex flex-col items-center justify-center px-5 pt-24 pb-20 text-center overflow-hidden">
        {/* 배경 orb */}
        <div className="orb absolute top-1/4 left-1/4 w-[500px] h-[500px] bg-purple-600/25" style={{ animationDelay: "0s" }} />
        <div className="orb absolute bottom-1/3 right-1/4 w-[400px] h-[400px] bg-pink-600/20" style={{ animationDelay: "2s" }} />
        <div className="orb absolute top-1/2 left-1/2 w-[300px] h-[300px] bg-violet-700/15" style={{ animationDelay: "1s" }} />

        {/* 배지 */}
        <div className="fade-up-1 mb-6">
          <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold text-purple-300 border border-purple-500/30 bg-purple-500/10 backdrop-blur-sm">
            <Sparkles size={12} />
            퍼스널 컬러 · 헤어 · 패션 · 아이템 — 4가지 AI 분석
          </span>
        </div>

        {/* 헤드라인 */}
        <h1 className="fade-up-2 text-4xl sm:text-5xl md:text-7xl font-black leading-tight tracking-tight mb-6 max-w-4xl">
          나보다 나를 더 잘 아는<br />
          <span className="gradient-text">AI 스타일리스트,</span><br />
          LYRA.
        </h1>

        {/* 서브카피 */}
        <p className="fade-up-3 text-base sm:text-xl text-white/55 max-w-xl mb-10 leading-relaxed font-medium">
          단 한 장의 사진으로<br className="sm:hidden" /> 당신의 인생 스타일을 찾으세요.
          <br />퍼스널 컬러부터 헤어 합성까지, 30초 안에.
        </p>

        {/* CTA 버튼 */}
        <div className="fade-up-4 flex flex-col sm:flex-row gap-3 items-center">
          <button
            onClick={goToApp}
            className="gradient-btn text-white font-bold text-base px-8 py-4 rounded-2xl flex items-center gap-2 shadow-lg"
          >
            <span>무료로 시작하기</span>
            <span className="arrow-anim"><ArrowRight size={18} /></span>
          </button>
          <button
            onClick={goToApp}
            className="ghost-btn text-white/80 font-semibold text-base px-8 py-4 rounded-2xl flex items-center gap-2"
          >
            <Sparkles size={16} className="text-purple-400" />
            샘플 결과 보기
          </button>
        </div>

        {/* 소셜 프루프 */}
        <div className="fade-up-5 mt-10 flex items-center gap-2 text-sm text-white/35">
          <div className="flex -space-x-2">
            {["#a78bfa","#f472b6","#34d399","#60a5fa","#fbbf24"].map((c, i) => (
              <div key={i} className="w-7 h-7 rounded-full border-2 border-[#080810]" style={{ background: c }} />
            ))}
          </div>
          <span>이미 <strong className="text-white/60">1,200+명</strong>이 나만의 스타일을 발견했어요</span>
        </div>

        {/* 스크롤 힌트 */}
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 text-white/20 text-xs">
          <div className="w-px h-12 bg-gradient-to-b from-transparent to-white/20" />
          스크롤
        </div>
      </section>

      {/* ── 3. VISUAL PROOF — Before / After ─────────────────────────────── */}
      <section className="py-24 px-5">
        <div ref={proofRef} className="section-reveal max-w-5xl mx-auto">
          {/* 섹션 헤더 */}
          <div className="text-center mb-16">
            <p className="text-xs font-bold text-purple-400 tracking-widest uppercase mb-3">Visual Proof</p>
            <h2 className="text-3xl sm:text-4xl font-black mb-4">
              백 마디 말보다<br />
              <span className="gradient-text">한 번의 변화</span>가 강력합니다
            </h2>
            <p className="text-white/45 text-base max-w-sm mx-auto">사진 한 장이 어떻게 달라지는지 직접 확인하세요</p>
          </div>

          {/* Before / After 카드 */}
          <div className="flex flex-col md:flex-row items-center justify-center gap-6 md:gap-4">
            {/* BEFORE 카드 */}
            <div className="double-bezel rounded-3xl p-6 w-full max-w-xs text-center flex-shrink-0">
              <p className="text-xs font-bold text-white/30 tracking-widest uppercase mb-4">Before</p>
              {/* 얼굴 placeholder */}
              <div className="relative mx-auto w-40 h-40 rounded-full overflow-hidden mb-5"
                style={{ background: "linear-gradient(135deg, #1a1a2e, #16213e)" }}>
                <div className="absolute inset-0 flex flex-col items-center justify-end pb-4">
                  {/* 실루엣 */}
                  <div className="w-12 h-12 rounded-full bg-white/10 mb-1" />
                  <div className="w-20 h-10 rounded-t-full bg-white/8" />
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
              </div>
              <div className="space-y-2">
                <div className="h-3 rounded-full bg-white/8 w-3/4 mx-auto" />
                <div className="h-3 rounded-full bg-white/5 w-1/2 mx-auto" />
              </div>
              <p className="mt-4 text-sm text-white/25 font-medium">스타일 막막함 😶</p>
            </div>

            {/* 화살표 */}
            <div className="flex items-center justify-center flex-shrink-0 my-2 md:my-0">
              <div className="double-bezel rounded-full p-3">
                <ArrowRight size={22} className="text-purple-400 arrow-anim" />
              </div>
            </div>

            {/* AFTER 카드 */}
            <div className="double-bezel rounded-3xl p-6 w-full max-w-xs text-center flex-shrink-0 relative overflow-hidden">
              {/* 그라디언트 glow */}
              <div className="absolute -top-8 -right-8 w-36 h-36 rounded-full bg-purple-500/20 filter blur-3xl" />
              <p className="text-xs font-bold text-purple-400 tracking-widest uppercase mb-4">After LYRA</p>
              {/* 얼굴 — 컬러 버전 */}
              <div className="relative mx-auto w-40 h-40 rounded-full overflow-hidden mb-5"
                style={{ background: "linear-gradient(135deg, #4c1d95, #831843)" }}>
                <div className="absolute inset-0 flex flex-col items-center justify-end pb-4">
                  <div className="w-12 h-12 rounded-full bg-white/20 mb-1" />
                  <div className="w-20 h-10 rounded-t-full bg-white/15" />
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-purple-900/50 to-transparent" />
                <div className="absolute top-3 right-3 w-6 h-6 rounded-full bg-green-400 flex items-center justify-center">
                  <Check size={12} className="text-white font-bold" strokeWidth={3} />
                </div>
              </div>
              {/* 분석 배지들 */}
              <div className="space-y-2">
                <div className="badge-pop-d1 flex items-center justify-between px-3 py-1.5 rounded-xl bg-blue-500/20 border border-blue-400/30">
                  <span className="text-xs text-blue-300 font-semibold">퍼스널 컬러</span>
                  <span className="text-xs text-white font-bold">여름 쿨 ✓</span>
                </div>
                <div className="badge-pop-d2 flex items-center justify-between px-3 py-1.5 rounded-xl bg-purple-500/20 border border-purple-400/30">
                  <span className="text-xs text-purple-300 font-semibold">얼굴형</span>
                  <span className="text-xs text-white font-bold">달걀형 ✓</span>
                </div>
                <div className="badge-pop-d3 flex items-center justify-between px-3 py-1.5 rounded-xl bg-pink-500/20 border border-pink-400/30">
                  <span className="text-xs text-pink-300 font-semibold">추천 헤어</span>
                  <span className="text-xs text-white font-bold">레이어드 컷 ✓</span>
                </div>
              </div>
              <div className="badge-pop-d4 mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-purple-500/40 bg-purple-500/15 text-xs font-black text-purple-300">
                <Sparkles size={10} /> 나의 패션 DNA #SC-E-SL
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 4. HOW IT WORKS ───────────────────────────────────────────────── */}
      <section className="py-24 px-5 relative">
        <div className="orb absolute top-0 right-0 w-[400px] h-[400px] bg-pink-600/10" style={{ animationDelay: "1s" }} />
        <div ref={howRef} className="section-reveal max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <p className="text-xs font-bold text-pink-400 tracking-widest uppercase mb-3">How It Works</p>
            <h2 className="text-3xl sm:text-4xl font-black mb-4">
              딱 <span className="gradient-text">3단계</span>,<br />
              30초면 충분해요
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                num: "01",
                icon: <Camera size={28} className="text-purple-400" />,
                title: "사진 업로드",
                desc: "얼굴 사진 한 장만 있으면 충분해요. 전신 사진을 추가하면 패션 합성도 가능해요.",
                color: "purple",
              },
              {
                num: "02",
                icon: <Sparkles size={28} className="text-pink-400" />,
                title: "AI 3-레이어 분석",
                desc: "퍼스널 컬러·얼굴형·체형을 동시에 분석해 나에게 최적의 스타일을 찾아드려요.",
                color: "pink",
              },
              {
                num: "03",
                icon: <Star size={28} className="text-amber-400" />,
                title: "나만의 스타일 완성",
                desc: "추천 헤어를 내 사진에 AI로 합성하고, 어울리는 패션과 아이템을 확인하세요.",
                color: "amber",
              },
            ].map((step, i) => (
              <div key={i} className="glass-card rounded-3xl p-7 relative overflow-hidden">
                {/* 번호 배경 */}
                <span className="absolute top-4 right-5 text-6xl font-black text-white/4 select-none">{step.num}</span>
                {/* 아이콘 */}
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-5
                  ${step.color === "purple" ? "bg-purple-500/20 border border-purple-500/30" :
                    step.color === "pink" ? "bg-pink-500/20 border border-pink-500/30" :
                    "bg-amber-500/20 border border-amber-500/30"}`}>
                  {step.icon}
                </div>
                <div className={`text-xs font-bold tracking-widest uppercase mb-2
                  ${step.color === "purple" ? "text-purple-400" : step.color === "pink" ? "text-pink-400" : "text-amber-400"}`}>
                  Step {step.num}
                </div>
                <h3 className="text-xl font-black mb-3">{step.title}</h3>
                <p className="text-white/50 text-sm leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 5. FEATURE LAYERS ─────────────────────────────────────────────── */}
      <section className="py-24 px-5">
        <div ref={featRef} className="section-reveal max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <p className="text-xs font-bold text-violet-400 tracking-widest uppercase mb-3">3-Layer Analysis</p>
            <h2 className="text-3xl sm:text-4xl font-black mb-4">
              하나의 사진,<br />
              <span className="gradient-text">세 가지 인사이트</span>
            </h2>
          </div>

          <div className="space-y-5">
            {[
              {
                layer: "Layer 1",
                icon: <Palette size={24} className="text-violet-300" />,
                title: "퍼스널 컬러 진단",
                desc: "봄 웜·여름 쿨·가을 웜·겨울 쿨 4계절 분석. 나에게 생기를 주는 색을 찾아드려요. 어울리지 않는 색도 함께 알려드려 쇼핑 실수를 막아줍니다.",
                tags: ["봄 웜", "여름 쿨", "가을 웜", "겨울 쿨"],
                accent: "#8b5cf6",
                bg: "bg-violet-500/8 border-violet-500/20",
              },
              {
                layer: "Layer 2",
                icon: <Scissors size={24} className="text-teal-300" />,
                title: "헤어스타일 추천 + AI 합성",
                desc: "얼굴형과 퍼스널 컬러에 맞는 헤어스타일을 추천하고, 내 얼굴 사진에 직접 합성해 드려요. 미용실 가기 전 미리 확인하세요.",
                tags: ["Best 추천", "2nd 추천", "피할 스타일"],
                accent: "#14b8a6",
                bg: "bg-teal-500/8 border-teal-500/20",
              },
              {
                layer: "Layer 3",
                icon: <ShoppingBag size={24} className="text-pink-300" />,
                title: "패션 + 포인트 아이템",
                desc: "체형과 라이프스타일을 반영한 패션 스타일 추천. 어울리는 아이템까지 구체적으로 제안해 드려요. 결정 장애 걱정 없이 오늘의 코디를 완성하세요.",
                tags: ["아우터", "상·하의", "포인트 아이템"],
                accent: "#ec4899",
                bg: "bg-pink-500/8 border-pink-500/20",
              },
            ].map((feat, i) => (
              <div key={i} className={`feature-row flex flex-col md:flex-row items-center gap-8 rounded-3xl p-8 border ${feat.bg}`}
                style={{ background: `${feat.accent}08` }}>
                {/* 텍스트 */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center"
                      style={{ background: `${feat.accent}25`, border: `1px solid ${feat.accent}40` }}>
                      {feat.icon}
                    </div>
                    <span className="text-xs font-bold tracking-widest uppercase" style={{ color: feat.accent }}>{feat.layer}</span>
                  </div>
                  <h3 className="text-2xl font-black mb-3">{feat.title}</h3>
                  <p className="text-white/50 text-sm leading-relaxed mb-4">{feat.desc}</p>
                  <div className="flex flex-wrap gap-2">
                    {feat.tags.map(tag => (
                      <span key={tag} className="px-3 py-1 rounded-full text-xs font-semibold"
                        style={{ background: `${feat.accent}20`, border: `1px solid ${feat.accent}35`, color: feat.accent }}>
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
                {/* 비주얼 플레이스홀더 */}
                <div className="flex-shrink-0 w-full md:w-56 h-48 rounded-2xl flex items-center justify-center relative overflow-hidden"
                  style={{ background: `linear-gradient(135deg, ${feat.accent}15, ${feat.accent}05)`, border: `1px solid ${feat.accent}20` }}>
                  <div style={{ color: feat.accent, opacity: 0.4 }}>
                    {React.cloneElement(feat.icon, { size: 64 })}
                  </div>
                  <div className="absolute inset-0 bg-gradient-to-br from-transparent to-black/30" />
                  <div className="absolute bottom-3 left-3 right-3">
                    <div className="h-2 rounded-full mb-1.5" style={{ background: `${feat.accent}40`, width: "70%" }} />
                    <div className="h-2 rounded-full" style={{ background: `${feat.accent}25`, width: "50%" }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 6. PRIVACY TRUST ──────────────────────────────────────────────── */}
      <section className="py-24 px-5">
        <div ref={privacyRef} className="section-reveal max-w-3xl mx-auto">
          <div className="double-bezel rounded-3xl p-10 text-center relative overflow-hidden">
            <div className="absolute -top-10 left-1/2 -translate-x-1/2 w-40 h-40 rounded-full bg-green-500/15 filter blur-3xl" />
            <div className="relative">
              <div className="w-14 h-14 rounded-2xl bg-green-500/20 border border-green-500/30 flex items-center justify-center mx-auto mb-6">
                <Lock size={26} className="text-green-400" />
              </div>
              <h2 className="text-2xl sm:text-3xl font-black mb-3">당신의 사진은 안전합니다</h2>
              <p className="text-white/50 text-base mb-10 max-w-md mx-auto leading-relaxed">
                업로드된 사진은 AI 분석에만 사용되며,<br />분석 완료 즉시 서버에서 영구 삭제됩니다.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                  { icon: <Check size={16} />, text: "분석 직후 서버 즉시 삭제" },
                  { icon: <Shield size={16} />, text: "외부 제3자 공유 없음" },
                  { icon: <Lock size={16} />, text: "개인정보처리방침 준수" },
                ].map((item, i) => (
                  <div key={i} className="flex items-center gap-2.5 justify-center p-4 rounded-2xl bg-green-500/10 border border-green-500/20">
                    <div className="text-green-400 flex-shrink-0">{item.icon}</div>
                    <span className="text-sm text-white/70 font-medium text-left">{item.text}</span>
                  </div>
                ))}
              </div>
              <button
                onClick={() => window.location.href = "/privacy"}
                className="mt-6 text-xs text-white/30 hover:text-white/60 transition-colors underline underline-offset-2"
              >
                개인정보처리방침 전문 보기
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ── 7. FINAL CTA ──────────────────────────────────────────────────── */}
      <section className="py-24 px-5 relative">
        <div className="orb absolute inset-0 m-auto w-[600px] h-[400px] bg-purple-700/15" />
        <div ref={ctaRef} className="section-reveal max-w-2xl mx-auto text-center relative">
          <p className="text-xs font-bold text-purple-400 tracking-widest uppercase mb-4">지금 시작하세요</p>
          <h2 className="text-3xl sm:text-5xl font-black mb-5 leading-tight">
            지금 바로<br />
            <span className="gradient-text">나의 스타일을 발견하세요</span>
          </h2>
          <p className="text-white/45 text-base mb-3">
            무료 · 사진 1장 · 30초
          </p>
          <p className="text-white/25 text-sm mb-10">회원가입 없이 Google 계정으로 즉시 시작</p>

          <button
            onClick={goToApp}
            className="gradient-btn text-white font-black text-lg px-10 py-5 rounded-2xl inline-flex items-center gap-3 shadow-2xl"
          >
            <span>Google로 무료 시작하기</span>
            <span className="arrow-anim"><ChevronRight size={22} /></span>
          </button>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-white/25">
            <span className="flex items-center gap-1"><Check size={11} className="text-green-400" /> 무료</span>
            <span className="flex items-center gap-1"><Check size={11} className="text-green-400" /> 하루 5회 무제한 분석</span>
            <span className="flex items-center gap-1"><Check size={11} className="text-green-400" /> 분석 후 사진 즉시 삭제</span>
          </div>
        </div>
      </section>

      {/* ── 8. FOOTER ─────────────────────────────────────────────────────── */}
      <footer className="border-t border-white/6 py-10 px-5">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/25">
          <div className="flex items-center gap-2">
            <span className="font-black text-sm gradient-text">✦ LYRA</span>
            <span>— AI 패션 이미지 컨설턴트</span>
          </div>
          <div className="flex items-center gap-5">
            <button onClick={() => window.location.href = "/privacy"} className="hover:text-white/60 transition-colors">
              개인정보처리방침
            </button>
            <span>© 2026 LYRA. All rights reserved.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
