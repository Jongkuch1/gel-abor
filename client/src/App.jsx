import { Navigate, Route, Routes } from 'react-router-dom';
import Shell, { RequireRole } from './components/Shell';
import { DemoBanner } from './components/Demo';
import HelpPage from './components/HelpPage';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import Receipt from './pages/Receipt';
import NotFound from './pages/NotFound';
import PublicPage from './pages/PublicPage';
import Verify from './pages/Verify';
import { ReporterHome, NewReport, MyReports, MyReport, SmsUpdates } from './pages/reporter/ReporterPages';
import { CountyHome, CountyMap, Trends, Sitrep, Reporters } from './pages/county/CountyPages';
import ReportQueue, { StaffReport } from './pages/ReportQueue';
import { StateHome, Counties, Health, Users, AuditLog } from './pages/state/StatePages';

export default function App() {
  return (
    <>
      <DemoBanner />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/help" element={<PublicPage page="help" />} />
        <Route path="/privacy" element={<PublicPage page="privacy" />} />
        <Route path="/terms" element={<PublicPage page="terms" />} />
        <Route path="/verify" element={<Verify />} />
        <Route path="/verify/:code" element={<Verify />} />

        <Route element={<RequireRole />}>
          <Route path="/receipt/:id" element={<Receipt />} />
        </Route>

        <Route path="/reporter" element={<RequireRole role="reporter" />}>
          <Route element={<Shell />}>
            <Route index element={<ReporterHome />} />
            <Route path="new" element={<NewReport />} />
            <Route path="reports" element={<MyReports />} />
            <Route path="reports/:id" element={<MyReport />} />
            <Route path="sms" element={<SmsUpdates />} />
            <Route path="help" element={<HelpPage role="reporter" />} />
          </Route>
        </Route>

        <Route path="/county" element={<RequireRole role="county_authority" />}>
          <Route element={<Shell />}>
            <Route index element={<CountyHome />} />
            <Route path="queue" element={<ReportQueue base="/county/queue" />} />
            <Route path="queue/:id" element={<StaffReport base="/county/queue" />} />
            <Route path="map" element={<CountyMap />} />
            <Route path="trends" element={<Trends />} />
            <Route path="sitrep" element={<Sitrep />} />
            <Route path="reporters" element={<Reporters />} />
            <Route path="help" element={<HelpPage role="county_authority" />} />
          </Route>
        </Route>

        <Route path="/state" element={<RequireRole role="state_admin" />}>
          <Route element={<Shell />}>
            <Route index element={<StateHome />} />
            <Route path="counties" element={<Counties />} />
            <Route path="reports" element={<ReportQueue base="/state/reports" state />} />
            <Route path="reports/:id" element={<StaffReport base="/state/reports" state />} />
            <Route path="health" element={<Health />} />
            <Route path="users" element={<Users />} />
            <Route path="audit" element={<AuditLog />} />
            <Route path="help" element={<HelpPage role="state_admin" />} />
          </Route>
        </Route>

        <Route path="/home" element={<Navigate to="/" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}
