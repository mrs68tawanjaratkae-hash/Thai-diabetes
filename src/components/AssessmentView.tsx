import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  HeartPulse,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { AssessmentLog, MemberProfile, SheetsSyncStatus } from '../types/diabetes';
import {
  calculateBmi,
  getBmiCategoryThai,
  getFactorSpecificAdvice,
  interpretScore,
  scoreBmi,
  scoreWaist,
} from '../utils/diabetesCalculator';

interface AssessmentViewProps {
  member: MemberProfile | null;
  token: string | null;
  onRequireAuth: () => void;
  onAssessmentSaved: (log: AssessmentLog, sync?: SheetsSyncStatus) => void;
  onGoToHistory: () => void;
  onGoToSheets: () => void;
}

export function AssessmentView({
  member,
  token,
  onRequireAuth,
  onAssessmentSaved,
  onGoToHistory,
  onGoToSheets,
}: AssessmentViewProps) {
  const [q1Age, setQ1Age] = useState<0 | 1 | 2 | null>(null);
  const [q2Gender, setQ2Gender] = useState<0 | 2 | null>(null);
  const [weightKg, setWeightKg] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [waistCm, setWaistCm] = useState('');
  const [q5Ht, setQ5Ht] = useState<0 | 2 | null>(null);
  const [q6Family, setQ6Family] = useState<0 | 4 | null>(null);

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resultLog, setResultLog] = useState<AssessmentLog | null>(null);
  const [syncInfo, setSyncInfo] = useState<SheetsSyncStatus | null>(null);
  const [isGuestPreview, setIsGuestPreview] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const weightNum = Number(weightKg);
  const heightNum = Number(heightCm);
  const waistNum = Number(waistCm);

  const liveBmi = useMemo(() => {
    if (!weightKg || !heightCm) return null;
    if (weightNum < 20 || weightNum > 300 || heightNum < 80 || heightNum > 250) return null;
    return calculateBmi(weightNum, heightNum);
  }, [weightKg, heightCm, weightNum, heightNum]);

  const liveBmiScore = useMemo(() => (liveBmi !== null ? scoreBmi(liveBmi) : null), [liveBmi]);

  const liveWaistScore = useMemo(() => {
    if (q2Gender === null || !waistCm) return null;
    if (waistNum < 40 || waistNum > 200) return null;
    return scoreWaist(q2Gender, waistNum);
  }, [q2Gender, waistCm, waistNum]);

  const answeredCount = [
    q1Age !== null,
    q2Gender !== null,
    liveBmi !== null,
    liveWaistScore !== null,
    q5Ht !== null,
    q6Family !== null,
  ].filter(Boolean).length;

  const validateAllInputs = (): string | null => {
    if (q1Age === null) return 'กรุณาเลือกคำตอบข้อที่ 1 (อายุของคุณ)';
    if (q2Gender === null) return 'กรุณาเลือกคำตอบข้อที่ 2 (เพศของคุณ)';
    if (!weightKg || !Number.isFinite(weightNum) || weightNum < 20 || weightNum > 300) {
      return 'กรุณากรอกน้ำหนักตัวที่ถูกต้อง (20 – 300 กิโลกรัม) ในข้อที่ 3';
    }
    if (!heightCm || !Number.isFinite(heightNum) || heightNum < 80 || heightNum > 250) {
      return 'กรุณากรอกส่วนสูงที่ถูกต้อง (80 – 250 เซนติเมตร) ในข้อที่ 3';
    }
    if (!waistCm || !Number.isFinite(waistNum) || waistNum < 40 || waistNum > 200) {
      return 'กรุณากรอกขนาดเส้นรอบเอวที่ถูกต้อง (40 – 200 เซนติเมตร) ในข้อที่ 4';
    }
    if (q5Ht === null) return 'กรุณาเลือกคำตอบข้อที่ 5 (ประวัติโรคความดันโลหิตสูง)';
    if (q6Family === null) return 'กรุณาเลือกคำตอบข้อที่ 6 (ประวัติโรคเบาหวานในญาติสายตรง)';
    return null;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const validationErr = validateAllInputs();
    if (validationErr) {
      setFormError(validationErr);
      return;
    }

    const bmiVal = calculateBmi(weightNum, heightNum)!;
    const q3Score = scoreBmi(bmiVal);
    const q4Score = scoreWaist(q2Gender!, waistNum);
    const total = q1Age! + q2Gender! + q3Score + q4Score + q5Ht! + q6Family!;
    const interp = interpretScore(total);

    // If user is not logged in, show instant preview result + prompt to sign in to save
    if (!member || !token) {
      const previewLog: AssessmentLog = {
        log_id: 'PREVIEW',
        user_id: 'guest',
        date_time: new Date().toISOString().slice(0, 19).replace('T', ' '),
        q1_age: q1Age!,
        q2_gender: q2Gender!,
        q3_bmi: q3Score,
        q4_waist: q4Score,
        q5_ht: q5Ht!,
        q6_family: q6Family!,
        total_score: total,
        result_text: interp.label,
        bmi_value: bmiVal,
        weight_kg: weightNum,
        height_cm: heightNum,
        waist_cm: waistNum,
      };
      setResultLog(previewLog);
      setIsGuestPreview(true);
      setSyncInfo(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/assessments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          q1_age: q1Age,
          q2_gender: q2Gender,
          weight_kg: weightNum,
          height_cm: heightNum,
          waist_cm: waistNum,
          q5_ht: q5Ht,
          q6_family: q6Family,
        }),
      });
      const data = (await res.json()) as {
        assessment?: AssessmentLog;
        sheetsSync?: SheetsSyncStatus;
        error?: string;
      };
      if (!res.ok || !data.assessment) {
        setFormError(data.error || 'ไม่สามารถบันทึกผลการประเมินได้ กรุณาลองใหม่อีกครั้ง');
        return;
      }

      setResultLog(data.assessment);
      setSyncInfo(data.sheetsSync || null);
      setIsGuestPreview(false);
      onAssessmentSaved(data.assessment, data.sheetsSync);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setFormError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setQ1Age(null);
    setQ2Gender(null);
    setWeightKg('');
    setHeightCm('');
    setWaistCm('');
    setQ5Ht(null);
    setQ6Family(null);
    setFormError(null);
    setResultLog(null);
    setSyncInfo(null);
    setIsGuestPreview(false);
  };

  if (resultLog) {
    const interp = interpretScore(resultLog.total_score);
    const factorAdvice = getFactorSpecificAdvice(resultLog);
    const markerPct = Math.min(100, Math.max(2, Math.round((resultLog.total_score / 17) * 100)));

    return (
      <section className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          {/* Status line */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200">
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-500 tabular-nums">
                {isGuestPreview
                  ? 'ผลการประเมินเบื้องต้น · ยังไม่ได้บันทึกลงบัญชีสมาชิก'
                  : `รหัสอ้างอิง ${resultLog.log_id} · บันทึกเมื่อ ${resultLog.date_time}`}
              </p>
              <h2 className="text-2xl font-bold text-slate-900">
                ผลการประเมินความเสี่ยงโรคเบาหวานใน 12 ปีข้างหน้า
              </h2>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>ทำแบบประเมินใหม่</span>
            </button>
          </div>

          {/* Guest save prompt */}
          {isGuestPreview && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-sm text-amber-900">
                <p className="font-semibold">เข้าสู่ระบบหรือสมัครสมาชิกเพื่อบันทึกประวัตินี้</p>
                <p className="text-amber-800 mt-0.5">
                  ข้อมูลการประเมินจะถูกบันทึกลงในบัญชีของคุณและตาราง ASSESSMENT_LOG สำหรับติดตามผลระยะยาว
                </p>
              </div>
              <button
                type="button"
                onClick={onRequireAuth}
                className="px-4 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                เข้าสู่ระบบ / สมัครสมาชิก
              </button>
            </div>
          )}

          {/* Sync confirmation banner */}
          {!isGuestPreview && syncInfo && (
            <div
              className={`p-3.5 rounded-xl border text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                syncInfo.synced
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2
                  className={`w-4 h-4 mt-0.5 shrink-0 ${syncInfo.synced ? 'text-emerald-600' : 'text-amber-700'}`}
                  aria-hidden="true"
                />
                <span>{syncInfo.message}</span>
              </div>
              {!syncInfo.synced && (
                <button
                  type="button"
                  onClick={onGoToSheets}
                  className="px-3 py-1.5 text-xs font-medium text-amber-900 bg-white border border-amber-300 hover:bg-amber-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  ตั้งค่าเชื่อมต่อ Google Sheets
                </button>
              )}
            </div>
          )}

          {/* Main Visual Result */}
          <div className={`rounded-2xl border p-6 sm:p-8 ${interp.surfaceClass}`}>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-start sm:items-center gap-5">
                <div
                  className="w-20 h-20 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-5xl shrink-0"
                  aria-hidden="true"
                >
                  {interp.emoji}
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-slate-600">ระดับความเสี่ยงของคุณ</p>
                  <h3 className={`text-2xl sm:text-3xl font-bold ${interp.accentTextClass}`}>
                    {interp.label}
                  </h3>
                  <p className="text-sm text-slate-700 max-w-xl leading-relaxed">{interp.summary}</p>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl px-6 py-4 text-left md:text-right shrink-0">
                <p className="text-xs text-slate-500">คะแนนรวมทั้งหมด</p>
                <p className="text-4xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                  {resultLog.total_score}
                  <span className="text-base font-normal text-slate-400"> / 17</span>
                </p>
                <p className="text-xs text-slate-600 mt-1 tabular-nums">
                  โอกาสเกิดโรคใน 12 ปี: {interp.twelveYearRisk}
                </p>
              </div>
            </div>

            {/* 4-tier Risk Spectrum Bar */}
            <div className="mt-7 space-y-2">
              <div className="relative h-3 rounded-full overflow-hidden bg-slate-200 grid grid-cols-17">
                <div className="col-span-3 bg-emerald-500" title="0–2 ความเสี่ยงน้อย" />
                <div className="col-span-3 bg-amber-400" title="3–5 ความเสี่ยงปานกลาง" />
                <div className="col-span-3 bg-orange-500" title="6–8 ความเสี่ยงสูง" />
                <div className="col-span-8 bg-red-600" title="9–17 ความเสี่ยงสูงมาก" />
              </div>
              <div className="relative h-4">
                <div
                  className="absolute -top-1 -translate-x-1/2 flex flex-col items-center"
                  style={{ left: `${markerPct}%` }}
                >
                  <span className="text-xs font-mono font-semibold text-slate-900 tabular-nums">
                    ▲ {resultLog.total_score} คะแนน
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-4 text-[11px] sm:text-xs text-slate-600 tabular-nums pt-1">
                <span>0–2 น้อย</span>
                <span className="text-center">3–5 ปานกลาง</span>
                <span className="text-center">6–8 สูง</span>
                <span className="text-right">9–17 สูงมาก</span>
              </div>
            </div>
          </div>

          {/* Recommendations */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2 text-slate-900 font-semibold">
                <HeartPulse className="w-5 h-5 text-teal-700" aria-hidden="true" />
                <h4>คำแนะนำการดูแลสุขภาพตามระดับความเสี่ยง</h4>
              </div>
              <p className="text-sm font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                {interp.clinicalAction}
              </p>
              <ul className="space-y-2.5 text-sm text-slate-700">
                {interp.recommendations.map((rec, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="font-mono text-xs font-semibold text-teal-700 mt-0.5 tabular-nums">
                      0{idx + 1}.
                    </span>
                    <span className="leading-relaxed">{rec}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2 text-slate-900 font-semibold">
                <ClipboardCheck className="w-5 h-5 text-teal-700" aria-hidden="true" />
                <h4>จุดเน้นเฉพาะบุคคลจากคำตอบของคุณ</h4>
              </div>
              <ul className="space-y-2.5 text-sm text-slate-700">
                {factorAdvice.map((tip, idx) => (
                  <li key={idx} className="p-3 rounded-lg bg-slate-50 border border-slate-200 leading-relaxed">
                    {tip}
                  </li>
                ))}
              </ul>

              {/* Score Breakdown */}
              <div className="pt-2 border-t border-slate-200">
                <p className="text-xs font-semibold text-slate-600 mb-2">สรุปคะแนนรายข้อ (ASSESSMENT_LOG)</p>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                  {[
                    { label: 'ข้อ 1 อายุ', score: resultLog.q1_age },
                    { label: 'ข้อ 2 เพศ', score: resultLog.q2_gender },
                    { label: 'ข้อ 3 BMI', score: resultLog.q3_bmi },
                    { label: 'ข้อ 4 รอบเอว', score: resultLog.q4_waist },
                    { label: 'ข้อ 5 ความดัน', score: resultLog.q5_ht },
                    { label: 'ข้อ 6 ญาติ', score: resultLog.q6_family },
                  ].map((item) => (
                    <div key={item.label} className="border border-slate-200 rounded-lg py-2 px-1 bg-white">
                      <p className="text-[11px] text-slate-500 truncate">{item.label}</p>
                      <p className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                        +{item.score}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {!isGuestPreview && (
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={onGoToHistory}
                className="px-4 py-2.5 text-sm font-medium text-teal-700 hover:bg-teal-50 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>ดูประวัติการประเมินทั้งหมดของคุณ</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-8">
      {/* Editorial Hero Split */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center space-y-4">
          <p className="text-xs font-medium text-teal-700">
            Thai Diabetes Risk Score · คัดกรองความเสี่ยงโรคเบาหวานชนิดที่ 2 ใน 12 ปีข้างหน้า
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight leading-snug text-balance">
            แบบประเมินความเสี่ยงโรคเบาหวาน 6 ข้อ สำหรับคนไทย
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
            อ้างอิงแนวทางเวชปฏิบัติสำหรับโรคเบาหวานจากราชวิทยาลัยอายุรแพทย์แห่งประเทศไทยและโรงพยาบาลศิริราช
            ประเมินโอกาสเกิดโรคเบาหวานโดยไม่ต้องเจาะเลือด เพื่อวางแผนปรับเปลี่ยนพฤติกรรมสุขภาพตั้งแต่เนิ่น ๆ
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-4">
            {member ? (
              <div className="text-sm text-slate-700 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
                <span>
                  กำลังประเมินในชื่อ:{' '}
                  <strong className="font-semibold text-slate-900">
                    {member.prefix}
                    {member.name} {member.lname}
                  </strong>{' '}
                  <span className="font-mono text-xs text-slate-500">({member.user_id})</span>
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="px-4 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
                >
                  เข้าสู่ระบบ / สมัครสมาชิกเพื่อบันทึกผล
                </button>
                <span className="text-xs text-slate-500">
                  หรือกรอกแบบประเมินด้านล่างเพื่อดูผลเบื้องต้นได้ทันที
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-slate-100 border-t lg:border-t-0 lg:border-l border-slate-200 min-h-[200px]">
          {!heroImgFailed ? (
            <img
              src="/src/assets/images/diabetes_screening_hero_1795763833718.jpg"
              alt="ภาพประกอบการคัดกรองความเสี่ยงโรคเบาหวานและการดูแลสุขภาพ"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover lg:h-full"
            />
          ) : (
            <div className="w-full h-full min-h-[220px] flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-teal-50 to-slate-100">
              <Activity className="w-10 h-10 text-teal-700 mb-2" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-700">Thai Diabetes Risk Score</p>
              <p className="text-xs text-slate-500 mt-1">ประเมิน 6 ปัจจัยเสี่ยง · คะแนนเต็ม 17 คะแนน</p>
            </div>
          )}
        </div>
      </div>

      {/* Assessment Form */}
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">คำถามประเมินความเสี่ยง (6 ข้อ)</h2>
          <p className="text-sm text-slate-600 tabular-nums">
            ตอบแล้ว <span className="font-semibold text-teal-700">{answeredCount}</span> / 6 ข้อ
          </p>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-teal-600 transition-all duration-200"
            style={{ width: `${(answeredCount / 6) * 100}%` }}
          />
        </div>

        {formError && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Q1: Age */}
          <fieldset className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
            <legend className="text-base font-semibold text-slate-900">
              1. อายุของคุณ (q1_age)
            </legend>
            <p className="text-xs text-slate-500">เลือกช่วงอายุปัจจุบันของคุณ</p>
            <div className="space-y-2">
              {[
                { value: 0 as const, label: 'น้อยกว่า 45 ปี (รวมช่วง 34–44 ปี)', pts: '0 คะแนน' },
                { value: 1 as const, label: '45 – 49 ปี', pts: '1 คะแนน' },
                { value: 2 as const, label: 'ตั้งแต่ 50 ปีขึ้นไป', pts: '2 คะแนน' },
              ].map((opt) => {
                const selected = q1Age === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`flex items-center justify-between gap-3 px-3.5 py-3 rounded-lg border text-sm cursor-pointer transition-colors ${
                      selected
                        ? 'bg-teal-50/70 border-teal-600 text-slate-900 font-medium'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="q1_age"
                        checked={selected}
                        onChange={() => setQ1Age(opt.value)}
                        className="accent-teal-700 w-4 h-4"
                      />
                      <span>{opt.label}</span>
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                      {opt.pts}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* Q2: Gender */}
          <fieldset className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
            <legend className="text-base font-semibold text-slate-900">
              2. เพศของคุณ (q2_gender)
            </legend>
            <p className="text-xs text-slate-500">
              ใช้กำหนดค่าน้ำหนักความเสี่ยงและเกณฑ์เส้นรอบเอวในข้อที่ 4
            </p>
            <div className="space-y-2">
              {[
                { value: 0 as const, label: 'หญิง', pts: '0 คะแนน' },
                { value: 2 as const, label: 'ชาย', pts: '2 คะแนน' },
              ].map((opt) => {
                const selected = q2Gender === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`flex items-center justify-between gap-3 px-3.5 py-3 rounded-lg border text-sm cursor-pointer transition-colors ${
                      selected
                        ? 'bg-teal-50/70 border-teal-600 text-slate-900 font-medium'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="q2_gender"
                        checked={selected}
                        onChange={() => setQ2Gender(opt.value)}
                        className="accent-teal-700 w-4 h-4"
                      />
                      <span>{opt.label}</span>
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                      {opt.pts}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* Q3: BMI (weight & height) */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                3. ดัชนีมวลกาย — BMI (q3_bmi)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                กรอกน้ำหนักและส่วนสูงเพื่อให้ระบบคำนวณค่า BMI และคะแนนอัตโนมัติ
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="weight_kg" className="block text-xs font-medium text-slate-700 mb-1">
                  น้ำหนัก (กิโลกรัม)
                </label>
                <input
                  id="weight_kg"
                  type="number"
                  step="0.1"
                  min={20}
                  max={300}
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="เช่น 65"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div>
                <label htmlFor="height_cm" className="block text-xs font-medium text-slate-700 mb-1">
                  ส่วนสูง (เซนติเมตร)
                </label>
                <input
                  id="height_cm"
                  type="number"
                  step="0.1"
                  min={80}
                  max={250}
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  placeholder="เช่น 170"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
              {liveBmi !== null && liveBmiScore !== null ? (
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-slate-600">BMI ที่คำนวณได้: </span>
                    <strong className="font-mono text-sm text-slate-900 tabular-nums">
                      {liveBmi.toFixed(2)} กก./ม.²
                    </strong>
                    <p className="text-slate-500 mt-0.5">{getBmiCategoryThai(liveBmi)}</p>
                  </div>
                  <span className="font-mono font-semibold text-teal-800 tabular-nums shrink-0">
                    +{liveBmiScore} คะแนน
                  </span>
                </div>
              ) : (
                <p className="text-slate-500">
                  เกณฑ์คะแนน: &lt; 23 = 0 · 23.0–27.4 = 3 · ≥ 27.5 = 5 คะแนน
                </p>
              )}
            </div>
          </div>

          {/* Q4: Waist circumference */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
            <div>
              <h3 className="text-base font-semibold text-slate-900">4. เส้นรอบเอว (q4_waist)</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                วัดรอบเอวผ่านระดับสะดือ (ชาย ≥ 90 ซม. หรือ หญิง ≥ 80 ซม. ได้ 2 คะแนน)
              </p>
            </div>

            <div>
              <label htmlFor="waist_cm" className="block text-xs font-medium text-slate-700 mb-1">
                เส้นรอบเอว (เซนติเมตร)
              </label>
              <input
                id="waist_cm"
                type="number"
                step="0.5"
                min={40}
                max={200}
                value={waistCm}
                onChange={(e) => setWaistCm(e.target.value)}
                placeholder="เช่น 84"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              {q2Gender === null ? (
                <p className="text-slate-500">กรุณาเลือกเพศในข้อที่ 2 เพื่อประเมินเกณฑ์รอบเอวอัตโนมัติ</p>
              ) : liveWaistScore !== null ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-700">
                    เกณฑ์{q2Gender === 2 ? 'เพศชาย (≥ 90 ซม.)' : 'เพศหญิง (≥ 80 ซม.)'}:{' '}
                    <strong>{liveWaistScore === 2 ? 'เกินเกณฑ์' : 'อยู่ในเกณฑ์ปกติ'}</strong>
                  </span>
                  <span className="font-mono font-semibold text-teal-800 tabular-nums shrink-0">
                    +{liveWaistScore} คะแนน
                  </span>
                </div>
              ) : (
                <p className="text-slate-500">
                  เกณฑ์{q2Gender === 2 ? 'ชาย: < 90 ซม. = 0, ≥ 90 ซม. = 2' : 'หญิง: < 80 ซม. = 0, ≥ 80 ซม. = 2'} คะแนน
                </p>
              )}
            </div>
          </div>

          {/* Q5: Hypertension */}
          <fieldset className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
            <legend className="text-base font-semibold text-slate-900">
              5. ประวัติโรคความดันโลหิตสูง (q5_ht)
            </legend>
            <p className="text-xs text-slate-500">
              เคยได้รับการวินิจฉัยว่าเป็นความดันโลหิตสูง หรือกำลังรับประทานยาลดความดันโลหิต
            </p>
            <div className="space-y-2">
              {[
                { value: 0 as const, label: 'ไม่มีประวัติความดันโลหิตสูง', pts: '0 คะแนน' },
                { value: 2 as const, label: 'มีประวัติ / กำลังรักษาความดันโลหิตสูง', pts: '2 คะแนน' },
              ].map((opt) => {
                const selected = q5Ht === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`flex items-center justify-between gap-3 px-3.5 py-3 rounded-lg border text-sm cursor-pointer transition-colors ${
                      selected
                        ? 'bg-teal-50/70 border-teal-600 text-slate-900 font-medium'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="q5_ht"
                        checked={selected}
                        onChange={() => setQ5Ht(opt.value)}
                        className="accent-teal-700 w-4 h-4"
                      />
                      <span>{opt.label}</span>
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                      {opt.pts}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* Q6: Family history */}
          <fieldset className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
            <legend className="text-base font-semibold text-slate-900">
              6. ประวัติโรคเบาหวานในญาติสายตรง (q6_family)
            </legend>
            <p className="text-xs text-slate-500">
              บิดา มารดา พี่ หรือน้องร่วมสายโลหิต เคยเป็นโรคเบาหวานหรือไม่
            </p>
            <div className="space-y-2">
              {[
                { value: 0 as const, label: 'ไม่มีประวัติในญาติสายตรง', pts: '0 คะแนน' },
                { value: 4 as const, label: 'มี (พ่อ แม่ พี่ หรือน้อง เป็นเบาหวาน)', pts: '4 คะแนน' },
              ].map((opt) => {
                const selected = q6Family === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`flex items-center justify-between gap-3 px-3.5 py-3 rounded-lg border text-sm cursor-pointer transition-colors ${
                      selected
                        ? 'bg-teal-50/70 border-teal-600 text-slate-900 font-medium'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="q6_family"
                        checked={selected}
                        onChange={() => setQ6Family(opt.value)}
                        className="accent-teal-700 w-4 h-4"
                      />
                      <span>{opt.label}</span>
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                      {opt.pts}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        </div>

        {/* Submit Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-sm text-slate-600">
            {member ? (
              <span>ผลคะแนนและคำแนะนำจะถูกบันทึกเข้าสู่ประวัติของ {member.user_id} และ Google Sheets</span>
            ) : (
              <span>สามารถดูผลการประเมินได้ทันที หรือเข้าสู่ระบบเพื่อบันทึกประวัติ</span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleReset}
              className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              ล้างข้อมูล
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {submitting
                ? 'กำลังคำนวณและบันทึกผล...'
                : member
                  ? 'ประเมินผลและบันทึกข้อมูล'
                  : 'ดูผลการประเมินเบื้องต้น'}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
