import { Router } from 'express';
import { ensureDatabaseSeeded } from '../../db/seed.js';
import { authRoutes } from './authRoutes.js';
import { academicRoutes } from './academicRoutes.js';
import { supervisionRoutes } from './supervisionRoutes.js';
import { defenseAndAdminRoutes } from './defenseAndAdminRoutes.js';
import { healthAndDeadlineRoutes } from './healthAndDeadlineRoutes.js';
import { analyticsAndSearchRoutes } from './analyticsAndSearchRoutes.js';

export const apiRouter = Router();

// Lazy idempotent database seed on first API call (no eager startup probe)
apiRouter.use(async (_req, res, next) => {
  try {
    await ensureDatabaseSeeded();
    return next();
  } catch (error) {
    console.error('Database initialization error:', error);
    const code = error?.code ?? error?.cause?.code;
    if (code === 'ECONNREFUSED') {
      return res.status(503).json({
        error:
          'Unable to connect to PostgreSQL on port 5432. Start the database container (docker start meridian-pg) and try again.',
      });
    }
    return res.status(503).json({
      error: 'Database service is starting up. Please try again in a moment.',
    });
  }
});

apiRouter.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'dbu-projectflow-api' });
});

apiRouter.use(authRoutes);
apiRouter.use(academicRoutes);
apiRouter.use(supervisionRoutes);
apiRouter.use(defenseAndAdminRoutes);
apiRouter.use(healthAndDeadlineRoutes);
apiRouter.use(analyticsAndSearchRoutes);
