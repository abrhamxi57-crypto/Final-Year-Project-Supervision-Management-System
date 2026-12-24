import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.js';
import {
  advisorAssignments,
  advisors,
  documentVersions,
  feedback,
  plagiarismChecks,
  progressRecords,
  projectDocuments,
  projects,
  supervisionMeetings,
  users,
} from '../../db/schema.js';
import {
  requireAuth,
  requireRole,
} from '../middleware/auth.js';
import {
  getPolicyMap,
  getProjectTeamStudentUserIds,
  notifyUsers,
  recordAuditLog,
} from '../services/auditAndNotify.js';
import { canAccessProject, getAccessibleProjectIds } from '../services/projectAccess.js';
import { recalculateProjectHealth } from '../services/projectHealthService.js';
import { markMilestoneTypeCompletedForProjects } from '../services/deadlineService.js';
import {
  evaluatePlagiarismStatus,
  isExternalPlagiarismProvider,
  MAX_DOCUMENT_SIZE_BYTES,
  validateDocumentUpload,
  validateSupervisionMeeting,
} from '../../utils/domainRules.js';
import {
  getSupportedExternalProviders,
  isExternalScanConfigured,
  PlagiarismServiceConfigError,
  runExternalPlagiarismScan,
} from '../services/plagiarismService.js';

export const supervisionRoutes = Router();

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_DOCUMENT_SIZE_BYTES,
  },
});

// ======================== DOCUMENTS & SECURE FILE STORAGE ========================
supervisionRoutes.get('/documents', requireAuth, async (req, res) => {
  try {
    const projectIdParam = req.query.projectId ? Number(req.query.projectId) : null;
    const accessibleIds = await getAccessibleProjectIds(req.authUser);

    if (projectIdParam && accessibleIds !== null && !accessibleIds.includes(projectIdParam)) {
      return res.status(403).json({ error: 'You are not authorized to view documents for this project.' });
    }

    const docs = await db
      .select({
        id: projectDocuments.id,
        projectId: projectDocuments.projectId,
        title: projectDocuments.title,
        category: projectDocuments.category,
        currentVersion: projectDocuments.currentVersion,
        reviewStatus: projectDocuments.reviewStatus,
        createdAt: projectDocuments.createdAt,
        projectCode: projects.projectCode,
        projectTitle: projects.title,
      })
      .from(projectDocuments)
      .innerJoin(projects, eq(projectDocuments.projectId, projects.id))
      .orderBy(desc(projectDocuments.createdAt));

    const filteredDocs = docs.filter((d) => {
      if (projectIdParam && d.projectId !== projectIdParam) return false;
      if (accessibleIds !== null && !accessibleIds.includes(d.projectId)) return false;
      return true;
    });

    const versions = await db
      .select({
        id: documentVersions.id,
        documentId: documentVersions.documentId,
        versionNumber: documentVersions.versionNumber,
        originalFilename: documentVersions.originalFilename,
        mimeType: documentVersions.mimeType,
        fileSizeBytes: documentVersions.fileSizeBytes,
        notes: documentVersions.notes,
        uploadedAt: documentVersions.uploadedAt,
        uploadedByName: users.fullName,
      })
      .from(documentVersions)
      .innerJoin(users, eq(documentVersions.uploadedByUserId, users.id))
      .orderBy(desc(documentVersions.versionNumber));

    const versionsByDoc = new Map();
    for (const v of versions) {
      const list = versionsByDoc.get(v.documentId) ?? [];
      list.push(v);
      versionsByDoc.set(v.documentId, list);
    }

    return res.json({
      documents: filteredDocs.map((d) => ({
        ...d,
        versions: versionsByDoc.get(d.id) ?? [],
      })),
    });
  } catch (error) {
    console.error('Documents query failed:', error);
    return res.status(500).json({ error: 'Unable to load project documents.' });
  }
});

supervisionRoutes.post(
  '/documents',
  requireAuth,
  requireRole('STUDENT', 'ADVISOR', 'DEPARTMENT_HEAD'),
  upload.single('file'),
  async (req, res) => {
    try {
      const file = req.file;
      if (!file) {
        return res.status(400).json({ error: 'Please select a document file to upload.' });
      }

      const validation = validateDocumentUpload(file.originalname, file.size);
      if (!validation.valid) {
        return res.status(400).json({ error: validation.reason });
      }

      const projectId = Number(req.body.projectId);
      const title = String(req.body.title || '').trim();
      const category = String(req.body.category || 'INTERIM_REPORT').trim().toUpperCase();
      const notes = String(req.body.notes || '').trim();
      const existingDocumentId = req.body.documentId ? Number(req.body.documentId) : null;

      if (!Number.isInteger(projectId) || projectId <= 0) {
        return res.status(400).json({ error: 'Valid projectId is required.' });
      }
      if (!existingDocumentId && title.length < 3) {
        return res.status(400).json({ error: 'Document title must be at least 3 characters.' });
      }

      const allowed = await canAccessProject(req.authUser, projectId);
      if (!allowed) {
        return res.status(403).json({ error: 'Not authorized to upload documents to this project.' });
      }

      const ext = path.extname(file.originalname).toLowerCase();
      const storedFilename = `${crypto.randomUUID()}${ext}`;
      const resolvedPath = path.resolve(UPLOADS_DIR, storedFilename);
      if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
        return res.status(400).json({ error: 'Invalid upload destination path.' });
      }

      fs.writeFileSync(resolvedPath, file.buffer);

      let documentId;
      let nextVersion = 1;

      if (existingDocumentId) {
        const existingDoc = await db
          .select()
          .from(projectDocuments)
          .where(
            and(
              eq(projectDocuments.id, existingDocumentId),
              eq(projectDocuments.projectId, projectId)
            )
          )
          .limit(1);
        if (existingDoc.length === 0) {
          return res.status(404).json({ error: 'Target document not found.' });
        }
        documentId = existingDoc[0].id;
        nextVersion = existingDoc[0].currentVersion + 1;
        await db
          .update(projectDocuments)
          .set({ currentVersion: nextVersion, reviewStatus: 'SUBMITTED' })
          .where(eq(projectDocuments.id, documentId));
      } else {
        const [newDoc] = await db
          .insert(projectDocuments)
          .values({
            projectId,
            title,
            category,
            currentVersion: 1,
            reviewStatus: 'SUBMITTED',
          })
          .returning();
        documentId = newDoc.id;
      }

      const [versionRow] = await db
        .insert(documentVersions)
        .values({
          documentId,
          versionNumber: nextVersion,
          originalFilename: path.basename(file.originalname),
          storedFilename,
          mimeType: file.mimetype || 'application/octet-stream',
          fileSizeBytes: file.size,
          uploadedByUserId: req.authUser.id,
          notes: notes || null,
        })
        .returning();

      // Notify assigned advisor
      const advAssign = await db
        .select({ userId: advisors.userId })
        .from(advisorAssignments)
        .innerJoin(advisors, eq(advisorAssignments.advisorId, advisors.id))
        .where(
          and(eq(advisorAssignments.projectId, projectId), eq(advisorAssignments.isActive, true))
        )
        .limit(1);

      if (advAssign[0]) {
        await notifyUsers({
          userIds: [advAssign[0].userId],
          title: 'New Project Document Uploaded',
          message: `${req.authUser.fullName} uploaded "${file.originalname}" (v${nextVersion}).`,
          category: 'SUBMISSION_RECEIVED',
          relatedEntityType: 'document',
          relatedEntityId: documentId,
        });
      }

      if (category === 'FINAL_REPORT') {
        await markMilestoneTypeCompletedForProjects([projectId], 'FINAL_REPORT');
      }
      await recalculateProjectHealth({ projectIds: [projectId], emitNotifications: false });

      await recordAuditLog({
        actor: req.authUser,
        action: 'DOCUMENT_SUBMITTED',
        entityType: 'document',
        entityId: documentId,
        newValue: `${file.originalname} (v${nextVersion})`,
      });

      return res.status(201).json({
        documentId,
        version: {
          id: versionRow.id,
          versionNumber: versionRow.versionNumber,
          originalFilename: versionRow.originalFilename,
          fileSizeBytes: versionRow.fileSizeBytes,
          uploadedAt: versionRow.uploadedAt,
        },
      });
    } catch (error) {
      console.error('Document upload failed:', error);
      return res.status(500).json({ error: 'Unable to store uploaded document.' });
    }
  }
);

// Authenticated, RBAC-checked secure file download (never exposed via public URL)
supervisionRoutes.get(
  '/documents/:versionId/download',
  requireAuth,
  async (req, res) => {
    const versionId = Number(req.params.versionId);
    if (!Number.isInteger(versionId)) {
      return res.status(400).json({ error: 'Invalid version ID.' });
    }
    try {
      const rows = await db
        .select({
          storedFilename: documentVersions.storedFilename,
          originalFilename: documentVersions.originalFilename,
          mimeType: documentVersions.mimeType,
          projectId: projectDocuments.projectId,
        })
        .from(documentVersions)
        .innerJoin(projectDocuments, eq(documentVersions.documentId, projectDocuments.id))
        .where(eq(documentVersions.id, versionId))
        .limit(1);

      if (rows.length === 0) {
        return res.status(404).json({ error: 'Document version not found.' });
      }

      const allowed = await canAccessProject(req.authUser, rows[0].projectId);
      if (!allowed) {
        return res.status(403).json({ error: 'Access denied to this project document.' });
      }

      const safeFilename = path.basename(rows[0].storedFilename);
      const resolvedPath = path.resolve(UPLOADS_DIR, safeFilename);
      if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
        return res.status(404).json({ error: 'Stored file not available on disk.' });
      }

      res.setHeader('Content-Type', rows[0].mimeType || 'application/octet-stream');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${rows[0].originalFilename.replace(/[^a-zA-Z0-9._-]/g, '_')}"`
      );
      return fs.createReadStream(resolvedPath).pipe(res);
    } catch (error) {
      console.error('Document download failed:', error);
      return res.status(500).json({ error: 'Unable to download document.' });
    }
  }
);

const reviewDocumentSchema = z.object({
  reviewStatus: z.enum(['UNDER_REVIEW', 'APPROVED', 'REVISION_REQUIRED']),
  feedbackContent: z.string().min(5).max(1500).optional(),
});

supervisionRoutes.put(
  '/documents/:id/review',
  requireAuth,
  requireRole('ADVISOR', 'DEPARTMENT_HEAD'),
  async (req, res) => {
    const documentId = Number(req.params.id);
    const parsed = reviewDocumentSchema.safeParse(req.body);
    if (!Number.isInteger(documentId) || !parsed.success) {
      return res.status(400).json({ error: 'Invalid document review input.' });
    }
    try {
      const existing = await db
        .select()
        .from(projectDocuments)
        .where(eq(projectDocuments.id, documentId))
        .limit(1);
      if (existing.length === 0) {
        return res.status(404).json({ error: 'Document not found.' });
      }
      const allowed = await canAccessProject(req.authUser, existing[0].projectId);
      if (!allowed) {
        return res.status(403).json({ error: 'Not authorized to review this document.' });
      }

      const [updated] = await db
        .update(projectDocuments)
        .set({ reviewStatus: parsed.data.reviewStatus })
        .where(eq(projectDocuments.id, documentId))
        .returning();

      if (parsed.data.feedbackContent) {
        await db.insert(feedback).values({
          projectId: existing[0].projectId,
          documentId,
          authorUserId: req.authUser.id,
          authorRole: req.authUser.role,
          category: 'DOCUMENT',
          content: parsed.data.feedbackContent.trim(),
          actionRequired: parsed.data.reviewStatus === 'REVISION_REQUIRED',
        });
      }

      const studentUserIds = await getProjectTeamStudentUserIds(existing[0].projectId);
      await notifyUsers({
        userIds: studentUserIds,
        title:
          parsed.data.reviewStatus === 'REVISION_REQUIRED'
            ? 'Document Revision Required'
            : 'Document Reviewed',
        message: `"${existing[0].title}" marked as ${parsed.data.reviewStatus.replace('_', ' ')}.`,
        category:
          parsed.data.reviewStatus === 'REVISION_REQUIRED'
            ? 'REVISION_REQUESTED'
            : 'SUBMISSION_REVIEWED',
        relatedEntityType: 'document',
        relatedEntityId: documentId,
      });

      await recalculateProjectHealth({ projectIds: [existing[0].projectId], emitNotifications: false });

      await recordAuditLog({
        actor: req.authUser,
        action: 'DOCUMENT_REVIEWED',
        entityType: 'document',
        entityId: documentId,
        previousValue: existing[0].reviewStatus,
        newValue: parsed.data.reviewStatus,
      });

      return res.json({ document: updated });
    } catch (error) {
      console.error('Document review failed:', error);
      return res.status(500).json({ error: 'Unable to review document.' });
    }
  }
);

// ======================== FEEDBACK ========================
supervisionRoutes.get('/feedback', requireAuth, async (req, res) => {
  try {
    const accessibleIds = await getAccessibleProjectIds(req.authUser);
    const rows = await db
      .select({
        id: feedback.id,
        projectId: feedback.projectId,
        documentId: feedback.documentId,
        authorRole: feedback.authorRole,
        category: feedback.category,
        content: feedback.content,
        actionRequired: feedback.actionRequired,
        createdAt: feedback.createdAt,
        authorName: users.fullName,
        authorAvatarUrl: users.avatarUrl,
        projectCode: projects.projectCode,
        projectTitle: projects.title,
      })
      .from(feedback)
      .innerJoin(users, eq(feedback.authorUserId, users.id))
      .innerJoin(projects, eq(feedback.projectId, projects.id))
      .orderBy(desc(feedback.createdAt));

    const filtered = (
      accessibleIds === null ? rows : rows.filter((r) => accessibleIds.includes(r.projectId))
    ).map((r) => {
      // BR-06: Protect examiner identity in feedback for STUDENT viewers
      if (req.authUser.role === 'STUDENT' && r.authorRole === 'EXAMINER') {
        return { ...r, authorName: 'Assigned Examiner (Confidential)', authorAvatarUrl: null };
      }
      return r;
    });

    return res.json({ feedback: filtered });
  } catch (error) {
    console.error('Feedback query failed:', error);
    return res.status(500).json({ error: 'Unable to load feedback.' });
  }
});

const createFeedbackSchema = z.object({
  projectId: z.number().int().positive(),
  documentId: z.number().int().positive().optional().nullable(),
  category: z.enum(['PROPOSAL', 'DOCUMENT', 'PROGRESS', 'DEFENSE', 'GENERAL']).default('GENERAL'),
  content: z.string().min(5, 'Feedback message must be at least 5 characters.').max(2000),
  actionRequired: z.boolean().default(false),
});

supervisionRoutes.post(
  '/feedback',
  requireAuth,
  requireRole('ADVISOR', 'DEPARTMENT_HEAD', 'EXAMINER'),
  async (req, res) => {
    const parsed = createFeedbackSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid feedback.' });
    }
    try {
      const allowed = await canAccessProject(req.authUser, parsed.data.projectId);
      if (!allowed) {
        return res.status(403).json({ error: 'Not authorized to provide feedback on this project.' });
      }
      const [created] = await db
        .insert(feedback)
        .values({
          projectId: parsed.data.projectId,
          documentId: parsed.data.documentId ?? null,
          authorUserId: req.authUser.id,
          authorRole: req.authUser.role,
          category: parsed.data.category,
          content: parsed.data.content.trim(),
          actionRequired: parsed.data.actionRequired,
        })
        .returning();

      const studentUserIds = await getProjectTeamStudentUserIds(parsed.data.projectId);
      await notifyUsers({
        userIds: studentUserIds,
        title: parsed.data.actionRequired ? 'New Feedback — Revision Requested' : 'New Feedback Received',
        message:
          req.authUser.role === 'EXAMINER'
            ? `New evaluation feedback recorded on your project.`
            : `${req.authUser.fullName} posted ${parsed.data.category.toLowerCase()} feedback.`,
        category: parsed.data.actionRequired ? 'REVISION_REQUESTED' : 'FEEDBACK_ADDED',
        relatedEntityType: 'project',
        relatedEntityId: parsed.data.projectId,
      });

      await recordAuditLog({
        actor: req.authUser,
        action: 'FEEDBACK_SUBMITTED',
        entityType: 'project',
        entityId: parsed.data.projectId,
        newValue: `${parsed.data.category}: ${parsed.data.content.slice(0, 100)}`,
      });

      return res.status(201).json({ feedback: created });
    } catch (error) {
      console.error('Feedback creation failed:', error);
      return res.status(500).json({ error: 'Unable to submit feedback.' });
    }
  }
);

// ======================== SUPERVISION MEETINGS (BR-05) ========================
supervisionRoutes.get('/meetings', requireAuth, async (req, res) => {
  try {
    const accessibleIds = await getAccessibleProjectIds(req.authUser);
    const rows = await db
      .select({
        id: supervisionMeetings.id,
        projectId: supervisionMeetings.projectId,
        advisorId: supervisionMeetings.advisorId,
        meetingDate: supervisionMeetings.meetingDate,
        startTime: supervisionMeetings.startTime,
        durationMinutes: supervisionMeetings.durationMinutes,
        locationOrLink: supervisionMeetings.locationOrLink,
        attendees: supervisionMeetings.attendees,
        notes: supervisionMeetings.notes,
        followUpActions: supervisionMeetings.followUpActions,
        status: supervisionMeetings.status,
        createdAt: supervisionMeetings.createdAt,
        projectCode: projects.projectCode,
        projectTitle: projects.title,
        advisorName: users.fullName,
        advisorAvatarUrl: users.avatarUrl,
      })
      .from(supervisionMeetings)
      .innerJoin(projects, eq(supervisionMeetings.projectId, projects.id))
      .innerJoin(advisors, eq(supervisionMeetings.advisorId, advisors.id))
      .innerJoin(users, eq(advisors.userId, users.id))
      .orderBy(desc(supervisionMeetings.meetingDate));

    const filtered =
      accessibleIds === null ? rows : rows.filter((r) => accessibleIds.includes(r.projectId));

    return res.json({ meetings: filtered });
  } catch (error) {
    console.error('Meetings query failed:', error);
    return res.status(500).json({ error: 'Unable to load supervision meetings.' });
  }
});

const createMeetingSchema = z.object({
  projectId: z.number().int().positive(),
  meetingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.'),
  startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Use HH:mm time format.'),
  durationMinutes: z.number().int().min(5).max(240).default(30),
  locationOrLink: z.string().min(2).max(200),
  attendees: z.string().min(3).max(400),
  notes: z.string().min(5).max(2000),
  followUpActions: z.string().min(3).max(1500),
  status: z.enum(['REQUESTED', 'SCHEDULED', 'COMPLETED', 'CANCELLED']).default('COMPLETED'),
});

supervisionRoutes.post(
  '/meetings',
  requireAuth,
  requireRole('ADVISOR', 'DEPARTMENT_HEAD', 'STUDENT'),
  async (req, res) => {
    const parsed = createMeetingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid meeting input.' });
    }
    try {
      const u = req.authUser;
      const allowed = await canAccessProject(u, parsed.data.projectId);
      if (!allowed) {
        return res.status(403).json({ error: 'Not authorized to record meetings for this project.' });
      }

      const effectiveStatus = u.role === 'STUDENT' ? 'REQUESTED' : parsed.data.status;

      const policy = await getPolicyMap();
      const strict30 = policy.strict_30min_meeting_duration === 'true';
      const check = validateSupervisionMeeting(
        parsed.data.meetingDate,
        parsed.data.durationMinutes,
        strict30
      );
      if (!check.valid) {
        return res.status(400).json({ error: check.reason });
      }

      let advisorId = u.advisorId;
      let advisorUserId = null;
      if (!advisorId) {
        const activeAdv = await db
          .select({ advisorId: advisorAssignments.advisorId, userId: advisors.userId })
          .from(advisorAssignments)
          .innerJoin(advisors, eq(advisorAssignments.advisorId, advisors.id))
          .where(
            and(
              eq(advisorAssignments.projectId, parsed.data.projectId),
              eq(advisorAssignments.isActive, true)
            )
          )
          .limit(1);
        advisorId = activeAdv[0]?.advisorId ?? null;
        advisorUserId = activeAdv[0]?.userId ?? null;
      }
      if (!advisorId) {
        return res.status(400).json({ error: 'No active advisor is assigned to this project yet.' });
      }

      const [created] = await db
        .insert(supervisionMeetings)
        .values({
          projectId: parsed.data.projectId,
          advisorId,
          meetingDate: parsed.data.meetingDate,
          startTime: parsed.data.startTime,
          durationMinutes: parsed.data.durationMinutes,
          locationOrLink: parsed.data.locationOrLink.trim(),
          attendees: parsed.data.attendees.trim(),
          notes: parsed.data.notes.trim(),
          followUpActions: parsed.data.followUpActions.trim(),
          status: effectiveStatus,
        })
        .returning();

      if (u.role === 'STUDENT') {
        if (advisorUserId) {
          await notifyUsers({
            userIds: [advisorUserId],
            title: 'Supervision Meeting Requested',
            message: `${u.fullName} requested a ${parsed.data.durationMinutes}-min meeting on ${parsed.data.meetingDate} at ${parsed.data.startTime}.`,
            category: 'MEETING_SCHEDULED',
            relatedEntityType: 'meeting',
            relatedEntityId: created.id,
          });
        }
      } else {
        const studentUserIds = await getProjectTeamStudentUserIds(parsed.data.projectId);
        await notifyUsers({
          userIds: studentUserIds,
          title:
            effectiveStatus === 'SCHEDULED'
              ? 'Supervision Meeting Scheduled'
              : 'Supervision Meeting Recorded',
          message: `Supervision meeting on ${parsed.data.meetingDate} (${parsed.data.durationMinutes} min) logged with follow-up actions.`,
          category: effectiveStatus === 'SCHEDULED' ? 'MEETING_SCHEDULED' : 'MEETING_RECORDED',
          relatedEntityType: 'meeting',
          relatedEntityId: created.id,
        });
      }

      await recalculateProjectHealth({ projectIds: [parsed.data.projectId], emitNotifications: false });

      await recordAuditLog({
        actor: req.authUser,
        action:
          effectiveStatus === 'REQUESTED'
            ? 'SUPERVISION_MEETING_REQUESTED'
            : 'SUPERVISION_MEETING_LOGGED',
        entityType: 'project',
        entityId: parsed.data.projectId,
        newValue: `${parsed.data.meetingDate} ${parsed.data.startTime} (${effectiveStatus}, ${parsed.data.durationMinutes}m)`,
      });

      return res.status(201).json({ meeting: created, warning: check.warning ?? null });
    } catch (error) {
      console.error('Meeting creation failed:', error);
      return res.status(500).json({ error: 'Unable to record supervision meeting.' });
    }
  }
);

const updateMeetingStatusSchema = z.object({
  status: z.enum(['SCHEDULED', 'COMPLETED', 'CANCELLED']),
  locationOrLink: z.string().min(2).max(200).optional(),
  notes: z.string().min(3).max(2000).optional(),
  followUpActions: z.string().min(3).max(1500).optional(),
});

supervisionRoutes.patch(
  '/meetings/:id/status',
  requireAuth,
  requireRole('ADVISOR', 'DEPARTMENT_HEAD'),
  async (req, res) => {
    const meetingId = Number(req.params.id);
    if (!Number.isInteger(meetingId) || meetingId <= 0) {
      return res.status(400).json({ error: 'Invalid meeting ID.' });
    }
    const parsed = updateMeetingStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid meeting update.' });
    }
    try {
      const existing = await db
        .select()
        .from(supervisionMeetings)
        .where(eq(supervisionMeetings.id, meetingId))
        .limit(1);
      if (existing.length === 0) {
        return res.status(404).json({ error: 'Supervision meeting not found.' });
      }
      const allowed = await canAccessProject(req.authUser, existing[0].projectId);
      if (!allowed) {
        return res.status(403).json({ error: 'Not authorized to update this supervision meeting.' });
      }

      const [updated] = await db
        .update(supervisionMeetings)
        .set({
          status: parsed.data.status,
          ...(parsed.data.locationOrLink ? { locationOrLink: parsed.data.locationOrLink.trim() } : {}),
          ...(parsed.data.notes ? { notes: parsed.data.notes.trim() } : {}),
          ...(parsed.data.followUpActions ? { followUpActions: parsed.data.followUpActions.trim() } : {}),
        })
        .where(eq(supervisionMeetings.id, meetingId))
        .returning();

      const studentUserIds = await getProjectTeamStudentUserIds(existing[0].projectId);
      await notifyUsers({
        userIds: studentUserIds,
        title: `Supervision Meeting ${parsed.data.status === 'SCHEDULED' ? 'Confirmed' : parsed.data.status === 'COMPLETED' ? 'Recorded' : 'Cancelled'}`,
        message: `Supervision session on ${existing[0].meetingDate} at ${existing[0].startTime} was updated to ${parsed.data.status}.`,
        category: parsed.data.status === 'COMPLETED' ? 'MEETING_RECORDED' : 'MEETING_SCHEDULED',
        relatedEntityType: 'meeting',
        relatedEntityId: meetingId,
      });

      await recalculateProjectHealth({ projectIds: [existing[0].projectId], emitNotifications: false });
      await recordAuditLog({
        actor: req.authUser,
        action: 'SUPERVISION_MEETING_UPDATED',
        entityType: 'meeting',
        entityId: meetingId,
        previousValue: existing[0].status,
        newValue: parsed.data.status,
      });

      return res.json({ meeting: updated });
    } catch (error) {
      console.error('Meeting status update failed:', error);
      return res.status(500).json({ error: 'Unable to update supervision meeting.' });
    }
  }
);

// ======================== PROGRESS RECORDS ========================
supervisionRoutes.get('/progress', requireAuth, async (req, res) => {
  try {
    const accessibleIds = await getAccessibleProjectIds(req.authUser);
    const rows = await db
      .select({
        id: progressRecords.id,
        projectId: progressRecords.projectId,
        milestoneTitle: progressRecords.milestoneTitle,
        completionPercent: progressRecords.completionPercent,
        summary: progressRecords.summary,
        blockers: progressRecords.blockers,
        recordedAt: progressRecords.recordedAt,
        recordedByName: users.fullName,
        projectCode: projects.projectCode,
        projectTitle: projects.title,
      })
      .from(progressRecords)
      .innerJoin(users, eq(progressRecords.recordedByUserId, users.id))
      .innerJoin(projects, eq(progressRecords.projectId, projects.id))
      .orderBy(desc(progressRecords.recordedAt));

    const filtered =
      accessibleIds === null ? rows : rows.filter((r) => accessibleIds.includes(r.projectId));

    return res.json({ progressRecords: filtered });
  } catch (error) {
    console.error('Progress query failed:', error);
    return res.status(500).json({ error: 'Unable to load progress records.' });
  }
});

const createProgressSchema = z.object({
  projectId: z.number().int().positive(),
  milestoneTitle: z.string().min(3).max(160),
  completionPercent: z.number().int().min(0).max(100),
  summary: z.string().min(5).max(1500),
  blockers: z.string().max(800).optional().nullable(),
});

supervisionRoutes.post(
  '/progress',
  requireAuth,
  requireRole('ADVISOR', 'DEPARTMENT_HEAD', 'STUDENT'),
  async (req, res) => {
    const parsed = createProgressSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid progress input.' });
    }
    try {
      const allowed = await canAccessProject(req.authUser, parsed.data.projectId);
      if (!allowed) {
        return res.status(403).json({ error: 'Not authorized for this project.' });
      }
      const [record] = await db
        .insert(progressRecords)
        .values({
          projectId: parsed.data.projectId,
          recordedByUserId: req.authUser.id,
          milestoneTitle: parsed.data.milestoneTitle.trim(),
          completionPercent: parsed.data.completionPercent,
          summary: parsed.data.summary.trim(),
          blockers: parsed.data.blockers ?? null,
        })
        .returning();

      await db
        .update(projects)
        .set({
          progressPercentage: parsed.data.completionPercent,
          updatedAt: new Date(),
        })
        .where(eq(projects.id, parsed.data.projectId));

      await recalculateProjectHealth({ projectIds: [parsed.data.projectId], emitNotifications: false });

      await recordAuditLog({
        actor: req.authUser,
        action: 'PROGRESS_RECORDED',
        entityType: 'project',
        entityId: parsed.data.projectId,
        newValue: `${parsed.data.milestoneTitle.trim()} (${parsed.data.completionPercent}%)`,
      });

      return res.status(201).json({ progressRecord: record });
    } catch (error) {
      console.error('Progress recording failed:', error);
      return res.status(500).json({ error: 'Unable to record progress update.' });
    }
  }
);

// ======================== PLAGIARISM CHECKS (BR-09) ========================
supervisionRoutes.get('/plagiarism-checks', requireAuth, async (req, res) => {
  try {
    const accessibleIds = await getAccessibleProjectIds(req.authUser);
    const rows = await db
      .select({
        id: plagiarismChecks.id,
        projectId: plagiarismChecks.projectId,
        documentLabel: plagiarismChecks.documentLabel,
        checkDate: plagiarismChecks.checkDate,
        similarityPercent: plagiarismChecks.similarityPercent,
        status: plagiarismChecks.status,
        reportReference: plagiarismChecks.reportReference,
        providerName: plagiarismChecks.providerName,
        visibleToStudents: plagiarismChecks.visibleToStudents,
        notes: plagiarismChecks.notes,
        createdAt: plagiarismChecks.createdAt,
        checkedByName: users.fullName,
        projectCode: projects.projectCode,
        projectTitle: projects.title,
      })
      .from(plagiarismChecks)
      .innerJoin(users, eq(plagiarismChecks.checkedByUserId, users.id))
      .innerJoin(projects, eq(plagiarismChecks.projectId, projects.id))
      .orderBy(desc(plagiarismChecks.createdAt));

    const filtered = rows.filter((r) => {
      if (accessibleIds !== null && !accessibleIds.includes(r.projectId)) return false;
      if (req.authUser.role === 'STUDENT' && !r.visibleToStudents) return false;
      return true;
    });

    const policy = await getPolicyMap();
    return res.json({
      plagiarismChecks: filtered,
      thresholdConfig: {
        maxAllowedPercent: Number(policy.plagiarism_max_threshold_percent || 20),
        stakeholderNote: 'TODO — Requires stakeholder clarification: exact university plagiarism threshold.',
      },
      externalServiceConfig: {
        automatedScanConfigured: isExternalScanConfigured(),
        supportedProviders: getSupportedExternalProviders(),
      },
    });
  } catch (error) {
    console.error('Plagiarism query failed:', error);
    return res.status(500).json({ error: 'Unable to load plagiarism results.' });
  }
});

const createPlagiarismSchema = z.object({
  projectId: z.number().int().positive(),
  documentLabel: z.string().min(3).max(160),
  checkDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  similarityPercent: z.number().min(0).max(100),
  reportReference: z.string().min(3).max(120),
  providerName: z.string().min(3).max(120),
  visibleToStudents: z.boolean().default(true),
  notes: z.string().max(1000).optional().nullable(),
});

supervisionRoutes.post(
  '/plagiarism-checks',
  requireAuth,
  requireRole('ADVISOR', 'DEPARTMENT_HEAD'),
  async (req, res) => {
    const parsed = createPlagiarismSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid plagiarism check.' });
    }
    if (!isExternalPlagiarismProvider(parsed.data.providerName)) {
      return res.status(400).json({
        error:
          'Constraint violation (BR-09): Plagiarism checks must use an external service provider (e.g., Turnitin API, iThenticate, Copyleaks API, Ouriginal (Urkund), or CrossRef Similarity Check).',
      });
    }
    try {
      const allowed = await canAccessProject(req.authUser, parsed.data.projectId);
      if (!allowed) {
        return res.status(403).json({ error: 'Not authorized for this project.' });
      }
      const policy = await getPolicyMap();
      const maxAllowed = Number(policy.plagiarism_max_threshold_percent || 20);
      const computedStatus = evaluatePlagiarismStatus(parsed.data.similarityPercent, maxAllowed);

      const [created] = await db
        .insert(plagiarismChecks)
        .values({
          projectId: parsed.data.projectId,
          documentLabel: parsed.data.documentLabel.trim(),
          checkDate: parsed.data.checkDate,
          similarityPercent: parsed.data.similarityPercent,
          status: computedStatus,
          reportReference: parsed.data.reportReference.trim(),
          providerName: parsed.data.providerName.trim(),
          checkedByUserId: req.authUser.id,
          visibleToStudents: parsed.data.visibleToStudents,
          notes: parsed.data.notes ?? null,
        })
        .returning();

      if (parsed.data.visibleToStudents) {
        const studentUserIds = await getProjectTeamStudentUserIds(parsed.data.projectId);
        await notifyUsers({
          userIds: studentUserIds,
          title: 'Plagiarism Result Available',
          message: `External similarity check (${created.providerName}, Ref ${created.reportReference}) for "${created.documentLabel}" recorded ${created.similarityPercent}% (${computedStatus}).`,
          category: 'PLAGIARISM_RESULT',
          relatedEntityType: 'project',
          relatedEntityId: parsed.data.projectId,
        });
      }

      await recordAuditLog({
        actor: req.authUser,
        action: 'PLAGIARISM_RESULT_RECORDED',
        entityType: 'project',
        entityId: parsed.data.projectId,
        newValue: `${created.similarityPercent}% (${computedStatus}) via ${created.providerName} — Ref ${created.reportReference}`,
      });

      return res.status(201).json({ plagiarismCheck: created });
    } catch (error) {
      console.error('Plagiarism check recording failed:', error);
      return res.status(500).json({ error: 'Unable to record plagiarism check.' });
    }
  }
);

const externalScanSchema = z.object({
  projectId: z.number().int().positive(),
  documentVersionId: z.number().int().positive().optional(),
  documentLabel: z.string().min(3).max(160).optional(),
  providerName: z.string().min(3).max(120).default('Turnitin API'),
  visibleToStudents: z.boolean().default(true),
});

supervisionRoutes.post(
  '/plagiarism-checks/external-scan',
  requireAuth,
  requireRole('ADVISOR', 'DEPARTMENT_HEAD'),
  async (req, res) => {
    const parsed = externalScanSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid external scan request.' });
    }
    try {
      const allowed = await canAccessProject(req.authUser, parsed.data.projectId);
      if (!allowed) {
        return res.status(403).json({ error: 'Not authorized for this project.' });
      }
      const projRows = await db
        .select({ projectCode: projects.projectCode })
        .from(projects)
        .where(eq(projects.id, parsed.data.projectId))
        .limit(1);
      if (projRows.length === 0) {
        return res.status(404).json({ error: 'Project not found.' });
      }

      let resolvedLabel = parsed.data.documentLabel?.trim() || 'Project Deliverable';
      let filePath;
      if (parsed.data.documentVersionId) {
        const verRows = await db
          .select({
            originalFilename: documentVersions.originalFilename,
            storedFilename: documentVersions.storedFilename,
            projectId: projectDocuments.projectId,
          })
          .from(documentVersions)
          .innerJoin(projectDocuments, eq(documentVersions.documentId, projectDocuments.id))
          .where(eq(documentVersions.id, parsed.data.documentVersionId))
          .limit(1);
        if (verRows.length === 0 || verRows[0].projectId !== parsed.data.projectId) {
          return res.status(404).json({ error: 'Document version not found for this project.' });
        }
        resolvedLabel = verRows[0].originalFilename;
        const candidatePath = path.resolve(UPLOADS_DIR, path.basename(verRows[0].storedFilename));
        if (candidatePath.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(candidatePath)) {
          filePath = candidatePath;
        }
      }

      const scanResult = await runExternalPlagiarismScan({
        projectCode: projRows[0].projectCode,
        documentLabel: resolvedLabel,
        providerName: parsed.data.providerName.trim(),
        filePath,
      });

      const policy = await getPolicyMap();
      const maxAllowed = Number(policy.plagiarism_max_threshold_percent || 20);
      const computedStatus = evaluatePlagiarismStatus(scanResult.similarityPercent, maxAllowed);
      const todayYmd = new Date().toISOString().slice(0, 10);

      const [created] = await db
        .insert(plagiarismChecks)
        .values({
          projectId: parsed.data.projectId,
          documentVersionId: parsed.data.documentVersionId ?? null,
          documentLabel: resolvedLabel,
          checkDate: todayYmd,
          similarityPercent: scanResult.similarityPercent,
          status: computedStatus,
          reportReference: scanResult.reportReference,
          providerName: scanResult.providerName,
          checkedByUserId: req.authUser.id,
          visibleToStudents: parsed.data.visibleToStudents,
          notes: scanResult.notes ?? null,
        })
        .returning();

      await recordAuditLog({
        actor: req.authUser,
        action: 'PLAGIARISM_EXTERNAL_SCAN',
        entityType: 'project',
        entityId: parsed.data.projectId,
        newValue: `${created.similarityPercent}% (${computedStatus}) via ${created.providerName} — Ref ${created.reportReference}`,
      });

      return res.status(201).json({ plagiarismCheck: created });
    } catch (error) {
      if (error instanceof PlagiarismServiceConfigError) {
        return res.status(error.statusCode).json({ error: error.message });
      }
      console.error('External plagiarism scan failed:', error);
      return res.status(502).json({
        error: error instanceof Error ? error.message : 'External plagiarism service request failed.',
      });
    }
  }
);

// ======================== DEFENSE QUALIFICATION (BR-08 / Constraint 6) ========================
const qualificationSchema = z.object({
  projectId: z.number().int().positive(),
  status: z.enum(['PENDING', 'QUALIFIED', 'NOT_QUALIFIED']),
  notes: z.string().min(5, 'Please provide justification notes.').max(1500),
});

// Constraint 6: Advisor's approval is required before a project team can proceed to defense
supervisionRoutes.post(
  '/defense-qualification',
  requireAuth,
  requireRole('ADVISOR'),
  async (req, res) => {
    const parsed = qualificationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid qualification input.' });
    }
    try {
      const allowed = await canAccessProject(req.authUser, parsed.data.projectId);
      if (!allowed) {
        return res.status(403).json({ error: 'Not authorized to qualify this project.' });
      }
      const existing = await db
        .select()
        .from(projects)
        .where(eq(projects.id, parsed.data.projectId))
        .limit(1);
      if (existing.length === 0) {
        return res.status(404).json({ error: 'Project not found.' });
      }

      const prevQual = existing[0].defenseQualificationStatus;
      const nextProjStatus =
        parsed.data.status === 'QUALIFIED'
          ? 'QUALIFIED_FOR_DEFENSE'
          : parsed.data.status === 'NOT_QUALIFIED'
          ? 'NOT_QUALIFIED'
          : 'AWAITING_DEFENSE_QUALIFICATION';

      const [updated] = await db
        .update(projects)
        .set({
          defenseQualificationStatus: parsed.data.status,
          defenseQualificationNotes: parsed.data.notes.trim(),
          qualifiedByAdvisorId: req.authUser.advisorId ?? existing[0].qualifiedByAdvisorId,
          qualifiedAt: new Date(),
          status: nextProjStatus,
          updatedAt: new Date(),
        })
        .where(eq(projects.id, parsed.data.projectId))
        .returning();

      const studentUserIds = await getProjectTeamStudentUserIds(parsed.data.projectId);
      const headUsers = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.role, 'DEPARTMENT_HEAD'));

      await notifyUsers({
        userIds: [...studentUserIds, ...headUsers.map((h) => h.id)],
        title: `Defense Qualification Updated: ${parsed.data.status.replace('_', ' ')}`,
        message: `${existing[0].projectCode} ("${existing[0].title}") marked as ${parsed.data.status.replace('_', ' ')}. Notes: ${parsed.data.notes}`,
        category: 'DEFENSE_QUALIFICATION',
        relatedEntityType: 'project',
        relatedEntityId: parsed.data.projectId,
      });

      await recordAuditLog({
        actor: req.authUser,
        action: 'DEFENSE_QUALIFICATION_CHANGED',
        entityType: 'project',
        entityId: parsed.data.projectId,
        previousValue: prevQual,
        newValue: `${parsed.data.status} — ${parsed.data.notes.slice(0, 120)}`,
      });

      await recalculateProjectHealth({ projectIds: [parsed.data.projectId], emitNotifications: false });

      return res.json({ project: updated });
    } catch (error) {
      console.error('Defense qualification update failed:', error);
      return res.status(500).json({ error: 'Unable to update defense qualification.' });
    }
  }
);
