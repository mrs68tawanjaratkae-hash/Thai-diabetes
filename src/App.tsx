import { useState } from 'react';
import { AssessmentView } from './components/AssessmentView';
import { AuthPanel } from './components/AuthPanel';
import { DashboardView } from './components/DashboardView';
import { Footer } from './components/Footer';
import { HistoryView } from './components/HistoryView';
import { Navbar } from './components/Navbar';
import type { AppTab } from './components/Navbar';
import { SheetsIntegrationView } from './components/SheetsIntegrationView';
import type { AssessmentLog, MemberProfile, SheetsSyncStatus } from './types/diabetes';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('assessment');
  const [token, setToken] = useState<string | null>(null);
  const [member, setMember] = useState<MemberProfile | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [notice, setNotice] = useState<{ text: string; showSheetsAction?: boolean } | null>(null);

  const handleAuthSuccess = (
    newToken: string,
    newMember: MemberProfile,
    sync?: SheetsSyncStatus
  ) => {
    setToken(newToken);
    setMember(newMember);
    setShowAuthModal(false);
    setRefreshTrigger((n) => n + 1);
    const syncMsg = sync
      ? sync.synced
        ? ' · บันทึกข้อมูลลง Google Sheets แล้ว'
        : ` · ${sync.message}`
      : '';
    setNotice({
      text: `ยินดีต้อนรับ ${newMember.prefix}${newMember.name} ${newMember.lname}${syncMsg}`,
      showSheetsAction: Boolean(sync && !sync.synced),
    });
    setTimeout(() => setNotice(null), 8000);
  };

  const handleLogout = async () => {
    if (token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // ignore network error on logout
      }
    }
    setToken(null);
    setMember(null);
    setNotice({ text: 'ออกจากระบบเรียบร้อยแล้ว' });
    setTimeout(() => setNotice(null), 4000);
  };

  const handleAssessmentSaved = (_log: AssessmentLog, _sync?: SheetsSyncStatus) => {
    setRefreshTrigger((n) => n + 1);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        member={member}
        onOpenAuth={() => setShowAuthModal(true)}
        onLogout={handleLogout}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {notice && (
          <div
            role="status"
            className="mb-6 px-4 py-3 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-sm flex flex-wrap items-center justify-between gap-3"
          >
            <span>{notice.text}</span>
            <div className="flex items-center gap-3 shrink-0">
              {notice.showSheetsAction && (
                <button
                  type="button"
                  onClick={() => {
                    setNotice(null);
                    setActiveTab('sheets');
                  }}
                  className="px-3 py-1 text-xs font-medium text-teal-900 bg-white border border-teal-300 hover:bg-teal-100 rounded-lg cursor-pointer"
                >
                  ตั้งค่า Google Sheets
                </button>
              )}
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer"
              >
                ปิด
              </button>
            </div>
          </div>
        )}

        {activeTab === 'assessment' && (
          <AssessmentView
            member={member}
            token={token}
            onRequireAuth={() => setShowAuthModal(true)}
            onAssessmentSaved={handleAssessmentSaved}
            onGoToHistory={() => setActiveTab('history')}
            onGoToSheets={() => setActiveTab('sheets')}
          />
        )}

        {activeTab === 'dashboard' && (
          <DashboardView
            refreshTrigger={refreshTrigger}
            onStartAssessment={() => setActiveTab('assessment')}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            member={member}
            token={token}
            refreshTrigger={refreshTrigger}
            onRequireAuth={() => setShowAuthModal(true)}
            onStartAssessment={() => setActiveTab('assessment')}
          />
        )}

        {activeTab === 'sheets' && (
          <SheetsIntegrationView member={member} token={token} />
        )}
      </main>

      <Footer onOpenSheetsSetup={() => setActiveTab('sheets')} />

      {/* Auth Modal */}
      {showAuthModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="เข้าสู่ระบบหรือสมัครสมาชิก"
        >
          <div className="w-full max-w-xl my-8">
            <AuthPanel
              onSuccess={handleAuthSuccess}
              onClose={() => setShowAuthModal(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
