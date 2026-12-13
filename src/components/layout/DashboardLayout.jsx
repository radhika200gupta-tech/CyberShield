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
    <div className="flex min-h-screen bg-bg w-full max-w-full">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex-1 min-w-0 max-w-full flex flex-col">
        <DashboardHeader title={title} onMenuClick={() => setSidebarOpen(true)} />
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full min-w-0 mx-auto box-border">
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
