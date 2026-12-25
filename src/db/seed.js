import { eq, inArray } from 'drizzle-orm';
import { db } from './index.js';
import {
  defenseRooms,
  departments,
  gradeScales,
  projects,
  projectTeams,
  proposals,
  rubricCriteria,
  students,
  systemSettings,
  users,
} from './schema.js';
import {
  DEFAULT_SRS_GRADE_SCALE,
  DEFAULT_SRS_RUBRIC_CRITERIA,
} from '../utils/domainRules.js';
import { ensureSchemaUpgraded } from './ensureSchema.js';

let seedPromise = null;

const SYSTEM_SETTINGS_DEFAULTS = [
  {
    settingKey: 'plagiarism_max_threshold_percent',
    label: 'Maximum Plagiarism Similarity Threshold (%)',
    settingValue: '20',
    category: 'Plagiarism Policy',
    requiresStakeholderClarification: true,
    notes: 'TODO — Requires stakeholder clarification: exact university maximum similarity percentage.',
  },
  {
    settingKey: 'not_qualified_remediation_policy',
    label: 'Non-Qualified Team Remediation Workflow',
    settingValue: 'RETURN_TO_REVISION',
    category: 'Defense Qualification',
    requiresStakeholderClarification: true,
    notes: 'TODO — Requires stakeholder clarification: what happens when an advisor does not qualify a project for defense (re-submission window vs semester deferral).',
  },
  {
    settingKey: 'workload_credit_hours_per_team',
    label: 'Credit Hours Equivalent per Supervised Team',
    settingValue: '1.5',
    category: 'Advisor Workload',
    requiresStakeholderClarification: true,
    notes: 'TODO — Requires stakeholder clarification: exact advisor workload calculation formula.',
  },
  {
    settingKey: 'workload_max_combined_credits',
    label: 'Maximum Combined Teaching + Supervision Credits',
    settingValue: '15',
    category: 'Advisor Workload',
    requiresStakeholderClarification: true,
    notes: 'TODO — Requires stakeholder clarification: departmental overload threshold.',
  },
  {
    settingKey: 'strict_30min_meeting_duration',
    label: 'Enforce Strict 30-Minute Meeting Cap',
    settingValue: 'false',
    category: 'Supervision Meetings',
    requiresStakeholderClarification: false,
    notes: 'BR-05: Flexible by default (advisory warning if duration differs from 30 minutes).',
  },
  {
    settingKey: 'examiner_assignment_authority',
    label: 'Examiner Assignment Authority',
    settingValue: 'DEPARTMENT_HEAD_ONLY',
    category: 'Examiners',
    requiresStakeholderClarification: true,
    notes: 'TODO — Requires stakeholder clarification: who assigns examiners (Department Head vs Committee).',
  },
  {
    settingKey: 'examiner_max_projects_per_term',
    label: 'Max Projects per Examiner per Term',
    settingValue: '6',
    category: 'Examiners',
    requiresStakeholderClarification: true,
    notes: 'TODO — Requires stakeholder clarification: whether examiners can evaluate multiple projects and term cap.',
  },
  {
    settingKey: 'supervisor_can_view_examiner',
    label: 'Allow Supervisors to View Assigned Panel Examiners',
    settingValue: 'false',
    category: 'Examiner Confidentiality',
    requiresStakeholderClarification: true,
    notes: 'BR-06 Policy: By default only Department Head and the Examiner themselves see assignment identities.',
  },
  {
    settingKey: 'default_defense_duration_minutes',
    label: 'Default Defense Slot Duration (minutes)',
    settingValue: '30',
    category: 'Defense Scheduling',
    requiresStakeholderClarification: true,
    notes: 'Configurable default duration used by the Defense Scheduling Engine.',
  },
  {
    settingKey: 'max_defenses_per_day',
    label: 'Maximum Defenses Scheduled per Day',
    settingValue: '8',
    category: 'Defense Scheduling',
    requiresStakeholderClarification: true,
    notes: 'TODO — Requires stakeholder clarification: daily departmental defense cap.',
  },
  {
    settingKey: 'reveal_examiner_after_defense',
    label: 'Reveal Examiner Identity After Defense Completion',
    settingValue: 'false',
    category: 'Examiner Confidentiality',
    requiresStakeholderClarification: true,
    notes: 'TODO — Requires stakeholder clarification: whether students can see examiner information after the defense.',
  },
  {
    settingKey: 'evaluation_weights_json',
    label: 'Evaluation Rubric Weights (Tech / Doc / Pres)',
    settingValue: '{"technical":0.45,"documentation":0.30,"presentation":0.25}',
    category: 'Evaluation & Grading',
    requiresStakeholderClarification: true,
    notes: 'TODO — Requires stakeholder clarification: exact evaluation criteria and grading weights.',
  },
  {
    settingKey: 'failed_defense_policy',
    label: 'Failed Defense Retake Policy',
    settingValue: 'REDEFENSE_WITHIN_30_DAYS',
    category: 'Evaluation & Grading',
    requiresStakeholderClarification: true,
    notes: 'TODO — Requires stakeholder clarification: what happens when a student/team fails the defense.',
  },
  {
    settingKey: 'allow_team_member_changes',
    label: 'Allow Post-Formation Team Member Changes',
    settingValue: 'ADMIN_APPROVAL_ONLY',
    category: 'Teams & Scope',
    requiresStakeholderClarification: true,
    notes: 'TODO — Requires stakeholder clarification: whether students can change team members after formation.',
  },
  {
    settingKey: 'allow_title_change_after_approval',
    label: 'Allow Project Title Change After Proposal Approval',
    settingValue: 'REQUIRES_REAPPROVAL',
    category: 'Proposals',
    requiresStakeholderClarification: true,
    notes: 'TODO — Requires stakeholder clarification: whether students can change project titles after approval.',
  },
  {
    settingKey: 'approved_online_defense_platform',
    label: 'Approved Online Defense Video Platform',
    settingValue: 'Configurable (Meet / Zoom / Teams)',
    category: 'Defense Scheduling',
    requiresStakeholderClarification: true,
    notes: 'TODO — Requires stakeholder clarification: whether online defenses must use a specific platform.',
  },
  {
    settingKey: 'deadline_warning_days',
    label: 'Deadline Warning Threshold (days before)',
    settingValue: '7',
    category: 'Automated Deadlines',
    requiresStakeholderClarification: false,
    notes: 'Number of days prior to due date when milestones transition to DUE_SOON.',
  },
  {
    settingKey: 'urgent_deadline_warning_days',
    label: 'Urgent Deadline Warning Threshold (days before)',
    settingValue: '3',
    category: 'Automated Deadlines',
    requiresStakeholderClarification: false,
    notes: 'Days prior to due date for urgent warning notifications.',
  },
  {
    settingKey: 'final_deadline_warning_days',
    label: 'Final Deadline Warning Threshold (days before)',
    settingValue: '1',
    category: 'Automated Deadlines',
    requiresStakeholderClarification: false,
    notes: 'Days prior to due date for final warning alerts.',
  },
  {
    settingKey: 'no_meeting_warning_days',
    label: 'Early Warning: Max Days Without Supervision Meeting',
    settingValue: '14',
    category: 'Early Warning System',
    requiresStakeholderClarification: false,
    notes: 'Triggers meeting inactivity risk factor when exceeded.',
  },
  {
    settingKey: 'no_submission_warning_days',
    label: 'Early Warning: Max Days Without Document Submission',
    settingValue: '21',
    category: 'Early Warning System',
    requiresStakeholderClarification: false,
    notes: 'Triggers submission inactivity risk factor when exceeded.',
  },
  {
    settingKey: 'no_progress_warning_days',
    label: 'Early Warning: Max Days Without Progress Change',
    settingValue: '14',
    category: 'Early Warning System',
    requiresStakeholderClarification: false,
    notes: 'Triggers stagnant progress risk factor when exceeded.',
  },
  {
    settingKey: 'project_risk_weights_json',
    label: 'Early Warning Risk Factor Weights (JSON)',
    settingValue:
      '{"overdueMilestone":25,"noMeeting":20,"noSubmission":20,"progressUnchanged":15,"approachingDeadline":10,"missedMilestone":20,"pendingProposalLong":15,"revisionRequired":15}',
    category: 'Early Warning System',
    requiresStakeholderClarification: false,
    notes: 'Configurable risk score points assigned per detected health risk factor.',
  },
  {
    settingKey: 'project_risk_thresholds_json',
    label: 'Early Warning Risk Level Thresholds (JSON)',
    settingValue: '{"medium":20,"high":45,"critical":70}',
    category: 'Early Warning System',
    requiresStakeholderClarification: false,
    notes: 'Score thresholds mapping numeric project risk scores to LOW, MEDIUM, HIGH, and CRITICAL levels.',
  },
  {
    settingKey: 'allow_student_self_registration',
    label: 'Allow Public Self-Registration (@dbu.edu.et)',
    settingValue: 'true',
    category: 'Account Provisioning',
    requiresStakeholderClarification: true,
    notes: 'SRS FR-77 defaults to Department Head account creation; toggle to "false" to disable self-registration or leave "true" for academic demo access.',
  },
  {
    settingKey: 'advisor_evaluation_share_percent',
    label: 'Advisor Share of Final Project Score (%)',
    settingValue: '40',
    category: 'Evaluation & Grading',
    requiresStakeholderClarification: true,
    notes: 'SRS FR-100: Configurable percentage contributed by the Advisor evaluation toward the final composite score (paired with examiner share).',
  },
  {
    settingKey: 'examiner_evaluation_share_percent',
    label: 'Examiner Share of Final Project Score (%)',
    settingValue: '60',
    category: 'Evaluation & Grading',
    requiresStakeholderClarification: true,
    notes: 'SRS FR-100: Configurable percentage contributed by the Defense Examiner panel toward the final composite score.',
  },
];

const SCHOOL_OF_COMPUTING = 'School of Computing';
const COMPUTING_DEPARTMENTS = [
  { code: 'SE', name: 'Software Engineering', faculty: SCHOOL_OF_COMPUTING },
  { code: 'CS', name: 'Computer Science', faculty: SCHOOL_OF_COMPUTING },
  { code: 'IS', name: 'Information Science', faculty: SCHOOL_OF_COMPUTING },
  { code: 'IT', name: 'Information Technology', faculty: SCHOOL_OF_COMPUTING },
  { code: 'DS', name: 'Data Science', faculty: SCHOOL_OF_COMPUTING },
];

const DEFAULT_DEFENSE_ROOMS = [
  {
    roomCode: 'ENG-301',
    building: 'Engineering Hall',
    capacity: 28,
    equipment: '4K Laser Projector, HDMI/USB-C Hub, Conference Mic Array',
    isActive: true,
  },
  {
    roomCode: 'CS-204',
    building: 'Turing Commons',
    capacity: 20,
    equipment: 'Dual 75" Displays, Interactive Whiteboard, Recording Rig',
    isActive: true,
  },
  {
    roomCode: 'AUD-102',
    building: 'Innovation Pavilion',
    capacity: 42,
    equipment: 'Podium AV Suite, Live-Stream Camera, Acoustic Paneling',
    isActive: true,
  },
];

async function ensureSchoolOfComputingDepartments() {
  for (const dept of COMPUTING_DEPARTMENTS) {
    await db
      .insert(departments)
      .values(dept)
      .onConflictDoUpdate({
        target: departments.code,
        set: {
          name: dept.name,
          faculty: dept.faculty,
        },
      });
  }

  const allDepts = await db.select().from(departments);
  const canonicalCodes = new Set(COMPUTING_DEPARTMENTS.map((d) => d.code));
  const legacyDepts = allDepts.filter((d) => !canonicalCodes.has(d.code));
  const dsDept = allDepts.find((d) => d.code === 'DS') ?? allDepts.find((d) => d.code === 'CS');

  if (legacyDepts.length > 0 && dsDept) {
    const legacyIds = legacyDepts.map((d) => d.id);
    await db
      .update(users)
      .set({ departmentId: dsDept.id })
      .where(inArray(users.departmentId, legacyIds));
    await db
      .update(projectTeams)
      .set({ departmentId: dsDept.id })
      .where(inArray(projectTeams.departmentId, legacyIds));
    await db
      .update(projects)
      .set({ departmentId: dsDept.id })
      .where(inArray(projects.departmentId, legacyIds));
    await db.delete(departments).where(inArray(departments.id, legacyIds));
  }

  await db
    .update(students)
    .set({ program: 'B.Sc. Data Science' })
    .where(eq(students.program, 'B.Eng. Computer Engineering'));
  await db
    .update(projects)
    .set({ program: 'B.Sc. Data Science' })
    .where(eq(projects.program, 'B.Eng. Computer Engineering'));
  await db
    .update(proposals)
    .set({ reviewComments: 'Approved for School of Computing final-year project supervision.' })
    .where(eq(proposals.reviewComments, 'Approved for ECE final-year project supervision.'));
}

async function runSeed() {
  await ensureSchemaUpgraded();
  await ensureSchoolOfComputingDepartments();

  for (const room of DEFAULT_DEFENSE_ROOMS) {
    await db
      .insert(defenseRooms)
      .values(room)
      .onConflictDoNothing({ target: defenseRooms.roomCode });
  }

  for (const setting of SYSTEM_SETTINGS_DEFAULTS) {
    await db
      .insert(systemSettings)
      .values(setting)
      .onConflictDoNothing({ target: systemSettings.settingKey });
  }

  const existingRubric = await db.select({ id: rubricCriteria.id }).from(rubricCriteria).limit(1);
  if (existingRubric.length === 0) {
    await db.insert(rubricCriteria).values(
      DEFAULT_SRS_RUBRIC_CRITERIA.map((c, idx) => ({
        departmentId: null,
        name: c.name,
        weightPercent: c.weightPercent,
        sortOrder: idx + 1,
      }))
    );
  }

  const existingGrades = await db.select({ id: gradeScales.id }).from(gradeScales).limit(1);
  if (existingGrades.length === 0) {
    await db.insert(gradeScales).values(
      DEFAULT_SRS_GRADE_SCALE.map((g, idx) => ({
        departmentId: null,
        letterGrade: g.letterGrade,
        minScore: g.minScore,
        maxScore: g.maxScore,
        gradePoint: g.gradePoint,
        description: g.description,
        sortOrder: idx + 1,
      }))
    );
  }
}

async function runSeedWithRetry() {
  const maxAttempts = 6;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      await runSeed();
      return;
    } catch (err) {
      const code = err?.code ?? err?.cause?.code;
      const isStartingUp = code === '57P03';
      if (isStartingUp && attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 600));
        continue;
      }
      throw err;
    }
  }
}

export function ensureDatabaseSeeded() {
  if (!seedPromise) {
    seedPromise = runSeedWithRetry().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}
