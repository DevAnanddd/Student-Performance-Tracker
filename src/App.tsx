import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell } from './components/AppShell';
import { LoginPage } from './pages/LoginPage';
import { AdminDashboard } from './pages/AdminDashboard';
import { TeacherDashboard } from './pages/TeacherDashboard';
import {
  StudentAttendancePage,
  StudentCalendarPage,
  StudentHomePage,
  StudentPerformancePage,
} from './pages/StudentPortalPages';
import { StudentsDirectoryPage } from './pages/StudentsDirectoryPage';
import { StudentProfilePage } from './pages/StudentProfilePage';
import { FacultyDirectoryPage, FacultyProfilePage } from './pages/FacultyPages';
import { AttendanceManagementPage } from './pages/AttendanceManagementPage';
import { AcademicPerformancePage } from './pages/AcademicPerformancePage';
import { PerformanceAnalyticsPage } from './pages/PerformanceAnalyticsPage';
import { StructureManagementPage } from './pages/StructureManagementPage';
import { ReportsPage } from './pages/ReportsPage';
import { NotificationsPage, PoliciesAuditPage } from './pages/NotificationsAndSettingsPages';

const RoleDashboard: React.FC = () => {
  const { user } = useAuth();
  if (user?.role === 'admin') return <AdminDashboard />;
  if (user?.role === 'teacher') return <TeacherDashboard />;
  return <StudentHomePage />;
};

const RequireRoles: React.FC<{ roles: Array<'admin' | 'teacher' | 'student'>; children: React.ReactNode }> = ({
  roles,
  children,
}) => {
  const { user } = useAuth();
  if (!user || !roles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
};

const AppRoutes: React.FC = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0F1115] flex items-center justify-center text-sm text-[#9CA3AF]">
        Initializing AcadPulse workspace...
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="*" element={<LoginPage />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<RoleDashboard />} />

        {/* Admin + Teacher Routes */}
        <Route
          path="/students"
          element={
            <RequireRoles roles={['admin', 'teacher']}>
              <StudentsDirectoryPage />
            </RequireRoles>
          }
        />
        <Route
          path="/students/:id"
          element={
            <RequireRoles roles={['admin', 'teacher', 'student']}>
              <StudentProfilePage />
            </RequireRoles>
          }
        />
        <Route
          path="/faculty"
          element={
            <RequireRoles roles={['admin', 'teacher']}>
              <FacultyDirectoryPage />
            </RequireRoles>
          }
        />
        <Route
          path="/faculty/:id"
          element={
            <RequireRoles roles={['admin', 'teacher']}>
              <FacultyProfilePage />
            </RequireRoles>
          }
        />
        <Route
          path="/attendance"
          element={
            <RequireRoles roles={['admin', 'teacher']}>
              <AttendanceManagementPage />
            </RequireRoles>
          }
        />
        <Route
          path="/academics"
          element={
            <RequireRoles roles={['admin', 'teacher']}>
              <AcademicPerformancePage />
            </RequireRoles>
          }
        />
        <Route
          path="/analytics"
          element={
            <RequireRoles roles={['admin', 'teacher']}>
              <PerformanceAnalyticsPage />
            </RequireRoles>
          }
        />
        <Route
          path="/structure"
          element={
            <RequireRoles roles={['admin', 'teacher']}>
              <StructureManagementPage />
            </RequireRoles>
          }
        />

        {/* Student Portal Routes */}
        <Route
          path="/my-attendance"
          element={
            <RequireRoles roles={['student']}>
              <StudentAttendancePage />
            </RequireRoles>
          }
        />
        <Route
          path="/my-performance"
          element={
            <RequireRoles roles={['student']}>
              <StudentPerformancePage />
            </RequireRoles>
          }
        />
        <Route
          path="/calendar"
          element={
            <RequireRoles roles={['student']}>
              <StudentCalendarPage />
            </RequireRoles>
          }
        />

        {/* Shared Authenticated Routes */}
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />

        {/* Admin Only */}
        <Route
          path="/settings"
          element={
            <RequireRoles roles={['admin']}>
              <PoliciesAuditPage />
            </RequireRoles>
          }
        />

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  );
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
