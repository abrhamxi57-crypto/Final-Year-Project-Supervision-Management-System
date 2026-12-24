import { desc, eq, inArray } from 'drizzle-orm';
import { db } from '../../db/index.js';
import {
  advisorAssignments,
  advisors,
  defenses,
  departments,
  documentVersions,
  progressRecords,
  projectDocuments,
  projectMilestones,
  projectRiskAssessments,
  projectTeams,
  projects,
  proposals,
  students,
  supervisionMeetings,
  teamMembers,
  users,
} from '../../db/schema.js';
import {
  getPolicyMap,
  notifyUsers,
  recordAuditLog,
  resolveInstitutionConfig,
} from './auditAndNotify.js';
import { getAccessibleProjectIds } from './projectAccess.js';
import {
  evaluateProjectHealth,
} from '../../utils/domainRules.js';

export async function recalculateProjectHealth(options = {}) {
  const referenceDate = options.referenceDate ?? new Date();
  const policy = await getPolicyMap();
  const config = resolveInstitutionConfig(policy);

  const [
    allProjects,
    allMilestones,
    allMeetings,
    allDocs,
    allVersions,
    allProgress,
    allProposals,
    allDefenses,
    allAdvisorAssigns,
    currentRiskRows,
  ] = await Promise.all([
    options.projectIds && options.projectIds.length > 0
      ? db.select().from(projects).where(inArray(projects.id, options.projectIds))
      : db.select().from(projects),
    db.select().from(projectMilestones),
    db
      .select()
      .from(supervisionMeetings)
      .orderBy(desc(supervisionMeetings.meetingDate)),
    db.select().from(projectDocuments),
    db
      .select({
        documentId: documentVersions.documentId,
        uploadedAt: documentVersions.uploadedAt,
      })
      .from(documentVersions)
      .orderBy(desc(documentVersions.uploadedAt)),
    db
      .select({
        projectId: progressRecords.projectId,
        recordedAt: progressRecords.recordedAt,
      })
      .from(progressRecords)
      .orderBy(desc(progressRecords.recordedAt)),
    db
      .select({
        projectId: proposals.projectId,
        submittedAt: proposals.submittedAt,
      })
      .from(proposals)
      .orderBy(desc(proposals.submittedAt)),
    db.select().from(defenses),
    db
      .select({
        projectId: advisorAssignments.projectId,
        advisorId: advisors.id,
        advisorUserId: advisors.userId,
      })
      .from(advisorAssignments)
      .innerJoin(advisors, eq(advisorAssignments.advisorId, advisors.id))
      .where(eq(advisorAssignments.isActive, true)),
    db
      .select()
      .from(projectRiskAssessments)
      .where(eq(projectRiskAssessments.isCurrent, true)),
  ]);

  if (allProjects.length === 0) {
    return { assessed: 0, highOrCritical: 0 };
  }

  const milestonesByProject = new Map();
  for (const m of allMilestones) {
    const arr = milestonesByProject.get(m.projectId) ?? [];
    arr.push(m);
    milestonesByProject.set(m.projectId, arr);
  }

  const latestMeetingByProject = new Map();
  for (const m of allMeetings) {
    if (m.status === 'CANCELLED') continue;
    if (!latestMeetingByProject.has(m.projectId)) {
      latestMeetingByProject.set(m.projectId, m.meetingDate);
    }
  }

  const docProjectMap = new Map(allDocs.map((d) => [d.id, d.projectId]));
  const openRevisionByProject = new Set();
  for (const d of allDocs) {
    if (d.reviewStatus === 'REVISION_REQUIRED') {
      openRevisionByProject.add(d.projectId);
    }
  }

  const latestSubmissionByProject = new Map();
  for (const v of allVersions) {
    const pid = docProjectMap.get(v.documentId);
    if (pid && !latestSubmissionByProject.has(pid)) {
      latestSubmissionByProject.set(pid, v.uploadedAt);
    }
  }

  const latestProgressByProject = new Map();
  for (const pr of allProgress) {
    if (!latestProgressByProject.has(pr.projectId)) {
      latestProgressByProject.set(pr.projectId, pr.recordedAt);
    }
  }

  const latestProposalByProject = new Map();
  for (const p of allProposals) {
    if (!latestProposalByProject.has(p.projectId)) {
      latestProposalByProject.set(p.projectId, p.submittedAt);
    }
  }

  const defenseByProject = new Map();
  for (const d of allDefenses) {
    if (d.status !== 'CANCELLED' && !defenseByProject.has(d.projectId)) {
      defenseByProject.set(d.projectId, d.defenseDate);
    }
  }

  const advisorByProject = new Map();
  for (const a of allAdvisorAssigns) {
    advisorByProject.set(a.projectId, a.advisorUserId);
  }

  const prevRiskByProject = new Map(currentRiskRows.map((r) => [r.projectId, r]));

  let studentUsersByTeam = new Map();
  let headUserIds = [];
  if (options.emitNotifications) {
    const [teamStu, heads] = await Promise.all([
      db
        .select({ teamId: teamMembers.teamId, userId: students.userId })
        .from(teamMembers)
        .innerJoin(students, eq(teamMembers.studentId, students.id)),
      db.select({ id: users.id }).from(users).where(eq(users.role, 'DEPARTMENT_HEAD')),
    ]);
    for (const s of teamStu) {
      const list = studentUsersByTeam.get(s.teamId) ?? [];
      list.push(s.userId);
      studentUsersByTeam.set(s.teamId, list);
    }
    headUserIds = heads.map((h) => h.id);
  }

  const todayYmd = referenceDate.toISOString().slice(0, 10);
  let highOrCritical = 0;

  for (const proj of allProjects) {
    const result = evaluateProjectHealth(
      {
        projectId: proj.id,
        status: proj.status,
        progressPercentage: proj.progressPercentage,
        defenseQualificationStatus: proj.defenseQualificationStatus,
        hasAdvisor: advisorByProject.has(proj.id),
        createdAt: proj.createdAt,
        updatedAt: proj.updatedAt,
        lastMeetingDate: latestMeetingByProject.get(proj.id) ?? null,
        lastSubmissionAt: latestSubmissionByProject.get(proj.id) ?? null,
        lastProgressAt: latestProgressByProject.get(proj.id) ?? null,
        proposalSubmittedAt: latestProposalByProject.get(proj.id) ?? null,
        hasOpenRevisionDocument: openRevisionByProject.has(proj.id),
        scheduledDefenseDate: defenseByProject.get(proj.id) ?? null,
        milestones: (milestonesByProject.get(proj.id) ?? []).map((m) => ({
          title: m.title,
          milestoneType: m.milestoneType,
          dueDate: m.dueDate,
          isCompleted: m.isCompleted,
        })),
      },
      config.riskConfig,
      referenceDate
    );

    if (result.riskLevel === 'HIGH' || result.riskLevel === 'CRITICAL') {
      highOrCritical += 1;
    }

    const reasonsJson = JSON.stringify(result.reasons);
    const factorsJson = JSON.stringify(result.factors);
    const prev = prevRiskByProject.get(proj.id);

    const changed =
      !prev ||
      prev.riskScore !== result.riskScore ||
      prev.riskLevel !== result.riskLevel ||
      prev.reasonsJson !== reasonsJson ||
      prev.recommendedAction !== result.recommendedAction;

    if (changed) {
      await db.transaction(async (tx) => {
        if (prev) {
          await tx
            .update(projectRiskAssessments)
            .set({ isCurrent: false })
            .where(eq(projectRiskAssessments.projectId, proj.id));
        }
        await tx.insert(projectRiskAssessments).values({
          projectId: proj.id,
          riskScore: result.riskScore,
          riskLevel: result.riskLevel,
          reasonsJson,
          factorsJson,
          recommendedAction: result.recommendedAction,
          summary: result.summary,
          isCurrent: true,
        });
      });
    }

    const escalatedToHighRisk =
      (result.riskLevel === 'HIGH' || result.riskLevel === 'CRITICAL') &&
      (!prev || prev.riskLevel !== result.riskLevel);

    if (options.emitNotifications && escalatedToHighRisk) {
      const recipients = [
        ...(studentUsersByTeam.get(proj.teamId) ?? []),
        ...(advisorByProject.get(proj.id) ? [advisorByProject.get(proj.id)] : []),
        ...headUserIds,
      ];
      await notifyUsers({
        userIds: recipients,
        title: `Project At ${result.riskLevel} Risk: ${proj.projectCode}`,
        message: `${proj.projectCode} ("${proj.title}") flagged ${result.riskLevel} risk (score ${result.riskScore}). ${result.reasons[0] || result.summary}`,
        category: 'PROJECT_AT_RISK',
        relatedEntityType: 'project',
        relatedEntityId: proj.id,
        dedupeKey: `project-risk:${proj.id}:${result.riskLevel}:${todayYmd}`,
      });

      await recordAuditLog({
        actor: null,
        action: 'PROJECT_MARKED_AT_RISK',
        entityType: 'project',
        entityId: proj.id,
        previousValue: prev?.riskLevel ?? 'NONE',
        newValue: `${result.riskLevel} (score ${result.riskScore}) — ${result.reasons[0] ?? ''}`,
      });
    }
  }

  return { assessed: allProjects.length, highOrCritical };
}

export async function getScopedProjectHealth(
  user,
  filters = {}
) {
  const accessibleIds = await getAccessibleProjectIds(user);

  const missingHealth = await db
    .select({ id: projects.id })
    .from(projects);
  const existingCurrent = await db
    .select({ projectId: projectRiskAssessments.projectId })
    .from(projectRiskAssessments)
    .where(eq(projectRiskAssessments.isCurrent, true));
  const assessedIds = new Set(existingCurrent.map((r) => r.projectId));
  const missingIds = missingHealth.filter((p) => !assessedIds.has(p.id)).map((p) => p.id);

  if (missingIds.length > 0) {
    await recalculateProjectHealth({ projectIds: missingIds, emitNotifications: false });
  }

  const [riskRows, advisorRows] = await Promise.all([
    db
      .select({
        projectId: projects.id,
        projectCode: projects.projectCode,
        projectTitle: projects.title,
        teamCode: projectTeams.teamCode,
        teamName: projectTeams.name,
        departmentId: projects.departmentId,
        departmentName: departments.name,
        departmentCode: departments.code,
        academicYear: projects.academicYear,
        semester: projects.semester,
        program: projects.program,
        status: projects.status,
        progressPercentage: projects.progressPercentage,
        riskScore: projectRiskAssessments.riskScore,
        riskLevel: projectRiskAssessments.riskLevel,
        reasonsJson: projectRiskAssessments.reasonsJson,
        factorsJson: projectRiskAssessments.factorsJson,
        recommendedAction: projectRiskAssessments.recommendedAction,
        summary: projectRiskAssessments.summary,
        assessedAt: projectRiskAssessments.assessedAt,
      })
      .from(projectRiskAssessments)
      .innerJoin(projects, eq(projectRiskAssessments.projectId, projects.id))
      .innerJoin(projectTeams, eq(projects.teamId, projectTeams.id))
      .innerJoin(departments, eq(projects.departmentId, departments.id))
      .where(eq(projectRiskAssessments.isCurrent, true))
      .orderBy(desc(projectRiskAssessments.riskScore), projects.projectCode),
    db
      .select({
        projectId: advisorAssignments.projectId,
        fullName: users.fullName,
      })
      .from(advisorAssignments)
      .innerJoin(advisors, eq(advisorAssignments.advisorId, advisors.id))
      .innerJoin(users, eq(advisors.userId, users.id))
      .where(eq(advisorAssignments.isActive, true)),
  ]);

  const advisorMap = new Map(advisorRows.map((a) => [a.projectId, a.fullName]));

  const scoped = riskRows
    .filter((row) => {
      if (accessibleIds !== null && !accessibleIds.includes(row.projectId)) return false;
      if (filters.projectId && row.projectId !== filters.projectId) return false;
      if (filters.departmentId && row.departmentId !== filters.departmentId) return false;
      return true;
    })
    .map((row) => {
      let reasons = [];
      let factors = {};
      try {
        reasons = JSON.parse(row.reasonsJson);
      } catch {
        reasons = [];
      }
      try {
        factors = JSON.parse(row.factorsJson);
      } catch {
        factors = {};
      }
      return {
        projectId: row.projectId,
        projectCode: row.projectCode,
        projectTitle: row.projectTitle,
        teamCode: row.teamCode,
        teamName: row.teamName,
        departmentId: row.departmentId,
        departmentName: row.departmentName,
        departmentCode: row.departmentCode,
        academicYear: row.academicYear,
        semester: row.semester,
        program: row.program,
        status: row.status,
        progressPercentage: row.progressPercentage,
        advisorName: advisorMap.get(row.projectId) ?? null,
        riskScore: row.riskScore,
        riskLevel: row.riskLevel,
        summary: row.summary,
        reasons,
        recommendedAction: row.recommendedAction,
        factors,
        assessedAt: row.assessedAt.toISOString(),
      };
    });

  const low = scoped.filter((a) => a.riskLevel === 'LOW').length;
  const medium = scoped.filter((a) => a.riskLevel === 'MEDIUM').length;
  const high = scoped.filter((a) => a.riskLevel === 'HIGH').length;
  const critical = scoped.filter((a) => a.riskLevel === 'CRITICAL').length;

  const filtered = scoped.filter((a) => {
    if (filters.riskLevel && filters.riskLevel !== 'ALL' && a.riskLevel !== filters.riskLevel) {
      return false;
    }
    if (filters.bucket === 'on_track') return a.riskLevel === 'LOW';
    if (filters.bucket === 'attention') return a.riskLevel === 'MEDIUM';
    if (filters.bucket === 'at_risk') {
      return a.riskLevel === 'HIGH' || a.riskLevel === 'CRITICAL';
    }
    return true;
  });

  return {
    assessments: filtered,
    summary: {
      total: scoped.length,
      onTrack: low,
      attention: medium,
      atRisk: high + critical,
      low,
      medium,
      high,
      critical,
    },
  };
}
