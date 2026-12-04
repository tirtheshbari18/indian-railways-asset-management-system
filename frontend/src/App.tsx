import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import { AdminPage } from "./pages/AdminPage";
import { AssetDetailPage } from "./pages/AssetDetailPage";
import { AssetMapPage } from "./pages/AssetMapPage";
import { AssetsPage } from "./pages/AssetsPage";
import { AuditNotificationsPage } from "./pages/AuditNotificationsPage";
import { DashboardPage } from "./pages/DashboardPage";
import { DefectsPage } from "./pages/DefectsPage";
import { LoginPage } from "./pages/LoginPage";
import { MaintenanceCalendarPage } from "./pages/MaintenanceCalendarPage";
import { ReportsPage } from "./pages/ReportsPage";
import { WorkOrdersPage } from "./pages/WorkOrdersPage";

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600">
        Verifying session...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route path="assets" element={<AssetsPage />} />
              <Route path="assets/:id" element={<AssetDetailPage />} />
              <Route path="map" element={<AssetMapPage />} />
              <Route path="calendar" element={<MaintenanceCalendarPage />} />
              <Route path="defects" element={<DefectsPage />} />
              <Route path="work-orders" element={<WorkOrdersPage />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route path="alerts" element={<AuditNotificationsPage />} />
              <Route path="admin" element={<AdminPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
};

export default App;
