import prisma from "../../config/db";
import { Prisma } from "../../generated/prisma/client";
import { EmbeddingService } from "./embedding.service";
import { IndexingService } from "./indexing.service";
import { LLmService } from "./llm.service";

type DocumentType = "student" | "teacher" | "exam" | "all";
type DocumentSource = "Student Data" | "Teacher Data" | "Exam Data";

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
  keywordScore?: number;
}

const STOP_WORDS = new Set([
  "a",
  "about",
  "all",
  "an",
  "and",
  "any",
  "are",
  "by",
  "class",
  "count",
  "data",
  "detail",
  "details",
  "do",
  "does",
  "enrolled",
  "exam",
  "exams",
  "find",
  "for",
  "from",
  "give",
  "how",
  "id",
  "in",
  "info",
  "information",
  "is",
  "list",
  "many",
  "me",
  "name",
  "number",
  "of",
  "on",
  "please",
  "record",
  "records",
  "roll",
  "schedule",
  "schedules",
  "school",
  "show",
  "student",
  "students",
  "teacher",
  "teachers",
  "tell",
  "the",
  "their",
  "to",
  "total",
  "what",
  "where",
  "which",
  "who",
  "with",
  "আছে",
  "কত",
  "কতজন",
  "কি",
  "কী",
  "কে",
  "ছাত্র",
  "ছাত্রী",
  "তথ্য",
  "দাও",
  "দেখাও",
  "নাম",
  "পরীক্ষা",
  "বলো",
  "মোট",
  "শিক্ষক",
  "শিক্ষার্থী",
  "সংখ্যা",
  "সম্পর্কে",
  "সব",
]);

const extractSearchTerms = (query: string): string[] => {
  const tokens = query
    .replace(/[^\p{L}\p{N}\s@._-]/gu, " ")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token.toLowerCase()));

  return Array.from(new Set(tokens)).slice(0, 6);
};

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
      let queryEmbedding: number[] | null = null;
      try {
        queryEmbedding = await this.embeddingService.generateEmbedding(query);
      } catch (embeddingError) {
        console.warn(
          "Embedding generation unavailable, falling back to keyword search:",
          embeddingError instanceof Error
            ? embeddingError.message
            : embeddingError
        );
      }

      const vectorLiteral = queryEmbedding
        ? `[${queryEmbedding.join(",")}]`
        : null;
      const searchTerms = extractSearchTerms(query);
      const isListOrClassQuery =
        /\b(class|section|all|list|students|teachers|exams)\b|শ্রেণি|সব/iu.test(
          query
        );

      const keywordScoreSql = searchTerms.length
        ? Prisma.join(
            searchTerms.map((term) => {
              const likePattern = `%${term}%`;
              return Prisma.sql`(
                CASE WHEN LOWER(COALESCE("metadata"->>'studentId', '')) = LOWER(${term}) THEN 15 ELSE 0 END +
                CASE WHEN LOWER(COALESCE("metadata"->>'employeeId', '')) = LOWER(${term}) THEN 15 ELSE 0 END +
                CASE WHEN LOWER(COALESCE("metadata"->>'name', '')) = LOWER(${term}) THEN 10 ELSE 0 END +
                CASE WHEN COALESCE("metadata"->>'name', '') ILIKE ${likePattern} THEN 6 ELSE 0 END +
                CASE WHEN "content" ILIKE ${likePattern} THEN 2 ELSE 0 END
              )`;
            }),
            " + "
          )
        : Prisma.sql`0`;

      const rows = await prisma.$queryRaw<RagDocument[]>(Prisma.sql`
        SELECT
          "id",
          "chunkKey",
          "sourceType",
          "sourceId",
          "sourceLevel",
          "content",
          "metadata",
          ${
            vectorLiteral
              ? Prisma.sql`1 - ("embedding" <=> CAST(${vectorLiteral} AS vector))`
              : Prisma.sql`0::double precision`
          } AS "similarity",
          (${keywordScoreSql})::integer AS "keywordScore"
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
          "keywordScore" DESC
          ${
            vectorLiteral
              ? Prisma.sql`, "embedding" <=> CAST(${vectorLiteral} AS vector)`
              : Prisma.empty
          }
        LIMIT ${limit}
      `);

      const stripScore = (items: RagDocument[]): RagDocument[] =>
        items.map((item) => {
          const { keywordScore, ...rest } = item;
          void keywordScore;
          return rest;
        });

      if (!isListOrClassQuery) {
        const exactEntityMatches = rows.filter(
          (row) => Number(row.keywordScore ?? 0) >= 8
        );
        if (exactEntityMatches.length > 0) {
          return stripScore(exactEntityMatches);
        }
      }

      const keywordMatches = rows.filter(
        (row) => Number(row.keywordScore ?? 0) > 0
      );
      if (keywordMatches.length > 0) {
        return stripScore(keywordMatches);
      }

      return stripScore(rows);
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
      /\b(teacher|teachers|staff|faculty|instructor|tch-[a-z0-9]+)\b|শিক্ষক|শিক্ষিকা/iu.test(
        query
      );
    const studentQuestion =
      /\b(student|students|pupil|learners?|admission|enrolled|roll|std-[a-z0-9]+)\b|শিক্ষার্থী|ছাত্র|ছাত্রী|ভর্তি|রোল/iu.test(
        query
      );
    const examQuestion =
      /\b(exam|exams|test|midterm|mid|final|schedule|routine|marks?|result|grade)\b|পরীক্ষা|রুটিন|রেজাল্ট|নম্বর/iu.test(
        query
      );
    const asksForBestTeachers =
      /\b(best|top|most experienced|experienced|senior)\b|সেরা|ভালো|অভিজ্ঞ/iu.test(
        query
      ) && teacherQuestion;

    const detectedCategoryCount =
      Number(teacherQuestion) + Number(studentQuestion) + Number(examQuestion);
    const detectedType: DocumentType =
      detectedCategoryCount !== 1
        ? "all"
        : teacherQuestion
          ? "teacher"
          : studentQuestion
            ? "student"
            : "exam";

    const resolvedType =
      type && type !== "all" ? type : detectedType;
    const sourceType: DocumentSource | undefined =
      resolvedType === "teacher"
        ? "Teacher Data"
        : resolvedType === "student"
          ? "Student Data"
          : resolvedType === "exam"
            ? "Exam Data"
            : undefined;

    try {
      const [sources, studentCount, activeStudentCount, teacherCount, examCount] =
        await Promise.all([
          this.retrieveRelevantData(
            query,
            sourceType,
            limit,
            resolvedType === "teacher" && asksForBestTeachers
          ),
          prisma.student.count(),
          prisma.student.count({ where: { isActive: true } }),
          prisma.teacher.count(),
          prisma.exam.count(),
        ]);

      const summaryHeader = `[School Totals Summary]\nTotal Students: ${studentCount} (Active: ${activeStudentCount})\nTotal Teachers: ${teacherCount}\nTotal Exams: ${examCount}`;
      const recordContext = sources
        .map(
          (document, index) =>
            `[Record ${index + 1}; type: ${document.sourceType}; similarity: ${document.similarity.toFixed(3)}]\n${document.content}`
        )
        .join("\n\n");
      const context = recordContext
        ? `${summaryHeader}\n\n${recordContext}`
        : summaryHeader;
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
      const totalExams = Number(
        sourceTypeCounts.find((row) => row.sourceType === "Exam Data")
          ?.count ?? 0n
      );
      return {
        totalActiveDocuments: Number(totalDocuments[0]?.count ?? 0n),
        totalStudents,
        totalTeachers,
        totalExams,
      };
    } catch (error) {
      console.error("Error retrieving RAG service stats:", error);
      throw error;
    }
  }
}

export default new RagService();
