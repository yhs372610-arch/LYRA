/**
 * Canvas 기반 얼굴 복원 합성
 *
 * Gemini 이미지 편집 모델은 헤어/패션만 수정하더라도 내부적으로 이미지를 재생성하면서
 * 얼굴에 뷰티 필터(쌍꺼풀 추가, 얼굴 슬림화, 피부 보정 등)를 적용하는 문제가 있다.
 * 이 함수는 AI 편집 결과 위에 원본 얼굴 영역을 타원 그라디언트 마스크로 덧씌워
 * 원본 얼굴 특징을 복원한다.
 *
 * mode: 'hair'   → 내부 얼굴 타원(눈·코·입 영역)만 복원 — 머리 위/옆 새 헤어스타일은 유지
 * mode: 'outfit' → 상단 머리+목 영역 전체 복원 — AI가 생성한 옷은 그대로 유지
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
        const W = editImg.naturalWidth;
        const H = editImg.naturalHeight;

        // ── 베이스: AI 편집 결과 ──────────────────────────────────────────
        const canvas = document.createElement("canvas");
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext("2d");
        if (!ctx) { resolve(editedDataUrl); return; }
        ctx.drawImage(editImg, 0, 0, W, H);

        // ── 타원 파라미터 결정 ───────────────────────────────────────────
        // mode='hair':   셀카/상반신 사진에서 내부 얼굴 타원 (눈·코·입)
        //                - 이마 위/옆 새 헤어스타일이 보이도록 중심을 약간 아래로
        // mode='outfit': 전신 사진에서 머리+목 영역 전체
        //                - 얼굴이 이미지 상단 15% 정도에 위치
        let cx: number, cy: number, rx: number, ry: number;
        if (mode === "hair") {
          cx = W * 0.50;
          cy = H * 0.42;  // 얼굴 중심 (이마보다 약간 아래)
          rx = W * 0.32;  // 얼굴 가로 폭 64%
          ry = H * 0.24;  // 얼굴 세로 높이 48% → 이마 위 헤어는 AI 결과 유지
        } else {
          cx = W * 0.50;
          cy = H * 0.13;  // 전신 사진에서 머리 중심
          rx = W * 0.28;
          ry = H * 0.15;
        }

        // ── 원본 얼굴 영역 오프스크린 캔버스 ────────────────────────────
        const faceCanvas = document.createElement("canvas");
        faceCanvas.width = W;
        faceCanvas.height = H;
        const fc = faceCanvas.getContext("2d");
        if (!fc) { resolve(editedDataUrl); return; }

        // 원본 이미지를 AI 출력 크기에 맞게 스케일링
        fc.drawImage(origImg, 0, 0, W, H);

        // destination-in 합성 모드: 아래 그린 도형을 마스크로 사용
        fc.globalCompositeOperation = "destination-in";

        // 타원 그라디언트 마스크
        // - 타원 중심~inner(45%): 완전 불투명 → 얼굴 특징 완전 복원
        // - inner→outer(125%): 부드러운 페이드 → 자연스러운 경계
        const maxR = Math.max(rx, ry);
        fc.save();
        fc.translate(cx, cy);
        fc.scale(rx / maxR, ry / maxR);  // 원형 그라디언트를 타원으로 변환
        const grad = fc.createRadialGradient(0, 0, maxR * 0.45, 0, 0, maxR * 1.25);
        grad.addColorStop(0, "rgba(0,0,0,1)");
        grad.addColorStop(0.6, "rgba(0,0,0,0.95)");
        grad.addColorStop(1, "rgba(0,0,0,0)");
        fc.beginPath();
        fc.arc(0, 0, maxR * 1.25, 0, Math.PI * 2);
        fc.fillStyle = grad;
        fc.fill();
        fc.restore();

        // ── 마스킹된 원본 얼굴을 AI 결과 위에 합성 ──────────────────────
        ctx.drawImage(faceCanvas, 0, 0);

        resolve(canvas.toDataURL("image/jpeg", 0.93));
      } catch {
        // 합성 실패 시 AI 결과 그대로 반환
        resolve(editedDataUrl);
      }
    };

    origImg.onload = onLoad;
    editImg.onload = onLoad;
    origImg.onerror = () => resolve(editedDataUrl);
    editImg.onerror = () => resolve(editedDataUrl);
    origImg.src = origDataUrl;
    editImg.src = editedDataUrl;
  });
}
