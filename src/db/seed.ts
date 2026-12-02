import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { getDb, getPool } from '@/db';
import * as schema from '@/db/schema';
import { courses, rubrics } from '@/db/schema';
import { CANONICAL_COURSES } from '@/lib/courses/catalog';
import { CANONICAL_RUBRICS } from '@/lib/grading/rubrics-catalog';
import { seedPracticeAssignments } from '@/lib/writing/practice-service';

export async function seedCourses(
  db: Pick<NodePgDatabase<typeof schema>, 'transaction'>,
): Promise<number> {
  const now = new Date();

  await db.transaction(async (tx) => {
    for (const course of CANONICAL_COURSES) {
      await tx
        .insert(courses)
        .values({
          id: course.id,
          slug: course.slug,
          titleVi: course.titleVi,
          titleEn: course.titleEn,
          level: course.level,
          isPublic: course.isPublic,
          sortOrder: course.sortOrder,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: courses.slug,
          set: {
            titleVi: course.titleVi,
            titleEn: course.titleEn,
            level: course.level,
            isPublic: course.isPublic,
            sortOrder: course.sortOrder,
            updatedAt: now,
          },
        });
    }
  });

  return CANONICAL_COURSES.length;
}

export async function seedRubrics(
  db: Pick<NodePgDatabase<typeof schema>, 'transaction'>,
): Promise<number> {
  const now = new Date();

  await db.transaction(async (tx) => {
    for (const rubric of CANONICAL_RUBRICS) {
      const criteria = rubric.criteria.map((criterion) => ({ ...criterion }));
      const errorCodes = rubric.errorCodes.map((errorCode) => ({
        ...errorCode,
      }));

      await tx
        .insert(rubrics)
        .values({
          id: rubric.id,
          code: rubric.code,
          title: rubric.title,
          maxScore: rubric.maxScore,
          criteria,
          errorCodes,
          aiSystemPrompt: rubric.aiSystemPrompt,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: rubrics.code,
          set: {
            title: rubric.title,
            maxScore: rubric.maxScore,
            criteria,
            errorCodes,
            aiSystemPrompt: rubric.aiSystemPrompt,
            updatedAt: now,
          },
        });
    }
  });

  return CANONICAL_RUBRICS.length;
}

export async function seedDatabase(
  db: Pick<NodePgDatabase<typeof schema>, 'transaction'>,
): Promise<{ coursesCount: number; rubricsCount: number }> {
  const coursesCount = await seedCourses(db);
  const rubricsCount = await seedRubrics(db);
  return { coursesCount, rubricsCount };
}

function isExecutedAsCli(): boolean {
  if (typeof process === 'undefined' || !Array.isArray(process.argv)) {
    return false;
  }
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
    console.error('DATABASE_URL is not configured; cannot run db:seed.');
    process.exitCode = 1;
    return;
  }

  try {
    const { coursesCount, rubricsCount } = await seedDatabase(db);
    const practiceCount = await seedPracticeAssignments(db);
    console.log(
      `Seeded ${coursesCount} canonical courses, ${rubricsCount} canonical rubrics, and ${practiceCount} timed practice templates (idempotent).`,
    );
  } catch (error) {
    console.error('Failed to seed database:', error);
    process.exitCode = 1;
  } finally {
    await getPool()?.end().catch(() => {});
  }
}

if (isExecutedAsCli()) {
  void runCli();
}
