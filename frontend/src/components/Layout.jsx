import React, { useState } from 'react';
import Sidebar from './Sidebar.jsx';
import Header from './Header.jsx';
import { motion } from 'framer-motion';

/**
 * Shell Application Layout Wrapper.
 * Integrates responsive navigation and viewport wrappers.
 */
export default function Layout({ children }) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-background text-foreground transition-colors duration-200">
      {/* Responsive Collapsible Sidebar */}
      <Sidebar 
        isCollapsed={isCollapsed} 
        setIsCollapsed={setIsCollapsed} 
        isMobileOpen={isMobileOpen}
        setIsMobileOpen={setIsMobileOpen}
      />

      {/* Main Body viewports */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header navigation bar */}
        <Header 
          setIsMobileOpen={setIsMobileOpen} 
          setIsCollapsed={setIsCollapsed} 
        />
        
        {/* Main Content Area with animated page-transitions */}
        <motion.main 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="flex-1 p-6 overflow-y-auto"
        >
          {children}
        </motion.main>
      </div>
    </div>
  );
}
