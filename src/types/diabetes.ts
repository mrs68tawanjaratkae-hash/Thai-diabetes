export type RiskLevelKey = 'low' | 'moderate' | 'high' | 'very_high';

export type RiskLevelThai =
  | 'ความเสี่ยงน้อย'
  | 'ความเสี่ยงปานกลาง'
  | 'ความเสี่ยงสูง'
  | 'ความเสี่ยงสูงมาก';

export interface MemberProfile {
  user_id: string;
  prefix: string;
  name: string;
  lname: string;
  email: string;
  phone: string;
  created_at?: string;
}

export interface RegisterPayload {
  user_id: string;
  prefix: string;
  name: string;
  lname: string;
  dob: string;
  email: string;
  phone: string;
}

export interface LoginPayload {
  user_id: string;
  dob: string;
}

export interface AssessmentInput {
  q1_age: 0 | 1 | 2;
  q2_gender: 0 | 2;
  weight_kg: number;
  height_cm: number;
  waist_cm: number;
  q5_ht: 0 | 2;
  q6_family: 0 | 4;
}

export interface AssessmentLog {
  log_id: string;
  user_id: string;
  date_time: string;
  q1_age: 0 | 1 | 2;
  q2_gender: 0 | 2;
  q3_bmi: 0 | 3 | 5;
  q4_waist: 0 | 2;
  q5_ht: 0 | 2;
  q6_family: 0 | 4;
  total_score: number;
  result_text: RiskLevelThai;
  bmi_value?: number;
  weight_kg?: number;
  height_cm?: number;
  waist_cm?: number;
}

export interface SheetsSyncStatus {
  configured: boolean;
  mode: 'service_account' | 'apps_script' | 'local_only';
  synced: boolean;
  spreadsheetId: string;
  message: string;
}

export interface DashboardStats {
  totalMembers: number;
  totalAssessments: number;
  averageScore: number;
  highRiskCount: number;
  highRiskPercentage: number;
  riskDistribution: Array<{
    key: RiskLevelKey;
    label: RiskLevelThai;
    count: number;
    percentage: number;
  }>;
  genderDistribution: {
    male: number;
    female: number;
  };
  ageDistribution: {
    under45: number;
    age45to49: number;
    age50plus: number;
  };
  recentDailyCounts: Array<{
    date: string;
    count: number;
  }>;
  factorPrevalence: Array<{
    key: string;
    label: string;
    count: number;
    percentage: number;
  }>;
}

export interface SheetsConfigInfo {
  spreadsheetId: string;
  spreadsheetUrl: string;
  appsScriptUrl: string;
  syncMode: 'service_account' | 'apps_script' | 'local_only';
  memberSheetName: string;
  memberHeaders: string[];
  assessmentSheetName: string;
  assessmentHeaders: string[];
  appsScriptCode: string;
}
