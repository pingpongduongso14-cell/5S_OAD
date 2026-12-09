import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  getFeedbacksForFirebaseUid,
  getOrCreateUser,
  getProposalsForFirebaseUid,
  upsertFeedbackRecord,
  upsertProposalRecord,
} from './src/db/users.ts';

const PORT = 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Authenticated profile sync with Cloud SQL users table
  app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const displayName = typeof req.user!.name === 'string' ? req.user!.name : '';
      const user = await getOrCreateUser(uid, email, displayName);
      res.json({ user });
    } catch (error: unknown) {
      console.error('Failed to sync user profile:', error);
      const message = error instanceof Error ? error.message : 'Failed to sync user profile';
      res.status(500).json({ error: message });
    }
  });

  // Authenticated Cloud SQL routes for 5S Feedbacks
  app.get('/api/sql/feedbacks', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      await getOrCreateUser(uid, email);
      const records = await getFeedbacksForFirebaseUid(uid);
      res.json({ feedbacks: records });
    } catch (error: unknown) {
      console.error('Failed to fetch feedbacks from Cloud SQL:', error);
      const message = error instanceof Error ? error.message : 'Failed to fetch feedbacks';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/sql/feedbacks', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const displayName = typeof req.user!.name === 'string' ? req.user!.name : '';
      const user = await getOrCreateUser(uid, email, displayName);

      const body = req.body as Record<string, unknown>;
      const id = typeof body.id === 'string' ? body.id.trim() : '';
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const lab = typeof body.lab === 'string' ? body.lab.trim() : '';
      const areaId = typeof body.areaId === 'string' ? body.areaId.trim() : '';
      const areaCode = typeof body.areaCode === 'string' ? body.areaCode.trim() : '';
      const areaName = typeof body.areaName === 'string' ? body.areaName.trim() : '';
      const floor = typeof body.floor === 'string' ? body.floor.trim() : '';
      const reportedAt = typeof body.reportedAt === 'string' ? body.reportedAt.trim() : '';
      const description = typeof body.description === 'string' ? body.description.trim() : '';
      const severity = typeof body.severity === 'string' ? body.severity.trim() : 'medium';

      if (!id || !title || !lab || !areaId || !areaCode || !areaName || !floor || !reportedAt || !description) {
        res.status(400).json({ error: 'Thiếu thông tin bắt buộc của phản ánh.' });
        return;
      }

      const saved = await upsertFeedbackRecord(user.id, {
        id,
        title,
        lab,
        areaId,
        areaCode,
        areaName,
        floor,
        locationDetail: typeof body.locationDetail === 'string' ? body.locationDetail.trim() : '',
        reportedAt,
        description,
        severity,
        status: typeof body.status === 'string' ? body.status.trim() : 'open',
        resolutionNote: typeof body.resolutionNote === 'string' ? body.resolutionNote.trim() : '',
        notifyEmail: typeof body.notifyEmail === 'string' ? body.notifyEmail.trim() : '',
        reporterName:
          typeof body.reporterName === 'string' && body.reporterName.trim()
            ? body.reporterName.trim()
            : displayName || email || 'Nhân sự 5S',
      });

      res.status(201).json({ feedback: saved });
    } catch (error: unknown) {
      console.error('Failed to save feedback in Cloud SQL:', error);
      const message = error instanceof Error ? error.message : 'Failed to save feedback';
      res.status(500).json({ error: message });
    }
  });

  // Authenticated Cloud SQL routes for 5S Proposals
  app.get('/api/sql/proposals', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      await getOrCreateUser(uid, email);
      const records = await getProposalsForFirebaseUid(uid);
      res.json({ proposals: records });
    } catch (error: unknown) {
      console.error('Failed to fetch proposals from Cloud SQL:', error);
      const message = error instanceof Error ? error.message : 'Failed to fetch proposals';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/sql/proposals', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const displayName = typeof req.user!.name === 'string' ? req.user!.name : '';
      const user = await getOrCreateUser(uid, email, displayName);

      const body = req.body as Record<string, unknown>;
      const id = typeof body.id === 'string' ? body.id.trim() : '';
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const category = typeof body.category === 'string' ? body.category.trim() : '';
      const areaId = typeof body.areaId === 'string' ? body.areaId.trim() : '';
      const areaCode = typeof body.areaCode === 'string' ? body.areaCode.trim() : '';
      const areaName = typeof body.areaName === 'string' ? body.areaName.trim() : '';
      const recipientEmail = typeof body.recipientEmail === 'string' ? body.recipientEmail.trim() : '';
      const submittedAt = typeof body.submittedAt === 'string' ? body.submittedAt.trim() : '';

      if (!id || !title || !category || !areaId || !areaCode || !areaName || !recipientEmail || !submittedAt) {
        res.status(400).json({ error: 'Thiếu thông tin bắt buộc của kiến nghị.' });
        return;
      }

      const saved = await upsertProposalRecord(user.id, {
        id,
        title,
        category,
        priority: typeof body.priority === 'string' ? body.priority.trim() : 'normal',
        status: typeof body.status === 'string' ? body.status.trim() : 'submitted',
        areaId,
        areaCode,
        areaName,
        proposedAreaChange:
          typeof body.proposedAreaChange === 'string' ? body.proposedAreaChange.trim() : '',
        processImprovement:
          typeof body.processImprovement === 'string' ? body.processImprovement.trim() : '',
        proposedSolution:
          typeof body.proposedSolution === 'string' ? body.proposedSolution.trim() : '',
        expectedBenefit:
          typeof body.expectedBenefit === 'string' ? body.expectedBenefit.trim() : '',
        reviewNote: typeof body.reviewNote === 'string' ? body.reviewNote.trim() : '',
        recipientEmail,
        proposerName:
          typeof body.proposerName === 'string' && body.proposerName.trim()
            ? body.proposerName.trim()
            : displayName || email || 'Nhân sự 5S',
        submittedAt,
      });

      res.status(201).json({ proposal: saved });
    } catch (error: unknown) {
      console.error('Failed to save proposal in Cloud SQL:', error);
      const message = error instanceof Error ? error.message : 'Failed to save proposal';
      res.status(500).json({ error: message });
    }
  });

  // Vite middleware for development; static dist serving for production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
