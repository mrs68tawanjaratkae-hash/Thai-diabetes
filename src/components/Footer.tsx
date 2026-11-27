interface FooterProps {
  onOpenSheetsSetup?: () => void;
}

export function Footer({ onOpenSheetsSetup }: FooterProps) {
  return (
    <footer className="border-t border-slate-200 bg-white mt-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col md:flex-row md:items-center md:justify-between gap-4 text-sm text-slate-600">
        <div className="space-y-1">
          <p className="font-medium text-slate-800">
            แบบประเมินความเสี่ยงโรคเบาหวาน (Thai Diabetes Risk Score)
          </p>
          <p className="text-xs text-slate-500">
            อ้างอิงแนวทางเวชปฏิบัติสำหรับโรคเบาหวาน ราชวิทยาลัยอายุรแพทย์แห่งประเทศไทย และโรงพยาบาลศิริราช
          </p>
          {onOpenSheetsSetup && (
            <button
              type="button"
              onClick={onOpenSheetsSetup}
              className="text-xs text-teal-700 hover:text-teal-900 underline underline-offset-2 cursor-pointer pt-1"
            >
              ตั้งค่าการเชื่อมต่อ Google Sheets
            </button>
          )}
        </div>

        <div className="text-xs sm:text-sm text-slate-600 md:text-right space-y-1">
          <p className="font-medium text-slate-800">
            พัฒนาโดย นายตะวันจรัส แก้วพรม และ นายธนากร วรเชษฐ์
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            รหัสนักศึกษา: MRS 012 (นายตะวันจรัส แก้วพรม) · รหัสนักศึกษา: MRS (นายธนากร วรเชษฐ์)
          </p>
        </div>
      </div>
    </footer>
  );
}
