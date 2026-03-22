// ============================================================
// LYRA — Database TypeScript Types
// supabase/migrations/schema.sql 과 1:1 매핑
// ============================================================

// ------------------------------------------------------------
// Row 타입 (DB에서 읽어온 전체 행)
// ------------------------------------------------------------

export interface Profile {
  id: string;
  user_id: string;
  gender: string | null;
  face_shape: string | null;
  body_type: string | null;
  personal_color: string | null;
  created_at: string;
  updated_at: string;
}

export interface Scenario {
  id: string;
  category: string;
  sub_category: string;
  description: string | null;
  created_at: string;
}

export interface StylingReport {
  id: string;
  user_id: string;
  scenario_id: string | null;
  ai_advice: string | null;
  recommended_colors: string[] | null;
  style_summary: string | null;
  created_at: string;
}

export interface Recommendation {
  id: string;
  styling_report_id: string;
  user_id: string;
  item_name: string;
  shop_url: string | null;
  image_url: string | null;
  created_at: string;
}

// ------------------------------------------------------------
// Insert 타입 (삽입 시 필수/선택 필드 구분)
// ------------------------------------------------------------

export type ProfileInsert = Omit<Profile, 'id' | 'created_at' | 'updated_at'> & {
  id?: string;
};

export type StylingReportInsert = Omit<StylingReport, 'id' | 'created_at'> & {
  id?: string;
};

export type RecommendationInsert = Omit<Recommendation, 'id' | 'created_at'> & {
  id?: string;
};

// ------------------------------------------------------------
// Update 타입 (수정 가능한 필드만 Partial)
// ------------------------------------------------------------

export type ProfileUpdate = Partial<
  Pick<Profile, 'gender' | 'face_shape' | 'body_type' | 'personal_color'>
>;

export type StylingReportUpdate = Partial<
  Pick<StylingReport, 'scenario_id' | 'ai_advice' | 'recommended_colors' | 'style_summary'>
>;

export type RecommendationUpdate = Partial<
  Pick<Recommendation, 'item_name' | 'shop_url' | 'image_url'>
>;

// ------------------------------------------------------------
// Database 네임스페이스 (supabase-js 클라이언트 타입 호환)
// ------------------------------------------------------------

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: ProfileInsert;
        Update: ProfileUpdate;
      };
      scenarios: {
        Row: Scenario;
        Insert: Omit<Scenario, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Pick<Scenario, 'category' | 'sub_category' | 'description'>>;
      };
      styling_reports: {
        Row: StylingReport;
        Insert: StylingReportInsert;
        Update: StylingReportUpdate;
      };
      recommendations: {
        Row: Recommendation;
        Insert: RecommendationInsert;
        Update: RecommendationUpdate;
      };
    };
  };
}
