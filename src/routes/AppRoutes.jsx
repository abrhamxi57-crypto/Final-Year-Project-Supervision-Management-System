import React, { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { getRoleHomePath, useAuth } from '../context/AuthContext';
import { PublicLayout } from '../layouts/PublicLayout';
import { PortalLayout } from '../layouts/PortalLayout';
import { LandingPage } from '../pages/public/LandingPage';

// Lazy-loaded pages for optimal initial bundle performance
const AboutPage = lazy(() =>
  import('../pages/public/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const LoginPage = lazy(() =>
  import('../pages/public/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('../pages/public/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const VerifyEmailPage = lazy(() =>
  import('../pages/public/VerifyEmailPage').then((m) => ({ default: m.VerifyEmailPage }))
);
const ForgotPasswordPage = lazy(() =>
  import('../pages/public/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  import('../pages/public/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage }))
);

// Shared Workspaces
const NotificationsPage = lazy(() =>
  import('../pages/shared/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);
const ProfilePage = lazy(() =>
  import('../pages/shared/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const DocumentsWorkspace = lazy(() =>
  import('../pages/shared/DocumentsWorkspace').then((m) => ({ default: m.DocumentsWorkspace }))
);
const FeedbackWorkspace = lazy(() =>
  import('../pages/shared/FeedbackWorkspace').then((m) => ({ default: m.FeedbackWorkspace }))
);
const MeetingsWorkspace = lazy(() =>
  import('../pages/shared/MeetingsWorkspace').then((m) => ({ default: m.MeetingsWorkspace }))
);
const PlagiarismWorkspace = lazy(() =>
  import('../pages/shared/PlagiarismWorkspace').then((m) => ({ default: m.PlagiarismWorkspace }))
);
const ProgressWorkspace = lazy(() =>
  import('../pages/shared/ProgressWorkspace').then((m) => ({ default: m.ProgressWorkspace }))
);
const EvaluationsWorkspace = lazy(() =>
  import('../pages/shared/EvaluationsWorkspace').then((m) => ({ default: m.EvaluationsWorkspace }))
);
const MilestonesHealthWorkspace = lazy(() =>
  import('../pages/shared/MilestonesHealthWorkspace').then((m) => ({
    default: m.MilestonesHealthWorkspace,
  }))
);

// Student Pages
const StudentDashboard = lazy(() =>
  import('../pages/student/StudentDashboard').then((m) => ({ default: m.StudentDashboard }))
);
const StudentAdvisorPage = lazy(() =>
  import('../pages/student/StudentTeamProjectPages').then((m) => ({ default: m.StudentAdvisorPage }))
);
const StudentDefensePage = lazy(() =>
  import('../pages/student/StudentTeamProjectPages').then((m) => ({ default: m.StudentDefensePage }))
);
const StudentProjectPage = lazy(() =>
  import('../pages/student/StudentTeamProjectPages').then((m) => ({ default: m.StudentProjectPage }))
);
const StudentProposalPage = lazy(() =>
  import('../pages/student/StudentTeamProjectPages').then((m) => ({ default: m.StudentProposalPage }))
);
const StudentTeamPage = lazy(() =>
  import('../pages/student/StudentTeamProjectPages').then((m) => ({ default: m.StudentTeamPage }))
);

// Advisor Pages
const AdvisorDashboard = lazy(() =>
  import('../pages/advisor/AdvisorDashboard').then((m) => ({ default: m.AdvisorDashboard }))
);
const AdvisorQualificationPage = lazy(() =>
  import('../pages/advisor/AdvisorWorkflowPages').then((m) => ({ default: m.AdvisorQualificationPage }))
);
const AdvisorTeamsPage = lazy(() =>
  import('../pages/advisor/AdvisorWorkflowPages').then((m) => ({ default: m.AdvisorTeamsPage }))
);
const ProposalReviewWorkspace = lazy(() =>
  import('../pages/advisor/AdvisorWorkflowPages').then((m) => ({ default: m.ProposalReviewWorkspace }))
);

// Admin / Department Head Pages
const AdminDashboard = lazy(() =>
  import('../pages/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const AdminProjectsPage = lazy(() =>
  import('../pages/admin/AdminPeopleTeamsPages').then((m) => ({ default: m.AdminProjectsPage }))
);
const AdminStudentsPage = lazy(() =>
  import('../pages/admin/AdminPeopleTeamsPages').then((m) => ({ default: m.AdminStudentsPage }))
);
const AdminTeamsPage = lazy(() =>
  import('../pages/admin/AdminPeopleTeamsPages').then((m) => ({ default: m.AdminTeamsPage }))
);
const AdminAdvisorAssignmentsPage = lazy(() =>
  import('../pages/admin/AdminAdvisorsExaminersPages').then((m) => ({
    default: m.AdminAdvisorAssignmentsPage,
  }))
);
const AdminAdvisorsWorkloadPage = lazy(() =>
  import('../pages/admin/AdminAdvisorsExaminersPages').then((m) => ({
    default: m.AdminAdvisorsWorkloadPage,
  }))
);
const AdminExaminersPage = lazy(() =>
  import('../pages/admin/AdminAdvisorsExaminersPages').then((m) => ({ default: m.AdminExaminersPage }))
);
const AdminDefensesPage = lazy(() =>
  import('../pages/admin/AdminDefenseRoomsPages').then((m) => ({ default: m.AdminDefensesPage }))
);
const AdminRoomsPage = lazy(() =>
  import('../pages/admin/AdminDefenseRoomsPages').then((m) => ({ default: m.AdminRoomsPage }))
);
const AdminAuditLogsPage = lazy(() =>
  import('../pages/admin/AdminReportsSettingsPages').then((m) => ({ default: m.AdminAuditLogsPage }))
);
const AdminReportsPage = lazy(() =>
  import('../pages/admin/AdminReportsSettingsPages').then((m) => ({ default: m.AdminReportsPage }))
);
const AdminSettingsPage = lazy(() =>
  import('../pages/admin/AdminReportsSettingsPages').then((m) => ({ default: m.AdminSettingsPage }))
);
const AdminAnalyticsPage = lazy(() =>
  import('../pages/admin/AdminAnalyticsPage').then((m) => ({ default: m.AdminAnalyticsPage }))
);

// Examiner Pages
const ExaminerDashboard = lazy(() =>
  import('../pages/examiner/ExaminerDashboard').then((m) => ({ default: m.ExaminerDashboard }))
);
const ExaminerDefensesPage = lazy(() =>
  import('../pages/examiner/ExaminerWorkflowPages').then((m) => ({ default: m.ExaminerDefensesPage }))
);
const ExaminerProjectsPage = lazy(() =>
  import('../pages/examiner/ExaminerWorkflowPages').then((m) => ({ default: m.ExaminerProjectsPage }))
);

function RouteFallback() {
  return (
    <div className="min-h-[40vh] flex items-center justify-center p-6">
      <div className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-500 dark:text-slate-400">
        <span className="w-2 h-2 rounded-full bg-[#229ae6] animate-ping" aria-hidden="true" />
        <span>Loading workspace...</span>
      </div>
    </div>
  );
}

function RoleGuard({
  allowedRole,
  children,
}) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f6f9fc] dark:bg-[#070d19] text-sm text-slate-600 dark:text-slate-300">
        Verifying university session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role !== allowedRole) {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }

  return <>{children}</>;
}

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        {/* Public Routes */}
        <Route element={<PublicLayout />}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/about" element={<AboutPage />} />
        </Route>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        {/* Student Protected Routes (/student/**) */}
        <Route
          path="/student"
          element={
            <RoleGuard allowedRole="STUDENT">
              <PortalLayout />
            </RoleGuard>
          }
        >
          <Route index element={<Navigate to="/student/dashboard" replace />} />
          <Route path="dashboard" element={<StudentDashboard />} />
          <Route path="team" element={<StudentTeamPage />} />
          <Route path="project" element={<StudentProjectPage />} />
          <Route path="proposal" element={<StudentProposalPage />} />
          <Route path="milestones" element={<MilestonesHealthWorkspace />} />
          <Route path="advisor" element={<StudentAdvisorPage />} />
          <Route path="progress" element={<ProgressWorkspace />} />
          <Route path="documents" element={<DocumentsWorkspace />} />
          <Route path="feedback" element={<FeedbackWorkspace />} />
          <Route path="meetings" element={<MeetingsWorkspace />} />
          <Route path="plagiarism" element={<PlagiarismWorkspace />} />
          <Route path="defense" element={<StudentDefensePage />} />
          <Route path="evaluation" element={<EvaluationsWorkspace title="Evaluation & Final Result" />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>

        {/* Advisor Protected Routes (/advisor/**) */}
        <Route
          path="/advisor"
          element={
            <RoleGuard allowedRole="ADVISOR">
              <PortalLayout />
            </RoleGuard>
          }
        >
          <Route index element={<Navigate to="/advisor/dashboard" replace />} />
          <Route path="dashboard" element={<AdvisorDashboard />} />
          <Route path="teams" element={<AdvisorTeamsPage />} />
          <Route path="proposals" element={<ProposalReviewWorkspace title="Proposal Review" />} />
          <Route path="documents" element={<DocumentsWorkspace />} />
          <Route path="feedback" element={<FeedbackWorkspace />} />
          <Route path="meetings" element={<MeetingsWorkspace />} />
          <Route path="milestones" element={<MilestonesHealthWorkspace />} />
          <Route path="progress" element={<ProgressWorkspace />} />
          <Route path="plagiarism" element={<PlagiarismWorkspace />} />
          <Route path="qualification" element={<AdvisorQualificationPage />} />
          <Route path="evaluation" element={<EvaluationsWorkspace title="Advisor Evaluations" />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>

        {/* Department Head / Coordinator Protected Routes (/admin/**) */}
        <Route
          path="/admin"
          element={
            <RoleGuard allowedRole="DEPARTMENT_HEAD">
              <PortalLayout />
            </RoleGuard>
          }
        >
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="students" element={<AdminStudentsPage />} />
          <Route path="teams" element={<AdminTeamsPage />} />
          <Route path="projects" element={<AdminProjectsPage />} />
          <Route
            path="proposals"
            element={<ProposalReviewWorkspace title="Department Proposal Governance" />}
          />
          <Route path="advisors" element={<AdminAdvisorsWorkloadPage />} />
          <Route path="advisor-assignments" element={<AdminAdvisorAssignmentsPage />} />
          <Route path="milestones" element={<MilestonesHealthWorkspace />} />
          <Route path="progress" element={<ProgressWorkspace />} />
          <Route path="plagiarism" element={<PlagiarismWorkspace />} />
          <Route path="examiners" element={<AdminExaminersPage />} />
          <Route path="defenses" element={<AdminDefensesPage />} />
          <Route path="rooms" element={<AdminRoomsPage />} />
          <Route path="evaluations" element={<EvaluationsWorkspace title="Department Evaluations" />} />
          <Route path="analytics" element={<AdminAnalyticsPage />} />
          <Route path="reports" element={<AdminReportsPage />} />
          <Route path="audit-logs" element={<AdminAuditLogsPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="settings" element={<AdminSettingsPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>

        {/* Examiner Protected Routes (/examiner/**) */}
        <Route
          path="/examiner"
          element={
            <RoleGuard allowedRole="EXAMINER">
              <PortalLayout />
            </RoleGuard>
          }
        >
          <Route index element={<Navigate to="/examiner/dashboard" replace />} />
          <Route path="dashboard" element={<ExaminerDashboard />} />
          <Route path="projects" element={<ExaminerProjectsPage />} />
          <Route path="documents" element={<DocumentsWorkspace />} />
          <Route path="defenses" element={<ExaminerDefensesPage />} />
          <Route
            path="evaluate"
            element={<EvaluationsWorkspace defaultOpenForm={true} title="Submit Defense Evaluation" />}
          />
          <Route path="history" element={<EvaluationsWorkspace title="Evaluation History" />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
