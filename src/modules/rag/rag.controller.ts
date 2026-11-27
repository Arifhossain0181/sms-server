import { Request, Response } from 'express';
import { RagService } from './rag.service';

const ragService = new RagService();
const getStats = async (req: Request, res: Response) => {
  console.log("connected to getStats", req.query);
  res.status(200).json({ messageinfo: 'Stats retrieved successfully' });
  }
  const ingestStudents = async (req: Request, res: Response) => {
    const result = await ragService.ingestStudentData();
    res.status(200).json(result);
  }


  export const RagController = {
    getStats,
    ingestStudents
  };

  const queryStudents = async (req: Request, res: Response) => {
    try{ 
      const { query } = req.body;
      // Perform the query logic here
      if (!query) {
        return res.status(400).json({ message: 'Query is required' });
      } 
      const result = await ragService.queryanswer(query);

      sendResponse(res, 200, { message: 'Query executed successfully' });
    }
    catch (error) {
      console.error("Error querying students:", error);
    }
  }

  export default RagController;