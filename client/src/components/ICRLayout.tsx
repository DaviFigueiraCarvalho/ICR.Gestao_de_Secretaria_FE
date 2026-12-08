import { ReactNode, useState, useEffect } from 'react';
import { Link, useLocation } from 'wouter';
import { useICRAuth } from '../contexts/ICRAuthContext';
import { canAccessPathByScope, getScopeLevel } from '../lib/scope-access';
import { toast } from 'sonner';
import {
  Building2, CalendarHeart, Church, CircleUser, ClipboardList, HandCoins, House, LogOut, Menu,
  Headset, Network, PanelLeftClose, PanelLeftOpen, Settings, ShieldPlus, UserCog, UserRound, Users, UsersRound, X,
  type LucideIcon,
} from 'lucide-react';
import icrLogo from '../assets/icr-logo.svg';
import SessionTimer from './SessionTimer';
import { useICRApi } from '../hooks/useICRApi';

import { fetchAllPages } from '../lib/fetch-all-pages';
const ICR_LOGO = icrLogo;

interface NavItem {
  icon: LucideIcon;
  label: string;
  path: string;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

interface TooltipState {
  x: number;
  y: number;
  label: string | null;
}

const navGroups: NavGroup[] = [
  {
    label: 'Top',
    items: [
      { icon: House, label: 'Início', path: '/' },
    ],
  },
  {
    label: 'Administração',
    items: [
      { icon: Building2, label: 'Áreas', path: '/federations' },
      { icon: Church, label: 'Igrejas', path: '/churches' },
      { icon: HandCoins, label: 'Repasses', path: '/repasses' },
      { icon: UserCog, label: 'Usuários', path: '/users' },
      { icon: ClipboardList, label: 'Pendências ministeriais', path: '/minister-registration-pendencies' },
    ],
  },
  {
    label: 'Operacional',
    items: [
      { icon: Network, label: 'Células', path: '/cells' },
      { icon: UsersRound, label: 'Famílias', path: '/families' },
      { icon: Users, label: 'Membros', path: '/members' },
      { icon: CalendarHeart, label: 'Datas Membros', path: '/members-dates' },
    ],
  },
  {
    label: 'Ministérios',
    items: [
      { icon: UserRound, label: 'Pastores e Presbíteros', path: '/ministers' },
      { icon: ShieldPlus, label: 'Seguro de Ministros', path: '/ministers-insurance' },
      { icon: CalendarHeart, label: 'Datas de Pastores e Presbíteros', path: '/ministers-dates' },
    ],
  },
  
];

function SidebarTooltip({ state }: { state: TooltipState }) {
  if (!state.label) return null;

  return (
    <div
      role="tooltip"
      className="fixed z-[10000] bg-popover text-popover-foreground border border-border px-2.5 py-1.5 rounded-md text-xs font-medium pointer-events-none shadow-md"
      style={{
        left: state.x + 12,
        top: state.y + 12,
        whiteSpace: 'nowrap',
      }}
    >
      {state.label}
    </div>
  );
}

interface ICRLayoutProps {
  children: ReactNode;
  title?: string;
}

export default function ICRLayout({ children, title }: ICRLayoutProps) {
  const [location, setLocation] = useLocation();
  const { user, logout } = useICRAuth();
  const { fetchApi } = useICRApi();
  const scopeLevel = getScopeLevel(user?.scope, user?.username);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    const saved = localStorage.getItem('sidebarOpen');
    return saved !== null ? JSON.parse(saved) : true;
  });
  const [isMobile, setIsMobile] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [tooltipState, setTooltipState] = useState<TooltipState>({ x: 0, y: 0, label: null });
  const [pendingMinisterRegistrations, setPendingMinisterRegistrations] = useState(0);

  useEffect(() => {
    if (scopeLevel !== 'federation') {
      setPendingMinisterRegistrations(0);
      return;
    }

    const loadPendingMinisterRegistrations = async () => {
      try {
        const result = await fetchAllPages<unknown>(fetchApi, '/api/ministers/pending-registrations');
        setPendingMinisterRegistrations(Array.isArray(result) ? result.length : 0);
      } catch {
        setPendingMinisterRegistrations(0);
      }
    };

    void loadPendingMinisterRegistrations();
  }, [fetchApi, scopeLevel]);

  useEffect(() => {
    localStorage.setItem('sidebarOpen', JSON.stringify(sidebarOpen));
  }, [sidebarOpen]);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.matchMedia('(max-width: 1023px)').matches;
      setIsMobile(mobile);
      if (!mobile) {
        setMobileSidebarOpen(false);
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleLogout = () => {
    logout();
    toast.success('Sessão encerrada com sucesso');
  };

  const handleSupport = () => {
    const message = encodeURIComponent('Olá! Preciso de suporte no Sistema de Gestão da ICR.');
    window.open(`https://wa.me/5521964297572?text=${message}`, '_blank', 'noopener,noreferrer');
  };

  const handleComingSoon = (label: string) => {
    toast.info(`${label} - Em breve`);
  };

  const visibleNavGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canAccessPathByScope(scopeLevel, item.path)),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <div className="flex h-screen overflow-visible relative bg-background text-foreground">
      {/* Mobile floating menu button */}
      {isMobile && !mobileSidebarOpen && (
        <button
          onClick={() => {
            setMobileSidebarOpen(true);
            setSidebarOpen(true);
          }}
          className="fixed top-3 left-3 z-40 grid size-11 place-items-center rounded-md border border-border bg-card text-brand shadow-sm lg:hidden"
          aria-label="Abrir menu"
        >
          <Menu aria-hidden className="size-5" />
        </button>
      )}

      {/* Mobile overlay to close sidebar */}
      {isMobile && mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50"
          onClick={() => setMobileSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {(!isMobile || mobileSidebarOpen) && (
        <aside
          className={`flex-shrink-0 flex flex-col overflow-visible relative bg-sidebar text-sidebar-foreground border-r border-sidebar-border ${isMobile ? 'fixed inset-0 z-50' : ''}`}
          style={{
            width: isMobile ? '100vw' : sidebarOpen ? '260px' : '64px',
            transition: 'width 0.2s ease, transform 0.2s ease',
            transform: 'translateX(0)',
          }}
        >
        {isMobile && (
          <div className="flex justify-end p-2 border-b border-sidebar-border">
            <button
              onClick={() => setMobileSidebarOpen(false)}
              className="grid size-11 place-items-center rounded-md text-brand hover:bg-sidebar-accent"
              aria-label="Fechar menu"
            >
              <X aria-hidden className="size-5" />
            </button>
          </div>
        )}

        <div className="flex flex-col items-center py-4 px-3 border-b border-sidebar-border">
          <img src={ICR_LOGO} alt="ICR Logo" className="w-20 h-20 object-contain" />
          {sidebarOpen && (
            <div className="text-center mt-1">
              <div className="text-brand font-bold text-lg tracking-widest">ICR</div>
              <div className="text-muted-foreground text-[11px] leading-snug text-center">
                FEDERAÇÃO<br />IGREJA CRISTÃ REFORMADA AVIVALISTA DO BRASIL
              </div>
            </div>
          )}
        </div>

        <nav aria-label="Navegação principal" className="flex-1 py-3 px-2 overflow-y-auto">
          <div className="pt-1">
            {visibleNavGroups.map((group, groupIndex) => (
              <div key={group.label} className="mb-2">
                {sidebarOpen && group.label !== 'Top' && (
                  <div className="text-muted-foreground text-xs font-semibold px-2 pt-2 pb-1">
                    {group.label}
                  </div>
                )}

                {group.items.map((item) => {
                  const isActive = location === item.path || (item.path !== '/' && location.startsWith(item.path));
                  return (
                    <Link key={item.path} href={item.path} aria-current={isActive ? 'page' : undefined} aria-label={sidebarOpen ? undefined : item.label} className="block rounded-md focus-visible:outline-2 focus-visible:outline-ring">
                      <div
                        className="relative"
                        onMouseEnter={(e) => {
                          if (!sidebarOpen) setTooltipState({ x: e.clientX, y: e.clientY, label: item.label });
                        }}
                        onMouseMove={(e) => {
                          if (!sidebarOpen && tooltipState.label === item.label) {
                            setTooltipState({ x: e.clientX, y: e.clientY, label: item.label });
                          }
                        }}
                        onMouseLeave={() => setTooltipState({ ...tooltipState, label: null })}
                      >
                        <div
                          className={`flex items-center gap-3 px-2.5 min-h-10 py-2 rounded-md transition-colors mb-0.5 ${
                            isActive
                              ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold'
                              : 'text-sidebar-foreground hover:bg-sidebar-accent/60'
                          }`}
                        >
                          <item.icon aria-hidden className={`size-5 flex-shrink-0 ${isActive ? 'text-brand' : 'text-muted-foreground'}`} />
                          {sidebarOpen && (
                            <span className="flex min-w-0 items-center gap-2 text-sm">
                              <span className="truncate">{item.label}</span>
                              {item.path === '/minister-registration-pendencies' && pendingMinisterRegistrations > 0 && (
                                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-xs font-semibold text-destructive-foreground tabular-nums" aria-label={`${pendingMinisterRegistrations} pendências`}>
                                  {pendingMinisterRegistrations}
                                </span>
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>
                  );
                })}

                {!sidebarOpen && groupIndex < visibleNavGroups.length - 1 && <div className="h-px bg-sidebar-border my-2" />}
              </div>
            ))}
          </div>

          <div className="border-t border-sidebar-border pt-3 mt-2">
            <button
              type="button"
              onClick={handleSupport}
              aria-label="Suporte pelo WhatsApp"
              className="relative flex items-center gap-3 px-2.5 min-h-10 py-2 rounded-md transition-colors text-sidebar-foreground hover:bg-sidebar-accent/60 w-full mb-0.5 text-left"
              onMouseEnter={(e) => {
                if (!sidebarOpen) setTooltipState({ x: e.clientX, y: e.clientY, label: 'Suporte' });
              }}
              onMouseLeave={() => setTooltipState({ ...tooltipState, label: null })}
            >
              <Headset aria-hidden className="size-5 flex-shrink-0 text-muted-foreground" />
              {sidebarOpen && <span className="text-sm">Suporte</span>}
            </button>
            <button
              onClick={() => setLocation('/settings')}
              className="relative flex items-center gap-3 px-2.5 min-h-10 py-2 rounded-md transition-colors text-sidebar-foreground hover:bg-sidebar-accent/60 w-full mb-0.5 text-left"
              aria-label="Configurações"
              onMouseEnter={(e) => {
                if (!sidebarOpen) setTooltipState({ x: e.clientX, y: e.clientY, label: 'Configurações' });
              }}
              onMouseMove={(e) => {
                if (!sidebarOpen && tooltipState.label === 'Configurações') {
                  setTooltipState({ x: e.clientX, y: e.clientY, label: 'Configurações' });
                }
              }}
              onMouseLeave={() => setTooltipState({ ...tooltipState, label: null })}
            >
              <Settings aria-hidden className="size-5 flex-shrink-0 text-muted-foreground" />
              {sidebarOpen && <span className="text-sm">Configurações</span>}
            </button>
            <button
              onClick={() => setLocation('/profile')}
              className="relative flex items-center gap-3 px-2.5 min-h-10 py-2 rounded-md transition-colors text-sidebar-foreground hover:bg-sidebar-accent/60 w-full text-left"
              aria-label="Meu perfil"
              onMouseEnter={(e) => {
                if (!sidebarOpen) setTooltipState({ x: e.clientX, y: e.clientY, label: user?.memberName || user?.username || 'Perfil' });
              }}
              onMouseMove={(e) => {
                if (!sidebarOpen && tooltipState.label === (user?.memberName || user?.username || 'Perfil')) {
                  setTooltipState({ x: e.clientX, y: e.clientY, label: user?.memberName || user?.username || 'Perfil' });
                }
              }}
              onMouseLeave={() => setTooltipState({ ...tooltipState, label: null })}
            >
              <CircleUser aria-hidden className="size-5 flex-shrink-0 text-muted-foreground" />
              {sidebarOpen && (
                <span className="text-sm truncate">
                  {user?.memberName || user?.username || 'Perfil'}
                </span>
              )}
            </button>
          </div>

          <div className="mt-3">
            <button
              onClick={handleLogout}
              className="relative flex items-center gap-3 px-2.5 min-h-10 py-2 rounded-md transition-colors text-sidebar-foreground hover:bg-destructive/10 hover:text-destructive w-full text-left"
              aria-label="Sair do sistema"
              onMouseEnter={(e) => {
                if (!sidebarOpen) setTooltipState({ x: e.clientX, y: e.clientY, label: 'Sair' });
              }}
              onMouseMove={(e) => {
                if (!sidebarOpen && tooltipState.label === 'Sair') {
                  setTooltipState({ x: e.clientX, y: e.clientY, label: 'Sair' });
                }
              }}
              onMouseLeave={() => setTooltipState({ ...tooltipState, label: null })}
            >
              <LogOut aria-hidden className="size-5 flex-shrink-0" />
              {sidebarOpen && <span className="text-sm">Sair</span>}
            </button>
          </div>
        </nav>

          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-label={sidebarOpen ? 'Recolher menu' : 'Expandir menu'}
            aria-expanded={sidebarOpen}
            className="hidden lg:flex items-center justify-center py-3 border-t border-sidebar-border text-muted-foreground hover:text-foreground transition-colors"
          >
            {sidebarOpen ? <PanelLeftClose aria-hidden className="size-[18px]" /> : <PanelLeftOpen aria-hidden className="size-[18px]" />}
          </button>
        </aside>
      )}

      <SidebarTooltip state={tooltipState} />

      <main id="conteudo" className="min-w-0 w-full flex-1 overflow-x-hidden overflow-y-auto">
        {title && (
          <div className="px-4 lg:px-8 py-5 border-b border-border text-center lg:text-left max-lg:pl-16">
            <h1 className="text-foreground text-2xl font-semibold">{title}</h1>
          </div>
        )}
        <SessionTimer />
        <div className="p-2 sm:p-4 lg:p-6 w-full">{children}</div>
      </main>

    </div>
  );
}
