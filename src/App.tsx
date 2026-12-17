import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './context/useAuth';
import { AppShell } from './components/layout/AppShell';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminEmployeesPage } from './pages/AdminEmployeesPage';
import { AdminShiftsPage } from './pages/AdminShiftsPage';
import { AdminAttendancePage } from './pages/AdminAttendancePage';
import { AdminReportsPage } from './pages/AdminReportsPage';
import { EmployeeDashboardPage } from './pages/EmployeeDashboardPage';
import { EmployeeShiftsPage } from './pages/EmployeeShiftsPage';
import { EmployeeHistoryPage } from './pages/EmployeeHistoryPage';
import { EmployeeProfilePage } from './pages/EmployeeProfilePage';
import { ShiftLeaderTeamPage } from './pages/ShiftLeaderTeamPage';

function RootRedirect() {
  const { currentUser, loading } = useAuth();
  if (loading) return null;
  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={currentUser.account_role === 'ADMIN' ? '/admin' : '/employee'} replace />;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<RootRedirect />} />

          {/* ADMIN Routes */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AppShell>
                  <AdminDashboardPage />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/employees"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AppShell>
                  <AdminEmployeesPage />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/shifts"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AppShell>
                  <AdminShiftsPage />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/attendance"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AppShell>
                  <AdminAttendancePage />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/reports"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <AppShell>
                  <AdminReportsPage />
                </AppShell>
              </ProtectedRoute>
            }
          />

          {/* SHIFT LEADER Route */}
          <Route
            path="/team"
            element={
              <ProtectedRoute allowedRoles={['SHIFT_LEADER']}>
                <AppShell>
                  <ShiftLeaderTeamPage />
                </AppShell>
              </ProtectedRoute>
            }
          />

          {/* EMPLOYEE & SHIFT LEADER Routes */}
          <Route
            path="/employee"
            element={
              <ProtectedRoute allowedRoles={['EMPLOYEE', 'SHIFT_LEADER']}>
                <AppShell>
                  <EmployeeDashboardPage />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/employee/shifts"
            element={
              <ProtectedRoute allowedRoles={['EMPLOYEE', 'SHIFT_LEADER']}>
                <AppShell>
                  <EmployeeShiftsPage />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/employee/history"
            element={
              <ProtectedRoute allowedRoles={['EMPLOYEE', 'SHIFT_LEADER']}>
                <AppShell>
                  <EmployeeHistoryPage />
                </AppShell>
              </ProtectedRoute>
            }
          />
          <Route
            path="/employee/profile"
            element={
              <ProtectedRoute allowedRoles={['EMPLOYEE', 'SHIFT_LEADER']}>
                <AppShell>
                  <EmployeeProfilePage />
                </AppShell>
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
