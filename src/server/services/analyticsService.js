import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.js';
import {
  advisorAssignments,
  advisors,
  defenses,
  departments,
  progressRecords,
  projectMilestones,
  projectRiskAssessments,
  projects,
  proposals,
  users,
} from '../../db/schema.js';
import { getPolicyMap, resolveInstitutionConfig } from './auditAndNotify.js';
import { getAccessibleProjectIds } from './projectAccess.js';
import { calculateAdvisorWorkload, PROJECT_STATUS_LABELS } from '../../utils/domainRules.js';

export async function getDepartmentAnalytics(filters = {}) {
  const [
    allDepts,
    allProjects,
    activeAdvisorAssigns,
    allAdvisors,
    allProposals,
    allDefenses,
    currentRisks,
    allMilestones,
    allProgress,
    policy,
  ] = await Promise.all([
    db.select().from(departments),
    db.select().from(projects),
    db
      .select({
        projectId: advisorAssignments.projectId,
        advisorId: advisorAssignments.advisorId,
      })
      .from(advisorAssignments)
      .where(eq(advisorAssignments.isActive, true)),
    db
      .select({
        id: advisors.id,
        fullName: users.fullName,
        departmentId: users.departmentId,
        teachingCreditHours: advisors.teachingCreditHours,
        maxTeamCapacity: advisors.maxTeamCapacity,
      })
      .from(advisors)
      .innerJoin(users, eq(advisors.userId, users.id)),
    db.select().from(proposals),
    db.select().from(defenses),
    db
      .select({
        projectId: projectRiskAssessments.projectId,
        riskLevel: projectRiskAssessments.riskLevel,
        riskScore: projectRiskAssessments.riskScore,
      })
      .from(projectRiskAssessments)
      .where(eq(projectRiskAssessments.isCurrent, true)),
    db.select().from(projectMilestones),
    db
      .select({
        projectId: progressRecords.projectId,
        completionPercent: progressRecords.completionPercent,
        recordedAt: progressRecords.recordedAt,
      })
      .from(progressRecords)
      .orderBy(progressRecords.recordedAt),
    getPolicyMap(),
  ]);

  const cfg = resolveInstitutionConfig(policy);
  const deptMap = new Map(allDepts.map((d) => [d.id, d]));
  const advisorByProject = new Map(activeAdvisorAssigns.map((a) => [a.projectId, a.advisorId]));
  const riskByProject = new Map(currentRisks.map((r) => [r.projectId, r]));
  const defenseByProject = new Map(allDefenses.map((d) => [d.projectId, d]));

  // Distinct dropdown options derived from DB
  const academicYears = [...new Set(allProjects.map((p) => p.academicYear))].sort();
  const semesters = [...new Set(allProjects.map((p) => p.semester))].sort();
  const programs = [...new Set(allProjects.map((p) => p.program))].sort();

  const filteredProjects = allProjects.filter((p) => {
    if (filters.academicYear && p.academicYear !== filters.academicYear) return false;
    if (filters.semester && p.semester !== filters.semester) return false;
    if (filters.departmentId && p.departmentId !== filters.departmentId) return false;
    if (filters.program && p.program !== filters.program) return false;
    if (filters.status && p.status !== filters.status) return false;
    const assignedAdvId = advisorByProject.get(p.id) ?? null;
    if (filters.advisorId && assignedAdvId !== filters.advisorId) return false;
    const risk = riskByProject.get(p.id)?.riskLevel ?? 'LOW';
    if (filters.health) {
      if (filters.health === 'AT_RISK') {
        if (risk !== 'HIGH' && risk !== 'CRITICAL') return false;
      } else if (risk !== filters.health) {
        return false;
      }
    }
    if (filters.defenseStatus) {
      const def = defenseByProject.get(p.id);
      if (filters.defenseStatus === 'UNSCHEDULED') {
        if (def && def.status !== 'CANCELLED') return false;
      } else if (!def || def.status !== filters.defenseStatus) {
        return false;
      }
    }
    return true;
  });

  const filteredIds = new Set(filteredProjects.map((p) => p.id));

  // KPI metrics
  const totalProjects = filteredProjects.length;
  const completedProjects = filteredProjects.filter((p) =>
    ['COMPLETED', 'DEFENSE_COMPLETED', 'ARCHIVED'].includes(p.status)
  ).length;
  const activeProjects = filteredProjects.filter(
    (p) => !['COMPLETED', 'ARCHIVED'].includes(p.status)
  ).length;
  const atRiskProjects = filteredProjects.filter((p) => {
    const r = riskByProject.get(p.id)?.riskLevel;
    return r === 'HIGH' || r === 'CRITICAL';
  }).length;
  const awaitingDefense = filteredProjects.filter((p) =>
    ['QUALIFIED_FOR_DEFENSE', 'AWAITING_DEFENSE_QUALIFICATION'].includes(p.status)
  ).length;
  const pendingProposals = allProposals.filter(
    (pr) =>
      filteredIds.has(pr.projectId) &&
      ['SUBMITTED', 'UNDER_REVIEW'].includes(pr.status)
  ).length;
  const unassignedProjects = filteredProjects.filter((p) => !advisorByProject.has(p.id)).length;

  // Projects by macro stage & status
  const statusMap = new Map();
  for (const p of filteredProjects) {
    statusMap.set(p.status, (statusMap.get(p.status) ?? 0) + 1);
  }
  const projectsByStatus = [...statusMap.entries()].map(([status, count]) => ({
    status,
    label: PROJECT_STATUS_LABELS[status] ?? status,
    count,
  }));

  // Grouped stages aligned with Analytics specification (Proposal, In Progress, Revision, Defense, Completed, Archived)
  const stageBuckets = [
    {
      stage: 'Proposal',
      count: filteredProjects.filter((p) =>
        ['TEAM_FORMATION', 'PROPOSAL_SUBMITTED', 'PROPOSAL_UNDER_REVIEW', 'PROPOSAL_APPROVED', 'PROPOSAL_REJECTED'].includes(p.status)
      ).length,
    },
    {
      stage: 'In Progress',
      count: filteredProjects.filter((p) =>
        ['ADVISOR_ASSIGNED', 'IN_PROGRESS', 'PLAGIARISM_CHECK'].includes(p.status)
      ).length,
    },
    {
      stage: 'Revision',
      count: filteredProjects.filter((p) =>
        ['REVISION_REQUIRED', 'NOT_QUALIFIED'].includes(p.status)
      ).length,
    },
    {
      stage: 'Defense',
      count: filteredProjects.filter((p) =>
        ['AWAITING_DEFENSE_QUALIFICATION', 'QUALIFIED_FOR_DEFENSE', 'DEFENSE_SCHEDULED'].includes(p.status)
      ).length,
    },
    {
      stage: 'Completed',
      count: filteredProjects.filter((p) =>
        ['DEFENSE_COMPLETED', 'COMPLETED'].includes(p.status)
      ).length,
    },
    {
      stage: 'Archived',
      count: filteredProjects.filter((p) => p.status === 'ARCHIVED').length,
    },
  ];

  // Health breakdown
  let lowCount = 0;
  let mediumCount = 0;
  let highCount = 0;
  let criticalCount = 0;
  for (const p of filteredProjects) {
    const level = riskByProject.get(p.id)?.riskLevel ?? 'LOW';
    if (level === 'CRITICAL') criticalCount += 1;
    else if (level === 'HIGH') highCount += 1;
    else if (level === 'MEDIUM') mediumCount += 1;
    else lowCount += 1;
  }

  const projectHealthDistribution = [
    { level: 'LOW', label: 'On Track', count: lowCount },
    { level: 'MEDIUM', label: 'Needs Attention', count: mediumCount },
    { level: 'HIGH', label: 'At Risk', count: highCount },
    { level: 'CRITICAL', label: 'Critical', count: criticalCount },
  ];

  const hasProjectFilter = Boolean(
    filters.academicYear ||
      filters.semester ||
      filters.program ||
      filters.status ||
      filters.health ||
      filters.defenseStatus
  );

  // Supervisor workload across filtered scope (or department)
  const supervisorWorkload = allAdvisors
    .filter((a) => (!filters.departmentId || a.departmentId === filters.departmentId) && (!filters.advisorId || a.id === filters.advisorId))
    .map((a) => {
      const assignedToAdv = activeAdvisorAssigns.filter(
        (x) => x.advisorId === a.id && (!hasProjectFilter || filteredIds.has(x.projectId))
      );
      const count = assignedToAdv.length;
      const teamCapacityPercent = Math.round((count / Math.max(1, a.maxTeamCapacity)) * 100);
      const workload = calculateAdvisorWorkload(
        a.teachingCreditHours,
        count,
        a.maxTeamCapacity,
        cfg.workloadConfig
      );
      const dept = a.departmentId ? deptMap.get(a.departmentId) : null;
      return {
        advisorId: a.id,
        fullName: a.fullName,
        departmentCode: dept?.code ?? '—',
        departmentName: dept?.name ?? 'Unknown',
        teamsAssigned: count,
        maxCapacity: a.maxTeamCapacity,
        teamCapacityPercent,
        teachingCreditHours: workload.teachingCreditHours,
        supervisionCreditHours: workload.supervisionCreditHours,
        totalCreditHours: workload.totalCreditHours,
        creditUtilizationPercent: workload.utilizationPercent,
        isOverloaded: workload.isOverloaded,
      };
    });

  // Department comparison
  const departmentComparison = allDepts
    .filter((d) => !filters.departmentId || d.id === filters.departmentId)
    .map((d) => {
      const deptProjs = filteredProjects.filter((p) => p.departmentId === d.id);
      const deptCompleted = deptProjs.filter((p) =>
        ['COMPLETED', 'DEFENSE_COMPLETED', 'ARCHIVED'].includes(p.status)
      ).length;
      const deptActive = deptProjs.filter((p) => !['COMPLETED', 'ARCHIVED'].includes(p.status)).length;
      const deptAtRisk = deptProjs.filter((p) => {
        const lvl = riskByProject.get(p.id)?.riskLevel;
        return lvl === 'HIGH' || lvl === 'CRITICAL';
      }).length;
      const avgProgress =
        deptProjs.length > 0
          ? Math.round(deptProjs.reduce((acc, p) => acc + p.progressPercentage, 0) / deptProjs.length)
          : 0;
      return {
        departmentId: d.id,
        code: d.code,
        name: d.name,
        totalProjects: deptProjs.length,
        activeProjects: deptActive,
        completedProjects: deptCompleted,
        atRiskProjects: deptAtRisk,
        avgProgressPercent: avgProgress,
      };
    });

  // Completion rate trend by month (from progress records & milestone completions)
  const scopedProgress = allProgress.filter((pr) => filteredIds.has(pr.projectId));
  const monthBuckets = new Map();
  for (const pr of scopedProgress) {
    const month = pr.recordedAt.toISOString().slice(0, 7);
    const cur = monthBuckets.get(month) ?? { sum: 0, count: 0 };
    cur.sum += pr.completionPercent;
    cur.count += 1;
    monthBuckets.set(month, cur);
  }
  const scopedMilestones = allMilestones.filter((m) => filteredIds.has(m.projectId));
  const milestoneDoneRate =
    scopedMilestones.length > 0
      ? Math.round(
          (scopedMilestones.filter((m) => m.isCompleted).length / scopedMilestones.length) * 100
        )
      : 0;

  const avgProgressPercent =
    filteredProjects.length > 0
      ? Math.round(
          filteredProjects.reduce((acc, p) => acc + p.progressPercentage, 0) / filteredProjects.length
        )
      : 0;

  const completionTrends =
    monthBuckets.size > 0
      ? [...monthBuckets.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([period, data]) => ({
            period,
            avgCompletion: Math.round(data.sum / data.count),
            updatesLogged: data.count,
          }))
      : [
          {
            period: 'Current Cycle',
            avgCompletion: avgProgressPercent,
            updatesLogged: filteredProjects.length,
          },
        ];

  return {
    kpis: {
      totalProjects,
      activeProjects,
      completedProjects,
      atRiskProjects,
      awaitingDefense,
      pendingProposals,
      unassignedProjects,
      avgProgressPercent,
      milestoneCompletionRate: milestoneDoneRate,
    },
    projectsByStage: stageBuckets,
    projectsByStatus,
    projectHealthDistribution,
    supervisorWorkload,
    completionTrends,
    departmentComparison,
    filterOptions: {
      academicYears,
      semesters,
      departments: allDepts,
      programs,
      advisors: allAdvisors.map((a) => ({ id: a.id, fullName: a.fullName })),
    },
  };
}

export async function getProjectHealthAnalytics(user) {
  const accessibleIds = await getAccessibleProjectIds(user);

  // SQL aggregation on project_risk_assessments + projects
  const rows = await db
    .select({
      riskLevel: projectRiskAssessments.riskLevel,
      projectId: projects.id,
      departmentId: projects.departmentId,
      departmentName: departments.name,
      departmentCode: departments.code,
      riskScore: projectRiskAssessments.riskScore,
    })
    .from(projectRiskAssessments)
    .innerJoin(projects, eq(projectRiskAssessments.projectId, projects.id))
    .innerJoin(departments, eq(projects.departmentId, departments.id))
    .where(eq(projectRiskAssessments.isCurrent, true));

  const scoped = accessibleIds === null ? rows : rows.filter((r) => accessibleIds.includes(r.projectId));

  const byRisk = {
    LOW: 0,
    MEDIUM: 0,
    HIGH: 0,
    CRITICAL: 0,
  };
  for (const r of scoped) {
    if (r.riskLevel in byRisk) {
      byRisk[r.riskLevel] += 1;
    }
  }

  const total = scoped.length;
  const avgRiskScore =
    total > 0 ? Math.round(scoped.reduce((acc, r) => acc + r.riskScore, 0) / total) : 0;

  return {
    total,
    avgRiskScore,
    onTrack: byRisk.LOW,
    attention: byRisk.MEDIUM,
    atRisk: byRisk.HIGH + byRisk.CRITICAL,
    breakdown: [
      { level: 'LOW', label: 'On Track', count: byRisk.LOW, percent: total ? Math.round((byRisk.LOW / total) * 100) : 0 },
      { level: 'MEDIUM', label: 'Needs Attention', count: byRisk.MEDIUM, percent: total ? Math.round((byRisk.MEDIUM / total) * 100) : 0 },
      { level: 'HIGH', label: 'At Risk', count: byRisk.HIGH, percent: total ? Math.round((byRisk.HIGH / total) * 100) : 0 },
      { level: 'CRITICAL', label: 'Critical', count: byRisk.CRITICAL, percent: total ? Math.round((byRisk.CRITICAL / total) * 100) : 0 },
    ],
  };
}

// Unused sql import keep clean if extended; let's verify clean exports
export { and, desc, sql };
