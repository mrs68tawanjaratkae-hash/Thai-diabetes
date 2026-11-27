import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

const IS_VERCEL = process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
const DATA_DIR = IS_VERCEL ? path.join('/tmp', 'diabetes-data') : path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'diabetes_store.json');
const SHEETS_CONFIG_PATH = path.join(DATA_DIR, 'sheets_config.json');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

const DEFAULT_SHEET_ID = '1bgqHXKNPpmy7JsYD0DGH0yw9iRQcoLZIN7C8NAe0rq0';

function normalizeSpreadsheetId(rawInput: string): string {
  const trimmed = rawInput.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  const candidate = match ? match[1] : trimmed;
  if (candidate === 'bgqHXKNPpmy7JsYD0DGH0yw9iRQcoLZIN7C8NAe0rq0') {
    return '1bgqHXKNPpmy7JsYD0DGH0yw9iRQcoLZIN7C8NAe0rq0';
  }
  return candidate;
}

const MEMBER_SHEET_NAME = 'member';
const ASSESSMENT_SHEET_NAME = 'ASSESSMENT_LOG';

const MEMBER_HEADERS = ['user_id', 'prefix', 'name', 'lname', 'dob', 'email', 'phone'];
const ASSESSMENT_HEADERS = [
  'log_id',
  'user_id',
  'date_time',
  'q1_age',
  'q2_gender',
  'q3_bmi',
  'q4_waist',
  'q5_ht',
  'q6_family',
  'total_score',
  'result_text',
];

interface StoredMember {
  user_id: string;
  prefix: string;
  name: string;
  lname: string;
  dob_masked: string;
  password_hash: string;
  password_salt: string;
  email: string;
  phone: string;
  created_at: string;
}

interface StoredAssessment {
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
  result_text: 'ความเสี่ยงน้อย' | 'ความเสี่ยงปานกลาง' | 'ความเสี่ยงสูง' | 'ความเสี่ยงสูงมาก';
  bmi_value?: number;
  weight_kg?: number;
  height_cm?: number;
  waist_cm?: number;
}

interface DataStore {
  members: StoredMember[];
  assessments: StoredAssessment[];
  nextLogNumber: number;
}

interface PersistedSheetsConfig {
  spreadsheetId: string;
  appsScriptUrl: string;
}

const revokedTokens = new Set<string>();
let lastHydrateAt = 0;

function ensureStore(): DataStore {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const initial: DataStore = {
      members: [],
      assessments: [],
      nextLogNumber: 1,
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as DataStore;
    return {
      members: Array.isArray(parsed.members) ? parsed.members : [],
      assessments: Array.isArray(parsed.assessments) ? parsed.assessments : [],
      nextLogNumber: typeof parsed.nextLogNumber === 'number' ? parsed.nextLogNumber : 1,
    };
  } catch {
    return { members: [], assessments: [], nextLogNumber: 1 };
  }
}

function saveStore(store: DataStore): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

function hashPassword(dob: string, saltHex?: string): { hash: string; salt: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(dob, salt, 64).toString('hex');
  return { hash: derived, salt };
}

function verifyPassword(dob: string, salt: string, expectedHash: string): boolean {
  const derived = crypto.scryptSync(dob, salt, 64);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

function signToken(userId: string): string {
  const exp = Date.now() + TOKEN_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp, jti: crypto.randomUUID() })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): { uid: string; exp: number; jti: string } | null {
  if (!token || revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid: string;
      exp: number;
      jti: string;
    };
    if (!decoded.uid || typeof decoded.exp !== 'number' || decoded.exp < Date.now()) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function formatBangkokDateTime(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }
  const hour = map.hour === '24' ? '00' : map.hour;
  return `${map.year}-${map.month}-${map.day} ${hour}:${map.minute}:${map.second}`;
}

function validateDob(dob: string): string | null {
  if (typeof dob !== 'string' || !/^\d{8}$/.test(dob.trim())) {
    return 'วันเดือนปีเกิดต้องเป็นตัวเลข 8 หลัก รูปแบบ ววดดปปปป (เช่น 15082545)';
  }
  const clean = dob.trim();
  const day = Number(clean.slice(0, 2));
  const month = Number(clean.slice(2, 4));
  const year = Number(clean.slice(4, 8));
  if (month < 1 || month > 12) return 'เดือนในวันเดือนปีเกิดต้องอยู่ระหว่าง 01-12';
  if (day < 1 || day > 31) return 'วันที่ในวันเดือนปีเกิดต้องอยู่ระหว่าง 01-31';
  if (year < 1900 || year > 2600) return 'ปีในวันเดือนปีเกิดไม่ถูกต้อง';
  return null;
}

function sanitizeMemberPublic(member: StoredMember) {
  return {
    user_id: member.user_id,
    prefix: member.prefix,
    name: member.name,
    lname: member.lname,
    email: member.email,
    phone: member.phone,
    created_at: member.created_at,
  };
}

function getSheetsRuntimeConfig(): PersistedSheetsConfig {
  let fileCfg: Partial<PersistedSheetsConfig> = {};
  try {
    if (fs.existsSync(SHEETS_CONFIG_PATH)) {
      fileCfg = JSON.parse(fs.readFileSync(SHEETS_CONFIG_PATH, 'utf8')) as Partial<PersistedSheetsConfig>;
    }
  } catch {
    fileCfg = {};
  }

  const envSheetId = process.env.GOOGLE_SHEET_ID ? normalizeSpreadsheetId(process.env.GOOGLE_SHEET_ID) : '';
  const envAppsScript = process.env.GOOGLE_APPS_SCRIPT_URL ? process.env.GOOGLE_APPS_SCRIPT_URL.trim() : '';

  return {
    spreadsheetId: fileCfg.spreadsheetId || envSheetId || DEFAULT_SHEET_ID,
    appsScriptUrl: envAppsScript || fileCfg.appsScriptUrl || '',
  };
}

function saveSheetsRuntimeConfig(cfg: PersistedSheetsConfig): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${SHEETS_CONFIG_PATH}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(cfg, null, 2), 'utf8');
  fs.renameSync(tmpPath, SHEETS_CONFIG_PATH);
}

function validateAppsScriptUrl(rawUrl: string): { valid: boolean; normalized?: string; error?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: true, normalized: '' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { valid: false, error: 'URL ของ Google Apps Script ต้องขึ้นต้นด้วย https://' };
    }
    if (parsed.hostname !== 'script.google.com') {
      return { valid: false, error: 'URL ต้องเป็นโดเมน script.google.com เท่านั้น' };
    }
    if (!parsed.pathname.startsWith('/macros/s/')) {
      return {
        valid: false,
        error: 'URL ไม่ถูกต้อง กรุณาคัดลอก Web app URL จาก Deploy > Web app (เช่น https://script.google.com/macros/s/.../exec)',
      };
    }
    return { valid: true, normalized: parsed.toString() };
  } catch {
    return { valid: false, error: 'รูปแบบ URL ของ Google Apps Script ไม่ถูกต้อง' };
  }
}

function getSyncMode(): 'service_account' | 'apps_script' | 'local_only' {
  if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON && process.env.GOOGLE_SERVICE_ACCOUNT_JSON.trim().length > 10) {
    return 'service_account';
  }
  const cfg = getSheetsRuntimeConfig();
  if (cfg.appsScriptUrl && validateAppsScriptUrl(cfg.appsScriptUrl).valid && cfg.appsScriptUrl.length > 0) {
    return 'apps_script';
  }
  return 'local_only';
}

async function getServiceAccountAccessToken(saJsonRaw: string): Promise<string> {
  const sa = JSON.parse(saJsonRaw) as { client_email: string; private_key: string; token_uri?: string };
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const claim = Buffer.from(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/spreadsheets',
      aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
      exp: now + 3600,
      iat: now,
    })
  ).toString('base64url');

  const signInput = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signInput);
  signer.end();
  const signature = signer.sign(sa.private_key, 'base64url');
  const assertion = `${signInput}.${signature}`;

  const tokenRes = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  });
  if (!tokenRes.ok) {
    throw new Error(`Google Auth token exchange failed (${tokenRes.status})`);
  }
  const tokenData = (await tokenRes.json()) as { access_token: string };
  return tokenData.access_token;
}

async function ensureSheetAndHeadersServiceAccount(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string,
  headers: string[]
): Promise<void> {
  const metaRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties.title`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!metaRes.ok) {
    throw new Error(`ไม่สามารถอ่านโครงสร้าง Google Sheet ได้ (${metaRes.status})`);
  }
  const meta = (await metaRes.json()) as { sheets?: Array<{ properties?: { title?: string } }> };
  const existingTitles = (meta.sheets || []).map((s) => s.properties?.title || '');

  if (!existingTitles.includes(sheetName)) {
    const addRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: [{ addSheet: { properties: { title: sheetName } } }],
        }),
      }
    );
    if (!addRes.ok) {
      throw new Error(`ไม่สามารถสร้างชีต ${sheetName} ได้ (${addRes.status})`);
    }
  }

  const headerCheck = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${sheetName}!A1:Z1`)}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (headerCheck.ok) {
    const headerData = (await headerCheck.json()) as { values?: string[][] };
    const firstRow = headerData.values?.[0] || [];
    if (firstRow.length === 0) {
      await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${sheetName}!A1`)}?valueInputOption=RAW`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ values: [headers] }),
        }
      );
    }
  }
}

async function postToAppsScript(
  webhookUrl: string,
  payload: Record<string, unknown>
): Promise<{
  ok: boolean;
  message?: string;
  error?: string;
  memberRows?: unknown[][];
  assessmentRows?: unknown[][];
}> {
  const res = await fetch(webhookUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Apps Script ตอบกลับสถานะ ${res.status}`);
  }
  const trimmed = text.trim();
  if (trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) {
    throw new Error(
      'Google Apps Script ส่งคืนหน้าเข้าสู่ระบบ กรุณาตั้งค่า Deploy > Manage deployments > Who has access เป็น "Anyone (ทุกคน)"'
    );
  }
  let parsed: {
    ok?: boolean;
    error?: string;
    message?: string;
    memberRows?: unknown[][];
    assessmentRows?: unknown[][];
  };
  try {
    parsed = JSON.parse(trimmed) as typeof parsed;
  } catch {
    throw new Error('คำตอบจาก Apps Script ไม่ใช่รูปแบบ JSON (กรุณาตรวจสอบโค้ดและ Deploy เวอร์ชันล่าสุด)');
  }
  if (!parsed.ok) {
    throw new Error(parsed.error || 'Google Apps Script แจ้งข้อผิดพลาดระหว่างบันทึก');
  }
  return {
    ok: true,
    message: parsed.message,
    memberRows: parsed.memberRows,
    assessmentRows: parsed.assessmentRows,
  };
}

async function hydrateFromGoogleSheetsIfNeeded(force = false): Promise<void> {
  if (getSyncMode() !== 'apps_script') return;
  const now = Date.now();
  if (!force && now - lastHydrateAt < 10000) return;

  const cfg = getSheetsRuntimeConfig();
  try {
    const res = await postToAppsScript(cfg.appsScriptUrl, {
      action: 'fetch_all',
      spreadsheetId: cfg.spreadsheetId,
    });
    lastHydrateAt = now;
    const store = ensureStore();
    let changed = false;

    if (Array.isArray(res.memberRows)) {
      for (const row of res.memberRows) {
        const user_id = String(row[0] || '').trim();
        const dob = String(row[4] || '').trim();
        if (!user_id || store.members.some((m) => m.user_id.toLowerCase() === user_id.toLowerCase())) {
          continue;
        }
        const { hash, salt } = hashPassword(dob);
        const masked = dob.length === 8 ? `${dob.slice(0, 2)}****${dob.slice(6, 8)}` : '********';
        store.members.push({
          user_id,
          prefix: String(row[1] || '').trim(),
          name: String(row[2] || '').trim(),
          lname: String(row[3] || '').trim(),
          dob_masked: masked,
          password_hash: hash,
          password_salt: salt,
          email: String(row[5] || '').trim(),
          phone: String(row[6] || '').trim(),
          created_at: formatBangkokDateTime(),
        });
        changed = true;
      }
    }

    if (Array.isArray(res.assessmentRows)) {
      for (const row of res.assessmentRows) {
        const log_id = String(row[0] || '').trim();
        const user_id = String(row[1] || '').trim();
        if (!log_id || !user_id || store.assessments.some((a) => a.log_id === log_id)) {
          continue;
        }
        const total = Number(row[9]) || 0;
        const resultText = String(row[10] || 'ความเสี่ยงน้อย') as StoredAssessment['result_text'];
        store.assessments.push({
          log_id,
          user_id,
          date_time: String(row[2] || formatBangkokDateTime()),
          q1_age: (Number(row[3]) || 0) as 0 | 1 | 2,
          q2_gender: (Number(row[4]) || 0) as 0 | 2,
          q3_bmi: (Number(row[5]) || 0) as 0 | 3 | 5,
          q4_waist: (Number(row[6]) || 0) as 0 | 2,
          q5_ht: (Number(row[7]) || 0) as 0 | 2,
          q6_family: (Number(row[8]) || 0) as 0 | 4,
          total_score: total,
          result_text: resultText,
        });
        const numMatch = log_id.match(/LOG-(\d+)/);
        if (numMatch) {
          const n = Number(numMatch[1]);
          if (n >= store.nextLogNumber) store.nextLogNumber = n + 1;
        }
        changed = true;
      }
    }

    if (changed) {
      saveStore(store);
    }
  } catch {
    // Ignore hydration error so local fallback remains resilient
  }
}

async function syncRowToGoogleSheets(
  sheetName: string,
  headers: string[],
  rowValues: Array<string | number>
): Promise<{
  configured: boolean;
  mode: 'service_account' | 'apps_script' | 'local_only';
  synced: boolean;
  spreadsheetId: string;
  message: string;
}> {
  const mode = getSyncMode();
  const cfg = getSheetsRuntimeConfig();
  const spreadsheetId = cfg.spreadsheetId;

  if (mode === 'local_only') {
    return {
      configured: false,
      mode,
      synced: false,
      spreadsheetId,
      message: 'บันทึกข้อมูลลงระบบแล้ว (ยังไม่ได้เชื่อมต่อ Google Sheets Web App URL — กด "ตั้งค่า Google Sheets" ที่แถบด้านล่างเพื่อเปิดการซิงก์อัตโนมัติ)',
    };
  }

  if (mode === 'service_account') {
    try {
      const accessToken = await getServiceAccountAccessToken(process.env.GOOGLE_SERVICE_ACCOUNT_JSON!);
      await ensureSheetAndHeadersServiceAccount(accessToken, spreadsheetId, MEMBER_SHEET_NAME, MEMBER_HEADERS);
      await ensureSheetAndHeadersServiceAccount(accessToken, spreadsheetId, ASSESSMENT_SHEET_NAME, ASSESSMENT_HEADERS);
      const appendRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${sheetName}!A1`)}:append?valueInputOption=USER_ENTERED`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ values: [rowValues] }),
        }
      );
      if (!appendRes.ok) {
        throw new Error(`Sheets append failed (${appendRes.status})`);
      }
      return {
        configured: true,
        mode,
        synced: true,
        spreadsheetId,
        message: `บันทึกข้อมูลลงชีต "${sheetName}" ใน Google Sheets สำเร็จ`,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown sync error';
      return {
        configured: true,
        mode,
        synced: false,
        spreadsheetId,
        message: `บันทึกในระบบแล้ว แต่ซิงก์ Google Sheets ไม่สำเร็จ: ${msg}`,
      };
    }
  }

  // apps_script mode
  try {
    await postToAppsScript(cfg.appsScriptUrl, {
      action: 'append',
      spreadsheetId,
      sheetName,
      headers,
      memberHeaders: MEMBER_HEADERS,
      assessmentHeaders: ASSESSMENT_HEADERS,
      row: rowValues,
    });
    return {
      configured: true,
      mode,
      synced: true,
      spreadsheetId,
      message: `บันทึกลงชีต "${sheetName}" ใน Google Sheets สำเร็จ`,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Webhook error';
    return {
      configured: true,
      mode,
      synced: false,
      spreadsheetId,
      message: `บันทึกในระบบแล้ว แต่ซิงก์ Google Sheets ไม่สำเร็จ: ${msg}`,
    };
  }
}

function buildAppsScriptTemplate(spreadsheetId: string): string {
  return `// 1. เปิด Google Sheets แล้วไปที่ ส่วนขยาย (Extensions) > Apps Script
// 2. ลบโค้ดเดิมทั้งหมดแล้ววางโค้ดนี้ลงไป กดบันทึก (Save)
// 3. (ไม่บังคับ) เลือกฟังก์ชัน setupSheets ด้านบนแล้วกด "เรียกใช้ (Run)" เพื่อสร้างชีตและหัวตารางทันที
// 4. กด Deploy > New deployment > เลือกประเภท Web app
//    - Execute as: Me (ตัวคุณเอง)
//    - Who has access: Anyone (ทุกคน)
// 5. นำ Web app URL มาวางในหน้าตั้งค่า Google Sheets ของเว็บ (หรือตั้งใน Vercel Env: GOOGLE_APPS_SCRIPT_URL)

const DEFAULT_SPREADSHEET_ID = '${spreadsheetId}';
const MEMBER_HEADERS = ['user_id', 'prefix', 'name', 'lname', 'dob', 'email', 'phone'];
const ASSESSMENT_HEADERS = ['log_id', 'user_id', 'date_time', 'q1_age', 'q2_gender', 'q3_bmi', 'q4_waist', 'q5_ht', 'q6_family', 'total_score', 'result_text'];

function ensureHeaders(sheet, headers) {
  if (!Array.isArray(headers) || headers.length === 0) return;
  const lastRow = sheet.getLastRow();
  if (lastRow === 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    return;
  }
  const firstRow = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
  const isRow1Blank = firstRow.every(function (cell) { return String(cell).trim() === ''; });
  if (isRow1Blank) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    return;
  }
  if (String(firstRow[0]).trim() !== String(headers[0]).trim()) {
    sheet.insertRowBefore(1);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  }
}

function getOrCreateSheet(ss, sheetName, headers, renameDefaultIfMember) {
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    const allSheets = ss.getSheets();
    if (renameDefaultIfMember && allSheets.length === 1 && allSheets[0].getLastRow() === 0) {
      sheet = allSheets[0];
      sheet.setName(sheetName);
    } else {
      sheet = ss.insertSheet(sheetName);
    }
  }
  ensureHeaders(sheet, headers);
  return sheet;
}

function setupSheets() {
  const ss = SpreadsheetApp.openById(DEFAULT_SPREADSHEET_ID);
  getOrCreateSheet(ss, 'member', MEMBER_HEADERS, true);
  getOrCreateSheet(ss, 'ASSESSMENT_LOG', ASSESSMENT_HEADERS, false);
}

function appendUniqueByKey(sheet, headers, rows, keyColIndex) {
  ensureHeaders(sheet, headers);
  const lastRow = sheet.getLastRow();
  const existingKeys = new Set();
  if (lastRow > 1) {
    const values = sheet.getRange(2, keyColIndex + 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < values.length; i++) {
      existingKeys.add(String(values[i][0]).trim());
    }
  }
  let added = 0;
  for (let i = 0; i < rows.length; i++) {
    const key = String(rows[i][keyColIndex]).trim();
    if (!existingKeys.has(key)) {
      sheet.appendRow(rows[i]);
      existingKeys.add(key);
      added++;
    }
  }
  return added;
}

function readSheetDataRows(ss, sheetName) {
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  return sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
}

function doGet() {
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, message: 'Thai Diabetes Risk Score Apps Script พร้อมใช้งาน' }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const payload = JSON.parse(raw);
    const ss = SpreadsheetApp.openById(payload.spreadsheetId || DEFAULT_SPREADSHEET_ID);
    const action = payload.action || 'append';
    const mHeaders = Array.isArray(payload.memberHeaders) ? payload.memberHeaders : MEMBER_HEADERS;
    const aHeaders = Array.isArray(payload.assessmentHeaders) ? payload.assessmentHeaders : ASSESSMENT_HEADERS;

    if (action === 'init') {
      getOrCreateSheet(ss, 'member', mHeaders, true);
      getOrCreateSheet(ss, 'ASSESSMENT_LOG', aHeaders, false);
      return ContentService
        .createTextOutput(JSON.stringify({ ok: true, message: 'เชื่อมต่อและสร้างหัวตาราง member + ASSESSMENT_LOG สำเร็จ' }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'fetch_all') {
      return ContentService
        .createTextOutput(JSON.stringify({
          ok: true,
          memberRows: readSheetDataRows(ss, 'member'),
          assessmentRows: readSheetDataRows(ss, 'ASSESSMENT_LOG')
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'sync_batch') {
      let addedCount = 0;
      const mSheet = getOrCreateSheet(ss, 'member', mHeaders, true);
      const aSheet = getOrCreateSheet(ss, 'ASSESSMENT_LOG', aHeaders, false);
      if (Array.isArray(payload.memberRows) && payload.memberRows.length > 0) {
        addedCount += appendUniqueByKey(mSheet, mHeaders, payload.memberRows, 0);
      }
      if (Array.isArray(payload.assessmentRows) && payload.assessmentRows.length > 0) {
        addedCount += appendUniqueByKey(aSheet, aHeaders, payload.assessmentRows, 0);
      }
      return ContentService
        .createTextOutput(JSON.stringify({ ok: true, added: addedCount }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // Ensure both sheets & Row-1 headers exist on every write
    getOrCreateSheet(ss, 'member', mHeaders, true);
    getOrCreateSheet(ss, 'ASSESSMENT_LOG', aHeaders, false);

    const sheetName = payload.sheetName;
    const targetHeaders = sheetName === 'member' ? mHeaders : aHeaders;
    const sheet = getOrCreateSheet(ss, sheetName, Array.isArray(payload.headers) ? payload.headers : targetHeaders, sheetName === 'member');
    if (Array.isArray(payload.row)) {
      sheet.appendRow(payload.row);
    }
    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, sheetName: sheetName }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: err.message || String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}`;
}

function csvEscape(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

interface AuthenticatedRequest extends express.Request {
  authMember?: StoredMember;
  authToken?: string;
}

async function requireAuth(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อนใช้งาน' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'เซสชันหมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่' });
    return;
  }
  let store = ensureStore();
  let member = store.members.find((m) => m.user_id === payload.uid);
  if (!member) {
    await hydrateFromGoogleSheetsIfNeeded(true);
    store = ensureStore();
    member = store.members.find((m) => m.user_id === payload.uid);
  }
  if (!member) {
    res.status(401).json({ error: 'ไม่พบข้อมูลผู้ใช้งาน กรุณาเข้าสู่ระบบใหม่' });
    return;
  }
  req.authMember = member;
  req.authToken = token;
  next();
}

export function createApp(): express.Express {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, platform: IS_VERCEL ? 'vercel' : 'node' });
  });

  // Check user_id availability
  app.get('/api/auth/check-userid', async (req, res) => {
    const rawUserId = typeof req.query.user_id === 'string' ? req.query.user_id.trim() : '';
    if (!rawUserId || !/^[a-zA-Z0-9_.-]{3,30}$/.test(rawUserId)) {
      res.status(400).json({
        available: false,
        error: 'รหัสผู้ใช้งานต้องมีความยาว 3–30 ตัวอักษร (a-z, A-Z, 0-9, _, ., -)',
      });
      return;
    }
    await hydrateFromGoogleSheetsIfNeeded();
    const store = ensureStore();
    const exists = store.members.some((m) => m.user_id.toLowerCase() === rawUserId.toLowerCase());
    res.json({ available: !exists });
  });

  // Register member (Sheet 1: member)
  app.post('/api/auth/register', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const user_id = typeof body.user_id === 'string' ? body.user_id.trim() : '';
    const prefix = typeof body.prefix === 'string' ? body.prefix.trim() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const lname = typeof body.lname === 'string' ? body.lname.trim() : '';
    const dob = typeof body.dob === 'string' ? body.dob.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const phoneRaw = typeof body.phone === 'string' ? body.phone.trim() : '';
    const phone = phoneRaw.replace(/[\s-]/g, '');

    if (!user_id || !/^[a-zA-Z0-9_.-]{3,30}$/.test(user_id)) {
      res.status(400).json({
        error: 'รหัสผู้ใช้งาน (user_id) ต้องมี 3–30 ตัวอักษร และใช้ได้เฉพาะภาษาอังกฤษ ตัวเลข _ . -',
      });
      return;
    }
    if (!prefix || prefix.length > 20) {
      res.status(400).json({ error: 'กรุณาระบุคำนำหน้าชื่อ (เช่น นาย, นาง, นางสาว)' });
      return;
    }
    if (!name || name.length > 80) {
      res.status(400).json({ error: 'กรุณาระบุชื่อผู้ใช้ (ไม่ต้องใส่คำนำหน้าชื่อ)' });
      return;
    }
    if (!lname || lname.length > 80) {
      res.status(400).json({ error: 'กรุณาระบุนามสกุลผู้ใช้' });
      return;
    }
    const dobError = validateDob(dob);
    if (dobError) {
      res.status(400).json({ error: dobError });
      return;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'รูปแบบอีเมลไม่ถูกต้อง' });
      return;
    }
    if (!phone || !/^\d{9,10}$/.test(phone)) {
      res.status(400).json({ error: 'เบอร์โทรศัพท์ต้องเป็นตัวเลข 9–10 หลัก (เช่น 0812345678)' });
      return;
    }

    await hydrateFromGoogleSheetsIfNeeded();
    const store = ensureStore();
    const duplicate = store.members.some((m) => m.user_id.toLowerCase() === user_id.toLowerCase());
    if (duplicate) {
      res.status(409).json({ error: `รหัสผู้ใช้งาน "${user_id}" ถูกใช้งานแล้ว กรุณาใช้รหัสอื่น` });
      return;
    }

    const { hash, salt } = hashPassword(dob);
    const maskedDob = `${dob.slice(0, 2)}****${dob.slice(6, 8)}`;
    const newMember: StoredMember = {
      user_id,
      prefix,
      name,
      lname,
      dob_masked: maskedDob,
      password_hash: hash,
      password_salt: salt,
      email,
      phone,
      created_at: formatBangkokDateTime(),
    };

    store.members.push(newMember);
    saveStore(store);

    const sheetsSync = await syncRowToGoogleSheets(MEMBER_SHEET_NAME, MEMBER_HEADERS, [
      user_id,
      prefix,
      name,
      lname,
      dob,
      email,
      phone,
    ]);

    const token = signToken(newMember.user_id);
    res.status(201).json({
      token,
      member: sanitizeMemberPublic(newMember),
      sheetsSync,
    });
  });

  // Login with user_id + 8-digit dob
  app.post('/api/auth/login', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const user_id = typeof body.user_id === 'string' ? body.user_id.trim() : '';
    const dob = typeof body.dob === 'string' ? body.dob.trim() : '';

    if (!user_id || !dob) {
      res.status(400).json({ error: 'กรุณากรอกรหัสผู้ใช้งานและรหัสผ่าน (วันเดือนปีเกิด 8 หลัก)' });
      return;
    }

    await hydrateFromGoogleSheetsIfNeeded();
    let store = ensureStore();
    let member = store.members.find((m) => m.user_id.toLowerCase() === user_id.toLowerCase());
    if (!member) {
      await hydrateFromGoogleSheetsIfNeeded(true);
      store = ensureStore();
      member = store.members.find((m) => m.user_id.toLowerCase() === user_id.toLowerCase());
    }

    if (!member || !verifyPassword(dob, member.password_salt, member.password_hash)) {
      res.status(401).json({ error: 'รหัสผู้ใช้งาน หรือวันเดือนปีเกิด (รหัสผ่าน 8 หลัก) ไม่ถูกต้อง' });
      return;
    }

    const token = signToken(member.user_id);
    res.json({
      token,
      member: sanitizeMemberPublic(member),
    });
  });

  // Get current logged-in member
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ member: sanitizeMemberPublic(req.authMember!) });
  });

  // Logout
  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authToken) {
      revokedTokens.add(req.authToken);
    }
    res.json({ ok: true });
  });

  // Submit 6-question assessment (Sheet 2: ASSESSMENT_LOG)
  app.post('/api/assessments', requireAuth, async (req: AuthenticatedRequest, res) => {
    const body = req.body as Record<string, unknown>;
    const q1_age = Number(body.q1_age);
    const q2_gender = Number(body.q2_gender);
    const weight_kg = Number(body.weight_kg);
    const height_cm = Number(body.height_cm);
    const waist_cm = Number(body.waist_cm);
    const q5_ht = Number(body.q5_ht);
    const q6_family = Number(body.q6_family);

    if (![0, 1, 2].includes(q1_age)) {
      res.status(400).json({ error: 'กรุณาเลือกช่วงอายุ (ข้อ 1) ให้ถูกต้อง' });
      return;
    }
    if (![0, 2].includes(q2_gender)) {
      res.status(400).json({ error: 'กรุณาเลือกเพศ (ข้อ 2) ให้ถูกต้อง' });
      return;
    }
    if (!Number.isFinite(weight_kg) || weight_kg < 20 || weight_kg > 300) {
      res.status(400).json({ error: 'กรุณากรอกน้ำหนักระหว่าง 20 – 300 กิโลกรัม' });
      return;
    }
    if (!Number.isFinite(height_cm) || height_cm < 80 || height_cm > 250) {
      res.status(400).json({ error: 'กรุณากรอกส่วนสูงระหว่าง 80 – 250 เซนติเมตร' });
      return;
    }
    if (!Number.isFinite(waist_cm) || waist_cm < 40 || waist_cm > 200) {
      res.status(400).json({ error: 'กรุณากรอกเส้นรอบเอวระหว่าง 40 – 200 เซนติเมตร' });
      return;
    }
    if (![0, 2].includes(q5_ht)) {
      res.status(400).json({ error: 'กรุณาเลือกประวัติความดันโลหิตสูง (ข้อ 5) ให้ถูกต้อง' });
      return;
    }
    if (![0, 4].includes(q6_family)) {
      res.status(400).json({ error: 'กรุณาเลือกประวัติโรคเบาหวานในญาติสายตรง (ข้อ 6) ให้ถูกต้อง' });
      return;
    }

    const heightM = height_cm / 100;
    const bmi_value = Math.round((weight_kg / (heightM * heightM)) * 100) / 100;
    const q3_bmi: 0 | 3 | 5 = bmi_value < 23 ? 0 : bmi_value < 27.5 ? 3 : 5;
    const waistCutoff = q2_gender === 2 ? 90 : 80;
    const q4_waist: 0 | 2 = waist_cm >= waistCutoff ? 2 : 0;

    const total_score = q1_age + q2_gender + q3_bmi + q4_waist + q5_ht + q6_family;
    const result_text: StoredAssessment['result_text'] =
      total_score <= 2
        ? 'ความเสี่ยงน้อย'
        : total_score <= 5
          ? 'ความเสี่ยงปานกลาง'
          : total_score <= 8
            ? 'ความเสี่ยงสูง'
            : 'ความเสี่ยงสูงมาก';

    await hydrateFromGoogleSheetsIfNeeded();
    const store = ensureStore();
    const seq = String(store.nextLogNumber).padStart(5, '0');
    const log_id = `LOG-${seq}`;
    const date_time = formatBangkokDateTime();

    const record: StoredAssessment = {
      log_id,
      user_id: req.authMember!.user_id,
      date_time,
      q1_age: q1_age as 0 | 1 | 2,
      q2_gender: q2_gender as 0 | 2,
      q3_bmi,
      q4_waist,
      q5_ht: q5_ht as 0 | 2,
      q6_family: q6_family as 0 | 4,
      total_score,
      result_text,
      bmi_value,
      weight_kg,
      height_cm,
      waist_cm,
    };

    store.assessments.push(record);
    store.nextLogNumber += 1;
    saveStore(store);

    const sheetsSync = await syncRowToGoogleSheets(ASSESSMENT_SHEET_NAME, ASSESSMENT_HEADERS, [
      record.log_id,
      record.user_id,
      record.date_time,
      record.q1_age,
      record.q2_gender,
      record.q3_bmi,
      record.q4_waist,
      record.q5_ht,
      record.q6_family,
      record.total_score,
      record.result_text,
    ]);

    res.status(201).json({
      assessment: record,
      sheetsSync,
    });
  });

  // Individual assessment history (authenticated user only)
  app.get('/api/assessments/me', requireAuth, async (req: AuthenticatedRequest, res) => {
    await hydrateFromGoogleSheetsIfNeeded();
    const store = ensureStore();
    const userLogs = store.assessments
      .filter((a) => a.user_id === req.authMember!.user_id)
      .slice()
      .sort((a, b) => b.date_time.localeCompare(a.date_time));
    res.json({ assessments: userLogs });
  });

  // Aggregate dashboard statistics (anonymized, no PII)
  app.get('/api/stats', async (_req, res) => {
    await hydrateFromGoogleSheetsIfNeeded();
    const store = ensureStore();
    const totalMembers = store.members.length;
    const totalAssessments = store.assessments.length;

    const counts = {
      low: 0,
      moderate: 0,
      high: 0,
      very_high: 0,
    };
    let scoreSum = 0;
    let maleCount = 0;
    let femaleCount = 0;
    let under45 = 0;
    let age45to49 = 0;
    let age50plus = 0;
    let highBmiCount = 0;
    let highWaistCount = 0;
    let htCount = 0;
    let familyCount = 0;
    const dailyMap = new Map<string, number>();

    for (const a of store.assessments) {
      scoreSum += a.total_score;
      if (a.result_text === 'ความเสี่ยงน้อย') counts.low += 1;
      else if (a.result_text === 'ความเสี่ยงปานกลาง') counts.moderate += 1;
      else if (a.result_text === 'ความเสี่ยงสูง') counts.high += 1;
      else counts.very_high += 1;

      if (a.q2_gender === 2) maleCount += 1;
      else femaleCount += 1;

      if (a.q1_age === 0) under45 += 1;
      else if (a.q1_age === 1) age45to49 += 1;
      else age50plus += 1;

      if (a.q3_bmi > 0) highBmiCount += 1;
      if (a.q4_waist > 0) highWaistCount += 1;
      if (a.q5_ht > 0) htCount += 1;
      if (a.q6_family > 0) familyCount += 1;

      const day = a.date_time.slice(0, 10);
      dailyMap.set(day, (dailyMap.get(day) || 0) + 1);
    }

    const pct = (n: number) => (totalAssessments > 0 ? Math.round((n / totalAssessments) * 1000) / 10 : 0);
    const highRiskCount = counts.high + counts.very_high;

    const recentDailyCounts = Array.from(dailyMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-14)
      .map(([date, count]) => ({ date, count }));

    res.json({
      totalMembers,
      totalAssessments,
      averageScore: totalAssessments > 0 ? Math.round((scoreSum / totalAssessments) * 10) / 10 : 0,
      highRiskCount,
      highRiskPercentage: pct(highRiskCount),
      riskDistribution: [
        { key: 'low', label: 'ความเสี่ยงน้อย', count: counts.low, percentage: pct(counts.low) },
        { key: 'moderate', label: 'ความเสี่ยงปานกลาง', count: counts.moderate, percentage: pct(counts.moderate) },
        { key: 'high', label: 'ความเสี่ยงสูง', count: counts.high, percentage: pct(counts.high) },
        { key: 'very_high', label: 'ความเสี่ยงสูงมาก', count: counts.very_high, percentage: pct(counts.very_high) },
      ],
      genderDistribution: { male: maleCount, female: femaleCount },
      ageDistribution: { under45, age45to49, age50plus },
      recentDailyCounts,
      factorPrevalence: [
        { key: 'bmi', label: 'ดัชนีมวลกายเกินเกณฑ์ (BMI ≥ 23)', count: highBmiCount, percentage: pct(highBmiCount) },
        { key: 'waist', label: 'เส้นรอบเอวเกินเกณฑ์', count: highWaistCount, percentage: pct(highWaistCount) },
        { key: 'ht', label: 'ประวัติความดันโลหิตสูง', count: htCount, percentage: pct(htCount) },
        { key: 'family', label: 'ประวัติเบาหวานในญาติสายตรง', count: familyCount, percentage: pct(familyCount) },
      ],
    });
  });

  // Google Sheets config & schema info
  app.get('/api/sheets/config', (_req, res) => {
    const cfg = getSheetsRuntimeConfig();
    res.json({
      spreadsheetId: cfg.spreadsheetId,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${cfg.spreadsheetId}/edit`,
      appsScriptUrl: cfg.appsScriptUrl,
      syncMode: getSyncMode(),
      memberSheetName: MEMBER_SHEET_NAME,
      memberHeaders: MEMBER_HEADERS,
      assessmentSheetName: ASSESSMENT_SHEET_NAME,
      assessmentHeaders: ASSESSMENT_HEADERS,
      appsScriptCode: buildAppsScriptTemplate(cfg.spreadsheetId),
    });
  });

  // Save Google Sheets Spreadsheet ID + Apps Script Web App URL & test/initialize sheets
  app.post('/api/sheets/settings', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const rawSheet = typeof body.spreadsheetId === 'string' ? body.spreadsheetId : '';
    const rawUrl = typeof body.appsScriptUrl === 'string' ? body.appsScriptUrl : '';

    const normalizedId = normalizeSpreadsheetId(rawSheet || getSheetsRuntimeConfig().spreadsheetId);
    if (!/^[a-zA-Z0-9-_]{20,80}$/.test(normalizedId)) {
      res.status(400).json({ error: 'รหัสหรือลิงก์ Google Sheets ไม่ถูกต้อง' });
      return;
    }

    const urlCheck = validateAppsScriptUrl(rawUrl);
    if (!urlCheck.valid) {
      res.status(400).json({ error: urlCheck.error });
      return;
    }

    const nextCfg: PersistedSheetsConfig = {
      spreadsheetId: normalizedId,
      appsScriptUrl: urlCheck.normalized || '',
    };

    if (!nextCfg.appsScriptUrl) {
      saveSheetsRuntimeConfig(nextCfg);
      res.json({
        ok: true,
        syncMode: getSyncMode(),
        message: 'บันทึกรหัส Google Sheets แล้ว (ยังไม่ได้ระบุ Apps Script Web App URL)',
      });
      return;
    }

    try {
      const result = await postToAppsScript(nextCfg.appsScriptUrl, {
        action: 'init',
        spreadsheetId: nextCfg.spreadsheetId,
        memberHeaders: MEMBER_HEADERS,
        assessmentHeaders: ASSESSMENT_HEADERS,
      });
      saveSheetsRuntimeConfig(nextCfg);
      await hydrateFromGoogleSheetsIfNeeded(true);
      res.json({
        ok: true,
        syncMode: 'apps_script',
        message: result.message || 'เชื่อมต่อ Google Sheets และเตรียมชีต member + ASSESSMENT_LOG สำเร็จ!',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อได้';
      res.status(400).json({ error: msg });
    }
  });

  // Sync currently logged-in user's existing ASSESSMENT_LOG rows (and profile) to Google Sheets
  app.post('/api/sheets/sync-my-data', requireAuth, async (req: AuthenticatedRequest, res) => {
    const mode = getSyncMode();
    if (mode !== 'apps_script') {
      res.status(400).json({
        error: 'กรุณาบันทึกและทดสอบลิงก์ Google Apps Script Web App URL ก่อนทำการซิงก์',
      });
      return;
    }
    const cfg = getSheetsRuntimeConfig();
    const member = req.authMember!;
    const store = ensureStore();
    const userLogs = store.assessments.filter((a) => a.user_id === member.user_id);

    const memberRows = [
      [member.user_id, member.prefix, member.name, member.lname, member.dob_masked, member.email, member.phone],
    ];
    const assessmentRows = userLogs.map((r) => [
      r.log_id,
      r.user_id,
      r.date_time,
      r.q1_age,
      r.q2_gender,
      r.q3_bmi,
      r.q4_waist,
      r.q5_ht,
      r.q6_family,
      r.total_score,
      r.result_text,
    ]);

    try {
      await postToAppsScript(cfg.appsScriptUrl, {
        action: 'sync_batch',
        spreadsheetId: cfg.spreadsheetId,
        memberHeaders: MEMBER_HEADERS,
        assessmentHeaders: ASSESSMENT_HEADERS,
        memberRows,
        assessmentRows,
      });
      res.json({
        ok: true,
        message: `ซิงก์ข้อมูลสมาชิกและประวัติการประเมิน (${assessmentRows.length} รายการ) เข้า Google Sheets เรียบร้อยแล้ว`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'ซิงก์ข้อมูลไม่สำเร็จ';
      res.status(400).json({ error: msg });
    }
  });

  // Export logged-in user's own ASSESSMENT_LOG or MEMBER row as CSV for Google Sheets import
  app.get('/api/sheets/export', requireAuth, (req: AuthenticatedRequest, res) => {
    const type = req.query.type === 'member' ? 'member' : 'assessment';
    const member = req.authMember!;

    if (type === 'member') {
      const rows = [
        MEMBER_HEADERS.join(','),
        [member.user_id, member.prefix, member.name, member.lname, member.dob_masked, member.email, member.phone]
          .map(csvEscape)
          .join(','),
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="member_${member.user_id}.csv"`);
      res.send(`\uFEFF${rows.join('\n')}`);
      return;
    }

    const store = ensureStore();
    const userLogs = store.assessments
      .filter((a) => a.user_id === member.user_id)
      .slice()
      .sort((a, b) => b.date_time.localeCompare(a.date_time));

    const lines = [ASSESSMENT_HEADERS.join(',')];
    for (const r of userLogs) {
      lines.push(
        [
          r.log_id,
          r.user_id,
          r.date_time,
          r.q1_age,
          r.q2_gender,
          r.q3_bmi,
          r.q4_waist,
          r.q5_ht,
          r.q6_family,
          r.total_score,
          r.result_text,
        ]
          .map(csvEscape)
          .join(',')
      );
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="ASSESSMENT_LOG_${member.user_id}.csv"`);
    res.send(`\uFEFF${lines.join('\n')}`);
  });

  return app;
}
