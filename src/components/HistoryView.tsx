import { ChevronDown, ChevronUp, ClipboardList, Download, Search } from 'lucide-react';
import { Fragment, useEffect, useMemo, useState } from 'react';
import type { AssessmentLog, MemberProfile, RiskLevelThai } from '../types/diabetes';
import { getFactorSpecificAdvice, interpretScore } from '../utils/diabetesCalculator';

interface HistoryViewProps {
  member: MemberProfile | null;
  token: string | null;
  refreshTrigger: number;
  onRequireAuth: () => void;
  onStartAssessment: () => void;
}

const RISK_FILTERS: Array<'ทั้งหมด' | RiskLevelThai> = [
  'ทั้งหมด',
  'ความเสี่ยงน้อย',
  'ความเสี่ยงปานกลาง',
  'ความเสี่ยงสูง',
  'ความเสี่ยงสูงมาก',
];

export function HistoryView({
  member,
  token,
  refreshTrigger,
  onRequireAuth,
  onStartAssessment,
}: HistoryViewProps) {
  const [logs, setLogs] = useState<AssessmentLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [riskFilter, setRiskFilter] = useState<'ทั้งหมด' | RiskLevelThai>('ทั้งหมด');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    if (!member || !token) {
      setLogs([]);
      return;
    }

    let cancelled = false;
    const loadHistory = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/assessments/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = (await res.json()) as { assessments?: AssessmentLog[]; error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'ไม่สามารถโหลดประวัติการประเมินได้');
        }
        if (!cancelled) {
          setLogs(data.assessments || []);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการโหลดข้อมูล');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadHistory();
    return () => {
      cancelled = true;
    };
  }, [member, token, refreshTrigger]);

  const filteredLogs = useMemo(() => {
    return logs.filter((item) => {
      if (riskFilter !== 'ทั้งหมด' && item.result_text !== riskFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          item.log_id.toLowerCase().includes(q) ||
          item.date_time.toLowerCase().includes(q) ||
          item.result_text.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [logs, riskFilter, searchQuery]);

  const handleDownloadCsv = async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/sheets/export?type=assessment', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ASSESSMENT_LOG_${member?.user_id || 'export'}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      // ignore download error
    }
  };

  if (!member || !token) {
    return (
      <section className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-12 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center mx-auto text-teal-700">
          <ClipboardList className="w-6 h-6" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-semibold text-slate-900">ประวัติการประเมินรายบุคคล</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          กรุณาเข้าสู่ระบบด้วยรหัสผู้ใช้งาน (user_id) และวันเดือนปีเกิด 8 หลัก เพื่อดูประวัติการประเมินย้อนหลังของคุณ
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
          >
            เข้าสู่ระบบ / สมัครสมาชิก
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">
              ประวัติผู้ใช้งาน {member.user_id} · {member.prefix}
              {member.name} {member.lname}
            </p>
            <h2 className="text-xl font-bold text-slate-900 mt-0.5">
              ประวัติการประเมินความเสี่ยงโรคเบาหวานรายบุคคล
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            {logs.length > 0 && (
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ส่งออก CSV</span>
              </button>
            )}
            <button
              type="button"
              onClick={onStartAssessment}
              className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              ประเมินครั้งใหม่
            </button>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {RISK_FILTERS.map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setRiskFilter(filter)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  riskFilter === filter
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {filter}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-64">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหารหัส log_id หรือวันที่..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="space-y-2.5" aria-busy="true">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        )}

        {/* Error State */}
        {error && !loading && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
            {error}
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && logs.length === 0 && (
          <div className="py-12 text-center space-y-3 border border-dashed border-slate-200 rounded-xl">
            <p className="text-base font-medium text-slate-800">ยังไม่มีประวัติการประเมินของคุณ</p>
            <p className="text-sm text-slate-500">
              เริ่มทำแบบประเมินความเสี่ยงโรคเบาหวาน 6 ข้อเพื่อบันทึกข้อมูลลงในตาราง ASSESSMENT_LOG
            </p>
            <button
              type="button"
              onClick={onStartAssessment}
              className="mt-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
            >
              เริ่มทำแบบประเมินครั้งแรก
            </button>
          </div>
        )}

        {/* Populated Table */}
        {!loading && !error && logs.length > 0 && (
          <div className="overflow-x-auto">
            {filteredLogs.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                ไม่พบรายการที่ตรงกับตัวกรอง "{riskFilter}"
              </p>
            ) : (
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-3 px-3 font-medium">รหัส (log_id)</th>
                    <th className="py-3 px-3 font-medium">วัน-เวลา (date_time)</th>
                    <th className="py-3 px-2 font-medium text-right">อายุ</th>
                    <th className="py-3 px-2 font-medium text-right">เพศ</th>
                    <th className="py-3 px-2 font-medium text-right">BMI</th>
                    <th className="py-3 px-2 font-medium text-right">เอว</th>
                    <th className="py-3 px-2 font-medium text-right">ความดัน</th>
                    <th className="py-3 px-2 font-medium text-right">ญาติ</th>
                    <th className="py-3 px-3 font-medium text-right">คะแนนรวม</th>
                    <th className="py-3 px-3 font-medium">ผลการประเมิน</th>
                    <th className="py-3 px-2 font-medium text-right">รายละเอียด</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.map((log) => {
                    const interp = interpretScore(log.total_score);
                    const isExpanded = expandedId === log.log_id;
                    const factorTips = getFactorSpecificAdvice(log);

                    return (
                      <Fragment key={log.log_id}>
                        <tr
                          onClick={() => setExpandedId(isExpanded ? null : log.log_id)}
                          className="hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                          <td className="py-3 px-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                            {log.log_id}
                          </td>
                          <td className="py-3 px-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                            {log.date_time}
                          </td>
                          <td className="py-3 px-2 font-mono text-xs text-right tabular-nums text-slate-700">
                            {log.q1_age}
                          </td>
                          <td className="py-3 px-2 font-mono text-xs text-right tabular-nums text-slate-700">
                            {log.q2_gender}
                          </td>
                          <td className="py-3 px-2 font-mono text-xs text-right tabular-nums text-slate-700">
                            {log.q3_bmi}
                          </td>
                          <td className="py-3 px-2 font-mono text-xs text-right tabular-nums text-slate-700">
                            {log.q4_waist}
                          </td>
                          <td className="py-3 px-2 font-mono text-xs text-right tabular-nums text-slate-700">
                            {log.q5_ht}
                          </td>
                          <td className="py-3 px-2 font-mono text-xs text-right tabular-nums text-slate-700">
                            {log.q6_family}
                          </td>
                          <td className="py-3 px-3 font-mono font-semibold text-right tabular-nums text-slate-900">
                            {log.total_score} / 17
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span className={`font-medium ${interp.accentTextClass}`}>
                              {interp.emoji} {log.result_text}
                            </span>
                          </td>
                          <td className="py-3 px-2 text-right text-slate-400">
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 inline" />
                            ) : (
                              <ChevronDown className="w-4 h-4 inline" />
                            )}
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="bg-slate-50/70">
                            <td colSpan={11} className="p-4">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm">
                                <div className="space-y-1.5">
                                  <p className="font-semibold text-slate-900">
                                    คำแนะนำหลัก ({interp.label} · โอกาสเกิดโรคใน 12 ปี {interp.twelveYearRisk})
                                  </p>
                                  <p className="text-slate-700">{interp.clinicalAction}</p>
                                  {typeof log.bmi_value === 'number' && (
                                    <p className="text-slate-600 font-mono text-xs tabular-nums pt-1">
                                      ข้อมูลร่างกาย: น้ำหนัก {log.weight_kg} กก. · ส่วนสูง {log.height_cm} ซม. ·
                                      BMI {log.bmi_value.toFixed(2)} · รอบเอว {log.waist_cm} ซม.
                                    </p>
                                  )}
                                </div>
                                <div className="space-y-1.5">
                                  <p className="font-semibold text-slate-900">ปัจจัยที่พบในครั้งนี้</p>
                                  <ul className="space-y-1 text-slate-700 list-disc list-inside">
                                    {factorTips.map((tip, i) => (
                                      <li key={i}>{tip}</li>
                                    ))}
                                  </ul>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
