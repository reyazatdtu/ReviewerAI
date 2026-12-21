import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  LayoutDashboard, 
  Workflow,
  GitFork, 
  BarChart3, 
  Settings, 
  BookOpen, 
  Github, 
  ChevronLeft, 
  Menu,
  Sparkles,
  LogOut
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

/**
 * Sidebar Navigation Component.
 * Collapses to icon-only on tablet, hides as drawer on mobile.
 */
export default function Sidebar({ isCollapsed, setIsCollapsed, isMobileOpen, setIsMobileOpen }) {
  const location = useLocation();
  const { user, logout } = useAuth();

  const navItems = [
    { name: 'Dashboard', path: '/dashboard', icon: <LayoutDashboard className="h-5 w-5" /> },
    { name: 'Investigate', path: '/agent', icon: <Workflow className="h-5 w-5" /> },
    { name: 'Repositories', path: '/repos', icon: <GitFork className="h-5 w-5" /> },
    { name: 'Analytics', path: '/analytics', icon: <BarChart3 className="h-5 w-5" /> },
    { name: 'Settings', path: '/settings', icon: <Settings className="h-5 w-5" /> }
  ];

  const bottomItems = [
    { name: 'Documentation', path: '/docs', icon: <BookOpen className="h-5 w-5" />, external: true },
    { name: 'GitHub Repo', path: 'https://github.com', icon: <Github className="h-5 w-5" />, external: true }
  ];

  const sidebarVariants = {
    expanded: { width: 240, transition: { duration: 0.2, ease: 'easeOut' } },
    collapsed: { width: 72, transition: { duration: 0.2, ease: 'easeOut' } }
  };

  const textVariants = {
    expanded: { opacity: 1, x: 0, display: 'block', transition: { delay: 0.05 } },
    collapsed: { opacity: 0, x: -10, transitionEnd: { display: 'none' } }
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-slate-900 border-r border-border text-slate-100 select-none">
      {/* Brand Header */}
      <div className="h-16 flex items-center px-4 justify-between border-b border-border">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-linear-to-r from-cyan-400 to-violet-600 text-white">
            <Sparkles className="h-5 w-5" />
          </div>
          {!isCollapsed && (
            <motion.span 
              variants={textVariants}
              initial="expanded"
              animate={isCollapsed ? 'collapsed' : 'expanded'}
              className="font-bold text-sm bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 to-violet-500"
            >
              ReviewerAI
            </motion.span>
          )}
        </div>
        {!isCollapsed && (
          <button 
            onClick={() => setIsCollapsed(true)}
            className="hidden md:flex p-1 rounded-md hover:bg-slate-800 text-muted-foreground hover:text-foreground cursor-pointer focus:outline-none"
            aria-label="Collapse sidebar"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Navigation Nodes */}
      <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
        {navItems.map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <NavLink
              key={item.name}
              to={item.path}
              className={`flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-md transition-colors ${
                isActive 
                  ? 'bg-primary text-primary-foreground' 
                  : 'hover:bg-slate-800/60 text-muted-foreground hover:text-foreground'
              }`}
            >
              {item.icon}
              {!isCollapsed && (
                <motion.span
                  variants={textVariants}
                  initial="expanded"
                  animate={isCollapsed ? 'collapsed' : 'expanded'}
                >
                  {item.name}
                </motion.span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Footer Items */}
      <div className="p-3 border-t border-border space-y-1.5">
        {bottomItems.map((item) => (
          <a
            key={item.name}
            href={item.path}
            target={item.external ? '_blank' : '_self'}
            rel="noopener noreferrer"
            className="flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-md hover:bg-slate-800/60 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            {item.icon}
            {!isCollapsed && (
              <motion.span
                variants={textVariants}
                initial="expanded"
                animate={isCollapsed ? 'collapsed' : 'expanded'}
              >
                {item.name}
              </motion.span>
            )}
          </a>
        ))}
        <button
          onClick={logout}
          className="w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-md text-red-400 hover:bg-red-500/10 hover:text-red-300 transition-colors cursor-pointer"
          title="Sign Out to Login Page"
        >
          <LogOut className="h-5 w-5 shrink-0" />
          {!isCollapsed && (
            <motion.span
              variants={textVariants}
              initial="expanded"
              animate={isCollapsed ? 'collapsed' : 'expanded'}
            >
              Sign Out
            </motion.span>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop/Tablet Sidebar Wrapper */}
      <motion.aside
        variants={sidebarVariants}
        animate={isCollapsed ? 'collapsed' : 'expanded'}
        className="hidden md:flex flex-col h-screen sticky top-0 shrink-0 z-20"
      >
        <SidebarContent />
      </motion.aside>

      {/* Mobile Drawer Overlay */}
      <AnimatePresence>
        {isMobileOpen && (
          <div className="fixed inset-0 z-50 flex md:hidden">
            {/* Backdrop Overlay */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileOpen(false)}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            />
            {/* Slide Drawer Panel */}
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="relative w-64 h-full z-10"
            >
              <SidebarContent />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
