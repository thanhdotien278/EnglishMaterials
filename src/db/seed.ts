import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { getDb, getPool } from '@/db';
import * as schema from '@/db/schema';
import { courses } from '@/db/schema';
import { CANONICAL_COURSES } from '@/lib/courses/catalog';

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
    const seededCount = await seedCourses(db);
    console.log(`Seeded ${seededCount} canonical courses (idempotent).`);
  } catch (error) {
    console.error('Failed to seed courses:', error);
    process.exitCode = 1;
  } finally {
    await getPool()?.end().catch(() => {});
  }
}

if (isExecutedAsCli()) {
  void runCli();
}
