import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Routes, Route, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { I18nProvider } from './context/I18nContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { AccountLayout } from './pages/account/AccountLayout';
import { AccountOverviewPage } from './pages/account/AccountOverviewPage';
import { AccountOrdersPage } from './pages/account/AccountOrdersPage';
import { AccountOrderDetailPage } from './pages/account/AccountOrderDetailPage';
import { AccountQuotesPage } from './pages/account/AccountQuotesPage';
import { AccountProfilePage } from './pages/account/AccountProfilePage';
import { AccountSecurityPage } from './pages/account/AccountSecurityPage';
import { ADMIN_ROUTE_PATH } from './services/adminAuthService';

const SellPage = lazy(() => import('./pages/SellPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));

const ScrollManager: React.FC = () => {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const target = document.querySelector(hash);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname, hash]);

  return null;
};

const AppShell: React.FC = () => {
  const { pathname } = useLocation();
  const isAdminRoute =
    pathname === ADMIN_ROUTE_PATH || pathname.startsWith(`${ADMIN_ROUTE_PATH}/`);
  const isAppScreen =
    pathname.startsWith('/sell') || pathname.startsWith('/account') || isAdminRoute;

  return (
    <div className="flex min-h-[100svh] flex-col">
      {!isAdminRoute && <Navbar />}
      <div className="flex-1">
        <Suspense
          fallback={
            <div className="flex min-h-[60svh] items-center justify-center bg-[#F4F8FB]">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#DCE7EE] border-t-[#2095D3]" />
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/sell" element={<SellPage />} />
            <Route path="/account" element={<AccountLayout />}>
              <Route index element={<AccountOverviewPage />} />
              <Route path="orders" element={<AccountOrdersPage />} />
              <Route path="orders/:ref" element={<AccountOrderDetailPage />} />
              <Route path="quotes" element={<AccountQuotesPage />} />
              <Route path="profile" element={<AccountProfilePage />} />
              <Route path="security" element={<AccountSecurityPage />} />
            </Route>
            <Route path="/dashboard" element={<Navigate to="/account" replace />} />
            <Route path={ADMIN_ROUTE_PATH} element={<AdminPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </div>
      {!isAppScreen && <Footer />}
    </div>
  );
};

export function App() {
  return (
    <BrowserRouter>
      <I18nProvider>
        <AuthProvider>
          <ScrollManager />
          <AppShell />
        </AuthProvider>
      </I18nProvider>
    </BrowserRouter>
  );
}

export default App;
