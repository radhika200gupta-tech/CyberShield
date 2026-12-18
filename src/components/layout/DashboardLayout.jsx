import { Suspense, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import DashboardHeader from './DashboardHeader';
import Loader from '../common/Loader';
import RouteErrorBoundary from '../common/RouteErrorBoundary';
import { SIDEBAR_LINKS, COMING_SOON_LINKS, ROUTES } from '../../constants/routes';

export default function DashboardLayout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const allLinks = [
    ...SIDEBAR_LINKS, 
    ...COMING_SOON_LINKS,
    { label: 'Profile', path: ROUTES.PROFILE },
    { label: 'Settings', path: ROUTES.SETTINGS }
  ];
  const activeLink = allLinks.find((l) => l.path === location.pathname);
  const title = activeLink?.label || 'Overview';

  return (
    <div className="flex min-h-screen bg-bg w-full max-w-full overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[120] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-accent focus:text-[#05080D] focus:font-semibold focus:shadow-lg"
      >
        Skip to main content
      </a>
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex-1 min-w-0 max-w-full flex flex-col">
        <DashboardHeader
          title={title}
          sidebarOpen={sidebarOpen}
          onMenuClick={() => setSidebarOpen(true)}
        />
        <main id="main-content" tabIndex={-1} className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full min-w-0 mx-auto box-border focus:outline-none">
          <RouteErrorBoundary resetKey={location.pathname}>
            <Suspense
              fallback={
                <div className="min-h-[50vh] flex items-center justify-center">
                  <Loader size="lg" label="Loading security module..." />
                </div>
              }
            >
              {children || <Outlet />}
            </Suspense>
          </RouteErrorBoundary>
        </main>
      </div>
    </div>
  );
}
