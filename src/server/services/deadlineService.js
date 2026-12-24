import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../../db/index.js';
import {
  advisorAssignments,
  advisors,
  departments,
  projectMilestones,
  projectTeams,
  projects,
  students,
  teamMembers,
  users,
} from '../../db/schema.js';
import {
  getPolicyMap,
  getProjectTeamStudentUserIds,
  notifyUsers,
  recordAuditLog,
  resolveInstitutionConfig,
} from './auditAndNotify.js';
import { getAccessibleProjectIds } from './projectAccess.js';
import {
  computeMilestoneDeadlineState,
  MILESTONE_TYPES,
} from '../../utils/domainRules.js';

function formatYmdFromOffset(referenceDate, offsetDays) {
  const utc = new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth(),
      referenceDate.getUTCDate() + offsetDays
    )
  );
  return utc.toISOString().slice(0, 10);
}

export async function ensureDefaultMilestonesForProject(
  projectId,
  referenceDate = new Date()
) {
  const existing = await db
    .select({ id: projectMilestones.id })
    .from(projectMilestones)
    .where(eq(projectMilestones.projectId, projectId))
    .limit(1);

  if (existing.length > 0) return;

  await db.insert(projectMilestones).values([
    {
      projectId,
      milestoneType: 'PROPOSAL_SUBMISSION',
      title: 'Proposal Submission',
      description: 'Formal problem statement, objectives, and initial methodology submission.',
      dueDate: formatYmdFromOffset(referenceDate, 7),
      isCompleted: false,
    },
    {
      projectId,
      milestoneType: 'LITERATURE_REVIEW',
      title: 'Literature Review',
      description: 'Survey of peer-reviewed work and architectural baseline comparison.',
      dueDate: formatYmdFromOffset(referenceDate, 21),
      isCompleted: false,
    },
    {
      projectId,
      milestoneType: 'METHODOLOGY',
      title: 'Methodology & Architecture',
      description: 'System requirements specification, schema, and evaluation plan.',
      dueDate: formatYmdFromOffset(referenceDate, 35),
      isCompleted: false,
    },
    {
      projectId,
      milestoneType: 'IMPLEMENTATION',
      title: 'Core System Implementation',
      description: 'Working prototype implementation and milestone code review.',
      dueDate: formatYmdFromOffset(referenceDate, 56),
      isCompleted: false,
    },
    {
      projectId,
      milestoneType: 'TESTING',
      title: 'Verification & Testing',
      description: 'End-to-end test results, benchmarks, and usability evaluation.',
      dueDate: formatYmdFromOffset(referenceDate, 70),
      isCompleted: false,
    },
    {
      projectId,
      milestoneType: 'FINAL_REPORT',
      title: 'Final Report & Plagiarism Clearance',
      description: 'Complete thesis dissertation draft uploaded and plagiarism checked.',
      dueDate: formatYmdFromOffset(referenceDate, 84),
      isCompleted: false,
    },
    {
      projectId,
      milestoneType: 'DEFENSE',
      title: 'Final Oral Defense',
      description: 'Departmental presentation and examination panel evaluation.',
      dueDate: formatYmdFromOffset(referenceDate, 98),
      isCompleted: false,
    },
  ]);
}

export async function getScopedMilestonesWithDeadlines(
  user,
  filters = {},
  referenceDate = new Date()
) {
  const [accessibleIds, policy] = await Promise.all([
    getAccessibleProjectIds(user),
    getPolicyMap(),
  ]);
  const config = resolveInstitutionConfig(policy);

  if (
    filters.projectId &&
    accessibleIds !== null &&
    !accessibleIds.includes(filters.projectId)
  ) {
    return {
      milestones: [],
      summary: { total: 0, upcoming: 0, dueSoon: 0, overdue: 0, completed: 0 },
      warningConfig: config.deadlineWarning,
    };
  }

  const rows = await db
    .select({
      id: projectMilestones.id,
      projectId: projectMilestones.projectId,
      milestoneType: projectMilestones.milestoneType,
      title: projectMilestones.title,
      description: projectMilestones.description,
      dueDate: projectMilestones.dueDate,
      isCompleted: projectMilestones.isCompleted,
      completedAt: projectMilestones.completedAt,
      createdAt: projectMilestones.createdAt,
      projectCode: projects.projectCode,
      projectTitle: projects.title,
      projectStatus: projects.status,
      departmentId: projects.departmentId,
      departmentName: departments.name,
      departmentCode: departments.code,
      teamName: projectTeams.name,
      teamCode: projectTeams.teamCode,
    })
    .from(projectMilestones)
    .innerJoin(projects, eq(projectMilestones.projectId, projects.id))
    .innerJoin(departments, eq(projects.departmentId, departments.id))
    .innerJoin(projectTeams, eq(projects.teamId, projectTeams.id))
    .orderBy(asc(projectMilestones.dueDate), asc(projectMilestones.id));

  const scoped = rows.filter((row) => {
    if (accessibleIds !== null && !accessibleIds.includes(row.projectId)) return false;
    if (filters.projectId && row.projectId !== filters.projectId) return false;
    if (filters.milestoneType && row.milestoneType !== filters.milestoneType) return false;
    return true;
  });

  const enriched = scoped.map((m) => {
    const computed = computeMilestoneDeadlineState(
      m.dueDate,
      m.isCompleted,
      config.deadlineWarning,
      referenceDate
    );
    return {
      ...m,
      daysRemaining: computed.daysRemaining,
      isOverdue: computed.isOverdue,
      isDueSoon: computed.isDueSoon,
      deadlineStatus: computed.deadlineStatus,
      warningTier: computed.warningTier,
    };
  });

  const summary = {
    total: enriched.length,
    upcoming: enriched.filter((m) => m.deadlineStatus === 'UPCOMING').length,
    dueSoon: enriched.filter((m) => m.deadlineStatus === 'DUE_SOON').length,
    overdue: enriched.filter((m) => m.deadlineStatus === 'OVERDUE').length,
    completed: enriched.filter((m) => m.deadlineStatus === 'COMPLETED').length,
  };

  const filtered = enriched.filter((m) => {
    if (!filters.deadlineStatus || filters.deadlineStatus === 'ALL') return true;
    if (filters.deadlineStatus === 'OPEN') return m.deadlineStatus !== 'COMPLETED';
    return m.deadlineStatus === filters.deadlineStatus;
  });

  return {
    milestones: filtered,
    summary,
    warningConfig: config.deadlineWarning,
  };
}

export async function runDeadlineAlertSweep(
  referenceDate = new Date()
) {
  const policy = await getPolicyMap();
  const config = resolveInstitutionConfig(policy);

  const openMilestones = await db
    .select({
      id: projectMilestones.id,
      projectId: projectMilestones.projectId,
      milestoneType: projectMilestones.milestoneType,
      title: projectMilestones.title,
      dueDate: projectMilestones.dueDate,
      isCompleted: projectMilestones.isCompleted,
      projectCode: projects.projectCode,
      projectTitle: projects.title,
      projectStatus: projects.status,
      teamId: projects.teamId,
    })
    .from(projectMilestones)
    .innerJoin(projects, eq(projectMilestones.projectId, projects.id))
    .where(eq(projectMilestones.isCompleted, false));

  if (openMilestones.length === 0) {
    return { processed: 0, notificationsSent: 0 };
  }

  const [teamMemberUsers, activeAdvisors, headUsers] = await Promise.all([
    db
      .select({
        teamId: teamMembers.teamId,
        userId: students.userId,
      })
      .from(teamMembers)
      .innerJoin(students, eq(teamMembers.studentId, students.id)),
    db
      .select({
        projectId: advisorAssignments.projectId,
        userId: advisors.userId,
      })
      .from(advisorAssignments)
      .innerJoin(advisors, eq(advisorAssignments.advisorId, advisors.id))
      .where(eq(advisorAssignments.isActive, true)),
    db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, 'DEPARTMENT_HEAD')),
  ]);

  const studentsByTeam = new Map();
  for (const row of teamMemberUsers) {
    const list = studentsByTeam.get(row.teamId) ?? [];
    list.push(row.userId);
    studentsByTeam.set(row.teamId, list);
  }
  const advisorByProject = new Map();
  for (const a of activeAdvisors) {
    advisorByProject.set(a.projectId, a.userId);
  }
  const headIds = headUsers.map((h) => h.id);

  let notificationsSent = 0;
  for (const m of openMilestones) {
    if (m.projectStatus === 'COMPLETED' || m.projectStatus === 'ARCHIVED') continue;

    const state = computeMilestoneDeadlineState(
      m.dueDate,
      false,
      config.deadlineWarning,
      referenceDate
    );
    if (state.warningTier === 'NONE') continue;

    const recipients = [
      ...(studentsByTeam.get(m.teamId) ?? []),
      ...(advisorByProject.get(m.projectId) ? [advisorByProject.get(m.projectId)] : []),
    ];

    if (
      state.warningTier === 'OVERDUE' ||
      state.warningTier === 'DUE_TODAY' ||
      state.warningTier === 'FINAL'
    ) {
      recipients.push(...headIds);
    }

    const uniqueRecipients = [...new Set(recipients)];
    if (uniqueRecipients.length === 0) continue;

    const category = state.isOverdue ? 'MILESTONE_OVERDUE' : 'MILESTONE_DUE';
    const overdueWeeksBucket = state.isOverdue
      ? Math.floor(Math.abs(state.daysRemaining) / 7)
      : 0;
    const dedupeKey = state.isOverdue
      ? `deadline:${m.id}:OVERDUE:w${overdueWeeksBucket}:${m.dueDate}`
      : `deadline:${m.id}:${state.warningTier}:${m.dueDate}`;

    let title = `${m.title} Due Soon`;
    let message = `${m.projectCode}: "${m.title}" is due in ${state.daysRemaining} day(s) (${m.dueDate}).`;

    if (state.warningTier === 'DUE_TODAY') {
      title = `${m.title} Due Today`;
      message = `${m.projectCode}: "${m.title}" is due today (${m.dueDate}). Submit or complete prior to close.`;
    } else if (state.warningTier === 'OVERDUE') {
      const overdueDays = Math.abs(state.daysRemaining);
      title = `${m.title} Overdue`;
      message = `${m.projectCode}: "${m.title}" is overdue by ${overdueDays} day(s) (was due ${m.dueDate}).`;
    } else if (state.warningTier === 'FINAL') {
      title = `Final Warning: ${m.title}`;
      message = `${m.projectCode}: "${m.title}" is due in ${state.daysRemaining} day(s) (${m.dueDate}).`;
    } else if (state.warningTier === 'URGENT') {
      title = `Urgent Deadline: ${m.title}`;
    }

    await notifyUsers({
      userIds: uniqueRecipients,
      title,
      message,
      category,
      relatedEntityType: 'milestone',
      relatedEntityId: m.id,
      dedupeKey,
    });
    notificationsSent += uniqueRecipients.length;
  }

  return { processed: openMilestones.length, notificationsSent };
}

export async function completeMilestone(params) {
  const existing = await db
    .select()
    .from(projectMilestones)
    .where(eq(projectMilestones.id, params.milestoneId))
    .limit(1);

  if (existing.length === 0) return null;
  const milestone = existing[0];

  const [updated] = await db
    .update(projectMilestones)
    .set({
      isCompleted: params.isCompleted,
      completedAt: params.isCompleted ? new Date() : null,
      completedByUserId: params.isCompleted ? params.actor.id : null,
      updatedAt: new Date(),
    })
    .where(eq(projectMilestones.id, params.milestoneId))
    .returning();

  const [projRows, advRows, studentUserIds] = await Promise.all([
    db.select().from(projects).where(eq(projects.id, milestone.projectId)).limit(1),
    db
      .select({ userId: advisors.userId })
      .from(advisorAssignments)
      .innerJoin(advisors, eq(advisorAssignments.advisorId, advisors.id))
      .where(
        and(
          eq(advisorAssignments.projectId, milestone.projectId),
          eq(advisorAssignments.isActive, true)
        )
      ),
    getProjectTeamStudentUserIds(milestone.projectId),
  ]);

  const proj = projRows[0];
  if (params.isCompleted && proj) {
    await notifyUsers({
      userIds: [...studentUserIds, ...advRows.map((a) => a.userId)],
      title: `Milestone Completed: ${milestone.title}`,
      message: `${proj.projectCode}: "${milestone.title}" was marked completed by ${params.actor.fullName}.`,
      category: 'MILESTONE_COMPLETED',
      relatedEntityType: 'milestone',
      relatedEntityId: milestone.id,
    });
  }

  await recordAuditLog({
    actor: params.actor,
    action: params.isCompleted ? 'MILESTONE_COMPLETED' : 'MILESTONE_REOPENED',
    entityType: 'milestone',
    entityId: milestone.id,
    previousValue: milestone.isCompleted ? 'COMPLETED' : 'OPEN',
    newValue: `${milestone.title} — ${params.isCompleted ? 'COMPLETED' : 'OPEN'}`,
  });

  return updated;
}

export async function createMilestoneRecord(params) {
  if (!MILESTONE_TYPES.includes(params.milestoneType)) {
    throw new Error('Invalid milestone type');
  }

  const [created] = await db
    .insert(projectMilestones)
    .values({
      projectId: params.projectId,
      milestoneType: params.milestoneType,
      title: params.title.trim(),
      description: params.description?.trim() || null,
      dueDate: params.dueDate,
      isCompleted: false,
    })
    .returning();

  const studentIds = await getProjectTeamStudentUserIds(params.projectId);
  await notifyUsers({
    userIds: studentIds,
    title: `New Milestone Scheduled: ${created.title}`,
    message: `Milestone "${created.title}" has been added with due date ${created.dueDate}.`,
    category: 'MILESTONE_DUE',
    relatedEntityType: 'milestone',
    relatedEntityId: created.id,
  });

  await recordAuditLog({
    actor: params.actor,
    action: 'MILESTONE_CREATED',
    entityType: 'milestone',
    entityId: created.id,
    newValue: `${created.milestoneType}: ${created.title} (due ${created.dueDate})`,
  });

  return created;
}

export async function markMilestoneTypeCompletedForProjects(
  projectIds,
  milestoneType
) {
  if (projectIds.length === 0) return;
  await db
    .update(projectMilestones)
    .set({
      isCompleted: true,
      completedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(
      and(
        inArray(projectMilestones.projectId, projectIds),
        eq(projectMilestones.milestoneType, milestoneType),
        eq(projectMilestones.isCompleted, false)
      )
    );
}
