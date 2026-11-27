import { AlertCircle, CheckCircle2, Eye, EyeOff, Lock, UserCheck, UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import type { MemberProfile, SheetsSyncStatus } from '../types/diabetes';
import { validateDobEightDigits } from '../utils/diabetesCalculator';

interface AuthPanelProps {
  initialMode?: 'login' | 'register';
  onSuccess: (token: string, member: MemberProfile, sync?: SheetsSyncStatus) => void;
  onClose?: () => void;
}

const PREFIX_OPTIONS = ['นาย', 'นาง', 'นางสาว', 'ด.ช.', 'ด.ญ.', 'อื่นๆ'];

export function AuthPanel({ initialMode = 'login', onSuccess, onClose }: AuthPanelProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDob, setShowDob] = useState(false);

  // Login fields
  const [loginUserId, setLoginUserId] = useState('');
  const [loginDob, setLoginDob] = useState('');

  // Register fields (exact 7 fields of MEMBER table)
  const [regUserId, setRegUserId] = useState('');
  const [userIdStatus, setUserIdStatus] = useState<{
    checked: boolean;
    available: boolean;
    message?: string;
  }>({ checked: false, available: false });
  const [prefix, setPrefix] = useState('นาย');
  const [customPrefix, setCustomPrefix] = useState('');
  const [name, setName] = useState('');
  const [lname, setLname] = useState('');
  const [dob, setDob] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  const handleCheckUserId = async (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) {
      setUserIdStatus({ checked: false, available: false });
      return;
    }
    if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(trimmed)) {
      setUserIdStatus({
        checked: true,
        available: false,
        message: 'ต้องยาว 3–30 ตัวอักษร (a-z, A-Z, 0-9, _, ., -)',
      });
      return;
    }
    try {
      const res = await fetch(`/api/auth/check-userid?user_id=${encodeURIComponent(trimmed)}`);
      const data = (await res.json()) as { available?: boolean; error?: string };
      if (res.ok && data.available) {
        setUserIdStatus({ checked: true, available: true, message: 'สามารถใช้งานรหัสนี้ได้' });
      } else {
        setUserIdStatus({
          checked: true,
          available: false,
          message: data.error || 'รหัสผู้ใช้งานนี้มีผู้ใช้งานแล้ว',
        });
      }
    } catch {
      setUserIdStatus({ checked: false, available: false });
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!loginUserId.trim() || !loginDob.trim()) {
      setError('กรุณากรอกรหัสผู้ใช้งานและรหัสผ่าน (วันเดือนปีเกิด 8 หลัก)');
      return;
    }
    const dobValidation = validateDobEightDigits(loginDob);
    if (!dobValidation.valid) {
      setError(dobValidation.error || 'รูปแบบวันเดือนปีเกิดไม่ถูกต้อง');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: loginUserId.trim(),
          dob: loginDob.trim(),
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        member?: MemberProfile;
        error?: string;
      };
      if (!res.ok || !data.token || !data.member) {
        setError(data.error || 'เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจสอบข้อมูลอีกครั้ง');
        return;
      }
      onSuccess(data.token, data.member);
    } catch {
      setError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const effectivePrefix = prefix === 'อื่นๆ' ? customPrefix.trim() : prefix;
    const cleanPhone = phone.replace(/[\s-]/g, '').trim();

    if (!regUserId.trim() || !/^[a-zA-Z0-9_.-]{3,30}$/.test(regUserId.trim())) {
      setError('รหัสผู้ใช้งาน (user_id) ต้องมี 3–30 ตัวอักษรภาษาอังกฤษหรือตัวเลข');
      return;
    }
    if (!effectivePrefix) {
      setError('กรุณาระบุคำนำหน้าชื่อ');
      return;
    }
    if (!name.trim() || !lname.trim()) {
      setError('กรุณากรอกชื่อและนามสกุลให้ครบถ้วน (ไม่ต้องใส่คำนำหน้าชื่อในช่องชื่อ)');
      return;
    }
    const dobValidation = validateDobEightDigits(dob);
    if (!dobValidation.valid) {
      setError(dobValidation.error || 'รูปแบบวันเดือนปีเกิดไม่ถูกต้อง');
      return;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('กรุณากรอกอีเมลให้ถูกต้อง');
      return;
    }
    if (!/^\d{9,10}$/.test(cleanPhone)) {
      setError('กรุณากรอกเบอร์โทรศัพท์เป็นตัวเลข 9–10 หลัก (เช่น 0812345678)');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: regUserId.trim(),
          prefix: effectivePrefix,
          name: name.trim(),
          lname: lname.trim(),
          dob: dob.trim(),
          email: email.trim(),
          phone: cleanPhone,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        member?: MemberProfile;
        sheetsSync?: SheetsSyncStatus;
        error?: string;
      };
      if (!res.ok || !data.token || !data.member) {
        setError(data.error || 'สมัครสมาชิกไม่สำเร็จ กรุณาตรวจสอบข้อมูล');
        return;
      }
      onSuccess(data.token, data.member, data.sheetsSync);
    } catch {
      setError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
      {/* Header + Tabs */}
      <div className="px-6 pt-5 pb-4 border-b border-slate-200 flex items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'login'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            เข้าสู่ระบบ
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'register'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            สมัครสมาชิกใหม่
          </button>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <div className="p-6">
        {error && (
          <div
            role="alert"
            className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {mode === 'login' ? (
          <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">เข้าสู่ระบบสมาชิก</h2>
              <p className="text-sm text-slate-500 mt-0.5">
                ใช้รหัสผู้ใช้งาน (user_id) และวันเดือนปีเกิด 8 หลักเป็นรหัสผ่าน
              </p>
            </div>

            <div>
              <label htmlFor="login_user_id" className="block text-sm font-medium text-slate-700 mb-1.5">
                รหัสผู้ใช้งาน (user_id)
              </label>
              <input
                id="login_user_id"
                type="text"
                autoComplete="username"
                value={loginUserId}
                onChange={(e) => setLoginUserId(e.target.value)}
                placeholder="เช่น somchai01"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              />
            </div>

            <div>
              <label htmlFor="login_dob" className="block text-sm font-medium text-slate-700 mb-1.5">
                รหัสผ่าน (วันเดือนปีเกิด 8 หลัก ววดดปปปป)
              </label>
              <div className="relative">
                <input
                  id="login_dob"
                  type={showDob ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={8}
                  autoComplete="current-password"
                  value={loginDob}
                  onChange={(e) => setLoginDob(e.target.value.replace(/\D/g, ''))}
                  placeholder="เช่น 15082545"
                  className="w-full px-3.5 py-2.5 pr-11 text-sm font-mono tabular-nums border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                />
                <button
                  type="button"
                  onClick={() => setShowDob((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label={showDob ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                >
                  {showDob ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-xs text-slate-500 mt-1.5 flex items-center gap-1">
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ตัวเลข 8 หลัก วันที่-เดือน-ปี (เช่น เกิด 15 ส.ค. 2545 กรอก 15082545)</span>
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <UserCheck className="w-4 h-4" aria-hidden="true" />
              <span>{loading ? 'กำลังตรวจสอบข้อมูล...' : 'เข้าสู่ระบบ'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegisterSubmit} className="space-y-4" noValidate>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">สมัครสมาชิกใหม่ (ตาราง member)</h2>
              <p className="text-sm text-slate-500 mt-0.5">
                กรอกข้อมูลสมาชิกตามโครงสร้างฐานข้อมูลเพื่อใช้เข้าสู่ระบบและบันทึกประวัติการประเมิน
              </p>
            </div>

            <div>
              <label htmlFor="reg_user_id" className="block text-sm font-medium text-slate-700 mb-1.5">
                รหัสผู้ใช้งาน (user_id) <span className="text-red-600">*</span>
              </label>
              <input
                id="reg_user_id"
                type="text"
                value={regUserId}
                onChange={(e) => {
                  setRegUserId(e.target.value);
                  setUserIdStatus({ checked: false, available: false });
                }}
                onBlur={() => handleCheckUserId(regUserId)}
                placeholder="ภาษาอังกฤษหรือตัวเลข 3–30 ตัว เช่น tawan_01"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
              />
              {userIdStatus.checked && userIdStatus.message && (
                <p
                  className={`text-xs mt-1.5 flex items-center gap-1 ${
                    userIdStatus.available ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {userIdStatus.available ? (
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{userIdStatus.message}</span>
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="reg_prefix" className="block text-sm font-medium text-slate-700 mb-1.5">
                  คำนำหน้าชื่อ (prefix) <span className="text-red-600">*</span>
                </label>
                <select
                  id="reg_prefix"
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {PREFIX_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                {prefix === 'อื่นๆ' && (
                  <input
                    type="text"
                    value={customPrefix}
                    onChange={(e) => setCustomPrefix(e.target.value)}
                    placeholder="ระบุคำนำหน้า"
                    className="mt-2 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                )}
              </div>

              <div>
                <label htmlFor="reg_name" className="block text-sm font-medium text-slate-700 mb-1.5">
                  ชื่อ (name) <span className="text-red-600">*</span>
                </label>
                <input
                  id="reg_name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="ชื่อภาษาไทย (ไม่ใส่คำนำหน้า)"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label htmlFor="reg_lname" className="block text-sm font-medium text-slate-700 mb-1.5">
                  นามสกุล (lname) <span className="text-red-600">*</span>
                </label>
                <input
                  id="reg_lname"
                  type="text"
                  value={lname}
                  onChange={(e) => setLname(e.target.value)}
                  placeholder="นามสกุลภาษาไทย"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg_dob" className="block text-sm font-medium text-slate-700 mb-1.5">
                วันเดือนปีเกิด 8 หลัก (dob — ใช้เป็นรหัสผ่าน) <span className="text-red-600">*</span>
              </label>
              <input
                id="reg_dob"
                type="text"
                inputMode="numeric"
                maxLength={8}
                value={dob}
                onChange={(e) => setDob(e.target.value.replace(/\D/g, ''))}
                placeholder="ววดดปปปป เช่น 15082545 หรือ 15081997"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <p className="text-xs text-slate-500 mt-1">
                รูปแบบตัวเลข 8 หลัก ววดดปปปป (จะใช้เลข 8 หลักนี้เป็นรหัสผ่านสำหรับเข้าสู่ระบบ)
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="reg_email" className="block text-sm font-medium text-slate-700 mb-1.5">
                  อีเมล (email) <span className="text-red-600">*</span>
                </label>
                <input
                  id="reg_email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label htmlFor="reg_phone" className="block text-sm font-medium text-slate-700 mb-1.5">
                  เบอร์โทรศัพท์ (phone) <span className="text-red-600">*</span>
                </label>
                <input
                  id="reg_phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={12}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/[^\d-]/g, ''))}
                  placeholder="0812345678"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              <span>{loading ? 'กำลังบันทึกข้อมูลสมาชิก...' : 'สมัครสมาชิกและเข้าสู่ระบบ'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
