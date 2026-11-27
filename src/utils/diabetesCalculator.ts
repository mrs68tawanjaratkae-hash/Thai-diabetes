import type { AssessmentLog, RiskLevelKey, RiskLevelThai } from '../types/diabetes';

export interface RiskInterpretation {
  key: RiskLevelKey;
  label: RiskLevelThai;
  emoji: string;
  twelveYearRisk: string;
  summary: string;
  clinicalAction: string;
  badgeClass: string;
  surfaceClass: string;
  accentTextClass: string;
  barColorClass: string;
  recommendations: string[];
}

export function calculateBmi(weightKg: number, heightCm: number): number | null {
  if (!Number.isFinite(weightKg) || !Number.isFinite(heightCm)) return null;
  if (weightKg <= 0 || heightCm <= 0) return null;
  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);
  return Math.round(bmi * 100) / 100;
}

export function scoreBmi(bmi: number): 0 | 3 | 5 {
  if (bmi < 23) return 0;
  if (bmi < 27.5) return 3;
  return 5;
}

export function getBmiCategoryThai(bmi: number): string {
  if (bmi < 18.5) return 'น้ำหนักน้อยกว่าเกณฑ์ (< 18.5)';
  if (bmi < 23) return 'น้ำหนักปกติ (18.5 – 22.9)';
  if (bmi < 25) return 'น้ำหนักเกิน (23.0 – 24.9)';
  if (bmi < 27.5) return 'อ้วนระดับ 1 (25.0 – 27.4)';
  return 'อ้วนระดับ 2 / เสี่ยงสูง (≥ 27.5)';
}

export function scoreWaist(genderScore: 0 | 2, waistCm: number): 0 | 2 {
  const cutoff = genderScore === 2 ? 90 : 80;
  return waistCm >= cutoff ? 2 : 0;
}

export function interpretScore(totalScore: number): RiskInterpretation {
  if (totalScore <= 2) {
    return {
      key: 'low',
      label: 'ความเสี่ยงน้อย',
      emoji: '😊',
      twelveYearRisk: 'น้อยกว่า 5%',
      summary:
        'ระดับความเสี่ยงในการเกิดโรคเบาหวานชนิดที่ 2 ในอีก 12 ปีข้างหน้าอยู่ในเกณฑ์ต่ำ',
      clinicalAction:
        'รักษาพฤติกรรมสุขภาพที่ดีต่อเนื่อง และตรวจสุขภาพประจำปีตามปกติ',
      badgeClass: 'text-emerald-700 bg-emerald-50 border-emerald-200',
      surfaceClass: 'bg-emerald-50/70 border-emerald-200',
      accentTextClass: 'text-emerald-700',
      barColorClass: 'bg-emerald-600',
      recommendations: [
        'รับประทานอาหารให้ครบ 5 หมู่ ลดหวาน มัน เค็ม และเลือกธัญพืชไม่ขัดสี',
        'ออกกำลังกายระดับปานกลางอย่างสม่ำเสมอ อย่างน้อย 150 นาทีต่อสัปดาห์',
        'ควบคุมน้ำหนักตัวและเส้นรอบเอวให้อยู่ในเกณฑ์มาตรฐาน (ชาย < 90 ซม., หญิง < 80 ซม.)',
        'ตรวจคัดกรองสุขภาพและทำแบบประเมินซ้ำทุก 1–3 ปี',
      ],
    };
  }

  if (totalScore <= 5) {
    return {
      key: 'moderate',
      label: 'ความเสี่ยงปานกลาง',
      emoji: '🙂',
      twelveYearRisk: 'ประมาณ 5% – 10%',
      summary:
        'เริ่มมีปัจจัยเสี่ยงต่อการเกิดโรคเบาหวานในระยะยาว สามารถลดความเสี่ยงได้ชัดเจนด้วยการปรับพฤติกรรม',
      clinicalAction:
        'ปรับพฤติกรรมการรับประทานอาหารและการออกกำลังกาย พร้อมตรวจระดับน้ำตาลในเลือดตามคำแนะนำแพทย์',
      badgeClass: 'text-amber-700 bg-amber-50 border-amber-200',
      surfaceClass: 'bg-amber-50/70 border-amber-200',
      accentTextClass: 'text-amber-700',
      barColorClass: 'bg-amber-500',
      recommendations: [
        'จำกัดเครื่องดื่มรสหวาน น้ำอัดลม ชานมไข่มุก และอาหารแป้งขัดขาว',
        'เพิ่มผักใบเขียวและใยอาหารในทุกมื้อ เพื่อช่วยชะลอการดูดซึมน้ำตาล',
        'ออกกำลังกายแบบแอโรบิก (เดินเร็ว ปั่นจักรยาน ว่ายน้ำ) 30 นาที/วัน อย่างน้อย 5 วัน/สัปดาห์',
        'ตรวจวัดระดับน้ำตาลในเลือดหลังอดอาหาร (FBS) อย่างน้อยทุก 1–3 ปี',
      ],
    };
  }

  if (totalScore <= 8) {
    return {
      key: 'high',
      label: 'ความเสี่ยงสูง',
      emoji: '😟',
      twelveYearRisk: 'ประมาณ 11% – 20%',
      summary:
        'มีโอกาสเกิดโรคเบาหวานใน 12 ปีข้างหน้าในเกณฑ์สูง ควรได้รับการตรวจคัดกรองระดับน้ำตาลในเลือด',
      clinicalAction:
        'แนะนำไปพบแพทย์หรือสถานพยาบาลเพื่อตรวจเลือด (FBS หรือ HbA1c) และปรับพฤติกรรมอย่างจริงจัง',
      badgeClass: 'text-orange-700 bg-orange-50 border-orange-200',
      surfaceClass: 'bg-orange-50/70 border-orange-200',
      accentTextClass: 'text-orange-700',
      barColorClass: 'bg-orange-500',
      recommendations: [
        'เข้ารับการตรวจคัดกรองระดับน้ำตาลในเลือดขณะอดอาหาร (FBS) หรือน้ำตาลสะสม (HbA1c) ที่สถานพยาบาล',
        'ตั้งเป้าหมายลดน้ำหนัก 5–7% จากน้ำหนักปัจจุบันหากมีค่า BMI ≥ 23 กก./ม.²',
        'หลีกเลี่ยงอาหารไขมันอิ่มตัว อาหารทอด และเครื่องดื่มที่มีน้ำตาลสูงอย่างเคร่งครัด',
        'ติดตามวัดความดันโลหิตและรอบเอวอย่างสม่ำเสมอทุกเดือน',
      ],
    };
  }

  return {
    key: 'very_high',
    label: 'ความเสี่ยงสูงมาก',
    emoji: '🚨',
    twelveYearRisk: 'มากกว่า 20%',
    summary:
      'มีปัจจัยเสี่ยงสะสมหลายประการและมีโอกาสสูงที่จะเกิดโรคเบาหวานในอนาคต หรืออาจมีภาวะก่อนเบาหวานแล้ว',
    clinicalAction:
      'ควรพบแพทย์โดยเร็วเพื่อตรวจยืนยันระดับน้ำตาลในเลือด (FBS และ/หรือ HbA1c) และวางแผนดูแลสุขภาพเฉพาะบุคคล',
    badgeClass: 'text-red-700 bg-red-50 border-red-200',
    surfaceClass: 'bg-red-50/70 border-red-200',
    accentTextClass: 'text-red-700',
    barColorClass: 'bg-red-600',
    recommendations: [
      'พบแพทย์เพื่อเจาะเลือดตรวจระดับน้ำตาลขณะอดอาหาร (FBS) และระดับน้ำตาลสะสม (HbA1c) โดยเร็ว',
      'ปฏิบัติตามหลัก 3 อ. 2 ส. อย่างเข้มงวด: คุมอาหาร ลดหวานมันเค็ม ออกกำลังกาย 150+ นาที/สัปดาห์ งดบุหรี่และแอลกอฮอล์',
      'ลดน้ำหนักตัวอย่างปลอดภัย 5–10% ภายใต้การดูแลของบุคลากรทางการแพทย์หรือนักกำหนดอาหาร',
      'ติดตามความดันโลหิตและรับประทานยาตามแพทย์สั่งอย่างต่อเนื่องหากมีความดันโลหิตสูงร่วมด้วย',
    ],
  };
}

export function getFactorSpecificAdvice(log: Pick<AssessmentLog, 'q1_age' | 'q2_gender' | 'q3_bmi' | 'q4_waist' | 'q5_ht' | 'q6_family'>): string[] {
  const tips: string[] = [];
  if (log.q3_bmi > 0) {
    tips.push('ดัชนีมวลกาย (BMI) เกินเกณฑ์: ลดพลังงานจากแป้งและน้ำตาล เพิ่มโปรตีนไม่ติดมันและผักในมื้ออาหาร');
  }
  if (log.q4_waist > 0) {
    tips.push('ภาวะอ้วนลงพุง (รอบเอวเกินเกณฑ์): เน้นออกกำลังกายแบบแอโรบิกต่อเนื่องร่วมกับเวทเทรนนิ่งเพื่อลดไขมันช่องท้อง');
  }
  if (log.q5_ht > 0) {
    tips.push('มีประวัติความดันโลหิตสูง: ลดอาหารเค็ม/โซเดียม (< 2,000 มก./วัน) และวัดความดันสม่ำเสมอ');
  }
  if (log.q6_family > 0) {
    tips.push('มีประวัติเบาหวานในญาติสายตรง: แม้ปรับพฤติกรรมแล้วควรตรวจระดับน้ำตาลในเลือดประจำปีอย่างสม่ำเสมอ');
  }
  if (log.q1_age > 0) {
    tips.push('อายุตั้งแต่ 45 ปีขึ้นไป: การเผาผลาญลดลงตามวัย ควรตรวจสุขภาพประจำปีและรักษามวลกล้ามเนื้อ');
  }
  if (tips.length === 0) {
    tips.push('ไม่พบปัจจัยเสี่ยงที่แก้ไขได้เพิ่มเติมในขณะนี้ แนะนำคงพฤติกรรมสุขภาพที่ดีอย่างต่อเนื่อง');
  }
  return tips;
}

export function validateDobEightDigits(dob: string): { valid: boolean; error?: string } {
  const cleaned = dob.trim();
  if (!/^\d{8}$/.test(cleaned)) {
    return {
      valid: false,
      error: 'กรุณากรอกวันเดือนปีเกิดเป็นตัวเลข 8 หลัก รูปแบบ ววดดปปปป (เช่น 15082545 หรือ 15081997)',
    };
  }
  const day = Number(cleaned.slice(0, 2));
  const month = Number(cleaned.slice(2, 4));
  const year = Number(cleaned.slice(4, 8));
  if (month < 1 || month > 12) {
    return { valid: false, error: 'เดือนในวันเดือนปีเกิดต้องอยู่ระหว่าง 01 ถึง 12' };
  }
  if (day < 1 || day > 31) {
    return { valid: false, error: 'วันที่ในวันเดือนปีเกิดต้องอยู่ระหว่าง 01 ถึง 31' };
  }
  if (year < 1900 || year > 2600) {
    return { valid: false, error: 'ปีในวันเดือนปีเกิดไม่ถูกต้อง (รองรับทั้ง ค.ศ. และ พ.ศ.)' };
  }
  return { valid: true };
}
