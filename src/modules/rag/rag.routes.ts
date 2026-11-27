import { Router } from 'express'
import { RagController } from './rag.controller'




const router = Router() 
router.get('/stats', RagController.getStats) 
router.post('/ingest', RagController.ingestStudents) 

router.post('/query', RagController.queryStudents)
export default router
