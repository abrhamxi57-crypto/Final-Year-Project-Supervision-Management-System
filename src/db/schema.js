import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// 1. Departments
export const departments = pgTable('departments', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  faculty: text('faculty').notNull(),
  formationDeadline: text('formation_deadline'), // YYYY-MM-DD (SRS FR-92)
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2. Users (linked to Firebase Auth UID + optional bcrypt passwordHash for university email/password login)
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  institutionalId: text('institutional_id').unique(), // Universal DBU170xxxx ID for all 4 roles
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  fullName: text('full_name').notNull(),
  role: text('role').notNull().default('STUDENT'), // STUDENT | ADVISOR | DEPARTMENT_HEAD | EXAMINER
  departmentId: integer('department_id').references(() => departments.id),
  phone: text('phone'),
  officeLocation: text('office_location'),
  avatarUrl: text('avatar_url'),
  avatarStorageKey: text('avatar_storage_key'),
  emailVerified: boolean('email_verified').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  accountStatus: text('account_status').notNull().default('ACTIVE'), // ACTIVE | INACTIVE (SRS FR-84)
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2b. One-Time Department Head Invitations (stores ONLY bcrypt hash — never plaintext code)
export const departmentHeadInvitations = pgTable(
  'department_head_invitations',
  {
    id: serial('id').primaryKey(),
    codeHash: text('code_hash').notNull().unique(),
    label: text('label').notNull().default('Department Head Authorization'),
    intendedEmail: text('intended_email'),
    expiresAt: timestamp('expires_at').notNull(),
    usedAt: timestamp('used_at'),
    usedByUserId: integer('used_by_user_id').references(() => users.id),
    revokedAt: timestamp('revoked_at'),
    createdByUserId: integer('created_by_user_id').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_head_invitations_status').on(table.expiresAt, table.usedAt),
  ]
);

// 2c. Email Verification Tokens (stores ONLY SHA-256 hash — single-use with expiry)
export const emailVerificationTokens = pgTable(
  'email_verification_tokens',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at').notNull(),
    usedAt: timestamp('used_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_email_verification_user').on(table.userId)]
);

// 2d. Password Reset Tokens (stores ONLY SHA-256 hash — single-use with expiry)
export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at').notNull(),
    usedAt: timestamp('used_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_password_reset_user').on(table.userId)]
);

// 3. Students
export const students = pgTable('students', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  studentNumber: text('student_number').notNull().unique(),
  academicYear: text('academic_year').notNull(),
  program: text('program').notNull(),
  gpa: real('gpa').notNull().default(3.2),
  academicStatus: text('academic_status').notNull().default('ELIGIBLE'), // ELIGIBLE | INELIGIBLE (SRS FR-81, FR-85)
  isFinalYearEligible: boolean('is_final_year_eligible').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 4. Advisors
export const advisors = pgTable('advisors', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  staffNumber: text('staff_number').notNull().unique(),
  academicRank: text('academic_rank').notNull(),
  specialization: text('specialization').notNull(),
  teachingCreditHours: real('teaching_credit_hours').notNull().default(9),
  maxTeamCapacity: integer('max_team_capacity').notNull().default(4),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 5. Examiners
export const examiners = pgTable('examiners', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  staffNumber: text('staff_number').notNull().unique(),
  affiliation: text('affiliation').notNull(),
  specialization: text('specialization').notNull(),
  isExternal: boolean('is_external').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 6. Project Teams (BR-01: strictly 3–4 undergraduate students)
export const projectTeams = pgTable('project_teams', {
  id: serial('id').primaryKey(),
  teamCode: text('team_code').notNull().unique(),
  name: text('name').notNull(),
  academicYear: text('academic_year').notNull(),
  departmentId: integer('department_id')
    .references(() => departments.id)
    .notNull(),
  status: text('status').notNull().default('ACTIVE'), // FORMING | PENDING_APPROVAL | APPROVED | REJECTED | ACTIVE (SRS FR-93)
  approvalComments: text('approval_comments'),
  approvedByUserId: integer('approved_by_user_id').references(() => users.id),
  approvedAt: timestamp('approved_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 7. Team Members
export const teamMembers = pgTable('team_members', {
  id: serial('id').primaryKey(),
  teamId: integer('team_id')
    .references(() => projectTeams.id)
    .notNull(),
  studentId: integer('student_id')
    .references(() => students.id)
    .notNull()
    .unique(),
  roleInTeam: text('role_in_team').notNull().default('Member'),
  joinedAt: timestamp('joined_at').defaultNow().notNull(),
});

// 7b. Team Invitations (lead invites unassigned classmates; invitee approves or declines)
export const teamInvitations = pgTable(
  'team_invitations',
  {
    id: serial('id').primaryKey(),
    teamId: integer('team_id')
      .references(() => projectTeams.id)
      .notNull(),
    invitedStudentId: integer('invited_student_id')
      .references(() => students.id)
      .notNull(),
    invitedByUserId: integer('invited_by_user_id')
      .references(() => users.id)
      .notNull(),
    message: text('message'),
    status: text('status').notNull().default('PENDING'), // PENDING | APPROVED | DECLINED | CANCELLED
    respondedAt: timestamp('responded_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_team_invitations_student_status').on(table.invitedStudentId, table.status),
    index('idx_team_invitations_team_status').on(table.teamId, table.status),
  ]
);

// 8. Projects (BR-02: Undergraduate Final-Year Projects only)
export const projects = pgTable(
  'projects',
  {
    id: serial('id').primaryKey(),
    projectCode: text('project_code').notNull().unique(),
    teamId: integer('team_id')
      .references(() => projectTeams.id)
      .notNull()
      .unique(),
    departmentId: integer('department_id')
      .references(() => departments.id)
      .notNull(),
    academicYear: text('academic_year').notNull(),
    semester: text('semester').notNull().default('Semester 1'),
    program: text('program').notNull().default('B.Sc. Computer Science'),
    keywords: text('keywords').notNull().default(''),
    title: text('title').notNull(),
    abstract: text('abstract').notNull(),
    domain: text('domain').notNull(),
    status: text('status').notNull().default('TEAM_FORMATION'),
    progressPercentage: integer('progress_percentage').notNull().default(0),
    defenseQualificationStatus: text('defense_qualification_status').notNull().default('PENDING'), // PENDING | QUALIFIED | NOT_QUALIFIED
    defenseQualificationNotes: text('defense_qualification_notes'),
    qualifiedByAdvisorId: integer('qualified_by_advisor_id').references(() => advisors.id),
    qualifiedAt: timestamp('qualified_at'),
    finalScore: real('final_score'),
    finalGrade: text('final_grade'),
    resultsPublished: boolean('results_published').notNull().default(false), // SRS FR-102, FR-103
    resultsPublishedAt: timestamp('results_published_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_projects_department').on(table.departmentId),
    index('idx_projects_academic_year').on(table.academicYear),
    index('idx_projects_semester').on(table.semester),
    index('idx_projects_status').on(table.status),
  ]
);

// 9. Proposals (BR-07: preserves history of rejected & revised proposals)
export const proposals = pgTable('proposals', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id')
    .references(() => projects.id)
    .notNull(),
  versionNumber: integer('version_number').notNull().default(1),
  title: text('title').notNull(),
  problemStatement: text('problem_statement').notNull(),
  objectives: text('objectives').notNull(),
  methodology: text('methodology').notNull(),
  status: text('status').notNull().default('SUBMITTED'), // SUBMITTED | UNDER_REVIEW | APPROVED | REJECTED
  submittedByUserId: integer('submitted_by_user_id')
    .references(() => users.id)
    .notNull(),
  reviewedByUserId: integer('reviewed_by_user_id').references(() => users.id),
  reviewComments: text('review_comments'),
  submittedAt: timestamp('submitted_at').defaultNow().notNull(),
  reviewedAt: timestamp('reviewed_at'),
});

// 10. Advisor Assignments (BR-03: department-assigned only)
export const advisorAssignments = pgTable('advisor_assignments', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id')
    .references(() => projects.id)
    .notNull(),
  advisorId: integer('advisor_id')
    .references(() => advisors.id)
    .notNull(),
  assignedByUserId: integer('assigned_by_user_id')
    .references(() => users.id)
    .notNull(),
  isActive: boolean('is_active').notNull().default(true),
  notes: text('notes'),
  assignedAt: timestamp('assigned_at').defaultNow().notNull(),
});

// 11. Project Documents
export const projectDocuments = pgTable('project_documents', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id')
    .references(() => projects.id)
    .notNull(),
  title: text('title').notNull(),
  category: text('category').notNull(), // PROPOSAL | SRS | DESIGN | INTERIM_REPORT | FINAL_REPORT | PRESENTATION
  currentVersion: integer('current_version').notNull().default(1),
  reviewStatus: text('review_status').notNull().default('SUBMITTED'), // SUBMITTED | UNDER_REVIEW | APPROVED | REVISION_REQUIRED
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 12. Document Versions (metadata in PostgreSQL, binary in confined uploads/ dir)
export const documentVersions = pgTable('document_versions', {
  id: serial('id').primaryKey(),
  documentId: integer('document_id')
    .references(() => projectDocuments.id)
    .notNull(),
  versionNumber: integer('version_number').notNull(),
  originalFilename: text('original_filename').notNull(),
  storedFilename: text('stored_filename').notNull(),
  mimeType: text('mime_type').notNull(),
  fileSizeBytes: integer('file_size_bytes').notNull(),
  uploadedByUserId: integer('uploaded_by_user_id')
    .references(() => users.id)
    .notNull(),
  notes: text('notes'),
  uploadedAt: timestamp('uploaded_at').defaultNow().notNull(),
});

// 13. Feedback
export const feedback = pgTable('feedback', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id')
    .references(() => projects.id)
    .notNull(),
  documentId: integer('document_id').references(() => projectDocuments.id),
  authorUserId: integer('author_user_id')
    .references(() => users.id)
    .notNull(),
  authorRole: text('author_role').notNull(),
  category: text('category').notNull().default('GENERAL'), // PROPOSAL | DOCUMENT | PROGRESS | DEFENSE | GENERAL
  content: text('content').notNull(),
  actionRequired: boolean('action_required').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 14. Supervision Meetings (BR-05: Mon–Fri, ~30 min configurable)
export const supervisionMeetings = pgTable('supervision_meetings', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id')
    .references(() => projects.id)
    .notNull(),
  advisorId: integer('advisor_id')
    .references(() => advisors.id)
    .notNull(),
  meetingDate: text('meeting_date').notNull(), // YYYY-MM-DD
  startTime: text('start_time').notNull(), // HH:mm
  durationMinutes: integer('duration_minutes').notNull().default(30),
  locationOrLink: text('location_or_link').notNull(),
  attendees: text('attendees').notNull(),
  notes: text('notes').notNull(),
  followUpActions: text('follow_up_actions').notNull(),
  status: text('status').notNull().default('COMPLETED'), // SCHEDULED | COMPLETED | CANCELLED
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 15. Progress Records
export const progressRecords = pgTable('progress_records', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id')
    .references(() => projects.id)
    .notNull(),
  recordedByUserId: integer('recorded_by_user_id')
    .references(() => users.id)
    .notNull(),
  milestoneTitle: text('milestone_title').notNull(),
  completionPercent: integer('completion_percent').notNull(),
  summary: text('summary').notNull(),
  blockers: text('blockers'),
  recordedAt: timestamp('recorded_at').defaultNow().notNull(),
});

// 16. Plagiarism Checks (BR-09: pluggable/manual interface)
export const plagiarismChecks = pgTable('plagiarism_checks', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id')
    .references(() => projects.id)
    .notNull(),
  documentVersionId: integer('document_version_id').references(() => documentVersions.id),
  documentLabel: text('document_label').notNull(),
  checkDate: text('check_date').notNull(), // YYYY-MM-DD
  similarityPercent: real('similarity_percent').notNull(),
  status: text('status').notNull(), // PASSED | REVIEW_REQUIRED | FAILED | PENDING
  reportReference: text('report_reference').notNull(),
  providerName: text('provider_name').notNull().default('Manual Institutional Check'),
  entryMethod: text('entry_method').notNull().default('EXTERNAL_API'), // EXTERNAL_API | MANUAL_FALLBACK (SRS FR-104)
  attachmentFilename: text('attachment_filename'),
  storedAttachment: text('stored_attachment'),
  checkedByUserId: integer('checked_by_user_id')
    .references(() => users.id)
    .notNull(),
  visibleToStudents: boolean('visible_to_students').notNull().default(true),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 17. Defense Rooms (BR-10)
export const defenseRooms = pgTable('defense_rooms', {
  id: serial('id').primaryKey(),
  roomCode: text('room_code').notNull().unique(),
  building: text('building').notNull(),
  capacity: integer('capacity').notNull().default(24),
  equipment: text('equipment').notNull().default('4K Projector, Audio System, Whiteboard'),
  isActive: boolean('is_active').notNull().default(true),
});

// 18. Defenses (BR-10 + conflict detection)
export const defenses = pgTable(
  'defenses',
  {
    id: serial('id').primaryKey(),
    projectId: integer('project_id')
      .references(() => projects.id)
      .notNull(),
    defenseDate: text('defense_date').notNull(), // YYYY-MM-DD
    startTime: text('start_time').notNull(), // HH:mm
    endTime: text('end_time').notNull(), // HH:mm
    mode: text('mode').notNull().default('IN_PERSON'), // IN_PERSON | ONLINE
    roomId: integer('room_id').references(() => defenseRooms.id),
    onlineMeetingLink: text('online_meeting_link'),
    status: text('status').notNull().default('SCHEDULED'), // SCHEDULED | COMPLETED | RESCHEDULED | CANCELLED
    scheduledByUserId: integer('scheduled_by_user_id')
      .references(() => users.id)
      .notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_defenses_date').on(table.defenseDate),
    index('idx_defenses_room').on(table.roomId),
    index('idx_defenses_project').on(table.projectId),
  ]
);

// 19. Examiner Assignments (BR-06: confidential from students before defense)
export const examinerAssignments = pgTable(
  'examiner_assignments',
  {
    id: serial('id').primaryKey(),
    projectId: integer('project_id')
      .references(() => projects.id)
      .notNull(),
    defenseId: integer('defense_id').references(() => defenses.id),
    examinerId: integer('examiner_id')
      .references(() => examiners.id)
      .notNull(),
    assignedByUserId: integer('assigned_by_user_id')
      .references(() => users.id)
      .notNull(),
    isActive: boolean('is_active').notNull().default(true),
    assignedAt: timestamp('assigned_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_examiner_assign_project').on(table.projectId, table.examinerId),
    index('idx_examiner_assign_defense').on(table.defenseId),
  ]
);

// 20. Evaluations
export const evaluations = pgTable('evaluations', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id')
    .references(() => projects.id)
    .notNull(),
  defenseId: integer('defense_id').references(() => defenses.id),
  evaluatorUserId: integer('evaluator_user_id')
    .references(() => users.id)
    .notNull(),
  evaluatorRole: text('evaluator_role').notNull(), // ADVISOR | EXAMINER | DEPARTMENT_HEAD
  technicalScore: real('technical_score').notNull(),
  documentationScore: real('documentation_score').notNull(),
  presentationScore: real('presentation_score').notNull(),
  totalScore: real('total_score').notNull(),
  criteriaScoresJson: text('criteria_scores_json'), // SRS FR-99 9-criterion rubric breakdown
  recommendation: text('recommendation').notNull(), // PASS | PASS_WITH_MINOR_REVISIONS | PASS_WITH_MAJOR_REVISIONS | FAIL
  comments: text('comments').notNull(),
  isPublished: boolean('is_published').notNull().default(false), // SRS FR-102, FR-103
  publishedAt: timestamp('published_at'),
  publishedByUserId: integer('published_by_user_id').references(() => users.id),
  submittedAt: timestamp('submitted_at').defaultNow().notNull(),
});

// 21. Notifications
export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id)
      .notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    category: text('category').notNull(),
    relatedEntityType: text('related_entity_type'),
    relatedEntityId: integer('related_entity_id'),
    isRead: boolean('is_read').notNull().default(false),
    readAt: timestamp('read_at'),
    archivedAt: timestamp('archived_at'),
    dedupeKey: text('dedupe_key'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_notifications_user_read_created').on(table.userId, table.isRead, table.createdAt),
    uniqueIndex('uq_notifications_user_dedupe').on(table.userId, table.dedupeKey),
  ]
);

// 24. Project Milestones & Automated Deadlines
export const projectMilestones = pgTable(
  'project_milestones',
  {
    id: serial('id').primaryKey(),
    projectId: integer('project_id')
      .references(() => projects.id)
      .notNull(),
    milestoneType: text('milestone_type').notNull(), // PROPOSAL_SUBMISSION | PROPOSAL_REVISION | LITERATURE_REVIEW | METHODOLOGY | IMPLEMENTATION | TESTING | FINAL_REPORT | FINAL_SUBMISSION | DEFENSE
    title: text('title').notNull(),
    description: text('description'),
    dueDate: text('due_date').notNull(), // YYYY-MM-DD
    weightPercent: real('weight_percent').notNull().default(10), // SRS FR-94, FR-98
    isCustom: boolean('is_custom').notNull().default(false), // SRS FR-95
    status: text('status').notNull().default('NOT_STARTED'), // NOT_STARTED | IN_PROGRESS | SUBMITTED | REVISION_REQUIRED | COMPLETED (SRS FR-96)
    submissionNotes: text('submission_notes'),
    reviewComments: text('review_comments'),
    submittedAt: timestamp('submitted_at'),
    isCompleted: boolean('is_completed').notNull().default(false),
    completedAt: timestamp('completed_at'),
    completedByUserId: integer('completed_by_user_id').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_milestones_project').on(table.projectId),
    index('idx_milestones_due_date').on(table.dueDate),
  ]
);

// 25. Project Health & Early Warning Assessments
export const projectRiskAssessments = pgTable(
  'project_risk_assessments',
  {
    id: serial('id').primaryKey(),
    projectId: integer('project_id')
      .references(() => projects.id)
      .notNull(),
    riskScore: integer('risk_score').notNull().default(0),
    riskLevel: text('risk_level').notNull().default('LOW'), // LOW | MEDIUM | HIGH | CRITICAL
    reasonsJson: text('reasons_json').notNull().default('[]'),
    factorsJson: text('factors_json').notNull().default('{}'),
    recommendedAction: text('recommended_action').notNull(),
    summary: text('summary').notNull(),
    isCurrent: boolean('is_current').notNull().default(true),
    assessedAt: timestamp('assessed_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_risk_project_current').on(table.projectId, table.isCurrent),
    index('idx_risk_level').on(table.riskLevel),
  ]
);

// 22. Audit Logs (Section 19)
export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorUserId: integer('actor_user_id').references(() => users.id),
  actorName: text('actor_name').notNull(),
  actorRole: text('actor_role').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  previousValue: text('previous_value'),
  newValue: text('new_value'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 23. Configurable System Settings & Stakeholder TODOs (Section 22)
export const systemSettings = pgTable('system_settings', {
  id: serial('id').primaryKey(),
  settingKey: text('setting_key').notNull().unique(),
  label: text('label').notNull(),
  settingValue: text('setting_value').notNull(),
  category: text('category').notNull(),
  requiresStakeholderClarification: boolean('requires_stakeholder_clarification')
    .notNull()
    .default(false),
  notes: text('notes').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 26. Configurable Evaluation Rubric Criteria (SRS FR-99, Table 4.1)
export const rubricCriteria = pgTable(
  'rubric_criteria',
  {
    id: serial('id').primaryKey(),
    departmentId: integer('department_id').references(() => departments.id),
    name: text('name').notNull(),
    weightPercent: real('weight_percent').notNull(),
    sortOrder: integer('sort_order').notNull().default(1),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_rubric_criteria_dept').on(table.departmentId, table.sortOrder)]
);

// 27. Configurable Institutional Grade Scales (SRS FR-101, Table 4.2)
export const gradeScales = pgTable(
  'grade_scales',
  {
    id: serial('id').primaryKey(),
    departmentId: integer('department_id').references(() => departments.id),
    letterGrade: text('letter_grade').notNull(),
    minScore: real('min_score').notNull(),
    maxScore: real('max_score').notNull(),
    gradePoint: real('grade_point').notNull(),
    description: text('description').notNull(),
    sortOrder: integer('sort_order').notNull().default(1),
  },
  (table) => [index('idx_grade_scales_dept').on(table.departmentId, table.sortOrder)]
);

// Drizzle Relations
export const usersRelations = relations(users, ({ one }) => ({
  department: one(departments, {
    fields: [users.departmentId],
    references: [departments.id],
  }),
}));

export const projectTeamsRelations = relations(projectTeams, ({ one, many }) => ({
  department: one(departments, {
    fields: [projectTeams.departmentId],
    references: [departments.id],
  }),
  members: many(teamMembers),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  team: one(projectTeams, {
    fields: [projects.teamId],
    references: [projectTeams.id],
  }),
  department: one(departments, {
    fields: [projects.departmentId],
    references: [departments.id],
  }),
  proposals: many(proposals),
  documents: many(projectDocuments),
  meetings: many(supervisionMeetings),
  plagiarismChecks: many(plagiarismChecks),
  defenses: many(defenses),
  evaluations: many(evaluations),
  milestones: many(projectMilestones),
  riskAssessments: many(projectRiskAssessments),
}));

export const projectMilestonesRelations = relations(projectMilestones, ({ one }) => ({
  project: one(projects, {
    fields: [projectMilestones.projectId],
    references: [projects.id],
  }),
}));

export const projectRiskAssessmentsRelations = relations(projectRiskAssessments, ({ one }) => ({
  project: one(projects, {
    fields: [projectRiskAssessments.projectId],
    references: [projects.id],
  }),
}));
