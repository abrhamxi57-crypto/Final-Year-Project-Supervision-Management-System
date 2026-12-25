import { and, eq, inArray } from 'drizzle-orm';
import { db } from '../../db/index.js';
import {
  advisorAssignments,
  examinerAssignments,
  projects,
  teamMembers,
} from '../../db/schema.js';
import { canViewExaminerIdentity } from '../../utils/domainRules.js';

export function canUserViewExaminers(
  user,
  options = {}
) {
  return canViewExaminerIdentity({
    viewerRole: user.role,
    viewerExaminerId: user.examinerId,
    targetExaminerId: options.targetExaminerId,
    revealExaminerAfterDefense: options.revealExaminerAfterDefense,
    supervisorCanViewExaminer: options.supervisorCanViewExaminer,
    defenseStatus: options.defenseStatus,
  });
}

/**
 * Returns the departmentId scope for a DEPARTMENT_HEAD when enforcing FR-87.
 * Falls back to null (college-wide access) only if the user record has no department assigned.
 */
export function getHeadDepartmentScope(user) {
  if (!user || user.role !== 'DEPARTMENT_HEAD') return null;
  return user.departmentId ?? null;
}

/**
 * Returns the list of project IDs that the authenticated user is authorized to access.
 * Returns null for DEPARTMENT_HEAD (indicating full departmental access).
 */
export async function getAccessibleProjectIds(user) {
  if (user.role === 'DEPARTMENT_HEAD') {
    if (user.departmentId) {
      const deptProjects = await db
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.departmentId, user.departmentId));
      return deptProjects.map((p) => p.id);
    }
    return null;
  }

  if (user.role === 'STUDENT') {
    if (!user.studentId) return [];
    const memberRows = await db
      .select({ teamId: teamMembers.teamId })
      .from(teamMembers)
      .where(eq(teamMembers.studentId, user.studentId));
    if (memberRows.length === 0) return [];
    const teamIds = memberRows.map((r) => r.teamId);
    const projRows = await db
      .select({ id: projects.id })
      .from(projects)
      .where(inArray(projects.teamId, teamIds));
    return projRows.map((p) => p.id);
  }

  if (user.role === 'ADVISOR') {
    if (!user.advisorId) return [];
    const assigns = await db
      .select({ projectId: advisorAssignments.projectId })
      .from(advisorAssignments)
      .where(
        and(
          eq(advisorAssignments.advisorId, user.advisorId),
          eq(advisorAssignments.isActive, true)
        )
      );
    return [...new Set(assigns.map((a) => a.projectId))];
  }

  if (user.role === 'EXAMINER') {
    if (!user.examinerId) return [];
    const assigns = await db
      .select({ projectId: examinerAssignments.projectId })
      .from(examinerAssignments)
      .where(
        and(
          eq(examinerAssignments.examinerId, user.examinerId),
          eq(examinerAssignments.isActive, true)
        )
      );
    return [...new Set(assigns.map((a) => a.projectId))];
  }

  return [];
}

export async function canAccessProject(user, projectId) {
  const allowed = await getAccessibleProjectIds(user);
  if (allowed === null) return true;
  return allowed.includes(projectId);
}
