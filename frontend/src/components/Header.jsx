import React, { useState, useEffect } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { 
  Sun, 
  Moon, 
  Laptop, 
  Bell, 
  Search, 
  Menu, 
  CheckCircle2, 
  AlertCircle,
  LogOut,
  User,
  GitBranch
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { Dropdown } from './ui/dropdown.jsx';
import api from '../services/api';

/**
 * Header Top Sticky Bar.
 * Holds breadcrumbs navigation, status checks, theme settings, and user actions.
 */
export default function Header({ setIsMobileOpen, setIsCollapsed }) {
  const location = useLocation();
  const { theme, setTheme } = useTheme();
  const { user, logout } = useAuth();
  const [isHealthy, setIsHealthy] = useState(null);

  // Poll backend health status
  useEffect(() => {
    const checkHealth = async () => {
      try {
        const res = await api.get('/api/health');
        if (res.data?.status === 'healthy') {
          setIsHealthy(true);
        } else {
          setIsHealthy(false);
        }
      } catch (err) {
        setIsHealthy(false);
      }
    };

    checkHealth();
    const interval = setInterval(checkHealth, 15000); // Poll every 15s
    return () => clearInterval(interval);
  }, []);

  // Format breadcrumbs pathing
  const pathnames = location.pathname.split('/').filter((x) => x);
  const breadcrumbs = pathnames.map((name, index) => {
    const routeTo = `/${pathnames.slice(0, index + 1).join('/')}`;
    const isLast = index === pathnames.length - 1;
    const displayName = name.charAt(0).toUpperCase() + name.slice(1);
    
    return isLast ? (
      <span key={routeTo} className="text-foreground font-semibold text-sm select-none">
        {displayName}
      </span>
    ) : (
      <span key={routeTo} className="flex items-center gap-1.5 text-muted-foreground">
        <Link to={routeTo} className="hover:text-foreground text-sm font-medium transition-colors">
          {displayName}
        </Link>
        <span className="text-xs">/</span>
      </span>
    );
  });

  const profileItems = [
    { label: 'View Profile', icon: <User className="h-4 w-4" />, onClick: () => {} },
    { label: 'Sign Out', icon: <LogOut className="h-4 w-4" />, onClick: logout }
  ];

  return (
    <header className="h-16 flex items-center justify-between px-4 sticky top-0 bg-background/80 backdrop-blur-md border-b border-border z-30 select-none">
      {/* Sidebar Hamburg Trigger & Breadcrumbs */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => setIsMobileOpen(true)}
          className="flex md:hidden p-2 rounded-md hover:bg-slate-800 text-muted-foreground hover:text-foreground focus:outline-none cursor-pointer"
          aria-label="Open sidebar menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <button
          onClick={() => setIsCollapsed(prev => !prev)}
          className="hidden md:flex p-2 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground focus:outline-none cursor-pointer"
          aria-label="Toggle sidebar width"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="hidden sm:flex items-center gap-1.5 ml-2">
          <Link to="/dashboard" className="text-muted-foreground hover:text-foreground transition-colors text-sm font-medium">
            Home
          </Link>
          {breadcrumbs.length > 0 && <span className="text-muted-foreground text-xs">/</span>}
          {breadcrumbs}
        </div>
      </div>

      {/* Utilities */}
      <div className="flex items-center gap-3">
        {/* Backend Health Check tag */}
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-muted border border-border">
          {isHealthy === true ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5 text-green-500" />
              <span className="text-muted-foreground">Backend Connected</span>
            </>
          ) : (
            <>
              <AlertCircle className="h-3.5 w-3.5 text-destructive animate-pulse" />
              <span className="text-destructive font-semibold">Server Offline</span>
            </>
          )}
        </div>

        {/* Theme Selectors */}
        <div className="flex items-center rounded-lg border border-border p-0.5 bg-muted">
          <button
            onClick={() => setTheme('light')}
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              theme === 'light' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'
            }`}
            aria-label="Light mode"
          >
            <Sun className="h-4 w-4" />
          </button>
          <button
            onClick={() => setTheme('dark')}
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              theme === 'dark' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'
            }`}
            aria-label="Dark mode"
          >
            <Moon className="h-4 w-4" />
          </button>
          <button
            onClick={() => setTheme('system')}
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              theme === 'system' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'
            }`}
            aria-label="System mode"
          >
            <Laptop className="h-4 w-4" />
          </button>
        </div>

        {/* User profile dropdown triggers & explicit Sign Out button */}
        {user ? (
          <div className="flex items-center gap-2">
            <Dropdown
              trigger={
                <button className="flex items-center gap-2 rounded-full focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 cursor-pointer">
                  <img
                    src={user.avatarUrl || 'https://github.com/identicons/octocat.png'}
                    alt={user.name}
                    className="h-8 w-8 rounded-full border border-border object-cover"
                  />
                  <span className="hidden lg:inline text-xs font-semibold text-foreground">{user.name || user.login}</span>
                </button>
              }
              items={profileItems}
            />
            <button
              onClick={logout}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-destructive/10 hover:border-destructive/30 hover:text-destructive text-muted-foreground text-xs font-semibold transition-all duration-150 cursor-pointer"
              title="Sign Out and return to Login page"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        ) : (
          <button
            onClick={logout}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-foreground text-xs font-semibold cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Login Page</span>
          </button>
        )}
      </div>
    </header>
  );
}
