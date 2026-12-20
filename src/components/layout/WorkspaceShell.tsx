import { PublicFooter } from './PublicFooter';
import { Modal } from '../ui/Modal';
import { FilterBackToTop } from './FilterBackToTop';
import { useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import type { AppRole } from '../../types/common';
import { AppHeader } from './AppHeader';
import { AppSidebar } from './AppSidebar';
import { MobileNav } from './MobileNav';
const LEGAL_COPY = {
  privacy: {
    title: 'Privacy',
    points: [
      'Your learning activity and preferences are handled according to the BandUp IELTS privacy policy.',
      'Keep your account information secure and sign out on shared devices.',
    ],
  },
  guidelines: {
    title: 'Community Guidelines',
    points: [
      'Be kind: give feedback you would want to receive.',
      'Do not share personal contact details in tasks or discussions.',
      'Use the Report button for anything unkind or unsafe.',
    ],
  },
} as const;
export function WorkspaceShell({ role, children, result = false }: { role: AppRole; children: ReactNode; result?: boolean }) {
  const [collapsed, setCollapsed] = useState(false), [mobile, setMobile] = useState(false);
  const [legal, setLegal] =
    useState<keyof typeof LEGAL_COPY | null>(null);

  const legalContent = legal ? LEGAL_COPY[legal] : null;
  const location = useLocation();
  const trimmed = location.pathname.replace(/\/+$/, '');
  const base = `/workspace/${role}`;
  const showHeader = role === 'student';
  const showFooter = role === 'student' || trimmed === base || trimmed === `${base}/home`;
  return <div className={`app-layout bu-v10-shell bu-v10-${role}${result ? ' bu-result-shell' : ''}${showHeader ? '' : ' bu-sidebar-shell'}`}>
    {showHeader ? <AppHeader role={role} onOpenMobileNav={() => setMobile(true)} /> : <div className="bu-mobile-workspace-bar"><button type="button" onClick={() => setMobile(true)} aria-label="Open navigation">☰</button><strong>BandUp IELTS</strong></div>}
    <div className="app-layout-body">
      {role !== 'student' && <AppSidebar role={role} collapsed={collapsed} onToggle={() => setCollapsed(v => !v)} />}
      <main
        id="main"
        className={`app-main${showHeader ? '' : ' bu-main-no-top'}`}
      >
        {role === 'student' ? (
          <>
            <div className="student-content-frame">
              <div className="app-main-inner fi">
                {children}
              </div>
            </div>

            <PublicFooter student onOpenLegal={setLegal} />
          </>
        ) : (
          <div className="app-main-inner fi">
            {children}

            {showFooter && (
              <footer className="app-shell-footer">
                <span>© 2026 BandUp IELTS Community</span>
                <span>Learning together, one step at a time.</span>
              </footer>
            )}
          </div>
        )}
      </main>
    </div>
    <FilterBackToTop mainId="main" />
    <MobileNav role={role} open={mobile} onClose={() => setMobile(false)} />
    <Modal
      open={Boolean(legalContent)}
      title={legalContent?.title ?? ''}
      onClose={() => setLegal(null)}
    >
      <ul className="legal-points">
        {legalContent?.points.map(point => (
          <li key={point}>{point}</li>
        ))}
      </ul>
      <p className="legal-disclaimer">
        For account-specific questions, please contact
        the BandUp IELTS team.
      </p>
    </Modal>
  </div>;
}
