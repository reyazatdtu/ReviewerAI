import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { ToastProvider } from './components/ui/toast.jsx';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';
import Layout from './components/Layout.jsx';
import { LoadingSpinner } from './components/ui/loading-spinner.jsx';

// Initialize TanStack query client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1
    }
  }
});

// Lazy-loaded routes for performance code-splitting
const LandingPage = lazy(() => import('./features/landing/LandingPage.jsx'));
const AuthCallback = lazy(() => import('./pages/AuthCallback.jsx'));
const DashboardPage = lazy(() => import('./features/dashboard/DashboardPage.jsx'));
const ReposPage = lazy(() => import('./features/repository/ReposPage.jsx'));
const PRListPage = lazy(() => import('./features/repository/PRListPage.jsx'));
const PRDetailsPage = lazy(() => import('./features/review/PRDetailsPage.jsx'));
const AnalyticsPage = lazy(() => import('./features/analytics/AnalyticsPage.jsx'));
const SettingsPage = lazy(() => import('./features/settings/SettingsPage.jsx'));
const AgentWorkspace = lazy(() => import('./features/agent/AgentWorkspace'));

/**
 * Suspense Page fallback loader.
 */
function RouteLoader() {
  return (
    <div className="flex-1 min-h-[50vh] flex flex-col items-center justify-center gap-3">
      <LoadingSpinner size="lg" />
      <span className="text-sm text-muted-foreground font-medium animate-pulse select-none">
        Loading view...
      </span>
    </div>
  );
}

/**
 * Route protector for private dashboard views.
 */
function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return user ? <Layout>{children}</Layout> : <Navigate to="/" />;
}

/**
 * Route protector for public authorization screens.
 */
function PublicRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return !user ? children : <Navigate to="/dashboard" />;
}

/**
 * Core Application.
 */
export default function App() {
  if (import.meta.env.VITE_AGENT_STANDALONE === 'true') {
    return (
      <ErrorBoundary>
        <Suspense fallback={<RouteLoader />}>
          <AgentWorkspace />
        </Suspense>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <ToastProvider>
            <BrowserRouter>
              <Suspense fallback={<RouteLoader />}>
                <Routes>
                  <Route path="/agent" element={<AgentWorkspace />} />
                  <Route element={<AuthProvider><Outlet /></AuthProvider>}>
                    {/* Public Auth Routes */}
                    <Route path="/" element={
                      <PublicRoute>
                        <LandingPage />
                      </PublicRoute>
                    } />
                    <Route path="/auth/callback" element={<AuthCallback />} />

                    {/* Protected Dashboard Shell Routes */}
                    <Route path="/dashboard" element={
                      <ProtectedRoute>
                        <DashboardPage />
                      </ProtectedRoute>
                    } />
                    <Route path="/repos" element={
                      <ProtectedRoute>
                        <ReposPage />
                      </ProtectedRoute>
                    } />
                    <Route path="/repos/:owner/:repo/pulls" element={
                      <ProtectedRoute>
                        <PRListPage />
                      </ProtectedRoute>
                    } />
                    <Route path="/repos/:owner/:repo/pulls/:number" element={
                      <ProtectedRoute>
                        <PRDetailsPage />
                      </ProtectedRoute>
                    } />
                    <Route path="/analytics" element={
                      <ProtectedRoute>
                        <AnalyticsPage />
                      </ProtectedRoute>
                    } />
                    <Route path="/settings" element={
                      <ProtectedRoute>
                        <SettingsPage />
                      </ProtectedRoute>
                    } />

                    {/* Catch-all fallback */}
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Route>
                </Routes>
              </Suspense>
            </BrowserRouter>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
