import { Router } from 'express';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.js';
import { projectMilestones } from '../../db/schema.js';
import {
  requireAuth,
  requireRole,
} from '../middleware/auth.js';
import { canAccessProject } from '../services/projectAccess.js';
import {
  completeMilestone,
  createMilestoneRecord,
  getScopedMilestonesWithDeadlines,
  reviewMilestoneByAdvisor,
  submitMilestoneByStudent,
} from '../services/deadlineService.js';
import {
  getScopedProjectHealth,
  recalculateProjectHealth,
} from '../services/projectHealthService.js';
import { recordAuditLog } from '../services/auditAndNotify.js';
import { MILESTONE_TYPES } from '../../utils/domainRules.js';

export const healthAndDeadlineRoutes = Router();

// ======================== EARLY WARNING & PROJECT HEALTH ========================
healthAndDeadlineRoutes.get('/projects/health', requireAuth, async (req, res) => {
  try {
    const riskLevel = req.query.riskLevel ? String(req.query.riskLevel).toUpperCase() : null;
    const bucket = req.query.bucket
      ? (String(req.query.bucket).toLowerCase())
      : null;
    const departmentId = req.query.departmentId ? Number(req.query.departmentId) : null;

    const data = await getScopedProjectHealth(req.authUser, {
      riskLevel,
      bucket,
      departmentId,
    });
    return res.json(data);
  } catch (error) {
    console.error('Project health query failed:', error);
    return res.status(500).json({ error: 'Unable to load project health assessments.' });
  }
});

healthAndDeadlineRoutes.get('/projects/at-risk', requireAuth, async (req, res) => {
  try {
    const includeAttention = req.query.includeAttention === 'true';
    const data = await getScopedProjectHealth(req.authUser, {});
    const filtered = data.assessments.filter((a) =>
      includeAttention
        ? a.riskLevel !== 'LOW'
        : a.riskLevel === 'HIGH' || a.riskLevel === 'CRITICAL'
    );
    return res.json({
      assessments: filtered,
      summary: data.summary,
    });
  } catch (error) {
    console.error('At-risk projects query failed:', error);
    return res.status(500).json({ error: 'Unable to load at-risk projects.' });
  }
});

healthAndDeadlineRoutes.get('/projects/:id/health', requireAuth, async (req, res) => {
  const projectId = Number(req.params.id);
  if (!Number.isInteger(projectId) || projectId <= 0) {
    return res.status(400).json({ error: 'Invalid project ID.' });
  }
  try {
    const allowed = await canAccessProject(req.authUser, projectId);
    if (!allowed) {
      return res.status(403).json({ error: 'Not authorized to inspect health for this project.' });
    }
    const data = await getScopedProjectHealth(req.authUser, { projectId });
    if (data.assessments.length === 0) {
      return res.status(404).json({ error: 'Project health record not found.' });
    }
    const milestonesData = await getScopedMilestonesWithDeadlines(req.authUser, { projectId });
    return res.json({
      assessment: data.assessments[0],
      milestones: milestonesData.milestones,
    });
  } catch (error) {
    console.error('Single project health query failed:', error);
    return res.status(500).json({ error: 'Unable to load project health.' });
  }
});

healthAndDeadlineRoutes.post(
  '/projects/health/recalculate',
  requireAuth,
  requireRole('DEPARTMENT_HEAD', 'ADVISOR'),
  async (_req, res) => {
    try {
      const result = await recalculateProjectHealth({ emitNotifications: true });
      return res.json({ ok: true, ...result });
    } catch (error) {
      console.error('Project health recalculation failed:', error);
      return res.status(500).json({ error: 'Unable to recalculate project health.' });
    }
  }
);

// ======================== AUTOMATED DEADLINES & MILESTONES ========================
healthAndDeadlineRoutes.get('/deadlines/upcoming', requireAuth, async (req, res) => {
  try {
    const projectId = req.query.projectId ? Number(req.query.projectId) : null;
    const includeOverdue = req.query.includeOverdue === 'true';
    const data = await getScopedMilestonesWithDeadlines(req.authUser, {
      projectId,
      deadlineStatus: 'OPEN',
    });
    const list = includeOverdue
      ? data.milestones
      : data.milestones.filter((m) => !m.isOverdue);
    return res.json({
      deadlines: list,
      summary: data.summary,
      warningConfig: data.warningConfig,
    });
  } catch (error) {
    console.error('Upcoming deadlines query failed:', error);
    return res.status(500).json({ error: 'Unable to load upcoming deadlines.' });
  }
});

healthAndDeadlineRoutes.get('/deadlines/overdue', requireAuth, async (req, res) => {
  try {
    const projectId = req.query.projectId ? Number(req.query.projectId) : null;
    const data = await getScopedMilestonesWithDeadlines(req.authUser, {
      projectId,
      deadlineStatus: 'OVERDUE',
    });
    return res.json({
      deadlines: data.milestones,
      summary: data.summary,
      warningConfig: data.warningConfig,
    });
  } catch (error) {
    console.error('Overdue deadlines query failed:', error);
    return res.status(500).json({ error: 'Unable to load overdue deadlines.' });
  }
});

healthAndDeadlineRoutes.get('/milestones', requireAuth, async (req, res) => {
  try {
    const projectId = req.query.projectId ? Number(req.query.projectId) : null;
    const deadlineStatus = req.query.status
      ? (String(req.query.status).toUpperCase())
      : 'ALL';
    const milestoneType = req.query.milestoneType ? String(req.query.milestoneType) : null;

    const data = await getScopedMilestonesWithDeadlines(req.authUser, {
      projectId,
      deadlineStatus,
      milestoneType,
    });
    return res.json(data);
  } catch (error) {
    console.error('Milestones query failed:', error);
    return res.status(500).json({ error: 'Unable to load milestones.' });
  }
});

const createMilestoneSchema = z.object({
  projectId: z.number().int().positive(),
  milestoneType: z.enum(MILESTONE_TYPES),
  title: z.string().min(3).max(160),
  description: z.string().max(600).optional().nullable(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Due date must be YYYY-MM-DD.'),
  weightPercent: z.number().min(0).max(100).optional(),
  isCustom: z.boolean().optional(),
});

healthAndDeadlineRoutes.post(
  '/milestones',
  requireAuth,
  requireRole('DEPARTMENT_HEAD', 'ADVISOR'),
  async (req, res) => {
    const parsed = createMilestoneSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid milestone data.' });
    }
    try {
      const allowed = await canAccessProject(req.authUser, parsed.data.projectId);
      if (!allowed) {
        return res.status(403).json({ error: 'Not authorized to manage milestones for this project.' });
      }
      const created = await createMilestoneRecord({
        projectId: parsed.data.projectId,
        milestoneType: parsed.data.milestoneType,
        title: parsed.data.title,
        description: parsed.data.description,
        dueDate: parsed.data.dueDate,
        weightPercent: parsed.data.weightPercent,
        isCustom: parsed.data.isCustom ?? parsed.data.milestoneType === 'CUSTOM',
        actor: req.authUser,
      });
      await recalculateProjectHealth({
        projectIds: [parsed.data.projectId],
        emitNotifications: false,
      });
      return res.status(201).json({ milestone: created });
    } catch (error) {
      console.error('Milestone creation failed:', error);
      return res.status(500).json({ error: 'Unable to create milestone.' });
    }
  }
);

const updateMilestoneSchema = z.object({
  title: z.string().min(3).max(160).optional(),
  description: z.string().max(600).optional().nullable(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Due date must be YYYY-MM-DD.').optional(),
  isCompleted: z.boolean().optional(),
});

healthAndDeadlineRoutes.put(
  '/milestones/:id',
  requireAuth,
  requireRole('DEPARTMENT_HEAD', 'ADVISOR'),
  async (req, res) => {
    const milestoneId = Number(req.params.id);
    if (!Number.isInteger(milestoneId) || milestoneId <= 0) {
      return res.status(400).json({ error: 'Invalid milestone ID.' });
    }
    const parsed = updateMilestoneSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update data.' });
    }
    try {
      const existing = await db
        .select()
        .from(projectMilestones)
        .where(eq(projectMilestones.id, milestoneId))
        .limit(1);
      if (existing.length === 0) {
        return res.status(404).json({ error: 'Milestone not found.' });
      }
      const allowed = await canAccessProject(req.authUser, existing[0].projectId);
      if (!allowed) {
        return res.status(403).json({ error: 'Not authorized to update this milestone.' });
      }

      if (parsed.data.isCompleted !== undefined && parsed.data.isCompleted !== existing[0].isCompleted) {
        await completeMilestone({
          milestoneId,
          isCompleted: parsed.data.isCompleted,
          actor: req.authUser,
        });
      }

      const [updated] = await db
        .update(projectMilestones)
        .set({
          ...(parsed.data.title ? { title: parsed.data.title.trim() } : {}),
          ...(parsed.data.description !== undefined
            ? { description: parsed.data.description?.trim() || null }
            : {}),
          ...(parsed.data.dueDate ? { dueDate: parsed.data.dueDate } : {}),
          updatedAt: new Date(),
        })
        .where(eq(projectMilestones.id, milestoneId))
        .returning();

      await recordAuditLog({
        actor: req.authUser,
        action: 'MILESTONE_UPDATED',
        entityType: 'milestone',
        entityId: milestoneId,
        previousValue: existing[0].dueDate,
        newValue: `${updated.title} (due ${updated.dueDate})`,
      });

      await recalculateProjectHealth({
        projectIds: [existing[0].projectId],
        emitNotifications: false,
      });

      return res.json({ milestone: updated });
    } catch (error) {
      console.error('Milestone update failed:', error);
      return res.status(500).json({ error: 'Unable to update milestone.' });
    }
  }
);

healthAndDeadlineRoutes.patch(
  '/milestones/:id/complete',
  requireAuth,
  requireRole('DEPARTMENT_HEAD', 'ADVISOR'),
  async (req, res) => {
    const milestoneId = Number(req.params.id);
    if (!Number.isInteger(milestoneId) || milestoneId <= 0) {
      return res.status(400).json({ error: 'Invalid milestone ID.' });
    }
    const isCompleted = req.body?.isCompleted !== false;
    try {
      const existing = await db
        .select()
        .from(projectMilestones)
        .where(eq(projectMilestones.id, milestoneId))
        .limit(1);
      if (existing.length === 0) {
        return res.status(404).json({ error: 'Milestone not found.' });
      }
      const allowed = await canAccessProject(req.authUser, existing[0].projectId);
      if (!allowed) {
        return res.status(403).json({ error: 'Not authorized to modify this milestone.' });
      }
      const updated = await completeMilestone({
        milestoneId,
        isCompleted,
        actor: req.authUser,
      });
      await recalculateProjectHealth({
        projectIds: [existing[0].projectId],
        emitNotifications: false,
      });
      return res.json({ milestone: updated });
    } catch (error) {
      console.error('Milestone completion failed:', error);
      return res.status(500).json({ error: 'Unable to update milestone completion.' });
    }
  }
);

const submitMilestoneSchema = z.object({
  submissionNotes: z.string().max(1500).optional().nullable(),
});

// SRS FR-96: Student submits a milestone deliverable for advisor approval
healthAndDeadlineRoutes.patch(
  '/milestones/:id/submit',
  requireAuth,
  requireRole('STUDENT'),
  async (req, res) => {
    const milestoneId = Number(req.params.id);
    if (!Number.isInteger(milestoneId) || milestoneId <= 0) {
      return res.status(400).json({ error: 'Invalid milestone ID.' });
    }
    const parsed = submitMilestoneSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid submission notes.' });
    }
    try {
      const existing = await db
        .select()
        .from(projectMilestones)
        .where(eq(projectMilestones.id, milestoneId))
        .limit(1);
      if (existing.length === 0) {
        return res.status(404).json({ error: 'Milestone not found.' });
      }
      const allowed = await canAccessProject(req.authUser, existing[0].projectId);
      if (!allowed) {
        return res.status(403).json({ error: 'Not authorized to submit this milestone.' });
      }
      const updated = await submitMilestoneByStudent({
        milestoneId,
        submissionNotes: parsed.data.submissionNotes,
        actor: req.authUser,
      });
      await recalculateProjectHealth({
        projectIds: [existing[0].projectId],
        emitNotifications: false,
      });
      return res.json({ milestone: updated });
    } catch (error) {
      console.error('Milestone submission failed:', error);
      return res.status(500).json({ error: 'Unable to submit milestone.' });
    }
  }
);

const reviewMilestoneSchema = z.object({
  status: z.enum(['IN_PROGRESS', 'REVISION_REQUIRED', 'COMPLETED']),
  reviewComments: z.string().max(1500).optional().nullable(),
});

// SRS FR-96 & FR-98: Advisor reviews submitted milestone and auto-recalculates weighted progress
healthAndDeadlineRoutes.patch(
  '/milestones/:id/review',
  requireAuth,
  requireRole('ADVISOR', 'DEPARTMENT_HEAD'),
  async (req, res) => {
    const milestoneId = Number(req.params.id);
    if (!Number.isInteger(milestoneId) || milestoneId <= 0) {
      return res.status(400).json({ error: 'Invalid milestone ID.' });
    }
    const parsed = reviewMilestoneSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid milestone review status.' });
    }
    try {
      const existing = await db
        .select()
        .from(projectMilestones)
        .where(eq(projectMilestones.id, milestoneId))
        .limit(1);
      if (existing.length === 0) {
        return res.status(404).json({ error: 'Milestone not found.' });
      }
      const allowed = await canAccessProject(req.authUser, existing[0].projectId);
      if (!allowed) {
        return res.status(403).json({ error: 'Not authorized to review this milestone.' });
      }
      const result = await reviewMilestoneByAdvisor({
        milestoneId,
        status: parsed.data.status,
        reviewComments: parsed.data.reviewComments,
        actor: req.authUser,
      });
      await recalculateProjectHealth({
        projectIds: [existing[0].projectId],
        emitNotifications: false,
      });
      return res.json(result);
    } catch (error) {
      console.error('Milestone review failed:', error);
      return res.status(500).json({ error: 'Unable to review milestone.' });
    }
  }
);
