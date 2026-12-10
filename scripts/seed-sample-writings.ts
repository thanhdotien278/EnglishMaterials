import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { hashPassword } from 'better-auth/crypto';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { getDb, getPool } from '@/db';
import * as schema from '@/db/schema';
import {
  account,
  assignments,
  classEnrollments,
  classes,
  classTeachers,
  submissions,
  user,
} from '@/db/schema';
import { DEMO_USER_PASSWORD, seedDatabase, seedDemoUsers } from '@/db/seed';

export const SAMPLE_CLASS_ID = 'demo-class-writing-b1';
export const SAMPLE_ASSIGNMENT_5C_ID = 'assign-sample-paragraph-5c';
export const SAMPLE_ASSIGNMENT_10PT_ID = 'assign-sample-paragraph-10pt';

export const SAMPLE_STUDENTS = [
  {
    id: 'demo-student',
    accountId: 'demo-account-student',
    name: 'Demo Student (Khá · B2)',
    email: 'student.demo@example.com',
    username: 'demo_student',
    studentCode: 'HV01',
  },
  {
    id: 'sample-student-b1',
    accountId: 'sample-account-b1',
    name: 'Nguyễn Minh Anh (TB · B1)',
    email: 'sample.b1@example.com',
    username: 'sample_student_b1',
    studentCode: 'HV02',
  },
  {
    id: 'sample-student-weak',
    accountId: 'sample-account-weak',
    name: 'Trần Văn Nam (Yếu · Cổng chặn)',
    email: 'sample.weak@example.com',
    username: 'sample_student_weak',
    studentCode: 'HV03',
  },
] as const;

const SAMPLE_ESSAY_STRONG_B2 =
  'Learning English brings significant academic and career advantages to university students in Vietnam. First, proficiency in English grants students direct access to international textbooks, peer-reviewed journals, and online courses that are rarely translated into Vietnamese. For example, engineering and medical undergraduates can follow up-to-date global research rather than relying solely on outdated lecture notes. Second, strong English communication skills substantially expand employment opportunities after graduation. Because multinational corporations and domestic technology firms increasingly collaborate with overseas partners, candidates who can write clear reports and participate in meetings in English often receive higher starting salaries and faster promotions. Moreover, using English confidently enables young scholars to join exchange programs and international conferences. In conclusion, mastering English equips Vietnamese university students with both up-to-date knowledge and competitive career prospects in a globalized economy.';

const SAMPLE_ESSAY_AVG_B1 =
  'Although English is very important for university students in Vietnam, but many students still face difficult when learning it. First of all, English help students to find a good job after graduate. Nowadays, a lot of foreign companies in Vietnam need workers who can speak and write English well, they often pay higher salary for these staffs. For example, my cousin work in an IT company and he earn double money because he know English. Secondly, students can read many useful book and watch video on the internet to improve their knowledge. However, some kids feel shy when speaking English in class, this makes them improve slowly. In short, English bring many benefit for our future career and study.';

const SAMPLE_ESSAY_WEAK_GATE =
  'English is very important today. Students need learn English for work and travel. When they know English they can talk with foreigner and get good job. Therefore everyone should study English hard every day.';

const SAMPLE_ESSAY_10PT =
  'Developing effective self-study habits is essential for university learners who want to achieve long-term academic success. Unlike high school, university courses expect students to manage their own reading schedules and synthesize complex ideas independently. To begin with, setting clear weekly study goals helps learners prioritize difficult subjects instead of cramming before final exams. For instance, breaking a research assignment into daily milestones reduces stress and improves writing quality. Furthermore, reflecting on teacher feedback enables students to identify recurring grammar or vocabulary weaknesses and avoid repeating the same mistakes in future drafts. Overall, disciplined self-study builds both academic independence and lifelong learning confidence.';

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export async function seedSampleWritings(
  db: Pick<NodePgDatabase<typeof schema>, 'transaction' | 'select'>,
): Promise<{ submissionsCount: number }> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed sample writings in production.');
  }

  await seedDatabase(db);
  await seedDemoUsers(db, { nodeEnv: 'development' });

  const now = new Date();
  const passwordHash = await hashPassword(DEMO_USER_PASSWORD);

  await db.transaction(async (tx) => {
    const resolvedStudentIds = new Map<string, string>();
    // Ensure all sample student accounts exist and resolve actual IDs safely
    for (const st of SAMPLE_STUDENTS) {
      const inserted = await tx
        .insert(user)
        .values({
          id: st.id,
          name: st.name,
          email: st.email,
          emailVerified: true,
          username: st.username,
          displayUsername: st.username,
          role: 'student',
          studentCode: st.studentCode,
          preferredLang: 'vi',
          mustChangePassword: false,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing()
        .returning({ id: user.id });

      let actualUserId = inserted[0]?.id;
      if (!actualUserId) {
        const [found] = await tx
          .select({ id: user.id })
          .from(user)
          .where(eq(user.email, st.email))
          .limit(1);
        actualUserId = found?.id ?? st.id;
      }
      resolvedStudentIds.set(st.id, actualUserId);

      if (inserted.length > 0) {
        await tx
          .insert(account)
          .values({
            id: st.accountId,
            accountId: actualUserId,
            providerId: 'credential',
            userId: actualUserId,
            password: passwordHash,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoNothing();
      }
    }

    // Ensure demo class exists
    await tx
      .insert(classes)
      .values({
        id: SAMPLE_CLASS_ID,
        courseId: 'course-writing',
        code: 'WRITING-B1-DEMO',
        name: 'Lớp Thực hành Writing B1–B2 (Demo AI)',
        joinCode: 'DEMO-WB1',
        term: '2026-Q4',
        aiDailyQuota: 10,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: classes.id,
        set: {
          name: 'Lớp Thực hành Writing B1–B2 (Demo AI)',
          isActive: true,
          aiDailyQuota: 10,
          updatedAt: now,
        },
      });

    // Assign demo-teacher to demo class
    await tx
      .insert(classTeachers)
      .values({
        classId: SAMPLE_CLASS_ID,
        teacherId: 'demo-teacher',
        assignedAt: now,
      })
      .onConflictDoNothing();

    // Enroll sample students
    for (const st of SAMPLE_STUDENTS) {
      const actualUserId = resolvedStudentIds.get(st.id) ?? st.id;
      await tx
        .insert(classEnrollments)
        .values({
          id: `enroll-${SAMPLE_CLASS_ID}-${st.id}`,
          classId: SAMPLE_CLASS_ID,
          userId: actualUserId,
          studentCodeInClass: st.studentCode,
          status: 'active',
          joinedAt: now,
        })
        .onConflictDoNothing();
    }

    // Ensure two open assignments (5-criterion 25pt rubric + 10pt paragraph rubric)
    await tx
      .insert(assignments)
      .values({
        id: SAMPLE_ASSIGNMENT_5C_ID,
        courseId: 'course-writing',
        classId: SAMPLE_CLASS_ID,
        rubricId: 'rubric-paragraph-analytic-5',
        moduleType: 'paragraph_analytic_5',
        title: 'Đoạn văn B1–B2: Lợi ích học tiếng Anh (Rubric 5 tiêu chí)',
        promptConfig: {
          prompt:
            'Write an academic paragraph (120–180 words) discussing the benefits of learning English for university students in Vietnam.',
          instructions:
            'Include a clear topic sentence with a controlling idea, 2–3 well-developed supporting points (PEEL), appropriate cohesive devices, and a concluding sentence.',
          instructionsVi:
            'Viết một đoạn văn học thuật (120–180 từ) có câu chủ đề, 2–3 luận điểm phát triển theo PEEL, từ nối phù hợp và câu kết.',
          minWords: 120,
          maxWords: 180,
          aiInstantRelease: false,
        },
        timeLimitSec: 1800,
        allowRevision: true,
        maxAttempts: 2,
        strictMode: false,
        blockPaste: false,
        status: 'open',
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: assignments.id,
        set: {
          rubricId: 'rubric-paragraph-analytic-5',
          moduleType: 'paragraph_analytic_5',
          status: 'open',
          updatedAt: now,
        },
      });

    await tx
      .insert(assignments)
      .values({
        id: SAMPLE_ASSIGNMENT_10PT_ID,
        courseId: 'course-writing',
        classId: SAMPLE_CLASS_ID,
        rubricId: 'rubric-paragraph',
        moduleType: 'paragraph',
        title: 'Academic Paragraph: Self-Study Habits (Thang 10)',
        promptConfig: {
          prompt:
            'Write a paragraph (120–160 words) explaining why self-study habits are important for university students.',
          instructionsVi:
            'Viết đoạn văn 120–160 từ giải thích tầm quan trọng của thói quen tự học đối với sinh viên đại học.',
          minWords: 120,
          maxWords: 160,
          aiInstantRelease: false,
        },
        timeLimitSec: 1800,
        allowRevision: true,
        maxAttempts: 2,
        strictMode: false,
        blockPaste: false,
        status: 'open',
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: assignments.id,
        set: {
          rubricId: 'rubric-paragraph',
          moduleType: 'paragraph',
          status: 'open',
          updatedAt: now,
        },
      });

    const sampleSubmissions = [
      {
        id: 'sub-sample-strong-b2',
        assignmentId: SAMPLE_ASSIGNMENT_5C_ID,
        studentId: 'demo-student',
        title:
          'Benefits of Learning English for Vietnamese University Students',
        text: SAMPLE_ESSAY_STRONG_B2,
        durationSec: 1120,
      },
      {
        id: 'sub-sample-avg-b1',
        assignmentId: SAMPLE_ASSIGNMENT_5C_ID,
        studentId: 'sample-student-b1',
        title: 'Why English Matters for Students',
        text: SAMPLE_ESSAY_AVG_B1,
        durationSec: 980,
      },
      {
        id: 'sub-sample-weak-gate',
        assignmentId: SAMPLE_ASSIGNMENT_5C_ID,
        studentId: 'sample-student-weak',
        title: 'English Today',
        text: SAMPLE_ESSAY_WEAK_GATE,
        durationSec: 420,
      },
      {
        id: 'sub-sample-10pt',
        assignmentId: SAMPLE_ASSIGNMENT_10PT_ID,
        studentId: 'demo-student',
        title: 'Self-Study Habits at University',
        text: SAMPLE_ESSAY_10PT,
        durationSec: 1050,
      },
    ];

    for (const item of sampleSubmissions) {
      const actualStudentId =
        resolvedStudentIds.get(item.studentId) ?? item.studentId;
      const existing = await tx
        .select({ id: submissions.id })
        .from(submissions)
        .where(eq(submissions.id, item.id))
        .limit(1);

      if (existing.length === 0) {
        await tx.insert(submissions).values({
          id: item.id,
          assignmentId: item.assignmentId,
          studentId: actualStudentId,
          classId: SAMPLE_CLASS_ID,
          attemptNo: 1,
          content: {
            title: item.title,
            text: item.text,
          },
          wordCount: countWords(item.text),
          durationSec: item.durationSec,
          telemetry: { tabSwitches: 0, pasteEvents: [] },
          isFlagged: false,
          status: 'submitted',
          submittedAt: now,
          createdAt: now,
          updatedAt: now,
        });
      }
    }
  });

  return { submissionsCount: 4 };
}

function isExecutedAsCli(): boolean {
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  try {
    return import.meta.url === pathToFileURL(realpathSync(entry)).href;
  } catch {
    return import.meta.url === pathToFileURL(entry).href;
  }
}

async function runCli() {
  try {
    process.loadEnvFile?.();
  } catch {}

  const db = getDb();
  if (!db) {
    console.error('DATABASE_URL is not configured.');
    process.exitCode = 1;
    return;
  }

  try {
    const res = await seedSampleWritings(db);
    console.log(
      `Seeded ${res.submissionsCount} sample student writings in class ${SAMPLE_CLASS_ID} (idempotent).`,
    );
  } catch (error) {
    console.error('Failed to seed sample writings:', error);
    process.exitCode = 1;
  } finally {
    await getPool()
      ?.end()
      .catch(() => {});
  }
}

if (isExecutedAsCli()) {
  void runCli();
}
