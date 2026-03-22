-- ============================================================
-- LYRA — Database Schema
-- Supabase Dashboard > SQL Editor 에 붙여넣기 후 실행하세요.
-- ============================================================

-- ------------------------------------------------------------
-- 0. Extensions
-- ------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- 1. TABLES
-- ============================================================

-- ------------------------------------------------------------
-- profiles: 사용자 1:1 패션 프로필
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID        UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  gender         TEXT,                    -- '남성' | '여성' | '기타'
  face_shape     TEXT,                    -- '타원형' | '둥근형' | '각진형' | '하트형'
  body_type      TEXT,                    -- '슬림' | '보통' | '통통'
  personal_color TEXT,                   -- '봄웜톤' | '여름쿨톤' | '가을웜톤' | '겨울쿨톤'
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- scenarios: TPO 상황 룩업 테이블 (공용 정적 데이터)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.scenarios (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  category     TEXT        NOT NULL,    -- '출근' | '소개팅' | '데이트' | '캐주얼'
  sub_category TEXT        NOT NULL,    -- '평범한 날' | '중요 미팅' | '첫 만남' ...
  description  TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- styling_reports: AI 스타일링 리포트
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.styling_reports (
  id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  scenario_id        UUID        REFERENCES public.scenarios(id) ON DELETE SET NULL,
  ai_advice          TEXT,                -- AI 생성 텍스트 조언
  recommended_colors TEXT[],             -- 추천 컬러 배열 (예: ARRAY['#2C3E50', '#E8D5C4'])
  style_summary      TEXT,               -- 한줄 스타일 요약
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- recommendations: 아이템 추천 목록
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.recommendations (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  styling_report_id UUID        NOT NULL REFERENCES public.styling_reports(id) ON DELETE CASCADE,
  user_id           UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  item_name         TEXT        NOT NULL,  -- 아이템 이름
  shop_url          TEXT,                  -- 쇼핑몰 링크
  image_url         TEXT,                  -- 아이템 이미지 URL
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- 2. updated_at 자동 갱신 트리거 (profiles)
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ============================================================
-- 3. ROW LEVEL SECURITY
-- ============================================================

ALTER TABLE public.profiles       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scenarios      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.styling_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recommendations ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------
-- profiles 정책
-- ------------------------------------------------------------
CREATE POLICY "profiles: 본인 데이터 조회"
  ON public.profiles FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "profiles: 본인 데이터 삽입"
  ON public.profiles FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "profiles: 본인 데이터 수정"
  ON public.profiles FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- ------------------------------------------------------------
-- scenarios 정책 (공용 룩업 — 인증 사용자 전체 읽기 허용)
-- ------------------------------------------------------------
CREATE POLICY "scenarios: 인증 사용자 전체 조회"
  ON public.scenarios FOR SELECT
  USING (auth.role() = 'authenticated');

-- ------------------------------------------------------------
-- styling_reports 정책
-- ------------------------------------------------------------
CREATE POLICY "styling_reports: 본인 데이터 조회"
  ON public.styling_reports FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "styling_reports: 본인 데이터 삽입"
  ON public.styling_reports FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "styling_reports: 본인 데이터 수정"
  ON public.styling_reports FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "styling_reports: 본인 데이터 삭제"
  ON public.styling_reports FOR DELETE
  USING (user_id = auth.uid());

-- ------------------------------------------------------------
-- recommendations 정책
-- ------------------------------------------------------------
CREATE POLICY "recommendations: 본인 데이터 조회"
  ON public.recommendations FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "recommendations: 본인 데이터 삽입"
  ON public.recommendations FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "recommendations: 본인 데이터 수정"
  ON public.recommendations FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "recommendations: 본인 데이터 삭제"
  ON public.recommendations FOR DELETE
  USING (user_id = auth.uid());

-- ============================================================
-- 4. SEED DATA — 기본 TPO 시나리오
-- ============================================================
INSERT INTO public.scenarios (category, sub_category, description) VALUES
  ('출근',   '평범한 날',   '일반적인 출근 복장. 편안하고 단정한 스타일.'),
  ('출근',   '중요 미팅',   '클라이언트 미팅이나 발표가 있는 날. 신뢰감 있는 비즈니스 룩.'),
  ('소개팅', '첫 만남',     '첫인상이 중요한 날. 깔끔하고 호감 가는 스타일.'),
  ('소개팅', '재회',        '두 번째 만남. 좀 더 개성을 드러낼 수 있는 스타일.'),
  ('캐주얼', '주말 나들이', '편안하면서도 세련된 일상 캐주얼 룩.')
ON CONFLICT DO NOTHING;
