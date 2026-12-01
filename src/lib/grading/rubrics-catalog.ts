import type {
  RubricCriterion,
  RubricDefinition,
  RubricErrorCode,
} from '@/lib/grading/rubric';

export type RubricCode = 'sentence' | 'paragraph' | 'vstep_task1' | 'essay';

export const RUBRIC_CODES: readonly RubricCode[] = [
  'sentence',
  'paragraph',
  'vstep_task1',
  'essay',
];

export const STANDARD_ERROR_CODES: readonly RubricErrorCode[] = [
  {
    code: 'GR',
    label: 'Grammar',
    labelVi: 'Ngữ pháp',
    description:
      'Errors in tense, subject-verb agreement, articles, prepositions, clauses, or sentence structure.',
    descriptionVi:
      'Lỗi thì động từ, hòa hợp chủ-vị, mạo từ, giới từ, mệnh đề hoặc cấu trúc câu.',
    color: 'red',
  },
  {
    code: 'VOC',
    label: 'Vocabulary',
    labelVi: 'Từ vựng & Diễn đạt',
    description:
      'Inaccurate word choice, unnatural collocation, wrong word form, or repetitive wording.',
    descriptionVi:
      'Dùng sai từ, kết hợp từ chưa tự nhiên, sai từ loại hoặc lặp từ.',
    color: 'amber',
  },
  {
    code: 'COH',
    label: 'Coherence & Cohesion',
    labelVi: 'Mạch lạc & Liên kết',
    description:
      'Missing or misused linking devices, weak referencing, or abrupt transitions between ideas.',
    descriptionVi:
      'Thiếu hoặc dùng sai từ nối, phép quy chiếu yếu hoặc chuyển ý đột ngột.',
    color: 'violet',
  },
  {
    code: 'SP',
    label: 'Spelling',
    labelVi: 'Chính tả',
    description: 'Misspelled English words or typographical errors.',
    descriptionVi: 'Lỗi chính tả tiếng Anh hoặc lỗi gõ chữ.',
    color: 'rose',
  },
  {
    code: 'TR',
    label: 'Task Response',
    labelVi: 'Đáp ứng yêu cầu đề',
    description:
      'Off-topic detail, missing prompt requirement, or unsupported/underdeveloped argument.',
    descriptionVi:
      'Lạc đề, bỏ sót yêu cầu của đề bài hoặc ý phát triển chưa đủ sâu.',
    color: 'sky',
  },
  {
    code: 'PUNC',
    label: 'Punctuation & Capitalization',
    labelVi: 'Dấu câu & Viết hoa',
    description:
      'Comma splices, run-on sentences, missing punctuation, or capitalization mistakes.',
    descriptionVi:
      'Lỗi dấu phẩy nối câu, câu chạy dài, thiếu dấu câu hoặc viết hoa sai.',
    color: 'orange',
  },
  {
    code: 'REG',
    label: 'Register & Tone',
    labelVi: 'Văn phong & Sắc thái',
    description:
      'Inappropriate formality level (e.g., slang/contractions in formal academic or official letters).',
    descriptionVi:
      'Văn phong chưa phù hợp ngữ cảnh (ví dụ dùng khẩu ngữ trong bài học thuật hoặc thư trang trọng).',
    color: 'indigo',
  },
  {
    code: 'ORG',
    label: 'Organization & Structure',
    labelVi: 'Bố cục & Cấu trúc',
    description:
      'Weak topic sentence, missing concluding/closing element, or unclear paragraphing/format.',
    descriptionVi:
      'Thiếu câu chủ đề rõ ràng, thiếu câu kết/lời chào hoặc chia đoạn chưa hợp lý.',
    color: 'emerald',
  },
];

function buildAiSystemPrompt(
  introLines: readonly string[],
  criteria: readonly RubricCriterion[],
  errorCodes: readonly RubricErrorCode[],
): string {
  const criteriaSummary = criteria
    .map((c) => `- "${c.key}" (${c.label}, max: ${c.max})`)
    .join('\n');
  const criteriaExample = criteria
    .map((c) => `{"key":"${c.key}","label":"${c.label}","score":0,"max":${c.max},"comment":"..."}`)
    .join(',');
  const errorCodeList = errorCodes.map((ec) => ec.code).join(', ');

  return [
    ...introLines,
    `Required criteria:\n${criteriaSummary}`,
    [
      'Return strictly valid JSON matching:',
      `{"criteria_scores":[${criteriaExample}],"inline_annotations":[{"id":"ann-1","start":0,"end":1,"quote":"...","errorCode":"GR","comment":"...","suggestion":"..."}],"model_rewrite":"...","overall_feedback":"..."}`,
      'Rules:',
      '- Include every required criterion key with its exact max value and score in [0, max] rounded to at most 2 decimal places.',
      '- Each inline annotation must use exact 0-based UTF-16 character offsets [start, end) where student_text.slice(start, end) === quote without splitting Unicode surrogate pairs.',
      `- Use only errorCode values defined in this rubric (${errorCodeList}).`,
    ].join('\n'),
  ].join('\n\n');
}

const RAW_CANONICAL_RUBRICS: readonly (Omit<RubricDefinition, 'aiSystemPrompt'> & {
  promptIntro: readonly string[];
})[] = [
  {
    id: 'rubric-sentence',
    code: 'sentence',
    title: 'Sentence Upgrade Rubric',
    maxScore: 10,
    criteria: [
      {
        key: 'task_accuracy',
        label: 'Task & Meaning Accuracy',
        labelVi: 'Độ chính xác ý nghĩa & yêu cầu',
        max: 2.5,
        description:
          'Preserves and expands the core idea accurately without distorting meaning.',
        descriptionVi:
          'Giữ đúng nghĩa gốc và mở rộng thông tin rõ ràng, sát yêu cầu nâng cấp câu.',
      },
      {
        key: 'sentence_structure',
        label: 'Sentence Complexity & Subordination',
        labelVi: 'Cấu trúc câu & Mệnh đề phức',
        max: 2.5,
        description:
          'Uses accurate compound/complex structures, relative clauses, or participial modifiers.',
        descriptionVi:
          'Vận dụng hiệu quả câu ghép, câu phức, mệnh đề quan hệ hoặc cụm phân từ.',
      },
      {
        key: 'lexical_precision',
        label: 'Academic Vocabulary & Collocation',
        labelVi: 'Từ vựng học thuật & Kết hợp từ',
        max: 2.5,
        description:
          'Replaces basic wording with precise academic vocabulary and natural collocations.',
        descriptionVi:
          'Thay thế từ cơ bản bằng từ vựng học thuật chính xác và collocation tự nhiên.',
      },
      {
        key: 'grammar_mechanics',
        label: 'Grammar, Spelling & Punctuation',
        labelVi: 'Ngữ pháp, Chính tả & Dấu câu',
        max: 2.5,
        description:
          'Maintains grammatical accuracy, correct spelling, and clean academic punctuation.',
        descriptionVi:
          'Đảm bảo đúng ngữ pháp, chính tả và dấu câu trong câu hoàn chỉnh.',
      },
    ],
    errorCodes: [...STANDARD_ERROR_CODES],
    promptIntro: [
      'You are an academic English writing instructor evaluating a Sentence Upgrade submission on a 10-point rubric (4 criteria x 2.5 points).',
      'Assess meaning accuracy, syntactic complexity/subordination, lexical precision, and grammatical mechanics.',
    ],
  },
  {
    id: 'rubric-paragraph',
    code: 'paragraph',
    title: 'Academic Paragraph Rubric',
    maxScore: 10,
    criteria: [
      {
        key: 'task_response',
        label: 'Task Response & Idea Development',
        labelVi: 'Đáp ứng đề & Phát triển ý',
        max: 2.5,
        description:
          'Directly answers the prompt with clear supporting ideas, explanations, and specific examples.',
        descriptionVi:
          'Trả lời đúng trọng tâm đề với luận điểm, giải thích và ví dụ cụ thể.',
      },
      {
        key: 'coherence_cohesion',
        label: 'Organization, Unity & Cohesion',
        labelVi: 'Bố cục đoạn, Tính thống nhất & Liên kết',
        max: 2.5,
        description:
          'Follows a unified paragraph structure (topic sentence, supporting slots, concluding sentence) with smooth transitions.',
        descriptionVi:
          'Đảm bảo bố cục đoạn mạch lạc (câu chủ đề, thân đoạn, câu kết) và từ nối hợp lý.',
      },
      {
        key: 'lexical_resource',
        label: 'Lexical Resource',
        labelVi: 'Vốn từ & Diễn đạt học thuật',
        max: 2.5,
        description:
          'Demonstrates varied, accurate vocabulary, appropriate register, and natural collocations.',
        descriptionVi:
          'Sử dụng vốn từ đa dạng, chính xác, đúng văn phong học thuật và hạn chế lặp từ.',
      },
      {
        key: 'grammar_accuracy',
        label: 'Grammatical Range & Accuracy',
        labelVi: 'Độ đa dạng & Chính xác ngữ pháp',
        max: 2.5,
        description:
          'Uses a mix of simple, compound, and complex sentences with accurate grammar, spelling, and punctuation.',
        descriptionVi:
          'Kết hợp đa dạng cấu trúc câu và kiểm soát tốt ngữ pháp, chính tả, dấu câu.',
      },
    ],
    errorCodes: [...STANDARD_ERROR_CODES],
    promptIntro: [
      'You are an academic English writing instructor evaluating an Academic Paragraph submission on a 10-point rubric (4 criteria x 2.5 points).',
      'Check topic sentence clarity, paragraph unity, idea development, cohesive devices, academic vocabulary, and grammatical control.',
    ],
  },
  {
    id: 'rubric-vstep-task1',
    code: 'vstep_task1',
    title: 'VSTEP Writing Task 1 Rubric (Letter / Email)',
    maxScore: 10,
    criteria: [
      {
        key: 'task_fulfillment',
        label: 'Task Fulfillment & Register',
        labelVi: 'Hoàn thành yêu cầu & Văn phong thư',
        max: 2.5,
        description:
          'Addresses all bullet points in the letter/email prompt with consistent formal, semi-formal, or informal tone.',
        descriptionVi:
          'Giải quyết đầy đủ mọi yêu cầu trong đề thư/email với văn phong phù hợp đối tượng nhận.',
      },
      {
        key: 'organization',
        label: 'Organization & Cohesion',
        labelVi: 'Bố cục thư & Liên kết',
        max: 2.5,
        description:
          'Uses appropriate greeting, purpose opening, logical body paragraphs, closing formula, and cohesive links.',
        descriptionVi:
          'Có lời chào, câu mở đầu mục đích, chia đoạn hợp lý, kết thư đúng chuẩn và liên kết tự nhiên.',
      },
      {
        key: 'vocabulary',
        label: 'Vocabulary & Expression',
        labelVi: 'Từ vựng & Diễn đạt',
        max: 2.5,
        description:
          'Uses accurate functional expressions, varied vocabulary, and natural collocations suited to the letter purpose.',
        descriptionVi:
          'Dùng mẫu câu chức năng, từ vựng phong phú và diễn đạt tự nhiên phù hợp mục đích thư.',
      },
      {
        key: 'grammar',
        label: 'Grammar & Mechanics',
        labelVi: 'Ngữ pháp, Chính tả & Dấu câu',
        max: 2.5,
        description:
          'Demonstrates grammatical variety and control with minimal errors in tense, syntax, spelling, or punctuation.',
        descriptionVi:
          'Đa dạng cấu trúc ngữ pháp, kiểm soát tốt thì, cú pháp, chính tả và dấu câu.',
      },
    ],
    errorCodes: [...STANDARD_ERROR_CODES],
    promptIntro: [
      'You are a VSTEP Writing examiner evaluating a VSTEP Writing Task 1 letter/email submission on the 10-point VSTEP scale (4 criteria x 2.5 points).',
      'Verify coverage of all prompt bullets, register/tone appropriateness, letter format & cohesion, vocabulary, and grammar.',
    ],
  },
  {
    id: 'rubric-essay',
    code: 'essay',
    title: 'Academic Essay Rubric',
    maxScore: 10,
    criteria: [
      {
        key: 'task_response',
        label: 'Task Response & Argumentation',
        labelVi: 'Đáp ứng đề & Lập luận',
        max: 2.5,
        description:
          'Presents a clear thesis, fully addresses all parts of the essay prompt, and develops persuasive, well-supported arguments.',
        descriptionVi:
          'Trình bày luận điểm rõ ràng, trả lời trọn vẹn yêu cầu đề và phát triển lập luận thuyết phục.',
      },
      {
        key: 'coherence_cohesion',
        label: 'Coherence & Cohesion',
        labelVi: 'Mạch lạc & Liên kết đoạn',
        max: 2.5,
        description:
          'Organizes introduction, body paragraphs, and conclusion logically with clear progression and natural cohesive devices.',
        descriptionVi:
          'Tổ chức mở bài, thân bài, kết bài chặt chẽ, chuyển đoạn mượt và dùng liên kết tự nhiên.',
      },
      {
        key: 'lexical_resource',
        label: 'Lexical Resource',
        labelVi: 'Vốn từ học thuật',
        max: 2.5,
        description:
          'Uses precise topic-specific vocabulary, academic collocations, and effective paraphrasing throughout the essay.',
        descriptionVi:
          'Vận dụng từ vựng chuyên đề chính xác, collocation học thuật và paraphrase hiệu quả.',
      },
      {
        key: 'grammar_accuracy',
        label: 'Grammatical Range & Accuracy',
        labelVi: 'Độ đa dạng & Chính xác ngữ pháp',
        max: 2.5,
        description:
          'Controls a wide range of complex structures with high grammatical accuracy, clean punctuation, and accurate spelling.',
        descriptionVi:
          'Làm chủ đa dạng cấu trúc câu phức với độ chính xác ngữ pháp, dấu câu và chính tả cao.',
      },
    ],
    errorCodes: [...STANDARD_ERROR_CODES],
    promptIntro: [
      'You are an academic/VSTEP Task 2 writing examiner evaluating a full Academic Essay submission on a 10-point rubric (4 criteria x 2.5 points).',
      'Evaluate thesis clarity, argument depth, multi-paragraph coherence & cohesion, academic lexical resource, and grammatical range & accuracy.',
    ],
  },
];

export const CANONICAL_RUBRICS: readonly RubricDefinition[] =
  RAW_CANONICAL_RUBRICS.map(({ promptIntro, ...rubric }) => ({
    ...rubric,
    aiSystemPrompt: buildAiSystemPrompt(
      promptIntro,
      rubric.criteria,
      rubric.errorCodes,
    ),
  }));

const RUBRIC_CODE_SET = new Set<string>(RUBRIC_CODES);

export function isValidRubricCode(value: unknown): value is RubricCode {
  return typeof value === 'string' && RUBRIC_CODE_SET.has(value);
}

export function getCanonicalRubricByCode(
  code: RubricCode,
): RubricDefinition | undefined {
  return CANONICAL_RUBRICS.find((rubric) => rubric.code === code);
}
