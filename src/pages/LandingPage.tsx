import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  ArrowRight,
  Palette,
  Scissors,
  ShoppingBag,
  ChevronRight,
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

  // 섹션 refs
  const refProof = useReveal();
  const refHow = useReveal();
  const refFeatures = useReveal();
  const refCta = useReveal();

  return (
    <div style={{ fontFamily: "'Pretendard', -apple-system, sans-serif", wordBreak: "keep-all", backgroundColor: "#F7F4EF", color: "#1C1C1E" }}>
      <style>{`
        /* ── LYRA Editorial Design System ── */

        /* 타이포그래피 */
        .display-text {
          font-size: clamp(44px, 7.5vw, 88px);
          font-weight: 900;
          letter-spacing: -0.03em;
          line-height: 1.05;
          color: #1C1C1E;
        }
        .editorial-label {
          font-size: 11px;
          font-weight: 600;
          letter-spacing: 0.18em;
          text-transform: uppercase;
          color: #6B6560;
        }
        .gold-text { color: #C9A96E; }

        /* 버튼 — gradient 완전 제거 */
        .primary-btn {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          background: #1C1C1E;
          color: #F7F4EF;
          border: none;
          border-radius: 4px;
          padding: 16px 32px;
          font-size: 15px;
          font-weight: 700;
          letter-spacing: 0.02em;
          cursor: pointer;
          transition: background 0.22s ease, transform 0.15s ease;
          text-decoration: none;
        }
        .primary-btn:hover {
          background: #C9A96E;
          transform: translateY(-1px);
        }
        .secondary-btn {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          background: transparent;
          color: #1C1C1E;
          border: 1px solid #C4B8A8;
          border-radius: 4px;
          padding: 16px 32px;
          font-size: 15px;
          font-weight: 600;
          cursor: pointer;
          transition: border-color 0.2s ease, color 0.2s ease;
          text-decoration: none;
        }
        .secondary-btn:hover {
          border-color: #1C1C1E;
        }

        /* 카드 — glass-morphism 제거 */
        .editorial-card {
          background: #FFFFFF;
          border: 1px solid #E8E4DC;
          border-radius: 4px;
          padding: 36px;
          transition: border-color 0.2s ease, transform 0.2s ease;
        }
        .editorial-card:hover {
          border-color: #C9A96E;
          transform: translateY(-2px);
        }

        /* NAV */
        .nav-clean {
          background: rgba(247, 244, 239, 0.92);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          border-bottom: 1px solid #E8E4DC;
        }

        /* 구분선 */
        .section-divider {
          width: 100%;
          height: 1px;
          background: #C4B8A8;
        }
        .gold-line-v {
          width: 1px;
          background: linear-gradient(to bottom, transparent, #C9A96E 30%, #C9A96E 70%, transparent);
        }
        .gold-line-h {
          height: 1px;
          background: linear-gradient(to right, transparent, #C9A96E, transparent);
        }

        /* 애니메이션 — bounce/float 제거, ease-out 절제 */
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(24px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .fade-up-1 { animation: fadeUp 0.7s ease-out 0.1s both; }
        .fade-up-2 { animation: fadeUp 0.7s ease-out 0.25s both; }
        .fade-up-3 { animation: fadeUp 0.7s ease-out 0.4s both; }
        .fade-up-4 { animation: fadeUp 0.7s ease-out 0.55s both; }
        .fade-up-5 { animation: fadeUp 0.7s ease-out 0.7s both; }

        .section-reveal {
          opacity: 0;
          transform: translateY(28px);
          transition: opacity 0.75s ease-out, transform 0.75s ease-out;
        }
        .section-reveal.visible {
          opacity: 1;
          transform: translateY(0);
        }

        /* 결과 목업 카드 */
        .mock-frame {
          background: #FFFFFF;
          border: 1px solid #C4B8A8;
          border-radius: 2px;
          overflow: hidden;
          box-shadow: 0 12px 40px rgba(28, 28, 30, 0.08);
        }

        /* 다크 섹션 내부 텍스트 */
        .dark-section { background: #1C1C1E; }
        .dark-section .editorial-label { color: #6B6560; }
        .dark-section .gold-text { color: #C9A96E; }

        /* How It Works 아이콘 */
        .step-icon-wrap {
          width: 52px;
          height: 52px;
          border-radius: 4px;
          background: rgba(28, 28, 30, 0.07);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        /* 기능 아이콘 (다크 섹션) */
        .feature-icon-wrap {
          width: 44px;
          height: 44px;
          border-radius: 4px;
          background: rgba(201, 169, 110, 0.15);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        /* 결과 배지 */
        .result-badge {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: #F7F4EF;
          border: 1px solid #C4B8A8;
          border-radius: 2px;
          padding: 6px 10px;
          font-size: 11px;
          font-weight: 600;
          color: #1C1C1E;
          white-space: nowrap;
        }

        /* 아바타 스택 */
        .avatar-stack { display: flex; }
        .avatar-stack span {
          width: 28px;
          height: 28px;
          border-radius: 50%;
          border: 2px solid #F7F4EF;
          margin-left: -8px;
          font-size: 12px;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .avatar-stack span:first-child { margin-left: 0; }

        /* 다크 섹션 버티컬 divider */
        .feature-divider {
          width: 1px;
          background: rgba(201, 169, 110, 0.25);
          align-self: stretch;
        }

        /* 프로세스 스텝 */
        .process-step {
          display: flex;
          align-items: flex-start;
          gap: 12px;
        }
        .process-num {
          width: 24px;
          height: 24px;
          border-radius: 50%;
          border: 1px solid #C9A96E;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 11px;
          font-weight: 700;
          color: #C9A96E;
          flex-shrink: 0;
          margin-top: 1px;
        }

        /* 체크리스트 */
        .check-item {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 14px;
          color: #6B6560;
        }
        .check-dot {
          width: 18px;
          height: 18px;
          border-radius: 50%;
          background: rgba(201, 169, 110, 0.2);
          border: 1px solid #C9A96E;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
      `}</style>

      {/* ── NAV ──────────────────────────────────────────────────────────────── */}
      <nav
        style={{ position: "fixed", top: 0, left: 0, right: 0, zIndex: 100 }}
        className={scrolled ? "nav-clean" : ""}
      >
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px", height: 64, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          {/* 로고 */}
          <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
            <span style={{ fontSize: 22, fontWeight: 900, letterSpacing: "-0.03em", color: "#1C1C1E", lineHeight: 1 }}>LYRA</span>
            <span className="editorial-label" style={{ fontSize: 9 }}>AI STYLE CONSULTANT</span>
          </div>

          {/* CTA */}
          <button className="primary-btn" onClick={goToApp} style={{ padding: "10px 22px", fontSize: 13 }}>
            시작하기
            <ChevronRight size={14} />
          </button>
        </div>
      </nav>

      {/* ── HERO — 에디토리얼 스플릿 ─────────────────────────────────────────── */}
      <section style={{ paddingTop: 120, paddingBottom: 80, minHeight: "100vh", display: "flex", alignItems: "center" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px", width: "100%" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 64, alignItems: "center" }}
               className="hero-grid">

            {/* 좌측 텍스트 */}
            <div>
              <p className="editorial-label fade-up-1" style={{ marginBottom: 24 }}>
                AI STYLE CONSULTANT · 2026
              </p>

              <h1 className="display-text fade-up-2" style={{ marginBottom: 28 }}>
                당신만을 위한<br />
                스타일리스트가<br />
                <span className="gold-text">생겼습니다.</span>
              </h1>

              <p className="fade-up-3" style={{ fontSize: 17, lineHeight: 1.75, color: "#6B6560", marginBottom: 36, maxWidth: 420 }}>
                퍼스널 컬러부터 헤어 합성까지.<br />
                사진 한 장으로 에디토리얼 수준의<br />스타일 분석을 경험해보세요.
              </p>

              <div className="fade-up-4" style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 36 }}>
                <button className="primary-btn" onClick={goToApp}>
                  무료로 시작하기
                  <ArrowRight size={16} />
                </button>
                <button className="secondary-btn" onClick={goToApp}>
                  결과 미리보기
                </button>
              </div>

              {/* 소셜 증명 */}
              <div className="fade-up-5" style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div className="avatar-stack">
                  {["#C8847A", "#7A8FA6", "#C9A96E", "#8FA3B8", "#B87470"].map((bg, i) => (
                    <span key={i} style={{ background: bg, color: "#fff", fontSize: 11 }}>
                      {["😊", "😎", "✨", "💄", "👗"][i]}
                    </span>
                  ))}
                </div>
                <p style={{ fontSize: 13, color: "#6B6560" }}>
                  <strong style={{ color: "#1C1C1E" }}>1,200+명</strong>이 나만의 스타일을 발견했어요
                </p>
              </div>
            </div>

            {/* 우측 — 앱 결과 목업 */}
            <div style={{ position: "relative" }} className="hero-visual">
              {/* 메인 목업 프레임 */}
              <div className="mock-frame" style={{ padding: 20 }}>
                {/* 앱 헤더 시뮬레이션 */}
                <div style={{ borderBottom: "1px solid #E8E4DC", paddingBottom: 12, marginBottom: 16, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div>
                    <p style={{ fontSize: 18, fontWeight: 900, letterSpacing: "-0.03em", color: "#1C1C1E" }}>LYRA</p>
                    <p style={{ fontSize: 9, fontWeight: 600, letterSpacing: "0.15em", textTransform: "uppercase", color: "#6B6560" }}>AI STYLE CONSULTANT</p>
                  </div>
                  <div style={{ width: 28, height: 28, borderRadius: "50%", background: "#C8847A", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12 }}>
                    👤
                  </div>
                </div>

                {/* 분석 결과 카드들 */}
                <div>
                  {/* 퍼스널 컬러 */}
                  <div style={{ background: "#FDF8F2", border: "1px solid #E8E4DC", borderRadius: 8, padding: "12px 14px", marginBottom: 10 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                      <div style={{ width: 28, height: 28, borderRadius: 4, background: "#C9A96E", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <Palette size={14} color="#fff" />
                      </div>
                      <div>
                        <p style={{ fontSize: 9, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: "#6B6560" }}>PERSONAL COLOR</p>
                        <p style={{ fontSize: 13, fontWeight: 700, color: "#1C1C1E" }}>여름 쿨 (Summer Cool)</p>
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      {["#A8C4D4", "#7FA8B8", "#C4D8E4", "#8FA3B8", "#B4CAD8"].map((c, i) => (
                        <div key={i} style={{ width: 20, height: 20, borderRadius: "50%", background: c, border: "1px solid #E8E4DC" }} />
                      ))}
                    </div>
                  </div>

                  {/* 헤어 추천 */}
                  <div style={{ background: "#F8F6F2", border: "1px solid #E8E4DC", borderRadius: 8, padding: "12px 14px", marginBottom: 10 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <div style={{ width: 28, height: 28, borderRadius: 4, background: "#7A8FA6", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <Scissors size={14} color="#fff" />
                      </div>
                      <div>
                        <p style={{ fontSize: 9, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: "#6B6560" }}>HAIRSTYLE</p>
                        <p style={{ fontSize: 13, fontWeight: 700, color: "#1C1C1E" }}>버터플라이 컷 + 레이어</p>
                      </div>
                    </div>
                  </div>

                  {/* 패션 추천 */}
                  <div style={{ background: "#F8F6F2", border: "1px solid #E8E4DC", borderRadius: 8, padding: "12px 14px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                      <div style={{ width: 28, height: 28, borderRadius: 4, background: "#C8847A", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <ShoppingBag size={14} color="#fff" />
                      </div>
                      <div>
                        <p style={{ fontSize: 9, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: "#6B6560" }}>FASHION</p>
                        <p style={{ fontSize: 13, fontWeight: 700, color: "#1C1C1E" }}>스트릿 대비 레이어드</p>
                      </div>
                    </div>
                    <p style={{ fontSize: 11, color: "#6B6560", lineHeight: 1.5 }}>오버사이즈 크롭 재킷 · 와이드 데님 · 청키 스니커즈</p>
                  </div>
                </div>
              </div>

              {/* 배지 오버레이 — 우상단 */}
              <div className="result-badge" style={{ position: "absolute", top: -14, right: -14 }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#C9A96E" }} />
                여름 쿨 분석 완료
              </div>

              {/* 배지 오버레이 — 좌하단 */}
              <div className="result-badge" style={{ position: "absolute", bottom: -14, left: -14 }}>
                <Check size={10} color="#C9A96E" />
                헤어 합성 미리보기
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Hero → Proof 구분선 */}
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }}>
        <div className="section-divider" />
      </div>

      {/* ── VISUAL PROOF ─────────────────────────────────────────────────────── */}
      <section ref={refProof} className="section-reveal" style={{ padding: "96px 0", backgroundColor: "#EDE9E1" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }}>
          {/* 헤더 */}
          <div style={{ marginBottom: 64, textAlign: "center" }}>
            <p className="editorial-label" style={{ marginBottom: 16 }}>THE TRANSFORMATION</p>
            <h2 style={{ fontSize: "clamp(32px, 5vw, 52px)", fontWeight: 900, letterSpacing: "-0.03em", lineHeight: 1.1 }}>
              사진 한 장이<br /><span className="gold-text">스타일로.</span>
            </h2>
          </div>

          {/* 3컬럼 그리드 */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", gap: 0, alignItems: "center" }}>
            {/* Before */}
            <div style={{ textAlign: "center" }}>
              <div style={{ background: "#D4D0C8", border: "1px solid #C4B8A8", borderRadius: 2, padding: "40px 24px", marginBottom: 16 }}>
                <div style={{ width: 80, height: 80, borderRadius: "50%", background: "#B8B4AC", margin: "0 auto 16px", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Camera size={32} color="#8A8680" />
                </div>
                <p style={{ fontSize: 13, color: "#8A8680", fontWeight: 600 }}>사진 업로드</p>
              </div>
              <p className="editorial-label">BEFORE</p>
            </div>

            {/* 가운데 프로세스 */}
            <div style={{ padding: "0 48px", display: "flex", flexDirection: "column", alignItems: "center", gap: 0, minWidth: 200 }}>
              <div className="gold-line-v" style={{ height: 24 }} />

              <div className="process-step" style={{ margin: "0 0 0 0", width: "100%" }}>
                <div className="process-num">1</div>
                <div>
                  <p style={{ fontSize: 13, fontWeight: 700, color: "#1C1C1E", lineHeight: 1.3 }}>퍼스널 컬러 감지</p>
                  <p style={{ fontSize: 11, color: "#6B6560", marginTop: 2 }}>4계절 분류 + 컬러 팔레트</p>
                </div>
              </div>

              <div className="gold-line-v" style={{ height: 24 }} />

              <div className="process-step" style={{ width: "100%" }}>
                <div className="process-num">2</div>
                <div>
                  <p style={{ fontSize: 13, fontWeight: 700, color: "#1C1C1E", lineHeight: 1.3 }}>헤어 합성</p>
                  <p style={{ fontSize: 11, color: "#6B6560", marginTop: 2 }}>내 사진에 직접 적용</p>
                </div>
              </div>

              <div className="gold-line-v" style={{ height: 24 }} />

              <div className="process-step" style={{ width: "100%" }}>
                <div className="process-num">3</div>
                <div>
                  <p style={{ fontSize: 13, fontWeight: 700, color: "#1C1C1E", lineHeight: 1.3 }}>패션 스타일링</p>
                  <p style={{ fontSize: 11, color: "#6B6560", marginTop: 2 }}>전신 사진 기반 합성</p>
                </div>
              </div>

              <div className="gold-line-v" style={{ height: 24 }} />
            </div>

            {/* After */}
            <div style={{ textAlign: "center" }}>
              <div style={{ background: "#FFFFFF", border: "1px solid #C9A96E", borderRadius: 2, padding: "40px 24px", marginBottom: 16, position: "relative" }}>
                <div style={{ width: 80, height: 80, borderRadius: "50%", background: "#C9A96E", margin: "0 auto 16px", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <span style={{ fontSize: 32 }}>✨</span>
                </div>
                <p style={{ fontSize: 13, color: "#1C1C1E", fontWeight: 700 }}>나만의 스타일 완성</p>
                {/* 퍼스널컬러 배지 */}
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, justifyContent: "center", marginTop: 16 }}>
                  {["퍼스널 컬러", "얼굴형", "헤어 추천", "패션 DNA"].map((tag) => (
                    <span key={tag} style={{ fontSize: 10, fontWeight: 600, background: "#F7F4EF", border: "1px solid #C4B8A8", borderRadius: 2, padding: "3px 8px", color: "#6B6560" }}>
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
              <p className="editorial-label">AFTER</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── HOW IT WORKS ─────────────────────────────────────────────────────── */}
      <section ref={refHow} className="section-reveal" style={{ padding: "96px 0", backgroundColor: "#F7F4EF" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }}>
          <div style={{ marginBottom: 64, textAlign: "center" }}>
            <p className="editorial-label" style={{ marginBottom: 16 }}>HOW IT WORKS</p>
            <h2 style={{ fontSize: "clamp(28px, 4vw, 44px)", fontWeight: 900, letterSpacing: "-0.03em", lineHeight: 1.1 }}>
              3단계로 완성되는<br />나만의 스타일 리포트
            </h2>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 24 }} className="how-grid">
            {[
              {
                num: "01",
                icon: <Camera size={22} color="#1C1C1E" />,
                title: "사진 업로드",
                desc: "얼굴·상반신 사진 1장으로 시작하세요. 전신 사진을 추가하면 패션 합성까지 가능해요.",
                accent: "#C9A96E",
              },
              {
                num: "02",
                icon: <Palette size={22} color="#1C1C1E" />,
                title: "AI 분석",
                desc: "퍼스널 컬러, 얼굴형, 체형을 분석하고 3-레이어 스타일 리포트를 생성해요.",
                accent: "#C9A96E",
              },
              {
                num: "03",
                icon: <ShoppingBag size={22} color="#1C1C1E" />,
                title: "스타일 완성",
                desc: "헤어 합성 이미지와 패션 코디 이미지로 변화된 내 모습을 바로 확인하세요.",
                accent: "#C9A96E",
              },
            ].map(({ num, icon, title, desc }) => (
              <div key={num} className="editorial-card" style={{ position: "relative" }}>
                {/* 배경 번호 */}
                <p style={{ position: "absolute", top: 20, right: 24, fontSize: 48, fontWeight: 900, color: "rgba(28,28,30,0.06)", lineHeight: 1, userSelect: "none" }}>
                  {num}
                </p>

                <div className="step-icon-wrap" style={{ marginBottom: 20 }}>
                  {icon}
                </div>

                <p style={{ fontSize: 18, fontWeight: 800, color: "#1C1C1E", marginBottom: 10, letterSpacing: "-0.01em" }}>{title}</p>
                <p style={{ fontSize: 14, lineHeight: 1.7, color: "#6B6560" }}>{desc}</p>

                {/* Gold accent dot */}
                <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#C9A96E", marginTop: 20 }} />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 3-LAYER FEATURES — 유일한 다크 섹션 ────────────────────────────── */}
      <section ref={refFeatures} className="section-reveal dark-section" style={{ padding: "96px 0" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }}>
          <div style={{ marginBottom: 64, textAlign: "center" }}>
            <p className="editorial-label" style={{ marginBottom: 16 }}>3-LAYER ANALYSIS</p>
            <h2 style={{ fontSize: "clamp(28px, 4vw, 44px)", fontWeight: 900, letterSpacing: "-0.03em", lineHeight: 1.1, color: "#F7F4EF" }}>
              깊이 다른 분석,<br /><span className="gold-text">3가지 레이어.</span>
            </h2>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr auto 1fr", gap: 0, alignItems: "stretch" }} className="feature-grid">
            {[
              {
                num: "01",
                icon: <Palette size={20} color="#C9A96E" />,
                title: "퍼스널 컬러 & 얼굴형",
                desc: "봄 웜 · 여름 쿨 · 가을 웜 · 겨울 쿨 4계절 분류와 얼굴형 분석으로 나에게 어울리는 컬러 팔레트를 발견합니다.",
                tags: ["퍼스널 컬러", "얼굴형", "체형", "그루밍 팁"],
              },
              {
                num: "02",
                icon: <Scissors size={20} color="#C9A96E" />,
                title: "헤어스타일 합성",
                desc: "내 사진에 직접 추천 헤어를 합성해 드려요. 나이대·모질·TPO를 반영한 2026 트렌드 헤어 추천입니다.",
                tags: ["헤어 합성", "2026 트렌드", "TPO 반영", "메이크업 통일"],
              },
              {
                num: "03",
                icon: <ShoppingBag size={20} color="#C9A96E" />,
                title: "패션 & 아이템",
                desc: "전신 사진이 있다면 직접 패션을 입혀드려요. 포인트 아이템 3개와 구체적인 스타일링 가이드까지 제공합니다.",
                tags: ["전신 합성", "포인트 아이템", "계절 소재", "코디 이미지"],
              },
            ].map(({ num, icon, title, desc, tags }, i) => (
              <React.Fragment key={num}>
                <div style={{ padding: "0 24px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
                    <div className="feature-icon-wrap">{icon}</div>
                    <span style={{ fontFamily: "Courier New, monospace", fontSize: 13, fontWeight: 700, color: "#C9A96E" }}>{num}</span>
                  </div>

                  <p style={{ fontSize: 18, fontWeight: 800, color: "#F7F4EF", marginBottom: 12, letterSpacing: "-0.01em" }}>{title}</p>
                  <p style={{ fontSize: 14, lineHeight: 1.75, color: "#8A8480", marginBottom: 20 }}>{desc}</p>

                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {tags.map((tag) => (
                      <span key={tag} style={{ fontSize: 11, fontWeight: 600, border: "1px solid rgba(247,244,239,0.25)", borderRadius: 2, padding: "4px 10px", color: "rgba(247,244,239,0.6)" }}>
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                {/* divider — 마지막 아이템 제외 */}
                {i < 2 && <div className="feature-divider" />}
              </React.Fragment>
            ))}
          </div>
        </div>
      </section>

      {/* ── FINAL CTA ────────────────────────────────────────────────────────── */}
      <section ref={refCta} className="section-reveal" style={{ padding: "96px 0", backgroundColor: "#EDE9E1" }}>
        <div style={{ maxWidth: 640, margin: "0 auto", padding: "0 24px", textAlign: "center" }}>
          <p className="editorial-label" style={{ marginBottom: 20 }}>지금 바로</p>

          <h2 className="display-text" style={{ marginBottom: 20 }}>
            나의 스타일을<br />
            <span className="gold-text">발견</span>하세요
          </h2>

          <p style={{ fontSize: 16, color: "#6B6560", lineHeight: 1.75, marginBottom: 40 }}>
            무료 · 사진 1장 · 30초
          </p>

          <button className="primary-btn" onClick={goToApp} style={{ marginBottom: 32, fontSize: 16, padding: "18px 40px" }}>
            Google로 무료 시작하기
            <ArrowRight size={18} />
          </button>

          {/* 체크리스트 */}
          <div style={{ display: "inline-flex", flexDirection: "column", gap: 10, alignItems: "flex-start" }}>
            {[
              "일 5회 무료 분석 제공",
              "분석 후 이미지 즉시 삭제",
              "회원가입 없이 Google 로그인",
            ].map((text) => (
              <div key={text} className="check-item">
                <div className="check-dot">
                  <Check size={10} color="#C9A96E" />
                </div>
                {text}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FOOTER ───────────────────────────────────────────────────────────── */}
      <footer style={{ backgroundColor: "#1C1C1E", padding: "48px 0 32px" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px" }}>
          {/* 상단 */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 40, flexWrap: "wrap", gap: 24 }}>
            {/* 로고 */}
            <div>
              <p style={{ fontSize: 22, fontWeight: 900, letterSpacing: "-0.03em", color: "#F7F4EF", marginBottom: 6 }}>LYRA</p>
              <p style={{ fontSize: 12, color: "#6B6560" }}>AI 패션 이미지 컨설턴트</p>
            </div>

            {/* 링크 */}
            <div style={{ display: "flex", gap: 32, flexWrap: "wrap" }}>
              <a href="/app" style={{ fontSize: 13, color: "#8A8480", textDecoration: "none", transition: "color 0.2s" }}
                 onMouseEnter={e => (e.currentTarget.style.color = "#C9A96E")}
                 onMouseLeave={e => (e.currentTarget.style.color = "#8A8480")}>
                앱 시작하기
              </a>
              <a href="/privacy" style={{ fontSize: 13, color: "#8A8480", textDecoration: "none", transition: "color 0.2s" }}
                 onMouseEnter={e => (e.currentTarget.style.color = "#C9A96E")}
                 onMouseLeave={e => (e.currentTarget.style.color = "#8A8480")}>
                개인정보처리방침
              </a>
            </div>
          </div>

          {/* 하단 구분선 */}
          <div style={{ height: 1, background: "rgba(201,169,110,0.2)", marginBottom: 24 }} />

          {/* 카피라이트 */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <p style={{ fontSize: 12, color: "#4A4844" }}>© 2026 LYRA. AI 기반 스타일 분석 서비스.</p>
            <p style={{ fontSize: 12, color: "#4A4844" }}>Powered by Gemini 2.5 Flash</p>
          </div>
        </div>
      </footer>

      {/* 반응형 CSS */}
      <style>{`
        @media (max-width: 768px) {
          .hero-grid {
            grid-template-columns: 1fr !important;
            gap: 40px !important;
          }
          .hero-visual {
            order: -1;
          }
          .how-grid {
            grid-template-columns: 1fr !important;
          }
          .feature-grid {
            grid-template-columns: 1fr !important;
          }
          .feature-divider {
            width: 100% !important;
            height: 1px !important;
            align-self: auto !important;
            margin: 8px 0;
            background: rgba(201, 169, 110, 0.25) !important;
          }
        }
        @media (max-width: 640px) {
          .primary-btn, .secondary-btn {
            width: 100%;
            justify-content: center;
          }
        }
      `}</style>
    </div>
  );
}
