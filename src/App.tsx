import { Navigate, Route, Routes } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute";
import AppLayout from "./layouts/AppLayout";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import VerifyEmailPage from "./pages/VerifyEmailPage";
import DashboardPage from "./features/dashboard/DashboardPage";
import InboxPage from "./features/inbox/InboxPage";
import InstagramPage from "./features/instagram/InstagramPage";
import AISettingsPage from "./features/ai/AISettingsPage";
import AutomationPage from "./features/automation/AutomationPage";
import KnowledgePage from "./features/knowledge-base/KnowledgePage";
import AnalyticsPage from "./features/analytics/AnalyticsPage";
import NotificationsPage from "./features/notifications/NotificationsPage";
import TeamPage from "./features/team/TeamPage";
import SettingsPage from "./features/organizations/SettingsPage";
import BillingPage from "./features/billing/BillingPage";
import InvoicesPage from "./features/billing/InvoicesPage";
import TrialExpiredPage from "./features/billing/TrialExpiredPage";
import AdminPage from "./features/admin/AdminPage";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/app" element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="inbox" element={<InboxPage />} />
          <Route path="instagram" element={<InstagramPage />} />
          <Route path="ai" element={<AISettingsPage />} />
          <Route path="automation" element={<AutomationPage />} />
          <Route path="knowledge" element={<KnowledgePage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="team" element={<TeamPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="billing" element={<BillingPage />} />
          <Route path="invoices" element={<InvoicesPage />} />
          <Route path="trial-expired" element={<TrialExpiredPage />} />
          <Route path="admin" element={<AdminPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
