# LYRA 프로젝트 — Claude 행동 규칙

## 작업 완료 후 마무리 절차 (필수)

모든 작업(기능 구현, 버그 수정, 설정 변경 등) 완료 후 **반드시 아래 순서대로** 실행:

1. **`작업현황.md` 업데이트** — 변경 내용, 완료 기능, 이슈 상태 반영
2. **`git commit`** — 변경된 파일 스테이징 후 커밋
3. **`git push origin main`** — GitHub Actions CI/CD 트리거 → Firebase 자동 배포

> firebase deploy를 직접 실행한 경우에도 git commit + push는 별도로 필수 실행.

---

## 프로젝트 개요

- **서비스명:** LYRA (AI 패션 이미지 컨설턴트)
- **배포 URL:** https://lyra-491003.web.app
- **GitHub:** https://github.com/yhs372610-arch/LYRA.git
- **스택:** Vite + React 19 + TypeScript + Tailwind CSS v4 + Firebase (Hosting + Functions) + Gemini API
