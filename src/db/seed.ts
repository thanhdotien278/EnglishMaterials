import { pathToFileURL } from 'node:url';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { getDb, getPool } from '@/db';
import * as schema from '@/db/schema';
import { courses } from '@/db/schema';
import { CANONICAL_COURSES } from '@/lib/courses/catalog';

export async function seedCourses(
  db: Pick<NodePgDatabase<typeof schema>, 'insert'>,
): Promise<number> {
  const now = new Date();

  for (const course of CANONICAL_COURSES) {
    await db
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

  return CANONICAL_COURSES.length;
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
  } finally {
    await getPool()?.end().catch(() => {});
  }
}

const isMain =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  void runCli();
}
