import prisma from "../../config/db";
import { Prisma } from "../../generated/prisma/client";
import { EmbeddingService } from "./embedding.service";
import { IndexingService } from "./indexing.service";
import { LLmService } from "./llm.service";

type DocumentType = "student" | "teacher" | "all";
type DocumentSource = "Student Data" | "Teacher Data";

interface DocumentCountRow {
  count: bigint;
}

interface SourceTypeCountRow extends DocumentCountRow {
  sourceType: string;
}

interface JsonAnswer {
  answer: string;
}

interface RagDocument {
  id: string;
  chunkKey: string;
  sourceType: DocumentSource;
  sourceId: string;
  sourceLevel: string;
  content: string;
  metadata: unknown;
  similarity: number;
}

export class RagService {
  private readonly embeddingService = new EmbeddingService();
  private readonly llmService = new LLmService();
  private readonly indexingService = new IndexingService();

  async ingestStudentData() {
    return this.indexingService.indexSchoolData();
  }

  async retrieveRelevantData(
    query: string,
    sourceType?: DocumentSource,
    limit = 10,
    rankTeachersByExperience = false
  ): Promise<RagDocument[]> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      throw new Error("Retrieval limit must be an integer between 1 and 50.");
    }

    try {
      const queryEmbedding = await this.embeddingService.generateEmbedding(query);
      const vectorLiteral = `[${queryEmbedding.join(",")}]`;
      return await prisma.$queryRaw<RagDocument[]>(Prisma.sql`
        SELECT
          "id",
          "chunkKey",
          "sourceType",
          "sourceId",
          "sourceLevel",
          "content",
          "metadata",
          1 - ("embedding" <=> CAST(${vectorLiteral} AS vector)) AS "similarity"
        FROM "document_embeddings"
        WHERE "isDeleted" = false
          ${
            sourceType
              ? Prisma.sql`AND "sourceType" = ${sourceType}`
              : Prisma.empty
          }
        ORDER BY
          ${
            rankTeachersByExperience
              ? Prisma.sql`CASE
                  WHEN ("metadata"->>'experience') ~ '^[0-9]+$'
                  THEN ("metadata"->>'experience')::integer
                  ELSE 0
                END DESC,`
              : Prisma.empty
          }
          "embedding" <=> CAST(${vectorLiteral} AS vector)
        LIMIT ${limit}
      `);
    } catch (error) {
      console.error("Error retrieving relevant school data:", error);
      throw error;
    }
  }

  async retieveRelevantStudentData(
    query: string,
    sourceType?: DocumentSource,
    limit = 10
  ): Promise<RagDocument[]> {
    return this.retrieveRelevantData(query, sourceType, limit);
  }

  async queryanswer(
    query: string,
    type?: DocumentType,
    limit = 10,
    asJson = false
  ): Promise<{ answer: string | JsonAnswer; sources: RagDocument[] }> {
    const teacherQuestion =
      /\b(teacher|teachers|staff|faculty|instructor)\b|শিক্ষক|শিক্ষিকা/iu.test(
        query
      );
    const studentQuestion =
      /\b(student|students|pupil|learners?)\b|শিক্ষার্থী|ছাত্র|ছাত্রী/iu.test(
        query
      );
    const asksForBestTeachers =
      /\b(best|top|most experienced|experienced|senior)\b|সেরা|ভালো|অভিজ্ঞ/iu.test(
        query
      ) && teacherQuestion;

    const resolvedType =
      type ??
      (teacherQuestion && !studentQuestion
        ? "teacher"
        : studentQuestion && !teacherQuestion
          ? "student"
          : "all");
    const sourceType: DocumentSource | undefined =
      resolvedType === "teacher"
        ? "Teacher Data"
        : resolvedType === "student"
          ? "Student Data"
          : undefined;

    try {
      const sources = await this.retrieveRelevantData(
        query,
        sourceType,
        limit,
        resolvedType === "teacher" && asksForBestTeachers
      );
      const context = sources
        .map(
          (document, index) =>
            `[Record ${index + 1}; type: ${document.sourceType}; similarity: ${document.similarity.toFixed(3)}]\n${document.content}`
        )
        .join("\n\n");
      const answer = await this.llmService.generateAnswer(
        query,
        context,
        asJson
      );
      let parsedAnswer: string | JsonAnswer = answer;
      if (asJson) {
        const jsonText = answer
          .replace(/^```(?:json)?\s*/i, "")
          .replace(/\s*```$/, "")
          .trim();
        const parsed: unknown = JSON.parse(jsonText);
        if (
          typeof parsed !== "object" ||
          parsed === null ||
          Array.isArray(parsed) ||
          !("answer" in parsed) ||
          typeof parsed.answer !== "string"
        ) {
          throw new Error("The generated JSON answer has an invalid shape.");
        }
        parsedAnswer = { answer: parsed.answer };
      }

      return { answer: parsedAnswer, sources };
    } catch (error) {
      console.error("Error querying school data:", error);
      throw error;
    }
  }

  async getStats() {
    try {
      const totalDocuments = await prisma.$queryRaw<DocumentCountRow[]>(Prisma.sql`
      SElECT COUNT(*) as count FROM "document_embeddings" WHERE "isDeleted" = false;`);
      const sourceTypeCounts = await prisma.$queryRaw<SourceTypeCountRow[]>(Prisma.sql`
      SELECT "sourceType", COUNT(*) as count FROM "document_embeddings" WHERE "isDeleted" = false GROUP BY "sourceType";`);
      const totalStudents = Number(
        sourceTypeCounts.find((row) => row.sourceType === "Student Data")
          ?.count ?? 0n
      );
      const totalTeachers = Number(
        sourceTypeCounts.find((row) => row.sourceType === "Teacher Data")
          ?.count ?? 0n
      );
      return {
        totalActiveDocuments: Number(totalDocuments[0]?.count ?? 0n),
        totalStudents,
        totalTeachers,
      };
    } catch (error) {
      console.error("Error retrieving RAG service stats:", error);
      throw error;
    }
  }
}

export default new RagService();
