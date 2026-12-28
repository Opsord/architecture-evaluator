import React, { useEffect, useState } from "react";
import {
  FiBarChart2,
  FiBookOpen,
  FiBox,
  FiChevronLeft,
  FiChevronRight,
  FiFolder,
  FiGithub,
  FiHome,
  FiInfo,
  FiMenu,
  FiMonitor,
  FiMoon,
  FiSun,
  FiX,
} from "react-icons/fi";
import { useNavigation } from "../context/NavigationContext";
import type { PageType } from "../context/NavigationContext";
import { useTheme } from "../context/ThemeContext";
import type { ThemePreference } from "../context/ThemeContext";
import { IS_DEMO_MODE, REPO_URL, THESIS_INFO } from "../config/demo";
import DesktopUpdateControl from "./DesktopUpdateControl";

const STORAGE_KEY = "archev.sidebar.collapsed";

const THEME_OPTIONS: {
  id: ThemePreference;
  label: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}[] = [
  { id: "light", label: "Light", icon: FiSun },
  { id: "dark", label: "Dark", icon: FiMoon },
  { id: "system", label: "Auto", icon: FiMonitor },
];

interface NavItem {
  id: PageType;
  label: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: "home", label: "Home", icon: FiHome },
  { id: "load", label: "Projects", icon: FiFolder },
  { id: "dashboard", label: "Dashboard", icon: FiBox },
  { id: "metrics", label: "Metrics", icon: FiBarChart2 },
  { id: "instructions", label: "Guide", icon: FiBookOpen },
  { id: "about", label: "About", icon: FiInfo },
];

const Sidebar: React.FC = () => {
  const { currentPage, setCurrentPage } = useNavigation();
  const { theme, setTheme, cycleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(collapsed));
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [collapsed]);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen]);

  const handleNavigate = (page: PageType) => {
    setCurrentPage(page);
    setMobileOpen(false);
  };

  const renderNavLinks = (isCollapsed: boolean) => (
    <ul className="flex flex-col gap-1.5 px-2.5">
      {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
        const isActive = currentPage === id;
        return (
          <li key={id}>
            <button
              type="button"
              aria-current={isActive ? "page" : undefined}
              aria-label={isCollapsed ? label : undefined}
              title={isCollapsed ? label : undefined}
              onClick={() => handleNavigate(id)}
              className={`group relative w-full flex items-center rounded-xl transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 ${
                isCollapsed
                  ? "justify-center px-0 py-3"
                  : "gap-3 px-3.5 py-2.5"
              } ${
                isActive
                  ? "bg-swamp-950 text-white shadow-xs dark:bg-bright-turquoise-400 dark:text-swamp-950"
                  : "text-swamp-800 hover:bg-bright-turquoise-50/80 hover:text-swamp-950 dark:text-swamp-200 dark:hover:bg-swamp-900/80 dark:hover:text-white"
              }`}
            >
              <Icon
                aria-hidden={true}
                className={`w-[18px] h-[18px] shrink-0 transition-colors duration-150 ${
                  isActive
                    ? "text-bright-turquoise-300 dark:text-swamp-950"
                    : "text-primary-dark group-hover:text-swamp-950 dark:text-bright-turquoise-400/80 dark:group-hover:text-bright-turquoise-300"
                }`}
              />
              {!isCollapsed && (
                <span className="text-sm font-semibold tracking-wide whitespace-nowrap truncate">
                  {label}
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );

  const currentThemeMeta =
    THEME_OPTIONS.find((opt) => opt.id === theme) ?? THEME_OPTIONS[0];
  const CurrentThemeIcon = currentThemeMeta.icon;

  const renderThemeControl = (isCollapsed: boolean) => {
    if (isCollapsed) {
      return (
        <button
          type="button"
          onClick={cycleTheme}
          aria-label={`Theme: ${currentThemeMeta.label} (switch)`}
          title={`Theme: ${currentThemeMeta.label}`}
          className="inline-flex items-center justify-center w-9 h-9 rounded-xl text-swamp-600 hover:text-swamp-950 hover:bg-bright-turquoise-50 dark:text-swamp-300 dark:hover:text-bright-turquoise-300 dark:hover:bg-swamp-900/80 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500"
        >
          <CurrentThemeIcon className="w-4 h-4" aria-hidden={true} />
        </button>
      );
    }

    return (
      <div
        role="radiogroup"
        aria-label="Color theme"
        className="w-full grid grid-cols-3 gap-0.5 p-0.5 rounded-xl bg-swamp-100/70 border border-swamp-200/80 dark:bg-swamp-900/80 dark:border-swamp-800"
      >
        {THEME_OPTIONS.map(({ id, label, icon: Icon }) => {
          const active = theme === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setTheme(id)}
              className={`inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 ${
                active
                  ? "bg-swamp-950 text-white shadow-xs dark:bg-bright-turquoise-400 dark:text-swamp-950"
                  : "text-swamp-700 hover:text-swamp-950 dark:text-swamp-300 dark:hover:text-white"
              }`}
            >
              <Icon className="w-3 h-3 shrink-0" aria-hidden={true} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <>
      {/* Mobile floating trigger (only visible below md) */}
      <button
        type="button"
        aria-label="Open navigation menu"
        aria-expanded={mobileOpen}
        onClick={() => setMobileOpen(true)}
        className="md:hidden fixed top-3 left-3 z-40 inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/90 dark:bg-swamp-950/90 backdrop-blur-md text-primary-dark dark:text-bright-turquoise-300 shadow-lg border border-bright-turquoise-200 dark:border-swamp-700 cursor-pointer hover:bg-bright-turquoise-50 dark:hover:bg-swamp-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500"
      >
        <FiMenu className="w-5 h-5" aria-hidden={true} />
      </button>

      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          aria-hidden="true"
          onClick={() => setMobileOpen(false)}
          className="md:hidden fixed inset-0 z-40 bg-swamp-950/40 backdrop-blur-xs transition-opacity"
        />
      )}

      {/* Mobile slide-over drawer */}
      <aside
        aria-label="Primary navigation"
        className={`md:hidden fixed inset-y-0 left-0 z-50 w-64 flex flex-col bg-white/95 dark:bg-swamp-950/95 backdrop-blur-xl text-swamp-900 dark:text-swamp-100 shadow-2xl border-r border-bright-turquoise-200/80 dark:border-swamp-800 transition-transform duration-200 ease-out ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between px-4 py-4 border-b border-swamp-100 dark:border-swamp-800/80">
          <button
            type="button"
            onClick={() => handleNavigate("home")}
            className="flex items-center gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 rounded-lg"
          >
            <img
              src={`${import.meta.env.BASE_URL}archev-icon.svg`}
              className="h-9 w-9 shrink-0 drop-shadow-sm"
              alt="ArchEv Logo"
            />
            <span className="text-xl font-extrabold tracking-tight text-swamp-950 dark:text-swamp-50">
              Arch<span className="text-bright-turquoise-600 dark:text-bright-turquoise-400">Ev</span>
            </span>
          </button>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileOpen(false)}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-swamp-600 dark:text-swamp-300 hover:text-swamp-950 dark:hover:text-white hover:bg-bright-turquoise-50 dark:hover:bg-swamp-900 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500"
          >
            <FiX className="w-5 h-5" aria-hidden={true} />
          </button>
        </div>

        <nav className="flex-1 py-4 overflow-y-auto">
          {renderNavLinks(false)}
        </nav>

        <div className="px-4 py-3 border-t border-swamp-100 dark:border-swamp-800/80 flex flex-col gap-3 bg-swamp-50/40 dark:bg-swamp-900/40">
          {renderThemeControl(false)}
          <DesktopUpdateControl />
          {IS_DEMO_MODE && (
            <span className="inline-flex self-start items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold tracking-wide bg-bright-turquoise-100/80 dark:bg-bright-turquoise-950/80 text-bright-turquoise-900 dark:text-bright-turquoise-200 border border-bright-turquoise-200 dark:border-bright-turquoise-800">
              <span className="w-2 h-2 rounded-full bg-bright-turquoise-500 dark:bg-bright-turquoise-400" />
              Live Demo
            </span>
          )}
          <div className="flex flex-col gap-1.5 text-xs text-swamp-600 dark:text-swamp-300">
            <div className="flex items-center gap-3">
              <a
                href={REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-primary-dark dark:hover:text-bright-turquoise-300 hover:underline transition-colors"
              >
                GitHub
              </a>
              <span aria-hidden="true" className="text-swamp-300 dark:text-swamp-700">·</span>
              <a
                href={`${REPO_URL}/blob/main/LICENSE`}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-primary-dark dark:hover:text-bright-turquoise-300 hover:underline transition-colors"
              >
                License
              </a>
              <span aria-hidden="true" className="text-swamp-300 dark:text-swamp-700">·</span>
              <a
                href={`${REPO_URL}/issues`}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-primary-dark dark:hover:text-bright-turquoise-300 hover:underline transition-colors"
              >
                Issues
              </a>
              <span aria-hidden="true" className="text-swamp-300 dark:text-swamp-700">·</span>
              <a
                href={THESIS_INFO.url}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-primary-dark dark:hover:text-bright-turquoise-300 hover:underline transition-colors"
              >
                Thesis
              </a>
            </div>
            <span className="text-[11px] text-swamp-500 dark:text-swamp-400">
              © {new Date().getFullYear()} ArchEv
            </span>
          </div>
        </div>
      </aside>

      {/* Desktop collapsible glass sidebar */}
      <aside
        aria-label="Primary navigation"
        className={`hidden md:flex shrink-0 flex-col bg-white/85 dark:bg-swamp-950/90 backdrop-blur-xl text-swamp-900 dark:text-swamp-100 shadow-lg border-r border-bright-turquoise-200/80 dark:border-swamp-800/90 transition-[width] duration-200 ease-out z-30 ${
          collapsed ? "w-[72px]" : "w-60"
        }`}
      >
        {/* Brand header */}
        <div
          className={`flex items-center border-b border-swamp-100 dark:border-swamp-800/80 py-4 ${
            collapsed ? "justify-center px-2" : "justify-between px-4"
          }`}
        >
          <button
            type="button"
            onClick={() => handleNavigate("home")}
            title={collapsed ? "ArchEv — Home" : undefined}
            className="flex items-center gap-2.5 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500 rounded-xl"
          >
            <img
              src={`${import.meta.env.BASE_URL}archev-icon.svg`}
              className="h-9 w-9 shrink-0 drop-shadow-sm transition-transform duration-200 group-hover:scale-105"
              alt="ArchEv Logo"
            />
            {!collapsed && (
              <span className="text-xl font-extrabold tracking-tight text-swamp-950 dark:text-swamp-50 whitespace-nowrap">
                Arch<span className="text-bright-turquoise-600 dark:text-bright-turquoise-400">Ev</span>
              </span>
            )}
          </button>

          {!collapsed && (
            <button
              type="button"
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              onClick={() => setCollapsed(true)}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-swamp-500 dark:text-swamp-400 hover:text-swamp-950 dark:hover:text-white hover:bg-bright-turquoise-50 dark:hover:bg-swamp-900 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500"
            >
              <FiChevronLeft className="w-4 h-4" aria-hidden={true} />
            </button>
          )}
        </div>

        {/* Navigation links */}
        <nav className="flex-1 py-4 overflow-y-auto overflow-x-hidden">
          {renderNavLinks(collapsed)}
        </nav>

        {/* Bottom status, meta links & expand control */}
        <div className="border-t border-swamp-100 dark:border-swamp-800/80 p-3 flex flex-col gap-2.5 items-center bg-swamp-50/40 dark:bg-swamp-900/40">
          {renderThemeControl(collapsed)}
          <DesktopUpdateControl collapsed={collapsed} />
          {IS_DEMO_MODE &&
            (collapsed ? (
              <span
                title="Live Demo"
                aria-label="Live Demo"
                className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-bright-turquoise-100/80 dark:bg-bright-turquoise-950/80 border border-bright-turquoise-200 dark:border-bright-turquoise-800"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-bright-turquoise-500 dark:bg-bright-turquoise-400" />
              </span>
            ) : (
              <span className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold tracking-wide bg-bright-turquoise-100/80 dark:bg-bright-turquoise-950/80 text-bright-turquoise-900 dark:text-bright-turquoise-200 border border-bright-turquoise-200 dark:border-bright-turquoise-800 whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-bright-turquoise-500 dark:bg-bright-turquoise-400" />
                Live Demo
              </span>
            ))}

          {collapsed ? (
            <>
              <a
                href={REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="ArchEv on GitHub"
                title="ArchEv on GitHub"
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl text-swamp-600 dark:text-swamp-300 hover:text-primary-dark dark:hover:text-bright-turquoise-300 hover:bg-bright-turquoise-50 dark:hover:bg-swamp-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500"
              >
                <FiGithub className="w-4 h-4" aria-hidden={true} />
              </a>
              <button
                type="button"
                aria-label="Expand sidebar"
                title="Expand sidebar"
                onClick={() => setCollapsed(false)}
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl text-swamp-600 dark:text-swamp-300 hover:text-swamp-950 dark:hover:text-white hover:bg-bright-turquoise-50 dark:hover:bg-swamp-900 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bright-turquoise-500"
              >
                <FiChevronRight className="w-4 h-4" aria-hidden={true} />
              </button>
            </>
          ) : (
            <div className="w-full px-1 flex flex-col gap-1 text-xs text-swamp-600 dark:text-swamp-300">
              <div className="flex items-center justify-center gap-2.5">
                <a
                  href={REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-primary-dark dark:hover:text-bright-turquoise-300 hover:underline transition-colors"
                >
                  GitHub
                </a>
                <span aria-hidden="true" className="text-swamp-300 dark:text-swamp-700">·</span>
                <a
                  href={`${REPO_URL}/blob/main/LICENSE`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-primary-dark dark:hover:text-bright-turquoise-300 hover:underline transition-colors"
                >
                  License
                </a>
                <span aria-hidden="true" className="text-swamp-300 dark:text-swamp-700">·</span>
                <a
                  href={`${REPO_URL}/issues`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-primary-dark dark:hover:text-bright-turquoise-300 hover:underline transition-colors"
                >
                  Issues
                </a>
                <span aria-hidden="true" className="text-swamp-300 dark:text-swamp-700">·</span>
                <a
                  href={THESIS_INFO.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-primary-dark dark:hover:text-bright-turquoise-300 hover:underline transition-colors"
                >
                  Thesis
                </a>
              </div>
              <span className="text-center text-[11px] text-swamp-500 dark:text-swamp-400">
                © {new Date().getFullYear()} ArchEv
              </span>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
