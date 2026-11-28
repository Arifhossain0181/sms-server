import prisma from "../../config/db";
import { Prisma } from "../../generated/prisma/client";
import { EmbeddingService } from "./embedding.service";

const toVectorLiteral = (vector: number[]) => `[${vector.join(",")}]`;

export class IndexingService {
  private readonly embeddingService = new EmbeddingService();

  private async indexDocument(
    chunkKey: string,
    sourceType: string,
    sourceId: string,
    sourceLevel: string,
    content: string,
    metadata: Record<string, unknown>
  ): Promise<void> {
    const embedding = await this.embeddingService.generateEmbedding(content);
    const vectorLiteral = toVectorLiteral(embedding);

    await prisma.$executeRaw(Prisma.sql`
      INSERT INTO "document_embeddings"
        ("id", "chunkKey", "sourceType", "sourceId", "sourceLevel", "content", "metadata", "embedding", "updatedAt")
      VALUES
        (gen_random_uuid(), ${chunkKey}, ${sourceType}, ${sourceId}, ${sourceLevel},
         ${content}, ${JSON.stringify(metadata)}::jsonb, CAST(${vectorLiteral} AS vector), NOW())
      ON CONFLICT ("chunkKey") DO UPDATE SET
        "sourceType" = EXCLUDED."sourceType",
        "sourceId" = EXCLUDED."sourceId",
        "sourceLevel" = EXCLUDED."sourceLevel",
        "content" = EXCLUDED."content",
        "metadata" = EXCLUDED."metadata",
        "embedding" = EXCLUDED."embedding",
        "isDeleted" = false,
        "deletedAt" = NULL,
        "updatedAt" = NOW()
    `);
  }

  async indexStudentDataDocument(
    chunkKey: string,
    sourceType: string,
    sourceId: string,
    sourceLevel: string,
    content: string,
    metadata: Record<string, unknown> = {}
  ): Promise<void> {
    try {
      await this.indexDocument(
        chunkKey,
        sourceType,
        sourceId,
        sourceLevel,
        content,
        metadata
      );
    } catch (error) {
      console.error("Error indexing school data document:", error);
      throw error;
    }
  }

  async indexSchoolData(): Promise<{
    success: boolean;
    studentsIndexed: number;
    teachersIndexed: number;
    message: string;
  }> {
    try {
      const students = await prisma.student.findMany({
        include: {
          user: { select: { email: true } },
          parent: { select: { phone: true } },
          class: { select: { name: true } },
          section: { select: { name: true } },
          school: { select: { name: true } },
        },
      });

      for (const student of students) {
        const phoneNumber = student.parent?.phone ?? null;
        const dateOfBirth = student.dob.toISOString().slice(0, 10);
        const content = [
          `Student Name: ${student.name}`,
          `Student ID: ${student.studentId}`,
          `Email: ${student.user.email}`,
          `Phone Number: ${phoneNumber ?? "Not provided"}`,
          `Address: ${student.address ?? "Not provided"}`,
          `Date of Birth: ${dateOfBirth}`,
          `Gender: ${student.gender}`,
          `Class: ${student.class.name}`,
          `Section: ${student.section.name}`,
          `Roll Number: ${student.rollNumber}`,
          `School: ${student.school?.name ?? "Not provided"}`,
          `Active: ${student.isActive}`,
        ].join("\n");
        const metadata = {
          studentId: student.studentId,
          name: student.name,
          email: student.user.email,
          phoneNumber,
          address: student.address,
          dateOfBirth,
          gender: student.gender,
          class: student.class.name,
          section: student.section.name,
          rollNumber: student.rollNumber,
          school: student.school?.name ?? null,
          isActive: student.isActive,
        };

        await this.indexStudentDataDocument(
          `student-${student.studentId}`,
          "Student Data",
          student.id,
          "student",
          content,
          metadata
        );
      }

      const teachers = await prisma.teacher.findMany({
        include: {
          school: { select: { name: true } },
          subjectAssignments: {
            include: {
              subject: {
                include: {
                  class: { select: { name: true } },
                },
              },
            },
          },
        },
      });

      for (const teacher of teachers) {
        const subjects = teacher.subjectAssignments.map(
          ({ subject }) => `${subject.name} (Class: ${subject.class.name})`
        );
        const joiningDate = teacher.joiningDate.toISOString().slice(0, 10);
        const content = [
          `Teacher Name: ${teacher.name}`,
          `Employee ID: ${teacher.employeeId}`,
          `Email: ${teacher.email}`,
          `Phone: ${teacher.phone ?? "Not provided"}`,
          `Designation: ${teacher.designation ?? "Not provided"}`,
          `Department: ${teacher.department ?? "Not provided"}`,
          `Subject Specialization: ${teacher.subjectSpecialization ?? "Not provided"}`,
          `Assigned Subjects: ${subjects.length ? subjects.join(", ") : "No subjects assigned"}`,
          `Qualification: ${teacher.qualification ?? "Not provided"}`,
          `Experience (years): ${teacher.experience ?? "Not provided"}`,
          `Joining Date: ${joiningDate}`,
          `School: ${teacher.school?.name ?? "Not provided"}`,
          `Active: ${teacher.isActive}`,
        ].join("\n");
        const metadata = {
          employeeId: teacher.employeeId,
          name: teacher.name,
          email: teacher.email,
          phone: teacher.phone,
          designation: teacher.designation,
          department: teacher.department,
          subjectSpecialization: teacher.subjectSpecialization,
          subjects,
          qualification: teacher.qualification,
          experience: teacher.experience,
          joiningDate,
          school: teacher.school?.name ?? null,
          isActive: teacher.isActive,
        };

        await this.indexStudentDataDocument(
          `teacher-${teacher.employeeId}`,
          "Teacher Data",
          teacher.id,
          "teacher",
          content,
          metadata
        );
      }

      return {
        success: true,
        studentsIndexed: students.length,
        teachersIndexed: teachers.length,
        message: `Indexed ${students.length} students and ${teachers.length} teachers successfully.`,
      };
    } catch (error) {
      console.error("Error indexing school data:", error);
      throw error;
    }
  }

  async indexStudentData(): Promise<{
    success: boolean;
    studentsIndexed: number;
    teachersIndexed: number;
    message: string;
  }> {
    return this.indexSchoolData();
  }
}
