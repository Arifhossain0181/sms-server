import { Request, Response } from "express";
import { RagService } from "./rag.service";
import { sendSuccess } from "../../utils/response.util";

const ragService = new RagService();

const getStats = async (_req: Request, res: Response) => {
  try {
    const result = await ragService.getStats();
    return sendSuccess(
      res,
      result,
      "RAG service is operational. Retrieved metrics successfully."
    );
  } catch (error) {
    console.error("Error retrieving RAG stats:", error);
    return res.status(500).json({ message: "Failed to retrieve RAG stats." });
  }
};

const ingestStudents = async (_req: Request, res: Response) => {
  try {
    const result = await ragService.ingestStudentData();
    return res.status(200).json({ data: result });
  } catch (error) {
    console.error("Error ingesting school data:", error);
    return res.status(500).json({ message: "Failed to index school data." });
  }
};

const queryStudents = async (req: Request, res: Response) => {
  const body = req.body as {
    query?: unknown;
    type?: unknown;
    limit?: unknown;
    asJson?: unknown;
  } | null;

  if (!body || typeof body.query !== "string" || !body.query.trim()) {
    return res.status(400).json({ message: "A non-empty query is required." });
  }

  if (
    body.type !== undefined &&
    body.type !== "student" &&
    body.type !== "teacher" &&
    body.type !== "exam" &&
    body.type !== "all"
  ) {
    return res
      .status(400)
      .json({ message: 'type must be "student", "teacher", "exam", or "all".' });
  }

  if (body.asJson !== undefined && typeof body.asJson !== "boolean") {
    return res.status(400).json({ message: "asJson must be a boolean." });
  }

  const limit = body.limit ?? 10;
  if (
    typeof limit !== "number" ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50
  ) {
    return res
      .status(400)
      .json({ message: "limit must be an integer between 1 and 50." });
  }

  try {
    const result = await ragService.queryanswer(
      body.query.trim(),
      body.type as "student" | "teacher" | "exam" | "all" | undefined,
      limit,
      body.asJson
    );
    return res.status(200).json({
      message: "Query completed successfully.",
      data: result,
    });
  } catch (error) {
    console.error("Error querying school data:", error);
    return res.status(500).json({ message: "Failed to search school data." });
  }
};

export const RagController = {
  getStats,
  ingestStudents,
  queryStudents,
};

export default RagController;
