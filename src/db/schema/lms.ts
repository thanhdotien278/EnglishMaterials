import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { user } from './auth';

export const courses = pgTable(
  'courses',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    titleVi: text('title_vi').notNull(),
    titleEn: text('title_en').notNull(),
    level: text('level').notNull(),
    isPublic: boolean('is_public').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('courses_sort_order_idx').on(table.sortOrder)],
);

export const classes = pgTable(
  'classes',
  {
    id: text('id').primaryKey(),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'restrict' }),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    joinCode: text('join_code').notNull().unique(),
    term: text('term').notNull().default(''),
    aiDailyQuota: integer('ai_daily_quota').notNull().default(5),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('classes_course_id_idx').on(table.courseId),
    check('classes_ai_daily_quota_check', sql`${table.aiDailyQuota} >= 0`),
  ],
);

export const classTeachers = pgTable(
  'class_teachers',
  {
    classId: text('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    assignedAt: timestamp('assigned_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.classId, table.teacherId] }),
    index('class_teachers_teacher_id_idx').on(table.teacherId),
  ],
);

export const classEnrollments = pgTable(
  'class_enrollments',
  {
    id: text('id').primaryKey(),
    classId: text('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    studentCodeInClass: text('student_code_in_class').notNull(),
    status: text('status').notNull().default('active'),
    joinedAt: timestamp('joined_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('class_enrollments_class_user_uidx').on(
      table.classId,
      table.userId,
    ),
    index('class_enrollments_user_id_idx').on(table.userId),
    index('class_enrollments_class_id_idx').on(table.classId),
    check(
      'class_enrollments_status_check',
      sql`${table.status} IN ('active', 'dropped')`,
    ),
  ],
);
