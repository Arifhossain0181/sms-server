import { Router } from 'express';
import { RagController } from './rag.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizeRoles } from '../../middleware/role.middleware';

const router = Router();
router.get('/stats', RagController.getStats);
router.post(
  '/ingest',
  authenticate,
  authorizeRoles('SCHOOL_ADMIN', 'SUPER_ADMIN'),
  RagController.ingestStudents
);
router.post('/query', RagController.queryStudents);

export default router;
