/**
 * Canvas 기반 얼굴 복원 합성
 *
 * Gemini 이미지 편집 모델은 헤어/패션만 수정하더라도 내부적으로 이미지를 재생성하면서
 * 얼굴에 뷰티 필터(쌍꺼풀 추가, 얼굴 슬림화, 피부 보정 등)를 적용하는 문제가 있다.
 *
 * mode: 'hair'
 *   역합성 방식 (v3): 원본을 베이스로 깔고, Gemini 결과에서 얼굴 영역만 구멍 뚫어 올림
 *   → 원본 얼굴이 100% 보장되며, Gemini가 생성한 새 헤어스타일은 얼굴 밖(머리카락 영역)에 표시
 *
 * mode: 'outfit'
 *   기존 방식: AI 결과 베이스 위에 원본 얼굴(머리+목) 영역을 destination-in 마스크로 복원
 */
export function restoreOriginalFace(
  origDataUrl: string,
  editedDataUrl: string,
  mode: "hair" | "outfit",
): Promise<string> {
  return new Promise((resolve) => {
    const origImg = new Image();
    const editImg = new Image();
    let loaded = 0;

    const onLoad = () => {
      if (++loaded < 2) return;
      try {
        if (mode === "hair") {
          // ── HAIR 모드: 역합성 방식 ──────────────────────────────────────
          // 원본 이미지 크기를 기준으로 캔버스 생성 (Gemini 출력이 1024×1024여도 무관)
          const W = origImg.naturalWidth;
          const H = origImg.naturalHeight;

          const canvas = document.createElement("canvas");
          canvas.width = W;
          canvas.height = H;
          const ctx = canvas.getContext("2d");
          if (!ctx) { resolve(editedDataUrl); return; }

          // 레이어 1: 원본 이미지 전체를 베이스로
          ctx.drawImage(origImg, 0, 0, W, H);

          // 레이어 2: Gemini 결과를 오프스크린에 그린 뒤 얼굴 영역만 구멍 뚫기
          const geminiCanvas = document.createElement("canvas");
          geminiCanvas.width = W;
          geminiCanvas.height = H;
          const gc = geminiCanvas.getContext("2d");
          if (!gc) { resolve(editedDataUrl); return; }

          // Gemini 결과를 원본 크기로 스케일링
          gc.drawImage(editImg, 0, 0, W, H);

          // destination-out: 얼굴 핵심 영역(눈·코·입·턱)만 Gemini 레이어에서 제거
          // → 그 자리에 아래에 깔린 원본 얼굴이 그대로 보임
          //
          // 타원 설계 기준 (셀카 비율):
          //   cy=0.48H(눈·코 중심), ry=0.20H → 타원 상단 H×0.28 (앞머리 하단, 눈썹 바로 위)
          //   앞머리(H×0.20~0.28): 타원 밖 → Gemini 새 헤어 노출 ✓
          //   눈썹~턱(H×0.28~0.68): 타원 안 → 원본 얼굴 복원 ✓
          //   rx=0.17W: 사이드 헤어(x<0.33W or x>0.67W) 노출 ✓
          //
          // 그라디언트 설계 (수학적 근거):
          //   눈/눈썹 영역 = 타원 경계에서 약 colorStop≈0.80 지점
          //   → colorStop 0.80에서 93% 이상 제거가 되어야 원본 눈 보호 가능
          //   → colorStop 0.93~1.0 구간에서 급격히 0%로 떨어져 앞머리 헤어 노출 보장
          const cx = W * 0.50;
          const cy = H * 0.48;  // 눈/코 레벨
          const rx = W * 0.17;  // 내부 얼굴 너비만 (사이드 헤어 제외)
          const ry = H * 0.20;  // 눈썹 상단~턱 (앞머리 영역 제외)

          const maxR = Math.max(rx, ry);
          gc.save();
          gc.globalCompositeOperation = "destination-out";
          gc.translate(cx, cy);
          gc.scale(rx / maxR, ry / maxR);

          // 핵심: colorStop 0~0.80 구간은 93%+ 제거 유지 (눈·눈썹 완전 보호)
          //       colorStop 0.80~1.00 구간만 0%로 급격히 낙하 (앞머리·사이드 헤어 노출)
          const cutGrad = gc.createRadialGradient(0, 0, maxR * 0.50, 0, 0, maxR);
          cutGrad.addColorStop(0,    "rgba(0,0,0,1)");    // 완전 제거
          cutGrad.addColorStop(0.50, "rgba(0,0,0,0.99)"); // 99% — 코·입 영역
          cutGrad.addColorStop(0.80, "rgba(0,0,0,0.93)"); // 93% — 눈·눈썹 영역 (핵심)
          cutGrad.addColorStop(0.93, "rgba(0,0,0,0.25)"); // 25% — 경계 직전 급강하
          cutGrad.addColorStop(1.0,  "rgba(0,0,0,0)");    // 0%  — 앞머리·사이드 헤어 완전 노출

          gc.beginPath();
          gc.arc(0, 0, maxR, 0, Math.PI * 2);
          gc.fillStyle = cutGrad;
          gc.fill();
          gc.restore();

          // 얼굴 구멍이 뚫린 Gemini 레이어를 원본 위에 합성
          // → 헤어스타일: Gemini 결과, 얼굴: 원본 그대로
          ctx.drawImage(geminiCanvas, 0, 0);

          resolve(canvas.toDataURL("image/jpeg", 0.93));
          return;
        }

        // ── OUTFIT 모드: 기존 방식 ───────────────────────────────────────
        // AI 결과를 베이스로, 원본의 머리+목 영역을 위에 복원
        const W = editImg.naturalWidth;
        const H = editImg.naturalHeight;

        const canvas = document.createElement("canvas");
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext("2d");
        if (!ctx) { resolve(editedDataUrl); return; }
        ctx.drawImage(editImg, 0, 0, W, H);

        const cx = W * 0.50;
        const cy = H * 0.13;  // 전신 사진에서 머리 중심
        const rx = W * 0.28;
        const ry = H * 0.15;

        const faceCanvas = document.createElement("canvas");
        faceCanvas.width = W;
        faceCanvas.height = H;
        const fc = faceCanvas.getContext("2d");
        if (!fc) { resolve(editedDataUrl); return; }

        fc.drawImage(origImg, 0, 0, W, H);
        fc.globalCompositeOperation = "destination-in";

        const maxR = Math.max(rx, ry);
        fc.save();
        fc.translate(cx, cy);
        fc.scale(rx / maxR, ry / maxR);
        const grad = fc.createRadialGradient(0, 0, maxR * 0.50, 0, 0, maxR);
        grad.addColorStop(0,    "rgba(0,0,0,1)");
        grad.addColorStop(0.65, "rgba(0,0,0,0.92)");
        grad.addColorStop(0.90, "rgba(0,0,0,0.3)");
        grad.addColorStop(1,    "rgba(0,0,0,0)");
        fc.beginPath();
        fc.arc(0, 0, maxR, 0, Math.PI * 2);
        fc.fillStyle = grad;
        fc.fill();
        fc.restore();

        ctx.drawImage(faceCanvas, 0, 0);

        resolve(canvas.toDataURL("image/jpeg", 0.93));
      } catch {
        resolve(editedDataUrl);
      }
    };

    origImg.onload = onLoad;
    editImg.onload = onLoad;
    origImg.onerror = () => resolve(editedDataUrl);
    editImg.onerror = () => resolve(editedDataUrl);
    // data URL은 CORS 불필요 — crossOrigin 절대 설정 금지 (src 이후 설정 시 CORS 실패로 drawImage가 흑색 픽셀 렌더링)
    origImg.src = origDataUrl;
    editImg.src = editedDataUrl;
  });
}
