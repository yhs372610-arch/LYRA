# LYRA 프로젝트 — Claude 행동 규칙

## 작업 완료 후 마무리 절차 (필수)

모든 작업(기능 구현, 버그 수정, 설정 변경 등) 완료 후 **반드시 아래 순서대로** 실행:

1. **`작업현황.md` 업데이트** — 변경 내용, 완료 기능, 이슈 상태 반영
2. **`git commit`** — 변경된 파일 스테이징 후 커밋
3. **`git push origin main`** — GitHub Actions CI/CD 트리거 → Firebase 자동 배포

> firebase deploy를 직접 실행한 경우에도 git commit + push는 별도로 필수 실행.

---

## 비용 정책 (중요)

수익화 전까지 **Google $300 크레딧 무과금 프로젝트**로 운영 중.

- 실제 카드 청구 없이 GCP 크레딧에서만 차감 (크레딧 만료: 2026-06-15)
- 새로운 GCP 서비스/API 도입 시 반드시 비용 영향 확인 후 제안
- 유료 전환 가능성 있는 기능(Vertex AI, Cloud Storage 등)은 크레딧 소진 여부 먼저 검토
- 기능 구현 시 최저 비용 모델/방식을 우선 선택

---

## 패션 이미지 생성 정책

| 상황 | 동작 |
|------|------|
| 전신 사진 업로드 O | 사용자 전신 사진에 추천 패션을 합성 (gemini-2.5-flash-image) |
| 전신 사진 업로드 X | 임의 모델 이미지 생성 (gemini-3.1-flash-image-preview, 텍스트→이미지) |

헤어 합성과 동일한 원칙: 전신 사진이 있으면 반드시 사용자 본인 사진 기반으로 합성.

---

## 프로젝트 개요

- **서비스명:** LYRA (AI 패션 이미지 컨설턴트)
- **배포 URL:** https://lyra-491003.web.app
- **GitHub:** https://github.com/yhs372610-arch/LYRA.git
- **스택:** Vite + React 19 + TypeScript + Tailwind CSS v4 + Firebase (Hosting + Functions) + Gemini API
