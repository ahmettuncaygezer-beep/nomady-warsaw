import React, { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AdminProvider, useAdmin } from './AdminContext';
import { AdminLogin } from './AdminLogin';
import { AdminLayout } from './AdminLayout';
import { AdminOverviewPage } from './pages/AdminOverviewPage';
import { AdminListingsPage } from './pages/AdminListingsPage';
import { AdminOrdersPage } from './pages/AdminOrdersPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { AdminEventsPage } from './pages/AdminEventsPage';
import { AdminJournalPage } from './pages/AdminJournalPage';
import { AdminPollsPage } from './pages/AdminPollsPage';
import { AdminModerationPage } from './pages/AdminModerationPage';
import { AdminCmsPage } from './pages/AdminCmsPage';
import { AdminSystemPage } from './pages/AdminSystemPage';

const AdminShellGate: React.FC = () => {
  const { admin, authLoading } = useAdmin();
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = 'Nomady Operations — Admin Console';
  }, [pathname]);

  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, []);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#0F1115] text-white flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#34B37E] border-t-transparent animate-spin" />
          <span className="text-xs font-semibold tracking-[0.16em] uppercase text-white/50">
            Verifying Operations Session
          </span>
        </div>
      </div>
    );
  }

  if (!admin) {
    return <AdminLogin />;
  }

  return (
    <AdminLayout>
      <Routes>
        <Route index element={<AdminOverviewPage />} />
        <Route path="listings" element={<AdminListingsPage />} />
        <Route path="orders" element={<AdminOrdersPage />} />
        <Route path="users" element={<AdminUsersPage />} />
        <Route path="events" element={<AdminEventsPage />} />
        <Route path="journal" element={<AdminJournalPage />} />
        <Route path="polls" element={<AdminPollsPage />} />
        <Route path="moderation" element={<AdminModerationPage />} />
        <Route path="cms" element={<AdminCmsPage />} />
        <Route path="system" element={<AdminSystemPage />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </AdminLayout>
  );
};

export const AdminApp: React.FC = () => (
  <AdminProvider>
    <AdminShellGate />
  </AdminProvider>
);

export default AdminApp;
