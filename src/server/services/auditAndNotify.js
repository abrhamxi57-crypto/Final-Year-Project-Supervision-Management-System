import { eq, inArray } from 'drizzle-orm';
import { db } from '../../db/index.js';
import {
  auditLogs,
  notifications,
  projects,
  students,
  systemSettings,
  teamMembers,
} from '../../db/schema.js';
import {
  DEFAULT_DEADLINE_WARNING_CONFIG,
  DEFAULT_RISK_CONFIG,
  DEFAULT_WORKLOAD_CONFIG,
} from '../../utils/domainRules.js';

export async function recordAuditLog(params) {
  try {
    await db.insert(auditLogs).values({
      actorUserId: params.actor?.id ?? null,
      actorName: params.actor?.fullName ?? 'System',
      actorRole: params.actor?.role ?? 'SYSTEM',
      action: params.action,
      entityType: params.entityType,
      entityId: String(params.entityId),
      previousValue: params.previousValue ?? null,
      newValue: params.newValue ?? null,
    });
  } catch (error) {
    console.error('Failed to write audit log:', error);
  }
}

export async function notifyUsers(params) {
  const uniqueIds = [...new Set(params.userIds.filter((id) => Number.isInteger(id) && id > 0))];
  if (uniqueIds.length === 0) return;

  try {
    const query = db.insert(notifications).values(
      uniqueIds.map((userId) => ({
        userId,
        title: params.title,
        message: params.message,
        category: params.category,
        relatedEntityType: params.relatedEntityType ?? null,
        relatedEntityId: params.relatedEntityId ?? null,
        dedupeKey: params.dedupeKey ?? null,
        isRead: false,
      }))
    );

    if (params.dedupeKey) {
      await query.onConflictDoNothing({
        target: [notifications.userId, notifications.dedupeKey],
      });
    } else {
      await query;
    }
  } catch (error) {
    console.error('Failed to insert notifications:', error);
  }
}

export async function getProjectTeamStudentUserIds(projectId) {
  try {
    const projectRows = await db
      .select({ teamId: projects.teamId })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);

    if (projectRows.length === 0) return [];

    const memberRows = await db
      .select({ studentId: teamMembers.studentId })
      .from(teamMembers)
      .where(eq(teamMembers.teamId, projectRows[0].teamId));

    const studentIds = memberRows.map((m) => m.studentId);
    if (studentIds.length === 0) return [];

    const studentRows = await db
      .select({ userId: students.userId })
      .from(students)
      .where(inArray(students.id, studentIds));

    return studentRows.map((s) => s.userId);
  } catch (error) {
    console.error('Failed to load project student users:', error);
    return [];
  }
}

export async function getPolicyMap() {
  try {
    const rows = await db.select().from(systemSettings);
    const map = {};
    for (const r of rows) {
      map[r.settingKey] = r.settingValue;
    }
    return map;
  } catch (error) {
    console.error('Failed to read policy settings:', error);
    return {};
  }
}

function safeJsonParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export function resolveInstitutionConfig(policy) {
  const numOr = (key, fallback) => {
    const parsed = Number(policy[key]);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
  };

  const deadlineWarning = {
    warningDays: numOr('deadline_warning_days', DEFAULT_DEADLINE_WARNING_CONFIG.warningDays),
    urgentWarningDays: numOr(
      'urgent_deadline_warning_days',
      DEFAULT_DEADLINE_WARNING_CONFIG.urgentWarningDays
    ),
    finalWarningDays: numOr(
      'final_deadline_warning_days',
      DEFAULT_DEADLINE_WARNING_CONFIG.finalWarningDays
    ),
  };

  const riskConfig = {
    weights: safeJsonParse(policy.project_risk_weights_json, DEFAULT_RISK_CONFIG.weights),
    thresholds: safeJsonParse(policy.project_risk_thresholds_json, DEFAULT_RISK_CONFIG.thresholds),
    noMeetingWarningDays: numOr('no_meeting_warning_days', DEFAULT_RISK_CONFIG.noMeetingWarningDays),
    noSubmissionWarningDays: numOr(
      'no_submission_warning_days',
      DEFAULT_RISK_CONFIG.noSubmissionWarningDays
    ),
    noProgressWarningDays: numOr(
      'no_progress_warning_days',
      DEFAULT_RISK_CONFIG.noProgressWarningDays
    ),
    approachingDeadlineDays: deadlineWarning.warningDays,
    pendingProposalWarningDays: numOr(
      'pending_proposal_warning_days',
      DEFAULT_RISK_CONFIG.pendingProposalWarningDays
    ),
  };

  return {
    deadlineWarning,
    riskConfig,
    defaultDefenseDurationMinutes: Math.max(
      15,
      numOr('default_defense_duration_minutes', 30)
    ),
    maxDefensesPerDay: Math.max(1, numOr('max_defenses_per_day', 8)),
    revealExaminerAfterDefense: policy.reveal_examiner_after_defense === 'true',
    supervisorCanViewExaminer: policy.supervisor_can_view_examiner === 'true',
    plagiarismMaxThresholdPercent: numOr('plagiarism_max_threshold_percent', 20),
    workloadConfig: {
      creditHoursPerSupervisedTeam: numOr(
        'workload_credit_hours_per_team',
        DEFAULT_WORKLOAD_CONFIG.creditHoursPerSupervisedTeam
      ),
      maxCombinedCreditHours: numOr(
        'workload_max_combined_credits',
        DEFAULT_WORKLOAD_CONFIG.maxCombinedCreditHours
      ),
    },
    evaluationWeights: safeJsonParse(policy.evaluation_weights_json, {
      technical: 0.45,
      documentation: 0.3,
      presentation: 0.25,
    }),
  };
}
