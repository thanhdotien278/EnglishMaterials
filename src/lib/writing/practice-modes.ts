import type { AssignmentPromptConfig } from '@/db/schema';
import type {
  CanonicalPracticeAssignmentTemplate,
  PracticeStepConfig,
  WritingPracticeModeConfig,
  WritingPracticeModeId,
} from './practice-types';

export const WRITING_PRACTICE_MODE_IDS: readonly WritingPracticeModeId[] = [
  'sentence',
  'vstep_task1',
  'paragraph',
  'essay',
  'life_pre_hp',
];

export const WRITING_PRACTICE_MODES: Record<
  WritingPracticeModeId,
  WritingPracticeModeConfig
> = {
  sentence: {
    id: 'sentence',
    rubricCode: 'sentence',
    defaultCourseSlug: 'writing',
    titleVi: 'Sentence Upgrade · Nâng cấp câu (4 bước)',
    titleEn: 'Sentence Upgrade · 4-Stage Expansion',
    subtitleVi:
      'Biến câu đơn thành câu học thuật chuẩn xác qua 4 giai đoạn mở rộng có kiểm soát.',
    subtitleEn:
      'Transform simple ideas into precise academic complex sentences across 4 timed stages.',
    defaultTimeLimitSec: 900, // 15 minutes
    recommendedMinWords: 15,
    recommendedMaxWords: 60,
    supportsTitle: false,
    defaultPrompt:
      'Upgrade the base sentence into a clear, academic complex sentence with cause, condition, or concession: "Students should practice writing every day. It helps them get better scores."',
    defaultInstructionsVi:
      'Hoàn thành từng giai đoạn nâng cấp từ khung câu gốc đến câu học thuật hoàn chỉnh và tự rà soát ngữ pháp.',
    defaultInstructionsEn:
      'Progress through all four expansion stages from the core clause to a polished academic sentence and proofread carefully.',
    steps: [
      {
        id: 'sentence-step-1',
        order: 1,
        kind: 'planning',
        durationSec: 180,
        titleVi: 'Bước 1 · Xác định Mệnh đề Gốc (S + V + O)',
        titleEn: 'Step 1 · Lock Core Clause (S + V + O)',
        goalVi: 'Giữ đúng nghĩa cốt lõi và xác định chủ ngữ – động từ chính.',
        goalEn: 'Preserve the core meaning and identify the main subject and verb.',
        tipsVi: [
          'Tránh diễn đạt mơ hồ bằng đại từ "it/this" đứng tách rời.',
          'Chọn động từ học thuật chính xác hơn (vd: cultivate, strengthen).',
        ],
        tipsEn: [
          'Avoid vague standalone pronouns such as "it" or "this".',
          'Prefer precise academic verbs (e.g., cultivate, strengthen).',
        ],
        starterFrameEn: 'Consistent daily writing practice enables university students to ...',
        placeholderEn: 'Core subject + precise academic verb...',
      },
      {
        id: 'sentence-step-2',
        order: 2,
        kind: 'drafting',
        durationSec: 240,
        titleVi: 'Bước 2 · Thêm Cụm Giới từ / Trạng ngữ',
        titleEn: 'Step 2 · Add Prepositional & Adverbial Context',
        goalVi: 'Bổ sung bối cảnh thời gian, phạm vi hoặc phương thức.',
        goalEn: 'Add time, scope, or manner modifiers to ground the claim.',
        tipsVi: [
          'Thêm cụm như "across academic disciplines" hoặc "through structured feedback".',
        ],
        tipsEn: [
          'Add specific framing such as "across academic disciplines" or "through structured feedback".',
        ],
        starterFrameEn: 'Through structured daily practice across core courses, ...',
      },
      {
        id: 'sentence-step-3',
        order: 3,
        kind: 'drafting',
        durationSec: 240,
        titleVi: 'Bước 3 · Nâng cấp Mệnh đề Phức / Quan hệ',
        titleEn: 'Step 3 · Subordinate with Complex / Relative Clause',
        goalVi: 'Kết hợp mệnh đề phụ thuộc (because, although, which, thereby + V-ing).',
        goalEn: 'Integrate subordination (because, although, which, thereby + V-ing).',
        tipsVi: [
          'Kiểm tra dấu phẩy trước mệnh đề quan hệ không xác định (, which ...).',
          'Không tạo câu ghép nối bằng dấu phẩy (comma splice).',
        ],
        tipsEn: [
          'Check comma placement before non-defining relative clauses (, which ...).',
          'Avoid comma splices between independent clauses.',
        ],
        starterFrameEn: 'Although ..., consistent practice ..., which ultimately ...',
      },
      {
        id: 'sentence-step-4',
        order: 4,
        kind: 'review',
        durationSec: 240,
        titleVi: 'Bước 4 · Rà soát Từ vựng & Cơ khí câu',
        titleEn: 'Step 4 · Lexical Precision & Mechanics Audit',
        goalVi: 'Kiểm tra hòa hợp chủ-vị, mạo từ, chính tả và dấu câu.',
        goalEn: 'Verify subject-verb agreement, articles, spelling, and punctuation.',
        tipsVi: [
          'Đọc thành tiếng trong đầu để kiểm tra nhịp câu tự nhiên.',
          'Đảm bảo câu cuối cùng ở ô bài viết là phiên bản hoàn chỉnh nhất.',
        ],
        tipsEn: [
          'Re-read the complete sentence to verify rhythm and natural collocations.',
          'Ensure your main editor contains the final upgraded sentence(s).',
        ],
      },
    ],
  },
  vstep_task1: {
    id: 'vstep_task1',
    rubricCode: 'vstep_task1',
    defaultCourseSlug: 'writing',
    titleVi: 'VSTEP Task 1 · Viết Thư / Email (7 bước · 20′)',
    titleEn: 'VSTEP Task 1 · Letter / Email (7 Steps · 20m)',
    subtitleVi:
      'Quy trình 7 bước viết thư/email chuẩn VSTEP B1–B2 đảm bảo đủ ý và đúng văn phong.',
    subtitleEn:
      'Structured 7-step VSTEP Task 1 letter/email workflow ensuring full prompt coverage and consistent register.',
    defaultTimeLimitSec: 1200, // 20 minutes
    recommendedMinWords: 120,
    recommendedMaxWords: 180,
    supportsTitle: true,
    defaultPrompt:
      'You recently attended a 3-day English academic workshop organized by your university. Write an email to the program coordinator (Ms. Lan) to thank her for the event, describe one session you found most useful, and suggest one improvement for the next workshop.',
    defaultInstructionsVi:
      'Đi qua đủ 7 bước từ phân tích ngữ cảnh, văn phong đến hoàn thiện từng phần bức thư trong 20 phút.',
    defaultInstructionsEn:
      'Follow the 7 timed steps from audience & register analysis to proofreading a complete 120+ word letter.',
    steps: [
      {
        id: 'vstep-step-1',
        order: 1,
        kind: 'planning',
        durationSec: 120,
        titleVi: 'Bước 1 · Phân tích Đề & Văn phong (Register)',
        titleEn: 'Step 1 · Analyze Audience & Register',
        goalVi: 'Xác định người nhận, mục đích thư và tông giọng (Formal / Semi-formal / Informal).',
        goalEn: 'Identify recipient, purpose, and target register (Formal / Semi-formal / Informal).',
        tipsVi: [
          'Gạch đầu dòng 3 yêu cầu bắt buộc trong đề để không sót ý.',
        ],
        tipsEn: [
          'List every prompt bullet point before writing.',
        ],
        placeholderEn: 'Recipient: ... | Tone: Semi-formal / Formal | Bullets: 1) ... 2) ... 3) ...',
      },
      {
        id: 'vstep-step-2',
        order: 2,
        kind: 'drafting',
        durationSec: 120,
        titleVi: 'Bước 2 · Lời chào & Câu mở mục đích',
        titleEn: 'Step 2 · Salutation & Purpose Opening',
        goalVi: 'Mở thư tự nhiên, nêu rõ lý do viết thư ngay câu đầu tiên.',
        goalEn: 'Write an appropriate greeting and state your writing purpose immediately.',
        tipsVi: [
          'Formal/Semi-formal: "Dear Ms. Lan, I am writing to express my gratitude for..."',
        ],
        tipsEn: [
          'Semi-formal example: "Dear Ms. Lan, I am writing to thank you for organizing..."',
        ],
        starterFrameEn: 'Dear [Name],\n\nI am writing to...',
      },
      {
        id: 'vstep-step-3',
        order: 3,
        kind: 'drafting',
        durationSec: 240,
        titleVi: 'Bước 3 · Thân thư 1 (Yêu cầu #1)',
        titleEn: 'Step 3 · Body Paragraph 1 (Bullet #1)',
        goalVi: 'Triển khai trọn vẹn ý hỏi thứ nhất bằng 2–3 câu cụ thể.',
        goalEn: 'Develop the first prompt requirement with 2–3 concrete sentences.',
        tipsVi: [
          'Thêm chi tiết cụ thể (tên hoạt động, thời điểm, cảm nhận) thay vì nói chung chung.',
        ],
        tipsEn: [
          'Provide specific details rather than generic statements.',
        ],
      },
      {
        id: 'vstep-step-4',
        order: 4,
        kind: 'drafting',
        durationSec: 240,
        titleVi: 'Bước 4 · Thân thư 2 (Yêu cầu #2)',
        titleEn: 'Step 4 · Body Paragraph 2 (Bullet #2)',
        goalVi: 'Trả lời rõ yêu cầu thứ hai và liên kết mạch lạc với đoạn trước.',
        goalEn: 'Address the second prompt bullet smoothly with clear linking.',
        tipsVi: [
          'Dùng từ nối phù hợp văn phong như "In particular," hoặc "Additionally,".',
        ],
        tipsEn: [
          'Use natural transitions such as "In particular," or "Additionally,".',
        ],
      },
      {
        id: 'vstep-step-5',
        order: 5,
        kind: 'drafting',
        durationSec: 240,
        titleVi: 'Bước 5 · Thân thư 3 / Đề xuất (Yêu cầu #3)',
        titleEn: 'Step 5 · Body Paragraph 3 (Bullet #3 / Suggestion)',
        goalVi: 'Đưa ra đề xuất, yêu cầu hoặc thông tin còn lại một cách lịch sự.',
        goalEn: 'Present your suggestion, request, or final bullet politely and clearly.',
        tipsVi: [
          'Với góp ý cải thiện, mở đầu nhẹ nhàng: "Looking ahead, it would be helpful if..."',
        ],
        tipsEn: [
          'Frame suggestions constructively: "For future sessions, it might be helpful to..."',
        ],
      },
      {
        id: 'vstep-step-6',
        order: 6,
        kind: 'drafting',
        durationSec: 120,
        titleVi: 'Bước 6 · Câu kết thư & Ký tên chuẩn',
        titleEn: 'Step 6 · Closing Formula & Sign-off',
        goalVi: 'Viết câu mong phản hồi/hẹn gặp và lời chào cuối khớp với phần mở đầu.',
        goalEn: 'Add a forward-looking closing sentence and matching sign-off.',
        tipsVi: [
          'Dear Mr./Ms. + Name -> Best regards / Yours sincerely.',
          'Dear Sir/Madam -> Yours faithfully.',
        ],
        tipsEn: [
          'Dear Mr./Ms. + Name -> Best regards / Yours sincerely.',
          'Dear Sir/Madam -> Yours faithfully.',
        ],
        starterFrameEn: 'I look forward to hearing from you soon.\n\nBest regards,\n[Your Name]',
      },
      {
        id: 'vstep-step-7',
        order: 7,
        kind: 'review',
        durationSec: 120,
        titleVi: 'Bước 7 · Kiểm tra Đủ ý, Số từ & Lỗi ngữ pháp',
        titleEn: 'Step 7 · Checklist, Word Count & Proofread',
        goalVi: 'Đảm bảo đạt tối thiểu 120 từ, đủ 3 ý đề bài và nhất quán văn phong.',
        goalEn: 'Confirm at least 120 words, all 3 bullets covered, and zero register slips.',
        tipsVi: [
          'Rà nhanh thì động từ, giới từ, dấu phẩy và chính tả.',
        ],
        tipsEn: [
          'Audit verb tenses, prepositions, contractions, and spelling.',
        ],
      },
    ],
  },
  paragraph: {
    id: 'paragraph',
    rubricCode: 'paragraph',
    defaultCourseSlug: 'writing',
    titleVi: 'Academic Paragraph · Đoạn văn 8-Slot (4 bước · 55′)',
    titleEn: 'Academic Paragraph · 8-Slot Frame (4 Steps · 55m)',
    subtitleVi:
      'Xây dựng đoạn văn học thuật thống nhất với khung 8 thành phần trong 55 phút.',
    subtitleEn:
      'Construct a unified 8-slot academic paragraph across 4 timed stages (55 minutes).',
    defaultTimeLimitSec: 3300, // 55 minutes
    recommendedMinWords: 150,
    recommendedMaxWords: 250,
    supportsTitle: true,
    defaultPrompt:
      'Write a well-structured academic paragraph (150–250 words) explaining why regular collaborative peer review improves university students’ writing skills.',
    defaultInstructionsVi:
      'Lập dàn ý 8-slot trước khi viết bản nháp hoàn chỉnh và nâng cấp ít nhất 2 cấu trúc câu ở bước cuối.',
    defaultInstructionsEn:
      'Outline the 8-slot frame first, draft your unified paragraph, and upgrade sentence structures during the final check.',
    steps: [
      {
        id: 'paragraph-step-1',
        order: 1,
        kind: 'planning',
        durationSec: 600,
        titleVi: 'Bước 1 · Phân tích Đề & Chốt Topic Sentence (10′)',
        titleEn: 'Step 1 · Prompt Analysis & Topic Sentence (10m)',
        goalVi: 'Xác định Topic + Controlling Idea và chọn hướng triển khai (Nguyên nhân / Lợi ích / Giải pháp).',
        goalEn: 'Define Topic + Controlling Idea and select your paragraph development pattern.',
        tipsVi: [
          'Topic Sentence không quá rộng cũng không chỉ nêu sự thật hiển nhiên.',
        ],
        tipsEn: [
          'Ensure the topic sentence states a clear, arguable controlling idea.',
        ],
        starterFrameEn: 'Topic Sentence: [Topic] brings [controlling idea] for two primary reasons.',
      },
      {
        id: 'paragraph-step-2',
        order: 2,
        kind: 'planning',
        durationSec: 600,
        titleVi: 'Bước 2 · Lập Khung 8-Slot Outline (10′)',
        titleEn: 'Step 2 · Build 8-Slot Outline (10m)',
        goalVi: 'Chuẩn bị đủ 2 cặp Supporting Idea -> Explanation -> Example và Concluding Sentence.',
        goalEn: 'Map Supporting Idea 1 + Explain + Example and Supporting Idea 2 + Explain + Example.',
        tipsVi: [
          'Luôn chèn câu giải thích (Explanation) trước khi đưa ví dụ (Example).',
        ],
        tipsEn: [
          'Always insert an Explanation sentence before introducing an Example.',
        ],
        placeholderEn: '1. Topic\n2. Reason 1 -> Explain -> Example\n3. Reason 2 -> Explain -> Example\n4. Conclusion',
      },
      {
        id: 'paragraph-step-3',
        order: 3,
        kind: 'drafting',
        durationSec: 1500,
        titleVi: 'Bước 3 · Viết Đoạn văn Hoàn chỉnh (25′)',
        titleEn: 'Step 3 · Draft Full Unified Paragraph (25m)',
        goalVi: 'Ghép 8 slot thành một đoạn văn liền mạch với từ nối học thuật tự nhiên.',
        goalEn: 'Draft all 8 slots into one cohesive paragraph using academic linking devices.',
        tipsVi: [
          'Kiểm tra tính thống nhất (Unity): mọi câu đều phải phục vụ Controlling Idea.',
        ],
        tipsEn: [
          'Check unity: every supporting detail must directly back the topic sentence.',
        ],
      },
      {
        id: 'paragraph-step-4',
        order: 4,
        kind: 'review',
        durationSec: 600,
        titleVi: 'Bước 4 · Soát lỗi & Nâng cấp Câu phức (10′)',
        titleEn: 'Step 4 · Proofread & Upgrade Syntax (10m)',
        goalVi: 'Kiểm tra S–V, mạo từ, lặp từ và đa dạng hóa ít nhất 2 câu phức.',
        goalEn: 'Audit agreement, articles, repetition, and elevate at least two complex sentences.',
        tipsVi: [
          'Đối chiếu số từ nằm gọn trong khoảng 150–250 từ.',
        ],
        tipsEn: [
          'Verify word count is balanced within 150–250 words.',
        ],
      },
    ],
  },
  essay: {
    id: 'essay',
    rubricCode: 'essay',
    defaultCourseSlug: 'writing',
    titleVi: 'Academic Essay · Bài luận 4 Bước (85′)',
    titleEn: 'Academic Essay · 4-Step Workflow (85m)',
    subtitleVi:
      'Quy trình viết bài luận hoàn chỉnh 85 phút (Mở bài, Thân bài 1, Thân bài 2, Kết bài & Soát lỗi).',
    subtitleEn:
      'Complete 85-minute academic essay workflow covering planning, two body paragraphs, conclusion, and proofreading.',
    defaultTimeLimitSec: 5100, // 85 minutes
    recommendedMinWords: 250,
    recommendedMaxWords: 350,
    supportsTitle: true,
    defaultPrompt:
      'Some educators argue that automated AI writing tools weaken students’ independent thinking, while others believe they accelerate learning when guided properly. Discuss both views and give your own opinion.',
    defaultInstructionsVi:
      'Chia thời gian theo đúng 4 bước (10′ lập dàn ý, 30′ Mở + Body 1, 30′ Body 2 + Kết, 15′ soát lỗi).',
    defaultInstructionsEn:
      'Allocate time across the 4 steps (10m outline, 30m Intro + Body 1, 30m Body 2 + Conclusion, 15m proofread).',
    steps: [
      {
        id: 'essay-step-1',
        order: 1,
        kind: 'planning',
        durationSec: 600,
        titleVi: 'Bước 1 · Phân tích Đề & Lập Dàn ý (10′)',
        titleEn: 'Step 1 · Analyze Prompt & Outline (10m)',
        goalVi: 'Xác định dạng bài (1 trong 6 dạng Essay), chốt Thesis Statement và 2 luận điểm chính.',
        goalEn: 'Identify the essay type, lock your thesis statement, and outline Body 1 & Body 2.',
        tipsVi: [
          'Với đề Discussion, bắt buộc bàn cân bằng cả 2 quan điểm trước khi chốt ý cá nhân.',
        ],
        tipsEn: [
          'For Discussion prompts, dedicate separate body paragraphs to both perspectives.',
        ],
        placeholderEn: 'Essay Type: ...\nThesis: ...\nBody 1 Main Idea + Example: ...\nBody 2 Main Idea + Example: ...',
      },
      {
        id: 'essay-step-2',
        order: 2,
        kind: 'drafting',
        durationSec: 1800,
        titleVi: 'Bước 2 · Viết Mở bài & Thân bài 1 (30′)',
        titleEn: 'Step 2 · Draft Introduction & Body 1 (30m)',
        goalVi: 'Paraphrase đề tự nhiên, nêu Thesis rõ và triển khai Body 1 đủ Explain + Example.',
        goalEn: 'Paraphrase the prompt, present a clear thesis, and fully develop Body Paragraph 1.',
        tipsVi: [
          'Tránh mở bài sáo rỗng ("Nowadays, with the development of society...").',
        ],
        tipsEn: [
          'Avoid memorized cliches; paraphrase the specific prompt context directly.',
        ],
      },
      {
        id: 'essay-step-3',
        order: 3,
        kind: 'drafting',
        durationSec: 1800,
        titleVi: 'Bước 3 · Viết Thân bài 2 & Kết bài (30′)',
        titleEn: 'Step 3 · Draft Body 2 & Conclusion (30m)',
        goalVi: 'Phát triển Body 2 cân đối và tổng hợp lại luận điểm ở Kết bài không thêm ý mới.',
        goalEn: 'Balance Body Paragraph 2 and synthesize your thesis in the conclusion without new claims.',
        tipsVi: [
          'Dùng từ chuyển đoạn rõ giữa Body 1 và Body 2 (On the other hand, / Conversely,).',
        ],
        tipsEn: [
          'Connect Body 2 clearly to Body 1 with an accurate transition signal.',
        ],
      },
      {
        id: 'essay-step-4',
        order: 4,
        kind: 'review',
        durationSec: 900,
        titleVi: 'Bước 4 · Soát lỗi & Nâng cấp Học thuật (15′)',
        titleEn: 'Step 4 · Proofread & Academic Upgrade (15m)',
        goalVi: 'Kiểm tra tối thiểu 250 từ, rà lỗi ngữ pháp, từ nối và nâng cấp diễn đạt học thuật.',
        goalEn: 'Confirm 250+ words, eliminate grammar/spelling slips, and refine academic collocations.',
        tipsVi: [
          'Kiểm tra xem Kết bài có nhất quán 100% với Thesis ở Mở bài chưa.',
        ],
        tipsEn: [
          'Verify that your conclusion stays 100% consistent with your introduction thesis.',
        ],
      },
    ],
  },
  life_pre_hp: {
    id: 'life_pre_hp',
    rubricCode: 'paragraph',
    defaultCourseSlug: 'life-pre',
    titleVi: 'Life Pre-Int (HP1–HP4) · Đoạn văn từ Chủ đề Nói (30′)',
    titleEn: 'Life Pre-Int (HP1–HP4) · Speaking-to-Paragraph (30m)',
    subtitleVi:
      'Chuyển hóa ý tưởng chủ đề Speaking học phần HP1–HP4 thành đoạn văn tiếng Anh mạch lạc.',
    subtitleEn:
      'Turn Life Pre-Intermediate HP1–HP4 speaking prompt ideas into a cohesive structured paragraph.',
    defaultTimeLimitSec: 1800, // 30 minutes
    recommendedMinWords: 100,
    recommendedMaxWords: 160,
    supportsTitle: true,
    defaultPrompt:
      'Describe a healthy daily habit or free-time activity that helps you relax after classes. Explain how often you do it and why it is good for your physical or mental health.',
    defaultInstructionsVi:
      'Áp dụng từ vựng chủ đề Life Pre-Intermediate và hoàn thành đoạn văn 100–160 từ qua 4 bước.',
    defaultInstructionsEn:
      'Apply Life Pre-Intermediate unit vocabulary to write a 100–160 word cohesive paragraph across 4 steps.',
    steps: [
      {
        id: 'life-step-1',
        order: 1,
        kind: 'planning',
        durationSec: 300,
        titleVi: 'Bước 1 · Chọn Chủ đề & Câu hỏi Gợi ý (5′)',
        titleEn: 'Step 1 · Unpack Prompt Questions (5m)',
        goalVi: 'Trả lời nhanh 3 câu hỏi What / When-How often / Why từ thẻ nói HP1–HP4.',
        goalEn: 'Brainstorm direct answers to What, How often, and Why from the speaking cue.',
        tipsVi: [
          'Liệt kê 4–5 từ vựng chủ đề (collocations) sẽ dùng trong bài.',
        ],
        tipsEn: [
          'Note 4–5 target topic collocations before drafting.',
        ],
        placeholderEn: 'Activity: ... | Frequency: ... | 2 Benefits: ... | Key words: ...',
      },
      {
        id: 'life-step-2',
        order: 2,
        kind: 'planning',
        durationSec: 300,
        titleVi: 'Bước 2 · Viết Topic Sentence & 2 Ý chính (5′)',
        titleEn: 'Step 2 · Topic Sentence & Supporting Ideas (5m)',
        goalVi: 'Đặt câu chủ đề giới thiệu thói quen/hoạt động và 2 ý phát triển rõ ràng.',
        goalEn: 'Craft a clear topic sentence introducing your habit plus two supporting reasons.',
        tipsVi: [
          'Mở đầu tự nhiên: "One of my favorite ways to recharge after classes is..."',
        ],
        tipsEn: [
          'Starter pattern: "One of my favorite ways to unwind after classes is..."',
        ],
        starterFrameEn: 'One of the best habits I maintain to stay healthy is...',
      },
      {
        id: 'life-step-3',
        order: 3,
        kind: 'drafting',
        durationSec: 900,
        titleVi: 'Bước 3 · Viết Đoạn văn Hoàn chỉnh (15′)',
        titleEn: 'Step 3 · Draft Complete Paragraph (15m)',
        goalVi: 'Triển khai đầy đủ giải thích, ví dụ thực tế và câu kết nối tự nhiên.',
        goalEn: 'Write the full paragraph with frequency adverbs, reasons, personal example, and conclusion.',
        tipsVi: [
          'Kết hợp trạng từ chỉ tần suất và liên từ như "because", "when", "as a result".',
        ],
        tipsEn: [
          'Include frequency expressions and connectors like "because", "when", and "as a result".',
        ],
      },
      {
        id: 'life-step-4',
        order: 4,
        kind: 'review',
        durationSec: 300,
        titleVi: 'Bước 4 · Kiểm tra Thì hiện tại đơn & Chính tả (5′)',
        titleEn: 'Step 4 · Check Tenses, Word Count & Spelling (5m)',
        goalVi: 'Kiểm tra chia động từ thì hiện tại đơn, giới từ thời gian và số từ 100–160.',
        goalEn: 'Verify present simple verb forms, prepositions of time, spelling, and 100–160 words.',
        tipsVi: [
          'Chú ý chia "-s/-es" cho chủ ngữ ngôi thứ ba số ít và danh từ số nhiều.',
        ],
        tipsEn: [
          'Double-check third-person singular "-s/-es" and plural nouns.',
        ],
      },
    ],
  },
};

export const CANONICAL_PRACTICE_ASSIGNMENTS: readonly CanonicalPracticeAssignmentTemplate[] =
  WRITING_PRACTICE_MODE_IDS.map((modeId) => {
    const mode = WRITING_PRACTICE_MODES[modeId];
    const idMap: Record<WritingPracticeModeId, string> = {
      sentence: 'practice-sentence',
      vstep_task1: 'practice-vstep-task1',
      paragraph: 'practice-paragraph',
      essay: 'practice-essay',
      life_pre_hp: 'practice-life-pre-hp',
    };

    return {
      id: idMap[modeId],
      modeId,
      courseSlug: mode.defaultCourseSlug,
      rubricCode: mode.rubricCode,
      moduleType: modeId,
      title: mode.titleEn,
      promptConfig: {
        prompt: mode.defaultPrompt,
        instructions: mode.defaultInstructionsEn,
        instructionsVi: mode.defaultInstructionsVi,
        minWords: mode.recommendedMinWords,
        maxWords: mode.recommendedMaxWords,
        metadata: {
          practiceMode: modeId,
          selfPractice: true,
        },
      },
      timeLimitSec: mode.defaultTimeLimitSec,
      allowRevision: true,
      maxAttempts: 10,
      strictMode: false,
      blockPaste: false,
      status: 'open',
    };
  });

const CANONICAL_TEMPLATE_BY_ID = new Map<
  string,
  CanonicalPracticeAssignmentTemplate
>(CANONICAL_PRACTICE_ASSIGNMENTS.map((item) => [item.id, item]));

export function getCanonicalPracticeTemplateById(
  assignmentId: string,
): CanonicalPracticeAssignmentTemplate | undefined {
  return CANONICAL_TEMPLATE_BY_ID.get(assignmentId.trim());
}

export function isWritingPracticeModeId(
  value: unknown,
): value is WritingPracticeModeId {
  return (
    typeof value === 'string' &&
    (WRITING_PRACTICE_MODE_IDS as readonly string[]).includes(value)
  );
}

/**
 * Resolves any assignment `moduleType` or `promptConfig.metadata.practiceMode`
 * onto one of the 5 canonical Writing Studio modes.
 */
export function resolvePracticeModeId(
  moduleType: string | null | undefined,
  promptConfig?: AssignmentPromptConfig | null,
): WritingPracticeModeId {
  const metadataMode = promptConfig?.metadata?.practiceMode;
  if (isWritingPracticeModeId(metadataMode)) {
    return metadataMode;
  }

  const normalized =
    typeof moduleType === 'string' ? moduleType.trim().toLowerCase() : '';
  if (isWritingPracticeModeId(normalized)) {
    return normalized;
  }

  if (normalized.includes('vstep') || normalized.includes('task1')) {
    return 'vstep_task1';
  }
  if (normalized.includes('sentence')) {
    return 'sentence';
  }
  if (normalized.includes('essay')) {
    return 'essay';
  }
  if (normalized.includes('life') || normalized.includes('hp')) {
    return 'life_pre_hp';
  }

  return 'paragraph';
}

export function getPracticeModeConfig(
  modeId: WritingPracticeModeId,
): WritingPracticeModeConfig {
  return WRITING_PRACTICE_MODES[modeId];
}

/**
 * Scales step durations proportionally when a teacher configures a custom
 * `timeLimitSec` on an assignment so total step durations sum exactly to `timeLimitSec`.
 */
export function buildEffectiveSteps(
  modeConfig: WritingPracticeModeConfig,
  timeLimitSec: number | null | undefined,
): PracticeStepConfig[] {
  const baseSteps = modeConfig.steps.map((step) => ({
    ...step,
    tipsVi: [...step.tipsVi],
    tipsEn: [...step.tipsEn],
  }));

  if (
    typeof timeLimitSec !== 'number' ||
    !Number.isFinite(timeLimitSec) ||
    timeLimitSec <= 0
  ) {
    return baseSteps;
  }

  const targetTotal = Math.max(baseSteps.length, Math.trunc(timeLimitSec));
  const baseTotal = baseSteps.reduce((sum, step) => sum + step.durationSec, 0);
  if (baseTotal <= 0 || targetTotal === baseTotal) {
    return baseSteps;
  }

  const rawAllocations = baseSteps.map((step) => {
    const exact = (step.durationSec / baseTotal) * targetTotal;
    const floored = Math.max(1, Math.floor(exact));
    return {
      floored,
      fraction: exact - Math.floor(exact),
    };
  });

  let currentSum = rawAllocations.reduce((sum, item) => sum + item.floored, 0);

  if (currentSum < targetTotal) {
    const sortedIndices = rawAllocations
      .map((item, index) => ({ index, fraction: item.fraction }))
      .sort((a, b) => b.fraction - a.fraction);
    let cursor = 0;
    while (currentSum < targetTotal) {
      const targetIndex = sortedIndices[cursor % sortedIndices.length]!.index;
      rawAllocations[targetIndex]!.floored += 1;
      currentSum += 1;
      cursor += 1;
    }
  } else if (currentSum > targetTotal) {
    const sortedIndices = rawAllocations
      .map((item, index) => ({ index, fraction: item.fraction }))
      .sort((a, b) => a.fraction - b.fraction);
    let cursor = 0;
    while (currentSum > targetTotal && cursor < sortedIndices.length * 4) {
      const targetIndex = sortedIndices[cursor % sortedIndices.length]!.index;
      if (rawAllocations[targetIndex]!.floored > 1) {
        rawAllocations[targetIndex]!.floored -= 1;
        currentSum -= 1;
      }
      cursor += 1;
    }
  }

  return baseSteps.map((step, index) => ({
    ...step,
    durationSec: rawAllocations[index]!.floored,
  }));
}

export function computeRemainingSeconds(
  totalLimitSec: number,
  elapsedSec: number,
): number {
  if (!Number.isFinite(totalLimitSec) || totalLimitSec <= 0) {
    return 0;
  }
  const safeElapsed =
    Number.isFinite(elapsedSec) && elapsedSec >= 0 ? Math.floor(elapsedSec) : 0;
  return Math.max(0, Math.floor(totalLimitSec) - safeElapsed);
}

export function formatCountdown(totalSeconds: number): string {
  const safe =
    Number.isFinite(totalSeconds) && totalSeconds > 0
      ? Math.floor(totalSeconds)
      : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function formatSavedTimeHHMM(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '--:--';
  }
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }
}
