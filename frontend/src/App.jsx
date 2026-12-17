import { useEffect, lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import AppShell from './components/AppShell';

const AgentLayout = lazy(() => import('./agent/AgentLayout'));
const RequireAgentAuth = lazy(() => import('./agent/components/RequireAgentAuth'));
const AgentAppShell = lazy(() => import('./agent/components/AgentAppShell'));
const HomePage = lazy(() => import('./agent/pages/HomePage'));
const LoginPage = lazy(() => import('./agent/pages/LoginPage'));
const SignupPage = lazy(() => import('./agent/pages/SignupPage'));
const ForgotPasswordPage = lazy(() => import('./agent/pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./agent/pages/ResetPasswordPage'));
const TemplatesPage = lazy(() => import('./agent/pages/TemplatesPage'));
const PricingPage = lazy(() => import('./agent/pages/PricingPage'));
const BillingPage = lazy(() => import('./agent/pages/BillingPage'));
const SettingsPage = lazy(() => import('./agent/pages/SettingsPage'));
const AdminPage = lazy(() => import('./agent/pages/AdminPage'));
const WorkspacePage = lazy(() => import('./agent/pages/WorkspacePage'));

function AgentSuspenseFallback() {
  return <div className="min-h-screen bg-[#0e1116]" />;
}
import Dashboard from './pages/Dashboard';
import AboutPage from './pages/AboutPage';
import ImageCompressPage from './pages/ImageCompressPage';
import ImageResizePage from './pages/ImageResizePage';
import ImageYoutubeBannerPage from './pages/ImageYoutubeBannerPage';
import ImageConvertPage from './pages/ImageConvertPage';
import ImageBase64Page from './pages/ImageBase64Page';
import ImageRemoveBackgroundPage from './pages/ImageRemoveBackgroundPage';
import ImageColorPickerPage from './pages/ImageColorPickerPage';
import TextCounterPage from './pages/TextCounterPage';
import TextCasePage from './pages/TextCasePage';
import LoremPage from './pages/LoremPage';
import JsonFormatterPage from './pages/JsonFormatterPage';
import TextBase64Page from './pages/TextBase64Page';
import UrlToolsPage from './pages/UrlToolsPage';
import PasswordGeneratorPage from './pages/PasswordGeneratorPage';
import UuidGeneratorPage from './pages/UuidGeneratorPage';
import HashGeneratorPage from './pages/HashGeneratorPage';
import ParaphraserPage from './pages/ParaphraserPage';
import VideoDownloaderPage from './pages/VideoDownloaderPage';
import UtilityToolPage from './pages/UtilityToolPage';
import CategoryPage from './pages/CategoryPage';
import CreatorToolPage from './pages/CreatorToolPage';
import DevToolPage from './pages/DevToolPage';
import NotFound from './pages/NotFound';

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="project-agent" element={<Navigate to="/suduq-project" replace />} />
        <Route
          path="suduq-project/*"
          element={
            <Suspense fallback={<AgentSuspenseFallback />}>
              <AgentLayout />
            </Suspense>
          }
        >
          <Route index element={<HomePage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="signup" element={<SignupPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          <Route path="reset-password" element={<ResetPasswordPage />} />
          <Route path="templates" element={<TemplatesPage />} />
          <Route path="pricing" element={<PricingPage />} />
          <Route element={<RequireAgentAuth />}>
            <Route path="p/:projectId" element={<WorkspacePage />} />
            <Route element={<AgentAppShell />}>
              <Route path="billing" element={<BillingPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="admin" element={<AdminPage />} />
            </Route>
          </Route>
        </Route>
        <Route element={<AppShell />}>
          <Route index element={<Dashboard />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="paraphraser" element={<Navigate to="/tools/text/paraphraser" replace />} />
          <Route path="tools">
            <Route index element={<Navigate to="/tools/images" replace />} />
            <Route path="images">
              <Route index element={<CategoryPage categoryKey="images" />} />
              <Route path="compress" element={<ImageCompressPage />} />
              <Route path="resize" element={<ImageResizePage />} />
              <Route path="convert" element={<ImageConvertPage />} />
              <Route path="base64" element={<ImageBase64Page />} />
              <Route path="remove-bg" element={<ImageRemoveBackgroundPage />} />
              <Route path="color-picker" element={<ImageColorPickerPage />} />
            </Route>
            <Route path="text">
              <Route index element={<CategoryPage categoryKey="text" />} />
              <Route path="counter" element={<TextCounterPage />} />
              <Route path="case" element={<TextCasePage />} />
              <Route path="lorem" element={<LoremPage />} />
              <Route path="json" element={<JsonFormatterPage />} />
              <Route path="base64" element={<TextBase64Page />} />
              <Route path="url" element={<UrlToolsPage />} />
              <Route path="password" element={<PasswordGeneratorPage />} />
              <Route path="uuid" element={<UuidGeneratorPage />} />
              <Route path="hash" element={<HashGeneratorPage />} />
              <Route path="paraphraser" element={<ParaphraserPage />} />
            </Route>
            <Route path="video">
              <Route index element={<CategoryPage categoryKey="video" />} />
              <Route path=":platform" element={<VideoDownloaderPage />} />
            </Route>
            <Route path="utility">
              <Route index element={<CategoryPage categoryKey="utility" />} />
              <Route path=":toolKey" element={<UtilityToolPage />} />
            </Route>
            <Route path="creators">
              <Route index element={<CategoryPage categoryKey="creators" />} />
              <Route path="youtube-banner" element={<ImageYoutubeBannerPage />} />
              <Route path=":toolKey" element={<CreatorToolPage />} />
            </Route>
            <Route path="dev">
              <Route index element={<CategoryPage categoryKey="dev" />} />
              <Route path=":toolKey" element={<DevToolPage />} />
            </Route>
          </Route>
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}
