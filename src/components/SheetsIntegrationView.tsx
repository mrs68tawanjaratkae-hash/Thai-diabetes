import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  RefreshCw,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { MemberProfile, SheetsConfigInfo } from '../types/diabetes';

interface SheetsIntegrationViewProps {
  member: MemberProfile | null;
  token: string | null;
}

const MEMBER_SCHEMA_ROWS = [
  { field: 'user_id', thai: 'รหัสผู้ใช้งาน', type: 'Text', desc: 'Primary Key ห้ามเว้นว่าง ห้ามซ้ำ ใช้เข้าสู่ระบบ' },
  { field: 'prefix', thai: 'คำนำหน้าชื่อ', type: 'Text', desc: 'เช่น นาย, นาง, นางสาว' },
  { field: 'name', thai: 'ชื่อผู้ใช้', type: 'Text', desc: 'จัดเก็บชื่อภาษาไทย ไม่ระบุคำนำหน้าชื่อ' },
  { field: 'lname', thai: 'นามสกุลผู้ใช้', type: 'Text', desc: 'จัดเก็บนามสกุลภาษาไทย' },
  { field: 'dob', thai: 'วันเดือนปีเกิด', type: 'Text', desc: 'ตัวเลข 8 หลัก ววดดปปปป ใช้เป็นรหัสผ่าน' },
  { field: 'email', thai: 'อีเมล', type: 'Text', desc: 'อีเมลสำหรับติดต่อหรือตรวจสอบความปลอดภัย' },
  { field: 'phone', thai: 'เบอร์โทรศัพท์', type: 'Text', desc: 'ข้อมูลการติดต่อเพิ่มเติม' },
];

const ASSESSMENT_SCHEMA_ROWS = [
  { field: 'log_id', thai: 'รหัสประวัติการประเมิน', type: 'Auto / Text', desc: 'Primary Key สำหรับอ้างอิงผล ห้ามซ้ำ' },
  { field: 'user_id', thai: 'รหัสผู้ใช้งาน', type: 'Text', desc: 'Foreign Key เชื่อมโยงกับ member.user_id' },
  { field: 'date_time', thai: 'วันที่และเวลาที่ประเมิน', type: 'DateTime', desc: 'เช่น 2026-11-18 14:30:00' },
  { field: 'q1_age', thai: 'คะแนนข้อ 1 (อายุ)', type: 'Number', desc: 'คะแนน 0, 1, 2' },
  { field: 'q2_gender', thai: 'คะแนนข้อ 2 (เพศ)', type: 'Number', desc: 'คะแนน 0, 2' },
  { field: 'q3_bmi', thai: 'คะแนนข้อ 3 (ดัชนีมวลกาย)', type: 'Number', desc: 'คะแนน 0, 3, 5' },
  { field: 'q4_waist', thai: 'คะแนนข้อ 4 (เส้นรอบเอว)', type: 'Number', desc: 'คะแนน 0, 2' },
  { field: 'q5_ht', thai: 'คะแนนข้อ 5 (ความดันโลหิตสูง)', type: 'Number', desc: 'คะแนน 0, 2' },
  { field: 'q6_family', thai: 'คะแนนข้อ 6 (ประวัติเบาหวาน)', type: 'Number', desc: 'คะแนน 0, 4' },
  { field: 'total_score', thai: 'คะแนนรวมทั้งหมด', type: 'Number', desc: 'ผลรวม q1 ถึง q6 คะแนนเต็ม 17 คะแนน' },
  { field: 'result_text', thai: 'ผลการแปลระดับความเสี่ยง', type: 'Text', desc: 'ความเสี่ยงน้อย, ปานกลาง, สูง, สูงมาก' },
];

export function SheetsIntegrationView({ member, token }: SheetsIntegrationViewProps) {
  const [config, setConfig] = useState<SheetsConfigInfo | null>(null);
  const [spreadsheetInput, setSpreadsheetInput] = useState('');
  const [appsScriptInput, setAppsScriptInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [syncingBatch, setSyncingBatch] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const loadConfig = async () => {
    try {
      const res = await fetch('/api/sheets/config');
      const data = (await res.json()) as SheetsConfigInfo;
      setConfig(data);
      setSpreadsheetInput(data.spreadsheetId || '');
      setAppsScriptInput(data.appsScriptUrl || '');
    } catch {
      // ignore load error
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const handleSaveAndTest = async (e: FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    setSaving(true);
    try {
      const res = await fetch('/api/sheets/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spreadsheetId: spreadsheetInput.trim(),
          appsScriptUrl: appsScriptInput.trim(),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok) {
        setStatusMessage({ type: 'error', text: data.error || 'ไม่สามารถเชื่อมต่อได้' });
        return;
      }
      setStatusMessage({
        type: 'success',
        text: data.message || 'บันทึกและเชื่อมต่อ Google Sheets สำเร็จ',
      });
      await loadConfig();
    } catch {
      setStatusMessage({ type: 'error', text: 'ไม่สามารถติดต่อเซิร์ฟเวอร์ได้' });
    } finally {
      setSaving(false);
    }
  };

  const handleSyncMyData = async () => {
    if (!token) return;
    setStatusMessage(null);
    setSyncingBatch(true);
    try {
      const res = await fetch('/api/sheets/sync-my-data', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok) {
        setStatusMessage({ type: 'error', text: data.error || 'ซิงก์ข้อมูลไม่สำเร็จ' });
        return;
      }
      setStatusMessage({
        type: 'success',
        text: data.message || 'ซิงก์ข้อมูลเข้า Google Sheets เรียบร้อยแล้ว',
      });
    } catch {
      setStatusMessage({ type: 'error', text: 'ไม่สามารถติดต่อเซิร์ฟเวอร์ได้' });
    } finally {
      setSyncingBatch(false);
    }
  };

  const handleCopyCode = async () => {
    if (!config?.appsScriptCode) return;
    try {
      await navigator.clipboard.writeText(config.appsScriptCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard error
    }
  };

  const handleExport = async (type: 'member' | 'assessment') => {
    if (!token) return;
    const res = await fetch(`/api/sheets/export?type=${type}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      type === 'member'
        ? `member_${member?.user_id || 'export'}.csv`
        : `ASSESSMENT_LOG_${member?.user_id || 'export'}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const spreadsheetId = config?.spreadsheetId || '1bgqHXKNPpmy7JsYD0DGH0yw9iRQcoLZIN7C8NAe0rq0';
  const spreadsheetUrl = config?.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
  const isLiveConnected = config?.syncMode === 'apps_script' || config?.syncMode === 'service_account';

  return (
    <section className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-teal-700 text-xs font-medium">
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
              <span>ตั้งค่าการบันทึกข้อมูลลง Google Sheets อัตโนมัติ</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              เชื่อมต่อตารางสมาชิก (member) และตารางการประเมิน (ASSESSMENT_LOG)
            </h2>
            <p className="text-xs text-slate-500 font-mono tabular-nums break-all">
              Spreadsheet ID: {spreadsheetId} · สถานะ:{' '}
              <span className={isLiveConnected ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                {isLiveConnected ? 'เชื่อมต่อแล้ว (ซิงก์อัตโนมัติ)' : 'ยังไม่ได้เชื่อม Web App URL'}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={spreadsheetUrl}
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2 text-xs font-medium text-teal-700 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <span>เปิด Google Sheets</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
            {member && token && (
              <>
                {isLiveConnected && (
                  <button
                    type="button"
                    disabled={syncingBatch}
                    onClick={handleSyncMyData}
                    className="px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingBatch ? 'animate-spin' : ''}`} aria-hidden="true" />
                    <span>{syncingBatch ? 'กำลังซิงก์...' : 'ซิงก์ข้อมูลของฉันขึ้น Sheets'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleExport('member')}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>ส่งออก member.csv</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('assessment')}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>ส่งออก ASSESSMENT_LOG.csv</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Connection Form */}
        <form onSubmit={handleSaveAndTest} className="space-y-4">
          {statusMessage && (
            <div
              role="alert"
              className={`p-3.5 rounded-xl border text-sm flex items-start gap-2.5 ${
                statusMessage.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {statusMessage.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
              )}
              <span>{statusMessage.text}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label htmlFor="sheet_id_input" className="block text-sm font-medium text-slate-700 mb-1.5">
                ลิงก์ หรือ รหัส Google Sheets (Spreadsheet ID)
              </label>
              <input
                id="sheet_id_input"
                type="text"
                value={spreadsheetInput}
                onChange={(e) => setSpreadsheetInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm font-mono border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="apps_script_url" className="block text-sm font-medium text-slate-700 mb-1.5">
                Google Apps Script Web App URL (สำหรับบันทึกข้อมูลอัตโนมัติ)
              </label>
              <input
                id="apps_script_url"
                type="url"
                value={appsScriptInput}
                onChange={(e) => setAppsScriptInput(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm font-mono border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-slate-500">
              เมื่อกดบันทึก ระบบจะทดสอบการเชื่อมต่อและสร้างหัวตารางชีต <code className="font-mono">member</code> และ{' '}
              <code className="font-mono">ASSESSMENT_LOG</code> ให้โดยอัตโนมัติ
            </p>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {saving ? 'กำลังทดสอบและบันทึก...' : 'บันทึกและทดสอบการเชื่อมต่อ'}
            </button>
          </div>
        </form>

        {/* Step-by-step guide */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm space-y-2 text-slate-700">
          <p className="font-semibold text-slate-900">วิธีตั้งค่าให้บันทึกข้อมูลลง Google Sheets โดยตรง (ทำครั้งเดียว ~1 นาที)</p>
          <ol className="list-decimal list-inside space-y-1">
            <li>กดปุ่ม <strong>เปิด Google Sheets</strong> ด้านบน (ต้องเปิดด้วยบัญชีที่เป็นเจ้าของหรือมีสิทธิ์แก้ไขไฟล์)</li>
            <li>ใน Google Sheets กดเมนู <strong>ส่วนขยาย (Extensions) &gt; Apps Script</strong></li>
            <li>คัดลอกโค้ดด้านล่างไปวางแทนที่โค้ดเดิมทั้งหมด แล้วกดปุ่ม <strong>บันทึก (Save)</strong></li>
            <li>
              กด <strong>Deploy &gt; New deployment</strong> เลือกประเภท <strong>Web app</strong> ตั้งค่า{' '}
              <em>Execute as: Me</em> และ <em>Who has access: Anyone (ทุกคน)</em> แล้วกด Deploy
            </li>
            <li>นำ <strong>Web app URL</strong> (<code className="font-mono">https://script.google.com/macros/s/.../exec</code>) มาวางในช่องด้านบนแล้วกด <strong>บันทึกและทดสอบการเชื่อมต่อ</strong></li>
          </ol>
        </div>

        {/* Apps Script Bridge Code */}
        {config?.appsScriptCode && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                โค้ด Google Apps Script (รองรับทั้ง member และ ASSESSMENT_LOG)
              </h3>
              <button
                type="button"
                onClick={handleCopyCode}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'คัดลอกแล้ว' : 'คัดลอกโค้ด'}</span>
              </button>
            </div>
            <pre className="p-4 rounded-xl bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed max-h-80">
              <code>{config.appsScriptCode}</code>
            </pre>
          </div>
        )}
      </div>

      {/* Schema Reference Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">ชีตที่ 1: ตารางข้อมูลสมาชิก (member)</h3>
            <p className="text-xs text-slate-500 mt-0.5">จัดเก็บข้อมูลผู้ใช้งานและการเข้าสู่ระบบ</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-2 font-medium">ฟิลด์</th>
                  <th className="py-2 px-2 font-medium">คำอธิบาย</th>
                  <th className="py-2 pl-2 font-medium">ชนิดข้อมูล</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {MEMBER_SCHEMA_ROWS.map((r) => (
                  <tr key={r.field}>
                    <td className="py-2.5 pr-2 font-mono font-medium text-teal-800 whitespace-nowrap">
                      {r.field}
                    </td>
                    <td className="py-2.5 px-2 text-slate-700">
                      <span className="font-medium text-slate-900">{r.thai}</span>
                      <span className="block text-[11px] text-slate-500">{r.desc}</span>
                    </td>
                    <td className="py-2.5 pl-2 font-mono text-slate-600 whitespace-nowrap">{r.type}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              ชีตที่ 2: ตารางการประเมิน (ASSESSMENT_LOG)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">จัดเก็บผลคะแนนรายข้อ คะแนนรวม และการแปลผล</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-2 font-medium">ฟิลด์</th>
                  <th className="py-2 px-2 font-medium">คำอธิบาย</th>
                  <th className="py-2 pl-2 font-medium">ชนิดข้อมูล</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ASSESSMENT_SCHEMA_ROWS.map((r) => (
                  <tr key={r.field}>
                    <td className="py-2.5 pr-2 font-mono font-medium text-teal-800 whitespace-nowrap">
                      {r.field}
                    </td>
                    <td className="py-2.5 px-2 text-slate-700">
                      <span className="font-medium text-slate-900">{r.thai}</span>
                      <span className="block text-[11px] text-slate-500">{r.desc}</span>
                    </td>
                    <td className="py-2.5 pl-2 font-mono text-slate-600 whitespace-nowrap">{r.type}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
