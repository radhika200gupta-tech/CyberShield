import { useState, useEffect } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  FiGrid, FiKey, FiLink, FiMail, FiShield, FiClock,
  FiUser, FiSettings, FiLogOut, FiX, FiCamera, FiCrosshair,
  FiMaximize, FiCpu, FiActivity, FiFileText, FiEye, FiServer, FiMap, FiZap,
  FiChevronLeft, FiChevronRight, FiSearch, FiLifeBuoy, FiCompass
} from 'react-icons/fi';
import Logo from '../common/Logo';
import { SIDEBAR_SECTIONS, ROUTES } from '../../constants/routes';
import { useAuth } from '../../context/AuthContext';
import { classNames } from '../../utils/formatters';
import { prefetchRouteChunk } from '../../utils/routePrefetch';

const ICONS = { 
  grid: FiGrid, compass: FiCompass, lifeBuoy: FiLifeBuoy, key: FiKey, link: FiLink, mail: FiMail, search: FiSearch, shield: FiShield, history: FiClock,
  camera: FiCamera, crosshair: FiCrosshair, maximize: FiMaximize,
  cpu: FiCpu, activity: FiActivity, fileText: FiFileText, eye: FiEye, server: FiServer,
  map: FiMap, zap: FiZap
};

export default function Sidebar({ isOpen, onClose }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [isCollapsed, setIsCollapsed] = useState(() => {
    return localStorage.getItem('cybershield_sidebar_collapsed') === 'true';
  });

  useEffect(() => {
    localStorage.setItem('cybershield_sidebar_collapsed', isCollapsed);
  }, [isCollapsed]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleLogout = () => {
    logout();
    navigate(ROUTES.HOME);
  };

  const toggleCollapse = () => setIsCollapsed(!isCollapsed);

  return (
    <>
      {isOpen && (
        <div aria-hidden="true" className="fixed inset-0 bg-black/60 z-40 lg:hidden" onClick={onClose} />
      )}
      <aside
        aria-label="Sidebar navigation"
        className={classNames(
          'fixed lg:sticky top-0 h-screen bg-bg-elevated border-r border-border flex flex-col z-50 transition-all duration-300 shrink-0',
          isCollapsed ? 'w-[76px]' : 'w-72',
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        <div className={classNames("flex items-center h-16 border-b border-border shrink-0 px-5 relative", isCollapsed ? "justify-center px-0" : "justify-between")}>
          <div className="flex items-center justify-center overflow-hidden">
             <Logo size="sm" to={ROUTES.DASHBOARD} iconOnly={isCollapsed} />
          </div>
          
          <button 
            type="button"
            className={classNames(
              "hidden lg:flex items-center justify-center text-text-muted hover:text-text-primary transition-colors shrink-0", 
              isCollapsed ? 'absolute -right-3 top-1/2 -translate-y-1/2 w-6 h-6 bg-surface border border-border rounded-full shadow-sm z-50' : ''
            )} 
            onClick={toggleCollapse} 
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!isCollapsed}
            title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
          >
            {isCollapsed ? <FiChevronRight size={14} /> : <FiChevronLeft size={20} />}
          </button>

          <button type="button" className={classNames("lg:hidden text-text-muted hover:text-text-primary transition-colors shrink-0", isCollapsed ? "hidden" : "block")} onClick={onClose} aria-label="Close sidebar">
            <FiX size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overflow-x-hidden py-5 px-3 space-y-6 flex flex-col custom-scrollbar">
          {SIDEBAR_SECTIONS.map((section) => (
            <div key={section.category} className="space-y-1.5">
              {!isCollapsed ? (
                <p className="px-3 text-[11px] font-semibold text-text-muted uppercase tracking-wider mb-2 select-none leading-snug break-words">
                  {section.category}
                </p>
              ) : (
                <div aria-hidden="true" className="h-px w-6 mx-auto bg-border/80 my-3" />
              )}
              <nav aria-label={section.category} className="space-y-0.5">
                {section.links.map((link) => {
                  const Icon = ICONS[link.icon] || FiShield;
                  return (
                    <NavLink
                      key={link.path}
                      to={link.path}
                      onClick={onClose}
                      onMouseEnter={() => prefetchRouteChunk(link.path)}
                      onFocus={() => prefetchRouteChunk(link.path)}
                      title={isCollapsed ? link.label : undefined}
                      className={({ isActive }) =>
                        classNames(
                          'group flex px-3 py-2 rounded-lg text-sm font-medium transition-all relative',
                          isActive
                            ? 'active text-accent bg-accent/15 font-semibold shadow-xs'
                            : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover',
                          isCollapsed ? 'justify-center items-center' : 'items-start gap-3'
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <span className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-accent rounded-r" />
                          )}
                          <Icon size={17} className={classNames('shrink-0', !isCollapsed && 'mt-0.5')} />
                          {!isCollapsed && (
                            <span className="leading-snug break-words flex-1 min-w-0">
                              {link.label}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </nav>
            </div>
          ))}
          
          <div className="mt-auto pt-6 border-t border-border space-y-1">
            <NavLink
              to={ROUTES.PROFILE}
              onClick={onClose}
              title={isCollapsed ? "Profile" : undefined}
              className={({ isActive }) =>
                classNames(
                  'group flex items-center px-3 py-2.5 rounded-lg text-sm font-medium transition-colors relative',
                  isActive ? 'active text-accent bg-accent/15 font-semibold shadow-xs' : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover',
                  isCollapsed ? 'justify-center' : 'gap-3'
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-accent rounded-r" />
                  )}
                  <FiUser size={17} className="shrink-0" />
                  {!isCollapsed && <span className="whitespace-nowrap">Profile</span>}
                </>
              )}
            </NavLink>
            
            <NavLink
              to={ROUTES.SETTINGS}
              onClick={onClose}
              title={isCollapsed ? "Settings" : undefined}
              className={({ isActive }) =>
                classNames(
                  'group flex items-center px-3 py-2.5 rounded-lg text-sm font-medium transition-colors relative',
                  isActive ? 'active text-accent bg-accent/15 font-semibold shadow-xs' : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover',
                  isCollapsed ? 'justify-center' : 'gap-3'
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-1 bg-accent rounded-r" />
                  )}
                  <FiSettings size={17} className="shrink-0" />
                  {!isCollapsed && <span className="whitespace-nowrap">Settings</span>}
                </>
              )}
            </NavLink>
            
            <button
              type="button"
              onClick={handleLogout}
              title={isCollapsed ? "Log Out" : undefined}
              className={classNames("group w-full flex items-center px-3 py-2.5 rounded-lg text-sm font-medium text-text-secondary hover:text-danger hover:bg-danger/10 transition-colors relative", isCollapsed ? 'justify-center' : 'gap-3')}
            >
              <FiLogOut size={17} className="shrink-0" />
              {!isCollapsed && <span className="whitespace-nowrap">Log Out</span>}
            </button>

            <NavLink 
              to={ROUTES.PROFILE}
              onClick={onClose}
              className={classNames("flex items-center mt-3 pt-3 border-t border-border px-1 hover:bg-surface-hover rounded-lg transition-all cursor-pointer", isCollapsed ? 'justify-center' : 'gap-3')}
            >
              <div 
                className="w-9 h-9 rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center text-white text-xs font-semibold shrink-0 shadow-sm"
                title={isCollapsed ? user?.name : undefined}
              >
                {user?.avatarInitials}
              </div>
              {!isCollapsed && (
                <div className="min-w-0">
                  <p className="text-sm font-medium text-text-primary truncate">{user?.name}</p>
                  <p className="text-xs text-text-muted truncate">{user?.plan} Plan</p>
                </div>
              )}
            </NavLink>
          </div>
        </div>
      </aside>
    </>
  );
}
