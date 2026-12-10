import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { hashPassword } from 'better-auth/crypto';
import { eq, inArray } from 'drizzle-orm';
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
import { countWords } from '@/lib/results/revisions';

export const EXAMPLE_CLASS_ID = 'example-class-dh-hp2';
export const EXAMPLE_CLASS_CODE = 'DH-HP2-AI-TEST';
export const EXAMPLE_ASSIGNMENT_A1_ID = 'assign-dh-hp2-a1-rural-cities';
export const EXAMPLE_ASSIGNMENT_A2_ID = 'assign-dh-hp2-a2-childhood-obesity';

export const EXAMPLE_STUDENTS = [
  {
    id: 'example-student-01',
    accountId: 'example-account-01',
    name: 'Lê Thu Hà',
    email: 'dh.hp2.sv01@example.com',
    username: 'dh_hp2_sv01',
    studentCode: 'DH-HP2-SV01',
  },
  {
    id: 'example-student-02',
    accountId: 'example-account-02',
    name: 'Phạm Quốc Khánh',
    email: 'dh.hp2.sv02@example.com',
    username: 'dh_hp2_sv02',
    studentCode: 'DH-HP2-SV02',
  },
  {
    id: 'example-student-03',
    accountId: 'example-account-03',
    name: 'Nguyễn Thảo Vy',
    email: 'dh.hp2.sv03@example.com',
    username: 'dh_hp2_sv03',
    studentCode: 'DH-HP2-SV03',
  },
  {
    id: 'example-student-04',
    accountId: 'example-account-04',
    name: 'Trần Đức Minh',
    email: 'dh.hp2.sv04@example.com',
    username: 'dh_hp2_sv04',
    studentCode: 'DH-HP2-SV04',
  },
  {
    id: 'example-student-05',
    accountId: 'example-account-05',
    name: 'Hoàng Ngọc Linh',
    email: 'dh.hp2.sv05@example.com',
    username: 'dh_hp2_sv05',
    studentCode: 'DH-HP2-SV05',
  },
] as const;

export interface ExampleSubmissionSeed {
  id: string;
  assignmentId: string;
  studentId: string;
  attemptNo: number;
  title: string;
  text: string;
  durationSec: number;
}

export const EXAMPLE_SUBMISSIONS: readonly ExampleSubmissionSeed[] = [
  // SV01 (3 bài: khá-giỏi B2, làm tốt cả A1 và A2)
  {
    id: 'sub-dh-hp2-01',
    assignmentId: EXAMPLE_ASSIGNMENT_A1_ID,
    studentId: 'example-student-01',
    attemptNo: 1,
    title: 'DH-HP2-01 · Why Young People Leave Rural Areas',
    durationSec: 1140,
    text: 'There are two main reasons why young people leave rural areas for big cities. First, urban areas offer far better job opportunities and higher income than the countryside. While rural work is mostly limited to farming, big cities provide diverse industries and strong career growth. For example, many graduates move to Ho Chi Minh City or Hanoi for tech and finance jobs that pay two to three times higher salaries. Second, cities provide better access to higher education and modern facilities. Because the countryside often lacks colleges and quality hospitals, young people relocate to urban centers for better opportunities. For instance, thousands of rural students move to big cities annually to attend top universities and use modern healthcare services. In conclusion, better career prospects and improved educational and living standards are the primary factors driving young people from the countryside to major cities.',
  },
  {
    id: 'sub-dh-hp2-37',
    assignmentId: EXAMPLE_ASSIGNMENT_A2_ID,
    studentId: 'example-student-01',
    attemptNo: 1,
    title: 'DH-HP2-37 · Main Causes of Childhood Obesity',
    durationSec: 1080,
    text: 'Obesity among children is mainly caused by two primary factors. First, one reason is unhealthy eating habits among young people today. Many children gain weight because they regularly consume foods high in sugar, fat, and calories instead of nutritious home-cooked meals. For example, they frequently eat fast food like hamburgers, fried chicken, and sugary soft drinks after school. In addition, another major factor is a lack of physical exercise. Nowadays, children tend to spend too much free time on electronic devices instead of outdoor activities, and this is caused by the growing popularity of video games and smartphones. Due to this inactive lifestyle, they end up burning fewer calories and accumulating excess body fat. To sum up, unhealthy eating habits and a lack of physical exercise are the two main causes of obesity among children, so parents should encourage healthier lifestyles.',
  },
  {
    id: 'sub-dh-hp2-38',
    assignmentId: EXAMPLE_ASSIGNMENT_A2_ID,
    studentId: 'example-student-01',
    attemptNo: 2,
    title: 'DH-HP2-38 · Why Obesity Is Common Among Children (Lần 2)',
    durationSec: 1260,
    text: 'There are two main reasons why obesity is becoming increasingly common among children. First, many young people have developed unhealthy eating habits. Modern diets often include large amounts of processed food and fast food, which are packed with high levels of sugar, unhealthy fats, and extra calories. For example, regular consumption of sugary sodas, candy, and fried fast-food meals makes it very easy for children to take in far more energy than their bodies actually need. Second, a lack of physical activity plays a major role in childhood weight gain. Instead of spending their free time playing outdoors or participating in sports, many children spend hours each day sitting in front of television, computer, or smartphone screens. As a result, they burn far fewer calories throughout the day and gradually gain excess weight over time. To sum up, poor eating habits and insufficient physical activity are the main causes of weight gain in children.',
  },

  // SV02 (3 bài: trung bình B1, có lỗi fragment, SVA, lặp từ/ngắt dòng)
  {
    id: 'sub-dh-hp2-04',
    assignmentId: EXAMPLE_ASSIGNMENT_A1_ID,
    studentId: 'example-student-02',
    attemptNo: 1,
    title: 'DH-HP2-04 · Leaving Rural Areas for Big Cities',
    durationSec: 990,
    text: "There are two main reasons why young people leave rural areas for big cities. Firstly, there are more better opportunities for young people to build their career in big cities because many large companies and factories tend to grow in big cities, which offer a wide range of job and pay high salaries. This helps people earn more money and improve their living standards. Secondly, people who live in big cities can reach a lot of modern infrastructure such as hospitals, schools, highways... without spending a lot of time because they are all available and the transportation is more convenient in cities than rural areas. It makes people's living become more comfortable and enjoyable. As a result, large cities are definitely a better choice for young people to live in.",
  },
  {
    id: 'sub-dh-hp2-42',
    assignmentId: EXAMPLE_ASSIGNMENT_A2_ID,
    studentId: 'example-student-02',
    attemptNo: 1,
    title: 'DH-HP2-42 · Two Main Reasons of Obesity Among Children',
    durationSec: 1020,
    text: 'Nowaday, there are two main reason of obesity among children.\nFisrt of all, the widespread consumption of unhealthy food makes a major role in weight gain. Because of children regularly eating fast food and sugary snack, which are high in calories but low in vital nutrient. For instance, a lot of student drinking a cup of milk tea or soda every afternoon after school.\nSecondly, a lack of physical activity is another key factor behind this issue. Teenager spend hours in front of screen, such as smartphone, television or computer game rather than playing physical exercise. Without regular exercise , children cannot burn the calories they eat, gradually leading to weight gain.\nIn conclusion, it is clear that dietary choices and regular physical activity are vital to reduce childhood obesity.',
  },
  {
    id: 'sub-dh-hp2-18',
    assignmentId: EXAMPLE_ASSIGNMENT_A1_ID,
    studentId: 'example-student-02',
    attemptNo: 2,
    title: 'DH-HP2-18 · Primary Reasons Young People Move to Cities (Lần 2)',
    durationSec: 1110,
    text: 'There are two primary reasons why many young people choose to leave rural areas for big cities. One reason is those big cities offer better education chances. This is caused by having the modern facilities, top universities, and good teachers in major urban hubs. For example, many students move to Hanoi or Ho Chi Minh City to study at national universities. Another important factor is that young people can find many jobs and earn higher salaries. Due to the fact that cities have more multinational companies, factories, and career advancement paths than the countryside. Young graduates can easily find high-paying IT or finance jobs in city centres. To sum up, many young people leave the countryside because cities offer better education and more career chances.',
  },

  // SV03 (2 bài: lỗi chính tả, thiếu khoảng trắng sau dấu câu, lỗi bộ gõ Telex)
  {
    id: 'sub-dh-hp2-10',
    assignmentId: EXAMPLE_ASSIGNMENT_A1_ID,
    studentId: 'example-student-03',
    attemptNo: 1,
    title: 'DH-HP2-10 · Reasons Young People Leave Rural Areas',
    durationSec: 870,
    text: 'Thera are two main reasons why young people leave rual areas to live and work in big cities.First,urban areas offer better job opportunities and higher income.Because there are more compaies and factories in cities,young workers can earn much higher salaries than by farming in rural areas.For example,many young people find good jobs at tech companies and international ofices in big cities like Hanoi or Ho Chi Minh City.Second,big cities provide better education and modern facilities.Unlike villages,urban areas have top universities,advanced hospitals,and exciting entertainment centers.For instance,young people can study at famous universities,shop at modern shopipng malls,and get healthcare at large hospitals.In short,better job opportunities and modern facilities are the two main reasons why young people move to big cities.',
  },
  {
    id: 'sub-dh-hp2-71',
    assignmentId: EXAMPLE_ASSIGNMENT_A2_ID,
    studentId: 'example-student-03',
    attemptNo: 1,
    title: 'DH-HP2-71 · Why Children Become Obese',
    durationSec: 910,
    text: 'There are two main reasons why children become obese. First, one reason í unhealthy eating habits. Many children eat tô much fast food, such as hamburgers and pizza. They also eat sweets and drink soft drinks such as cola. These foods and drinks contain a lot of sugar, so eating them everyday can make children gain weight. Second, another reason is lack of exercise. Many children spend too much time watching TV and playing game. They do not play outside or play sports with their friends. For example, they often sit for many hours and do not walk. As a result, they burn fewer calories. In conclusion, unhealthy eating habits and lack of exercise are two the main causes of obesity in children.',
  },

  // SV04 (3 bài: yếu / thiếu từ / thiếu câu kết / chép chữ khung đề)
  {
    id: 'sub-dh-hp2-31',
    assignmentId: EXAMPLE_ASSIGNMENT_A1_ID,
    studentId: 'example-student-04',
    attemptNo: 1,
    title: 'DH-HP2-31 · Young People Move to Big Cities',
    durationSec: 690,
    text: 'To day have alot young people leave rural areas for big cities like Hà Nội, Hồ Chí Minh City, Đà Nẵng city.... Because cities provite may jods for bule - collar and white - collar. They can become shipper, ride-hailing driver, chef, factory worker.... or become office worker.\nIn the city young people have alot of school and vocational training centers to choice. example in the Hà Nội have alot of university: Vietnam National University, Hanoi; Hanoi University of Science and Technology,... or Sunflower vocational training center help the young people leand electrican, mechanic, ..\nSo more and more young people leave rural areas for big cities to study and work.',
  },
  {
    id: 'sub-dh-hp2-41',
    assignmentId: EXAMPLE_ASSIGNMENT_A2_ID,
    studentId: 'example-student-04',
    attemptNo: 1,
    title: 'DH-HP2-41 · Causes of Childhood Obesity',
    durationSec: 540,
    text: 'Obesity among children is mainly caused by two key factors. The first, many people have unhealthy eating habits, such as fast food. Explain that high fat and sugar cause weight gain easily. For example, many kids eat burgers and drink soda every day\nThe second is not playing sports or doing exercise. Explain that spending 3-4 hours a day watching TV or playing games does not burn energy. Result become overweight\nIn short, poor diets and inactive lifestyles are the reasons why childhood obesity is increasing',
  },
  {
    id: 'sub-dh-hp2-03',
    assignmentId: EXAMPLE_ASSIGNMENT_A1_ID,
    studentId: 'example-student-04',
    attemptNo: 2,
    title: 'DH-HP2-03 · Rural to Urban Migration (Lần 2)',
    durationSec: 780,
    text: 'There are two main reasons why young people leave rural areas for big cities: better job opportunities and better access to education. Firstly, rural areas offer few jobs, and most of them are in farming, which often brings low and unstable pay. In contrast, cities have many industries and much higher salaries. For example, factories in Ho Chi Minh City and Binh Duong hire thousands of young workers from the countryside every year. Secondly, big cities provide better education. Good universities and colleges are concentrated in large urban areas, while rural schools often lack teachers and modern facilities.',
  },

  // SV05 (3 bài: lạc đề hoàn toàn, nộp nhầm đề, dán lặp đoạn 2 lần)
  {
    id: 'sub-dh-hp2-15',
    assignmentId: EXAMPLE_ASSIGNMENT_A1_ID,
    studentId: 'example-student-05',
    attemptNo: 1,
    title: 'DH-HP2-15 · Why Learning English Is Essential',
    durationSec: 630,
    text: 'There are two main reasons why learning English is essential for university students. First, it gives them better access.Since most up-to-date textbooksSince most up-to-date textbook sscientific research, and online courses are written in English, students need this language to study effectively.Second, English opens up higher-paying job opportunities after graduation Nowadays, multinational companies require employees to use English to communicate with foreign partners. For instance, graduates with high IELTS or TOEIC scores are much more likely to get global firms. In short learning and practicing English lays the foundation for pursuing diverse future career paths in the best possible way',
  },
  {
    id: 'sub-dh-hp2-47',
    assignmentId: EXAMPLE_ASSIGNMENT_A2_ID,
    studentId: 'example-student-05',
    attemptNo: 1,
    title: 'DH-HP2-47 · Rural Migration Submitted to Obesity Prompt',
    durationSec: 840,
    text: 'There are two main reasons why young people leave rural area, limited job opportunities and better educational opportunities in cities. First, rural areas often have few companies and factories, so young people cannot find many good jobs. In addition, salary in the contryside are usually lower than in big cities. For example, many young people move to Hanoi or Ho Chi Minh city to find better jobs and earn mory mony. Another reason is better educational opportunities in cities. City have more university, schools and training course. Therefore, young people can study different subjects and improve their knowledge and skills. As a result, they have better education and brighter career opportunities in the future. Many young people believe that living in cities can help them have a better life. In conclusion, limited job opportunities and better education in cities are the main reason why young people leave rural areas.',
  },
  {
    id: 'sub-dh-hp2-57',
    assignmentId: EXAMPLE_ASSIGNMENT_A2_ID,
    studentId: 'example-student-05',
    attemptNo: 2,
    title: 'DH-HP2-57 · Fast Food and Screen Time (Lần 2)',
    durationSec: 960,
    text: 'Childhood obesity is mainly caused by frequent consumption of fast food and too much time spent on screens. First, many children eat fast food too often. This kind of food is high in calories, fat and sugar but low in nutrition, so it makes children gain weight quickly. For example, many children eat burgers, fried chicken and sugary drinks several times a week instead of healthy meals at home. Second, children spend too much time on screens. They sit all day to watch videos or play games, so they do less exercise. They also often snack while watching, which adds more calories. As a result, they burn fewer calories and gain weight easily. In short, unhealthy fast food and too much screen time are the two main causes of childhood obesity.Childhood obesity is mainly caused by frequent consumption of fast food and too much time spent on screens. First, many children eat fast food too often. This kind of food is high in calories, fat and sugar but low in nutrition, so it makes children gain weight quickly. For example, many children eat burgers, fried chicken and sugary drinks several times a week instead of healthy meals at home. Second, children spend too much time on screens. They sit all day to watch videos or play games, so they do less exercise. They also often snack while watching, which adds more calories. As a result, they burn fewer calories and gain weight easily. In short, unhealthy fast food and too much screen time are the two main causes of childhood obesity.',
  },
];

export interface SeedExampleWritingsOptions {
  nodeEnv?: string;
  safeRemote?: boolean;
  teacherEmail?: string;
}

export interface SeedExampleWritingsResult {
  studentsCount: number;
  createdStudents: number;
  skippedStudents: number;
  assignmentsCount: number;
  createdSubmissions: number;
  skippedSubmissions: number;
}

export interface CleanupExampleWritingsResult {
  deletedSubmissions: number;
  deletedAssignments: number;
  deletedClasses: number;
  deletedStudents: number;
}

export interface ExampleSeedCliArgs {
  cleanup: boolean;
  safeRemote: boolean;
  teacherEmail?: string;
}

export function parseExampleSeedCliArgs(
  argv: readonly string[] = process.argv.slice(2),
  env: Record<string, string | undefined> = process.env,
): ExampleSeedCliArgs {
  const cleanup = argv.includes('--cleanup');
  const safeRemote =
    argv.includes('--safe-remote') ||
    env.SEED_SAFE_REMOTE?.trim().toLowerCase() === 'true';

  let rawTeacherEmail: string | undefined;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--teacher-email=')) {
      rawTeacherEmail = arg.slice('--teacher-email='.length);
      break;
    }
    if (arg === '--teacher-email' && i + 1 < argv.length) {
      rawTeacherEmail = argv[i + 1];
      break;
    }
  }
  if (rawTeacherEmail === undefined) {
    rawTeacherEmail = env.SEED_TEACHER_EMAIL;
  }

  const trimmedEmail = rawTeacherEmail?.trim();
  return {
    cleanup,
    safeRemote,
    teacherEmail: trimmedEmail ? trimmedEmail : undefined,
  };
}

/**
 * Seeds 5 student accounts and 14 real DH-HP2 paragraph submissions from Examples/
 * into an isolated test class (`DH-HP2-AI-TEST`) for AI grading evaluation.
 */
export async function seedExampleWritings(
  db: Pick<NodePgDatabase<typeof schema>, 'transaction' | 'select'>,
  options?: SeedExampleWritingsOptions,
): Promise<SeedExampleWritingsResult> {
  const envName = options?.nodeEnv ?? process.env.NODE_ENV;
  const safeRemote = Boolean(options?.safeRemote);
  if (envName === 'production' && !safeRemote) {
    throw new Error(
      'Refusing to seed example writings when NODE_ENV is production.',
    );
  }

  await seedDatabase(db);
  if (!safeRemote) {
    await seedDemoUsers(db, { nodeEnv: envName ?? 'development' });
  }

  const now = new Date();
  const passwordHash = safeRemote
    ? null
    : await hashPassword(DEMO_USER_PASSWORD);

  let createdStudents = 0;
  let skippedStudents = 0;
  let createdSubmissions = 0;
  let skippedSubmissions = 0;

  await db.transaction(async (tx) => {
    const resolvedStudentIds = new Map<string, string>();

    for (const st of EXAMPLE_STUDENTS) {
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
          isActive: !safeRemote,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing()
        .returning({ id: user.id });

      let actualUserId = inserted[0]?.id;
      if (!actualUserId) {
        skippedStudents += 1;
        const [found] = await tx
          .select({ id: user.id })
          .from(user)
          .where(eq(user.email, st.email))
          .limit(1);
        actualUserId = found?.id ?? st.id;
      } else {
        createdStudents += 1;
        if (!safeRemote && passwordHash !== null) {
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

      resolvedStudentIds.set(st.id, actualUserId);
    }

    await tx
      .insert(classes)
      .values({
        id: EXAMPLE_CLASS_ID,
        courseId: 'course-writing',
        code: EXAMPLE_CLASS_CODE,
        name: 'Lớp ĐH-HP2 · Paragraph Writing (Test AI)',
        joinCode: 'DH-HP2-AI',
        term: '2026-Q4',
        aiDailyQuota: 50,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: classes.id,
        set: {
          name: 'Lớp ĐH-HP2 · Paragraph Writing (Test AI)',
          isActive: true,
          aiDailyQuota: 50,
          updatedAt: now,
        },
      });

    if (safeRemote) {
      const normalizedTeacherEmail = options?.teacherEmail
        ?.trim()
        .toLowerCase();
      if (normalizedTeacherEmail) {
        const [teacherRow] = await tx
          .select({ id: user.id })
          .from(user)
          .where(eq(user.email, normalizedTeacherEmail))
          .limit(1);
        if (!teacherRow) {
          throw new Error(
            `Teacher user not found for email: ${normalizedTeacherEmail}`,
          );
        }
        await tx
          .insert(classTeachers)
          .values({
            classId: EXAMPLE_CLASS_ID,
            teacherId: teacherRow.id,
            assignedAt: now,
          })
          .onConflictDoNothing();
      }
    } else {
      const [demoTeacher] = await tx
        .select({ id: user.id })
        .from(user)
        .where(eq(user.email, 'teacher.demo@example.com'))
        .limit(1);

      await tx
        .insert(classTeachers)
        .values({
          classId: EXAMPLE_CLASS_ID,
          teacherId: demoTeacher?.id ?? 'demo-teacher',
          assignedAt: now,
        })
        .onConflictDoNothing();
    }

    for (const st of EXAMPLE_STUDENTS) {
      const actualUserId = resolvedStudentIds.get(st.id) ?? st.id;
      await tx
        .insert(classEnrollments)
        .values({
          id: `enroll-${EXAMPLE_CLASS_ID}-${st.id}`,
          classId: EXAMPLE_CLASS_ID,
          userId: actualUserId,
          studentCodeInClass: st.studentCode,
          status: 'active',
          joinedAt: now,
        })
        .onConflictDoNothing();
    }

    await tx
      .insert(assignments)
      .values({
        id: EXAMPLE_ASSIGNMENT_A1_ID,
        courseId: 'course-writing',
        classId: EXAMPLE_CLASS_ID,
        rubricId: 'rubric-paragraph-analytic-5',
        moduleType: 'paragraph_analytic_5',
        title: 'ĐH-HP2 · Đề A1: Lý do người trẻ rời nông thôn ra thành phố lớn',
        promptConfig: {
          prompt:
            'Write a paragraph about the two main reasons why young people leave rural areas for big cities. (120–200 words.)',
          instructions:
            'Write one cohesive academic paragraph (120–200 words) stating two clear main reasons with supporting explanations, specific examples, and a concluding sentence.',
          instructionsVi:
            'Viết một đoạn văn học thuật (120–200 từ) trình bày hai lý do chính khiến người trẻ rời nông thôn ra thành phố lớn, có câu chủ đề, giải thích, ví dụ cụ thể và câu kết.',
          minWords: 120,
          maxWords: 200,
          aiInstantRelease: false,
        },
        timeLimitSec: 1800,
        allowRevision: true,
        maxAttempts: 3,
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
        id: EXAMPLE_ASSIGNMENT_A2_ID,
        courseId: 'course-writing',
        classId: EXAMPLE_CLASS_ID,
        rubricId: 'rubric-paragraph-analytic-5',
        moduleType: 'paragraph_analytic_5',
        title: 'ĐH-HP2 · Đề A2: Hai nguyên nhân chính gây béo phì ở trẻ em',
        promptConfig: {
          prompt:
            'Write a paragraph about the two main causes of obesity among children. (120–200 words.)',
          instructions:
            'Write one cohesive academic paragraph (120–200 words) presenting two main causes of childhood obesity with clear explanations, concrete examples, and a concluding sentence.',
          instructionsVi:
            'Viết một đoạn văn học thuật (120–200 từ) trình bày hai nguyên nhân chính gây béo phì ở trẻ em, có câu chủ đề, giải thích, ví dụ cụ thể và câu kết.',
          minWords: 120,
          maxWords: 200,
          aiInstantRelease: false,
        },
        timeLimitSec: 1800,
        allowRevision: true,
        maxAttempts: 3,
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

    const baseTimeMs = now.getTime() - EXAMPLE_SUBMISSIONS.length * 60_000;

    for (const [index, item] of EXAMPLE_SUBMISSIONS.entries()) {
      const actualStudentId =
        resolvedStudentIds.get(item.studentId) ?? item.studentId;
      const submittedAt = new Date(baseTimeMs + index * 60_000);

      const inserted = await tx
        .insert(submissions)
        .values({
          id: item.id,
          assignmentId: item.assignmentId,
          studentId: actualStudentId,
          classId: EXAMPLE_CLASS_ID,
          attemptNo: item.attemptNo,
          content: {
            title: item.title,
            text: item.text,
          },
          wordCount: countWords(item.text),
          durationSec: item.durationSec,
          telemetry: { tabSwitches: 0, pasteEvents: [] },
          isFlagged: false,
          status: 'submitted',
          submittedAt,
          createdAt: submittedAt,
          updatedAt: submittedAt,
        })
        .onConflictDoNothing()
        .returning({ id: submissions.id });

      if (inserted.length > 0) {
        createdSubmissions += 1;
      } else {
        skippedSubmissions += 1;
      }
    }
  });

  return {
    studentsCount: EXAMPLE_STUDENTS.length,
    createdStudents,
    skippedStudents,
    assignmentsCount: 2,
    createdSubmissions,
    skippedSubmissions,
  };
}

/**
 * Removes all seeded DH-HP2 example submissions, assignments, test class, and 5 sample student accounts.
 */
export async function cleanupExampleWritings(
  db: Pick<NodePgDatabase<typeof schema>, 'transaction'>,
): Promise<CleanupExampleWritingsResult> {
  const assignmentIds = [EXAMPLE_ASSIGNMENT_A1_ID, EXAMPLE_ASSIGNMENT_A2_ID];
  const studentIds = EXAMPLE_STUDENTS.map((s) => s.id);

  return db.transaction(async (tx) => {
    const deletedSubs = await tx
      .delete(submissions)
      .where(inArray(submissions.assignmentId, assignmentIds))
      .returning({ id: submissions.id });

    const deletedAsgs = await tx
      .delete(assignments)
      .where(inArray(assignments.id, assignmentIds))
      .returning({ id: assignments.id });

    const deletedCls = await tx
      .delete(classes)
      .where(eq(classes.id, EXAMPLE_CLASS_ID))
      .returning({ id: classes.id });

    const deletedUsers = await tx
      .delete(user)
      .where(inArray(user.id, studentIds))
      .returning({ id: user.id });

    return {
      deletedSubmissions: deletedSubs.length,
      deletedAssignments: deletedAsgs.length,
      deletedClasses: deletedCls.length,
      deletedStudents: deletedUsers.length,
    };
  });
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
  if (!process.env.DATABASE_URL) {
    try {
      process.loadEnvFile?.();
    } catch {}
  }

  const db = getDb();
  if (!db) {
    console.error('DATABASE_URL is not configured.');
    process.exitCode = 1;
    return;
  }

  const args = parseExampleSeedCliArgs();

  try {
    if (args.cleanup) {
      const cleaned = await cleanupExampleWritings(db);
      console.log(
        `Cleaned up ${cleaned.deletedSubmissions} submissions, ${cleaned.deletedAssignments} assignments, ${cleaned.deletedClasses} classes, and ${cleaned.deletedStudents} example students.`,
      );
      return;
    }

    const res = await seedExampleWritings(db, {
      safeRemote: args.safeRemote,
      teacherEmail: args.teacherEmail,
    });
    const modeLabel = args.safeRemote ? 'safe-remote' : 'local-demo';
    console.log(
      `[${modeLabel}] Seeded ${res.studentsCount} students (${res.createdStudents} created, ${res.skippedStudents} skipped), ${res.assignmentsCount} assignments, and ${res.createdSubmissions} new submissions (${res.skippedSubmissions} skipped) in class ${EXAMPLE_CLASS_CODE}.`,
    );
  } catch (error) {
    console.error('Failed to seed example writings:', error);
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
