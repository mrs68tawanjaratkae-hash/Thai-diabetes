# Thai Diabetes Risk Score (แบบประเมินความเสี่ยงโรคเบาหวาน 6 ข้อ)

เว็บแอปพลิเคชันประเมินความเสี่ยงโรคเบาหวานชนิดที่ 2 ใน 12 ปีข้างหน้า อ้างอิงแนวทางเวชปฏิบัติสำหรับโรคเบาหวาน ราชวิทยาลัยอายุรแพทย์แห่งประเทศไทย และโรงพยาบาลศิริราช

## โครงสร้างโปรเจกต์สำหรับ Vercel

- `src/` — Frontend (React + Vite + Tailwind CSS v4)
- `server/app.ts` — Express API + Google Sheets Sync/Hydration (รองรับทั้ง Vercel Serverless และ Local Node.js)
- `api/index.ts` — Vercel Serverless Function Entry Point (`/api/*`)
- `server.ts` — Development / Preview Server (พอร์ต 3000)
- `vercel.json` — ตั้งค่า Build (`dist/`) และ Rewrites สำหรับ `/api/*` + SPA

## วิธี Deploy ขึ้น Vercel

1. นำโปรเจกต์ขึ้น GitHub / GitLab หรือรัน `vercel` CLI
2. ใน Vercel Dashboard ไปที่ **Settings > Environment Variables** แล้วเพิ่มค่าต่อไปนี้:
   - `GOOGLE_SHEET_ID` = `1bgqHXKNPpmy7JsYD0DGH0yw9iRQcoLZIN7C8NAe0rq0`
   - `GOOGLE_APPS_SCRIPT_URL` = Web App URL ที่ได้จากการ Deploy Apps Script ใน Google Sheets (`https://script.google.com/macros/s/.../exec`)
   - `SESSION_SECRET` = สตริงสุ่มแบบยาวสำหรับลงนามเซสชัน (แนะนำให้ตั้งค่าบน Vercel)
3. กด **Deploy**

> **หมายเหตุ:** เมื่อตั้งค่า `GOOGLE_APPS_SCRIPT_URL` ใน Vercel Environment Variables แล้ว ระบบจะใช้ Google Sheets (`member` และ `ASSESSMENT_LOG`) เป็นฐานข้อมูลถาวรทั้งในการบันทึกและเรียกดูข้อมูลข้าม Cold Start ของ Vercel

## ผู้พัฒนา

- พัฒนาโดย **นายตะวันจรัส แก้วพรม** (รหัสนักศึกษา: MRS 012) และ **นายธนากร วรเชษฐ์**
