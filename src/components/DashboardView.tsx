import { BarChart3, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { DashboardStats } from '../types/diabetes';

interface DashboardViewProps {
  refreshTrigger: number;
  onStartAssessment: () => void;
}

const RISK_META: Record<
  'low' | 'moderate' | 'high' | 'very_high',
  { emoji: string; barColor: string; textColor: string }
> = {
  low: { emoji: '😊', barColor: 'bg-emerald-600', textColor: 'text-emerald-700' },
  moderate: { emoji: '🙂', barColor: 'bg-amber-500', textColor: 'text-amber-700' },
  high: { emoji: '😟', barColor: 'bg-orange-500', textColor: 'text-orange-700' },
  very_high: { emoji: '🚨', barColor: 'bg-red-600', textColor: 'text-red-700' },
};

export function DashboardView({ refreshTrigger, onStartAssessment }: DashboardViewProps) {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStats = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/stats');
      if (!res.ok) throw new Error('ไม่สามารถโหลดสถิติการประเมินได้');
      const data = (await res.json()) as DashboardStats;
      setStats(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาด');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, [refreshTrigger]);

  if (loading) {
    return (
      <section className="space-y-6" aria-busy="true">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
          <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      </section>
    );
  }

  if (error || !stats) {
    return (
      <section className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
        <p className="text-sm text-red-700">{error || 'ไม่พบข้อมูลสถิติ'}</p>
        <button
          type="button"
          onClick={loadStats}
          className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
        >
          ลองโหลดใหม่
        </button>
      </section>
    );
  }

  const maxDailyCount = Math.max(1, ...stats.recentDailyCounts.map((d) => d.count));

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">ภาพรวมสถิติจากข้อมูลการประเมินทั้งหมด (ไม่ระบุตัวตน)</p>
          <h2 className="text-xl font-bold text-slate-900 mt-0.5">
            แดชบอร์ดสถิติการเข้าประเมินความเสี่ยงโรคเบาหวาน
          </h2>
        </div>
        <button
          type="button"
          onClick={loadStats}
          className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>รีเฟรชข้อมูล</span>
        </button>
      </div>

      {/* 4-column KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">จำนวนสมาชิกทั้งหมด (member)</p>
          <p className="text-3xl font-bold font-mono tabular-nums text-slate-900 mt-2">
            {stats.totalMembers.toLocaleString('th-TH')}
          </p>
          <p className="text-xs text-slate-500 mt-1">ผู้ลงทะเบียนในระบบ</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">จำนวนครั้งที่ประเมิน (ASSESSMENT_LOG)</p>
          <p className="text-3xl font-bold font-mono tabular-nums text-slate-900 mt-2">
            {stats.totalAssessments.toLocaleString('th-TH')}
          </p>
          <p className="text-xs text-slate-500 mt-1">ครั้งที่บันทึกผลสำเร็จ</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">คะแนนความเสี่ยงเฉลี่ย</p>
          <p className="text-3xl font-bold font-mono tabular-nums text-teal-700 mt-2">
            {stats.averageScore.toFixed(1)}
            <span className="text-base font-normal text-slate-400"> / 17</span>
          </p>
          <p className="text-xs text-slate-500 mt-1">ค่าเฉลี่ยของผู้เข้ารับการประเมิน</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">กลุ่มความเสี่ยงสูง / สูงมาก (≥ 6 คะแนน)</p>
          <p className="text-3xl font-bold font-mono tabular-nums text-orange-600 mt-2">
            {stats.highRiskPercentage.toFixed(1)}%
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            จำนวน {stats.highRiskCount.toLocaleString('th-TH')} ครั้ง
          </p>
        </div>
      </div>

      {/* Empty State if zero assessments */}
      {stats.totalAssessments === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center mx-auto text-teal-700">
            <BarChart3 className="w-6 h-6" aria-hidden="true" />
          </div>
          <h3 className="text-lg font-semibold text-slate-900">ยังไม่มีข้อมูลสถิติการประเมิน</h3>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            เมื่อสมาชิกเข้าสู่ระบบและส่งแบบประเมินความเสี่ยง 6 ข้อ สถิติระดับความเสี่ยงและกราฟแนวโน้มจะปรากฏที่นี่ทันที
          </p>
          <button
            type="button"
            onClick={onStartAssessment}
            className="mt-2 px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
          >
            ไปที่แบบประเมินความเสี่ยง
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Risk Distribution */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  สัดส่วนระดับความเสี่ยงโรคเบาหวาน (4 ระดับ)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  จำแนกตามคะแนนรวม Thai Diabetes Risk Score
                </p>
              </div>

              <div className="space-y-4">
                {stats.riskDistribution.map((tier) => {
                  const meta = RISK_META[tier.key];
                  return (
                    <div key={tier.key} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm">
                        <span className={`font-medium ${meta.textColor}`}>
                          {meta.emoji} {tier.label}
                        </span>
                        <span className="font-mono text-xs text-slate-700 tabular-nums">
                          {tier.count} ครั้ง ({tier.percentage.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${meta.barColor}`}
                          style={{ width: `${Math.max(tier.percentage, tier.count > 0 ? 3 : 0)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Factor Prevalence */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  ความชุกของปัจจัยเสี่ยงที่พบจากการประเมิน
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  สัดส่วนผู้เข้ารับการประเมินที่มีคะแนนความเสี่ยงในแต่ละปัจจัย
                </p>
              </div>

              <div className="space-y-4">
                {stats.factorPrevalence.map((factor) => (
                  <div key={factor.key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-800 font-medium">{factor.label}</span>
                      <span className="font-mono text-xs text-slate-700 tabular-nums">
                        {factor.count} ครั้ง ({factor.percentage.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-teal-600 transition-all duration-300"
                        style={{ width: `${Math.max(factor.percentage, factor.count > 0 ? 3 : 0)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Demographics & Daily Trend */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h3 className="text-base font-semibold text-slate-900">ข้อมูลประชากรผู้ประเมิน</h3>
              <div className="divide-y divide-slate-100 text-sm">
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-slate-600">เพศชาย (2 คะแนน)</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {stats.genderDistribution.male} ครั้ง
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-slate-600">เพศหญิง (0 คะแนน)</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {stats.genderDistribution.female} ครั้ง
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-slate-600">อายุน้อยกว่า 45 ปี</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {stats.ageDistribution.under45} ครั้ง
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-slate-600">อายุ 45 – 49 ปี</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {stats.ageDistribution.age45to49} ครั้ง
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-slate-600">อายุ 50 ปีขึ้นไป</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {stats.ageDistribution.age50plus} ครั้ง
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  แนวโน้มจำนวนการเข้าประเมินรายวัน (ล่าสุด 14 วัน)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">จำนวนรายการที่บันทึกในแต่ละวัน</p>
              </div>

              <div className="h-44 flex items-end gap-2 pt-4 border-b border-slate-200 pb-2">
                {stats.recentDailyCounts.map((day) => {
                  const heightPct = Math.max(12, Math.round((day.count / maxDailyCount) * 100));
                  return (
                    <div key={day.date} className="flex-1 flex flex-col items-center justify-end h-full gap-1.5">
                      <span className="text-[11px] font-mono tabular-nums text-slate-700 font-medium">
                        {day.count}
                      </span>
                      <div
                        className="w-full max-w-[36px] bg-teal-600 rounded-t-md transition-all"
                        style={{ height: `${heightPct}%` }}
                        title={`${day.date}: ${day.count} ครั้ง`}
                      />
                      <span className="text-[10px] font-mono tabular-nums text-slate-500 truncate max-w-full">
                        {day.date.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
