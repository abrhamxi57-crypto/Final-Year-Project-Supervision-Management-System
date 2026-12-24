import { Router } from 'express';
import {
  requireAuth,
  requireRole,
} from '../middleware/auth.js';
import {
  getDepartmentAnalytics,
  getProjectHealthAnalytics,
} from '../services/analyticsService.js';
import { performGlobalSearch } from '../services/searchService.js';

export const analyticsAndSearchRoutes = Router();

// ======================== DEPARTMENT ANALYTICS ========================
analyticsAndSearchRoutes.get(
  '/analytics/department',
  requireAuth,
  requireRole('DEPARTMENT_HEAD'),
  async (req, res) => {
    try {
      const filters = {
        academicYear: req.query.academicYear ? String(req.query.academicYear) : null,
        semester: req.query.semester ? String(req.query.semester) : null,
        departmentId: req.query.departmentId ? Number(req.query.departmentId) : null,
        program: req.query.program ? String(req.query.program) : null,
        status: req.query.status ? String(req.query.status) : null,
        advisorId: req.query.advisorId ? Number(req.query.advisorId) : null,
        health: req.query.health ? String(req.query.health).toUpperCase() : null,
        defenseStatus: req.query.defenseStatus
          ? String(req.query.defenseStatus).toUpperCase()
          : null,
      };
      const analytics = await getDepartmentAnalytics(filters);
      return res.json(analytics);
    } catch (error) {
      console.error('Department analytics failed:', error);
      return res.status(500).json({ error: 'Unable to compute department analytics.' });
    }
  }
);

analyticsAndSearchRoutes.get(
  '/analytics/project-health',
  requireAuth,
  requireRole('DEPARTMENT_HEAD', 'ADVISOR'),
  async (req, res) => {
    try {
      const data = await getProjectHealthAnalytics(req.authUser);
      return res.json(data);
    } catch (error) {
      console.error('Project health analytics failed:', error);
      return res.status(500).json({ error: 'Unable to load project health analytics.' });
    }
  }
);

// ======================== GLOBAL PERMISSION-AWARE SEARCH ========================
analyticsAndSearchRoutes.get('/search', requireAuth, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const type = req.query.type ? String(req.query.type) : 'ALL';
    const page = req.query.page ? Number(req.query.page) : 1;
    const limit = req.query.limit ? Number(req.query.limit) : 15;

    const result = await performGlobalSearch({
      user: req.authUser,
      query: q,
      type,
      page,
      limit,
    });
    return res.json(result);
  } catch (error) {
    console.error('Global search failed:', error);
    return res.status(500).json({ error: 'Unable to perform global search.' });
  }
});
