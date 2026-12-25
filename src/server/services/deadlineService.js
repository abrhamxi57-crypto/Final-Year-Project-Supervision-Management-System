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
  computeWeightedProgressFromMilestones,
  DEFAULT_10_SRS_MILESTONES,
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

export async function syncProjectProgressFromMilestones(projectId) {
  const rows = await db
    .select({
      weightPercent: projectMilestones.weightPercent,
      isCompleted: projectMilestones.isCompleted,
      status: projectMilestones.status,
    })
    .from(projectMilestones)
    .where(eq(projectMilestones.projectId, projectId));
  if (rows.length === 0) return null;
  const progress = computeWeightedProgressFromMilestones(rows);
  await db
    .update(projects)
    .set({ progressPercentage: progress, updatedAt: new Date() })
    .where(eq(projects.id, projectId));
  return progress;
}

export async function ensureProposalApprovedMilestones(
  projectId,
  referenceDate = new Date()
) {
  const existing = await db
    .select({ id: projectMilestones.id, milestoneType: projectMilestones.milestoneType })
    .from(projectMilestones)
    .where(eq(projectMilestones.projectId, projectId));

  // If project already has all 10 SRS milestones, simply mark the first 3 complete
  const existingTypes = new Set(existing.map((e) => e.milestoneType));
  const missing = DEFAULT_10_SRS_MILESTONES.filter((m) => !existingTypes.has(m.milestoneType));

  if (existing.length === 0) {
    await db.insert(projectMilestones).values(
      DEFAULT_10_SRS_MILESTONES.map((m) => ({
        projectId,
        milestoneType: m.milestoneType,
        title: m.title,
        description: m.completedOnApproval
          ? 'Auto-completed upon formal proposal approval (SRS FR-94).'
          : `Default weighted milestone (${m.weightPercent}%).`,
        dueDate: formatYmdFromOffset(referenceDate, m.offsetDays),
        weightPercent: m.weightPercent,
        isCustom: false,
        status: m.completedOnApproval ? 'COMPLETED' : 'NOT_STARTED',
        isCompleted: m.completedOnApproval,
        completedAt: m.completedOnApproval ? new Date() : null,
      }))
    );
  } else {
    if (missing.length > 0) {
      await db.insert(projectMilestones).values(
        missing.map((m) => ({
          projectId,
          milestoneType: m.milestoneType,
          title: m.title,
          description: m.completedOnApproval
            ? 'Auto-completed upon formal proposal approval (SRS FR-94).'
            : `Default weighted milestone (${m.weightPercent}%).`,
          dueDate: formatYmdFromOffset(referenceDate, m.offsetDays),
          weightPercent: m.weightPercent,
          isCustom: false,
          status: m.completedOnApproval ? 'COMPLETED' : 'NOT_STARTED',
          isCompleted: m.completedOnApproval,
          completedAt: m.completedOnApproval ? new Date() : null,
        }))
      );
    }
    await db
      .update(projectMilestones)
      .set({
        isCompleted: true,
        status: 'COMPLETED',
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(projectMilestones.projectId, projectId),
          inArray(projectMilestones.milestoneType, [
            'TOPIC_SELECTION',
            'PROPOSAL_SUBMISSION',
            'PROPOSAL_APPROVAL',
          ])
        )
      );
  }

  return syncProjectProgressFromMilestones(projectId);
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

  await db.insert(projectMilestones).values(
    DEFAULT_10_SRS_MILESTONES.map((m) => ({
      projectId,
      milestoneType: m.milestoneType,
      title: m.title,
      description: `Default weighted milestone (${m.weightPercent}%).`,
      dueDate: formatYmdFromOffset(referenceDate, m.offsetDays || 7),
      weightPercent: m.weightPercent,
      isCustom: false,
      status: 'NOT_STARTED',
      isCompleted: false,
    }))
  );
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
      weightPercent: projectMilestones.weightPercent,
      isCustom: projectMilestones.isCustom,
      status: projectMilestones.status,
      submissionNotes: projectMilestones.submissionNotes,
      reviewComments: projectMilestones.reviewComments,
      submittedAt: projectMilestones.submittedAt,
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
      weightPercent: projectMilestones.weightPercent,
      isCustom: projectMilestones.isCustom,
      status: projectMilestones.status,
      submissionNotes: projectMilestones.submissionNotes,
      reviewComments: projectMilestones.reviewComments,
      submittedAt: projectMilestones.submittedAt,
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
      status: params.isCompleted ? 'COMPLETED' : 'IN_PROGRESS',
      completedAt: params.isCompleted ? new Date() : null,
      completedByUserId: params.isCompleted ? params.actor.id : null,
      updatedAt: new Date(),
    })
    .where(eq(projectMilestones.id, params.milestoneId))
    .returning();

  await syncProjectProgressFromMilestones(milestone.projectId);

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
      weightPercent: Number.isFinite(Number(params.weightPercent))
        ? Math.max(0, Math.min(100, Number(params.weightPercent)))
        : 10,
      isCustom: Boolean(params.isCustom),
      status: 'NOT_STARTED',
      isCompleted: false,
    })
    .returning();

  await syncProjectProgressFromMilestones(params.projectId);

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

export async function submitMilestoneByStudent(params) {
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
      status: 'SUBMITTED',
      submissionNotes: params.submissionNotes?.trim() || null,
      submittedAt: new Date(),
      isCompleted: false,
      updatedAt: new Date(),
    })
    .where(eq(projectMilestones.id, params.milestoneId))
    .returning();

  const advRows = await db
    .select({ userId: advisors.userId })
    .from(advisorAssignments)
    .innerJoin(advisors, eq(advisorAssignments.advisorId, advisors.id))
    .where(
      and(
        eq(advisorAssignments.projectId, milestone.projectId),
        eq(advisorAssignments.isActive, true)
      )
    );

  await notifyUsers({
    userIds: advRows.map((a) => a.userId),
    title: `Milestone Submitted: ${milestone.title}`,
    message: `${params.actor.fullName} submitted "${milestone.title}" for advisor review.`,
    category: 'SUBMISSION_RECEIVED',
    relatedEntityType: 'milestone',
    relatedEntityId: milestone.id,
  });

  await recordAuditLog({
    actor: params.actor,
    action: 'MILESTONE_SUBMITTED',
    entityType: 'milestone',
    entityId: milestone.id,
    previousValue: milestone.status,
    newValue: 'SUBMITTED',
  });

  return updated;
}

export async function reviewMilestoneByAdvisor(params) {
  const existing = await db
    .select()
    .from(projectMilestones)
    .where(eq(projectMilestones.id, params.milestoneId))
    .limit(1);
  if (existing.length === 0) return null;
  const milestone = existing[0];
  const isCompleted = params.status === 'COMPLETED';

  const [updated] = await db
    .update(projectMilestones)
    .set({
      status: params.status,
      reviewComments: params.reviewComments?.trim() || null,
      isCompleted,
      completedAt: isCompleted ? new Date() : null,
      completedByUserId: isCompleted ? params.actor.id : null,
      updatedAt: new Date(),
    })
    .where(eq(projectMilestones.id, params.milestoneId))
    .returning();

  const newProgress = await syncProjectProgressFromMilestones(milestone.projectId);
  const studentIds = await getProjectTeamStudentUserIds(milestone.projectId);

  await notifyUsers({
    userIds: studentIds,
    title:
      params.status === 'COMPLETED'
        ? `Milestone Approved: ${milestone.title}`
        : params.status === 'REVISION_REQUIRED'
        ? `Milestone Revision Required: ${milestone.title}`
        : `Milestone Updated: ${milestone.title}`,
    message: `${params.actor.fullName} updated "${milestone.title}" to ${params.status.replace('_', ' ')}.${params.reviewComments ? ` Note: ${params.reviewComments}` : ''}`,
    category:
      params.status === 'COMPLETED'
        ? 'MILESTONE_COMPLETED'
        : params.status === 'REVISION_REQUIRED'
        ? 'REVISION_REQUESTED'
        : 'SUBMISSION_REVIEWED',
    relatedEntityType: 'milestone',
    relatedEntityId: milestone.id,
  });

  await recordAuditLog({
    actor: params.actor,
    action: 'MILESTONE_REVIEWED',
    entityType: 'milestone',
    entityId: milestone.id,
    previousValue: milestone.status,
    newValue: `${params.status} (project progress: ${newProgress ?? '—'}%)`,
  });

  return { milestone: updated, progressPercentage: newProgress };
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
      status: 'COMPLETED',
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
  for (const pid of projectIds) {
    await syncProjectProgressFromMilestones(pid);
  }
}
