import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { AppLayout } from './components/AppLayout';
import { RequireAuth, RequireRole } from './components/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { UsersPage } from './pages/UsersPage';
import { StudyCoordinatorsPage } from './pages/StudyCoordinatorsPage';
import { StudiesPage } from './pages/StudiesPage';
import { CandidateFormPage } from './pages/CandidateFormPage';
import { ParticipantsPage } from './pages/ParticipantsPage';
import { ReportView } from './monitoring/ReportView';
import { ForbiddenPage, NotFoundPage } from './pages/StatusPages';
import { getHomeForRole } from './security/access';
import {CoordinatorDashboardPage, CoordinatorCandidatesPage, CoordinatorVisitsPage, CoordinatorReschedulesPage, CoordinatorReportsPage } from './pages/coordenatorPage';

function LandingRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <p role="status">Validando sessão…</p>;
  return <Navigate to={user ? getHomeForRole(user.role) : '/login'} replace />;
}

function AppRoutes() {
  return <Routes>
    <Route path="/" element={<LandingRedirect />} />
    <Route path="/login" element={<LoginPage />} />
    <Route path="/403" element={<ForbiddenPage />} />
    <Route element={<RequireAuth />}>
      <Route element={<AppLayout />}>
        <Route element={<RequireRole />}>
          <Route path="/usuarios" element={<UsersPage />} />
          <Route path="/administracao/coordenadores" element={<StudyCoordinatorsPage />} />
          <Route path="/estudos" element={<StudiesPage />} />
          <Route path="/pesquisador/relatorios" element={<ReportView />} />
          <Route path="/coordenador/painel" element={<CoordinatorDashboardPage />} />
          <Route path="/coordenador/candidatos" element={<CoordinatorCandidatesPage />} />
          <Route path="/coordenador/candidatos/novo" element={<CandidateFormPage />} />
          <Route path="/coordenador/participantes" element={<ParticipantsPage />} />
          <Route path="/coordenador/visitas" element={<CoordinatorVisitsPage />} />
          <Route path="/coordenador/reagendamentos" element={<CoordinatorReschedulesPage />} />
          <Route path="/coordenador/relatorios" element={<CoordinatorReportsPage />} />
        </Route>
      </Route>
    </Route>
    <Route path="*" element={<NotFoundPage />} />
  </Routes>;
}

export default function App() {
  return <AuthProvider><BrowserRouter><AppRoutes /></BrowserRouter></AuthProvider>;
}
