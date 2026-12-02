import {
  countWordsFromSegments,
  type GuideAnnotatedModel,
  type WritingGuideDefinition,
} from './guides-types';

export * from './guides-types';

function defineModel(
  model: Omit<GuideAnnotatedModel, 'wordCount'>,
): GuideAnnotatedModel {
  return {
    ...model,
    wordCount: countWordsFromSegments(model.segments),
  };
}

export const WRITING_GUIDES: readonly WritingGuideDefinition[] = [
  {
    slug: 'vstep-writing',
    title: 'VSTEP Writing B1–B2',
    subtitleVi: 'Chiến lược toàn diện cho Task 1 (Thư/Email) và Task 2 (Luận)',
    subtitleEn: 'Comprehensive strategy for VSTEP Task 1 (Letters/Emails) and Task 2 (Essays)',
    descriptionVi:
      'Làm chủ cấu trúc thư thân mật/trang trọng, cách xử lý đủ 3 gạch đầu dòng đề bài Task 1 và khung triển khai Task 2 đạt chuẩn B1–B2.',
    descriptionEn:
      'Master informal and formal email structures, full coverage of Task 1 bullet prompts, and B1–B2 essay frameworks for Task 2.',
    level: 'B1–B2',
    category: 'vstep',
    estimatedMinutes: 25,
    isPublic: true,
    highlightsVi: [
      'Khung Email / Thư VSTEP Task 1 (Informal vs Formal)',
      'Checklist phủ kín 3 yêu cầu đề bài',
      'Bài mẫu Email phân tích mệnh đề & từ nối',
    ],
    highlightsEn: [
      'VSTEP Task 1 Email / Letter Frame (Informal vs Formal)',
      '3-bullet task-fulfilment checklist',
      'Annotated model email with clause roles',
    ],
    steps: [
      {
        id: 'vstep-overview',
        order: 1,
        titleVi: 'Tổng quan đề thi & phân bổ thời gian (60 phút)',
        titleEn: 'Exam Overview & Time Allocation (60 Minutes)',
        summaryVi:
          'Bài thi VSTEP Writing gồm 2 phần tính điểm theo tỷ trọng 1/3 cho Task 1 (tối thiểu 120 từ) và 2/3 cho Task 2 (tối thiểu 250 từ).',
        summaryEn:
          'VSTEP Writing comprises Task 1 (at least 120 words, 1/3 weight) and Task 2 (at least 250 words, 2/3 weight) within 60 minutes.',
        keyPointsVi: [
          'Dành tối đa 20 phút cho Task 1 và 40 phút cho Task 2 để bảo toàn quỹ điểm trọng số cao.',
          'Xác định đúng đối tượng nhận thư (bạn bè/người thân = Informal; quản lý/trung tâm = Formal) trước khi viết câu mở đầu.',
          'Luôn kiểm tra đủ độ dài tối thiểu (120 từ và 250 từ) để tránh bị trừ điểm Task Fulfilment.',
        ],
        keyPointsEn: [
          'Allocate at most 20 minutes to Task 1 and 40 minutes to Task 2 to protect the higher-weighted essay.',
          'Identify the recipient register (friend/relative = informal; manager/institution = formal) before drafting the opening.',
          'Always verify minimum word counts (120 and 250 words) to prevent Task Fulfilment penalties.',
        ],
      },
      {
        id: 'vstep-task1-email-frame',
        order: 2,
        titleVi: 'Khung Mẫu Email / Thư VSTEP Task 1 (5 phần chuẩn)',
        titleEn: 'VSTEP Task 1 Email / Letter Structure Frame',
        summaryVi:
          'Mọi bức thư Task 1 đều đi theo 5 khối cố định nhằm bảo đảm bố cục rõ ràng, văn phong nhất quán và giải quyết trọn vẹn mọi gợi ý.',
        summaryEn:
          'Every Task 1 letter follows five structured blocks to ensure coherent organization, consistent register, and complete prompt coverage.',
        keyPointsVi: [
          'Không chép nguyên văn câu hỏi của đề; diễn đạt lại mục đích viết thư ngay trong đoạn Opening.',
          'Mỗi gạch đầu dòng (bullet point) trong đề bài nên tách thành 1 đoạn ngắn hoặc 2–3 câu phát triển rõ ý.',
        ],
        keyPointsEn: [
          'Paraphrase the prompt context in your opening paragraph instead of copying the rubric verbatim.',
          'Dedicate a short paragraph or 2–3 well-developed sentences to each prompt bullet point.',
        ],
        frames: [
          {
            id: 'vstep-task1-email-structure',
            titleVi: 'Mẫu khung Email / Thư VSTEP Task 1 (Informal & Formal)',
            titleEn: 'VSTEP Task 1 Email / Letter Frame (Informal & Formal)',
            subtitleVi: 'Áp dụng trực tiếp cho mọi dạng thư phản hồi, mời, hỏi thông tin hoặc phàn nàn.',
            subtitleEn: 'Applicable to reply, invitation, inquiry, and complaint letter prompts.',
            items: [
              {
                badge: 'Part 1',
                label: 'Salutation & Warm Opening',
                labelVi: 'Lời chào & Hỏi thăm',
                formula: 'Dear [Name], + friendly greeting / formal context acknowledgment',
                explanationVi:
                  'Thư thân mật hỏi thăm nhanh sức khỏe; thư trang trọng đi thẳng vào bối cảnh chuyên nghiệp.',
                explanationEn:
                  'Use a warm personal check-in for informal letters; maintain polite conciseness in formal letters.',
                exampleEn:
                  'Dear Linh, It was great to hear from you yesterday, and I hope your new semester is going well.',
              },
              {
                badge: 'Part 2',
                label: 'Purpose Statement',
                labelVi: 'Mục đích viết thư',
                formula: 'I am writing to [share / inquire about / apologize for] ...',
                explanationVi:
                  'Nêu rõ lý do viết thư ngay đầu thân bài để người chấm nhận ra ngay trọng tâm Task Fulfilment.',
                explanationEn:
                  'State your communicative purpose explicitly right after the greeting.',
                exampleEn:
                  'I am writing to give you some practical advice about preparing for your upcoming English presentation.',
              },
              {
                badge: 'Part 3',
                label: 'Bullet Points 1–3 Coverage',
                labelVi: 'Triển khai đủ 3 ý đề bài',
                formula: 'First point (reason + detail) -> Second point -> Third point (example)',
                explanationVi:
                  'Gắn mỗi ý với một từ nối mạch lạc và bổ sung ít nhất một chi tiết cụ thể hoặc ví dụ thực tế.',
                explanationEn:
                  'Connect each prompt requirement with a clear transition and concrete supporting details.',
                exampleEn:
                  'First of all, you should rehearse with cue cards because they help you maintain natural eye contact with the audience.',
              },
              {
                badge: 'Part 4',
                label: 'Closing Action / Call-to-Action',
                labelVi: 'Lời kết hành động',
                formula: 'Let me know if... / I look forward to hearing from you soon.',
                explanationVi:
                  'Đặt một lời mời phản hồi hoặc đề xuất bước tiếp theo tự nhiên trước khi kết thư.',
                explanationEn:
                  'Include a natural forward-looking closing sentence inviting a reply or follow-up.',
                exampleEn:
                  'Please let me know if you would like to practice your slides together this Saturday afternoon.',
              },
              {
                badge: 'Part 5',
                label: 'Sign-off',
                labelVi: 'Chào kết & Ký tên',
                formula: 'Best wishes / Warm regards / Yours sincerely + [Name]',
                explanationVi:
                  'Khớp văn phong với lời chào đầu thư: Dear + First Name đi với Best wishes; Dear Sir/Madam đi với Yours faithfully.',
                explanationEn:
                  'Match the closing valediction to your salutation register.',
                exampleEn: 'Best wishes, Minh',
              },
            ],
          },
        ],
        models: [
          defineModel({
            id: 'vstep-task1-model-email',
            title: 'Model Email · Advice on Improving Academic Speaking',
            subtitleVi: 'Bấm vào từng cụm màu để xem vai trò câu và mẹo ghi điểm VSTEP Task 1',
            subtitleEn: 'Click any highlighted segment to inspect its rhetorical role in Task 1',
            promptEn:
              'Your friend wants to improve her English speaking confidence before a university seminar. Write an email giving advice on daily practice, pronunciation, and handling anxiety.',
            segments: [
              { id: 'v1', text: 'Dear Mai, I was thrilled to hear about your upcoming university seminar next month. ' },
              {
                id: 'v2',
                text: 'I am writing to share three practical strategies that can boost your speaking confidence quickly before the presentation.',
                role: 'topic_sentence',
                noteVi: 'Câu nêu mục đích rõ ràng giúp định hướng toàn bộ nội dung thư Task 1.',
                noteEn: 'Clear purpose statement framing all bullet points in the Task 1 email.',
              },
              { id: 'v3', text: ' ' },
              {
                id: 'v4',
                text: 'First of all,',
                role: 'linking_device',
                noteVi: 'Từ nối mở đầu giúp phân tách mạch lạc luận điểm thứ nhất.',
                noteEn: 'Sequencing linker introducing the first recommendation cleanly.',
              },
              { id: 'v5', text: ' ' },
              {
                id: 'v6',
                text: 'building a short daily speaking routine helps reduce hesitation during live academic discussions.',
                role: 'supporting_idea',
                noteVi: 'Ý hỗ trợ trực tiếp giải thích lợi ích của việc luyện tập hằng ngày.',
                noteEn: 'Supporting idea explaining why daily practice reduces hesitation.',
              },
              { id: 'v7', text: ' ' },
              {
                id: 'v8',
                text: 'For instance, recording a two-minute summary of a science article every evening allows you to spot grammar slips immediately.',
                role: 'example',
                noteVi: 'Ví dụ cụ thể minh họa cách tự luyện thực tế.',
                noteEn: 'Concrete example showing how to execute the daily routine.',
              },
              { id: 'v9', text: ' ' },
              {
                id: 'v10',
                text: 'In addition,',
                role: 'linking_device',
                noteVi: 'Từ nối bổ sung chuyển sang giải pháp phát âm.',
                noteEn: 'Additive linker transitioning smoothly to pronunciation practice.',
              },
              { id: 'v11', text: ' ' },
              {
                id: 'v12',
                text: 'although many learners worry excessively about having a native accent, focusing on clear word stress and natural pacing is far more effective for academic listeners.',
                role: 'complex_clause',
                noteVi: 'Câu phức nhượng bộ (although...) giúp nâng band điểm Ngữ pháp.',
                noteEn: 'Concessive complex clause raising grammatical range.',
              },
              { id: 'v13', text: ' ' },
              {
                id: 'v14',
                text: 'Finally,',
                role: 'linking_device',
                noteVi: 'Từ nối khép lại ý cuối về kiểm soát lo âu.',
                noteEn: 'Final sequencing transition introducing anxiety management.',
              },
              { id: 'v15', text: ' practicing slow, deep breathing for two minutes before stepping onto the stage keeps your voice steady and calm. Please let me know if you would like to rehearse your slides together this Saturday afternoon. Best wishes, Lan' },
            ],
          }),
        ],
      },
      {
        id: 'vstep-task2-strategy',
        order: 3,
        titleVi: 'Chiến lược VSTEP Task 2 & Bài mẫu phân tích',
        titleEn: 'VSTEP Task 2 Strategy & Annotated Model',
        summaryVi:
          'Task 2 yêu cầu lập luận học thuật có câu chủ đề rõ ràng, câu phức đa dạng và ví dụ thuyết phục trong 4 đoạn văn cân đối.',
        summaryEn:
          'Task 2 requires clear topic sentences, varied complex structures, and grounded examples across four balanced paragraphs.',
        keyPointsVi: [
          'Thân bài nên có 2 đoạn (mỗi đoạn 1 luận điểm lớn theo khung 8-slot rút gọn).',
          'Kết hợp câu phức (although, because, which) với từ nối chuyển ý tự nhiên để nâng điểm Grammar & Cohesion.',
        ],
        keyPointsEn: [
          'Organize two body paragraphs, each anchored by one focused main claim.',
          'Blend complex clauses (although, because, which) with natural cohesive devices to elevate Grammar and Cohesion.',
        ],
        models: [
          defineModel({
            id: 'vstep-task2-model-body',
            title: 'Task 2 Body Paragraph Model · Public Transport Investment',
            subtitleVi: 'Bấm vào từng cụm màu để xem cấu trúc lập luận VSTEP Task 2',
            subtitleEn: 'Click any highlighted segment to inspect VSTEP Task 2 argumentation',
            promptEn:
              'Some people believe governments should invest more in public transportation rather than expanding roads for private cars. To what extent do you agree or disagree?',
            segments: [
              {
                id: 'vt1',
                text: 'Expanding reliable public transit delivers far greater long-term benefits for urban mobility than widening highways.',
                role: 'topic_sentence',
                noteVi: 'Câu chủ đề nêu rõ lập trường ủng hộ giao thông công cộng.',
                noteEn: 'Topic sentence establishing a clear pro-transit stance.',
              },
              { id: 'vt2', text: ' ' },
              {
                id: 'vt3',
                text: 'First and foremost,',
                role: 'linking_device',
                noteVi: 'Từ nối mở đầu luận điểm chính về sức chứa vận tải.',
                noteEn: 'Sequencing linker introducing the core capacity argument.',
              },
              { id: 'vt4', text: ' ' },
              {
                id: 'vt5',
                text: 'modern metro lines and dedicated bus corridors transport thousands of commuters per hour while occupying a fraction of road space.',
                role: 'supporting_idea',
                noteVi: 'Ý hỗ trợ phân tích hiệu suất không gian đô thị.',
                noteEn: 'Supporting idea explaining spatial efficiency.',
              },
              { id: 'vt6', text: ' ' },
              {
                id: 'vt7',
                text: 'Whereas adding extra highway lanes often induces more private car ownership,',
                role: 'complex_clause',
                noteVi: 'Câu phức đối chiếu (Whereas...) làm rõ điểm yếu của việc mở rộng đường.',
                noteEn: 'Contrastive complex clause highlighting induced car demand.',
              },
              { id: 'vt8', text: ' integrated transit networks permanently ease peak-hour congestion. ' },
              {
                id: 'vt9',
                text: 'For example, cities that linked suburban rail stations with affordable feeder buses saw noticeable drops in downtown traffic.',
                role: 'example',
                noteVi: 'Ví dụ thực tế minh họa hiệu quả kết nối đa phương thức.',
                noteEn: 'Concrete urban policy example supporting the claim.',
              },
            ],
          }),
        ],
      },
    ],
  },
  {
    slug: 'academic-writing-handbook',
    title: 'Academic Writing Handbook',
    subtitleVi: 'Văn phong học thuật, mệnh đề phức, Hedging & liên kết mạch lạc',
    subtitleEn: 'Academic register, complex clause architecture, hedging, and cohesion',
    descriptionVi:
      'Chuẩn hóa ngôn ngữ viết đại học và sau đại học: tránh văn nói, dùng cấu trúc khách quan (hedging), mệnh đề quan hệ và rút gọn phân từ.',
    descriptionEn:
      'Standardize university and postgraduate writing: avoid conversational phrasing, apply hedging, and build relative and participle clauses.',
    level: 'B2–C1',
    category: 'academic',
    estimatedMinutes: 30,
    isPublic: true,
    highlightsVi: [
      '4 trụ cột Academic Register & Hedging',
      'Bảng nâng cấp mệnh đề & rút gọn phân từ',
      'Đoạn mẫu học thuật tô màu mệnh đề trực quan',
    ],
    highlightsEn: [
      '4 pillars of Academic Register & Hedging',
      'Clause architecture & participle reduction table',
      'Annotated academic paragraph with role highlighting',
    ],
    steps: [
      {
        id: 'handbook-register',
        order: 1,
        titleVi: 'Chuẩn mực Văn phong Học thuật (Academic Register)',
        titleEn: 'Academic Register & Tone Standards',
        summaryVi:
          'Văn phong học thuật ưu tiên tính khách quan, chính xác, tránh viết tắt (don’t, can’t) và tránh khẳng định tuyệt đối thiếu bằng chứng.',
        summaryEn:
          'Academic prose prioritizes objectivity and precision, avoiding contractions and sweeping overgeneralizations.',
        keyPointsVi: [
          'Thay đại từ ngôi thứ nhất suồng sã (I think, you know) bằng cấu trúc khách quan (Evidence suggests that..., It is notable that...).',
          'Dùng Hedging (may, tend to, appears to, is likely to) khi bàn về xu hướng xã hội hoặc kết quả nghiên cứu.',
          'Ưu tiên danh từ hóa (nominalization) và động từ học thuật (investigate, mitigate, exacerbate) thay cho cụm từ khẩu ngữ.',
        ],
        keyPointsEn: [
          'Replace conversational fillers (I think, you know) with objective framing (Evidence suggests that...).',
          'Apply hedging verbs and modals (may, tend to, is likely to) when stating claims.',
          'Prefer nominalization and formal verbs (investigate, mitigate, exacerbate) over colloquial phrasing.',
        ],
        frames: [
          {
            id: 'handbook-register-frame',
            titleVi: 'Khung 4 kỹ thuật nâng cấp văn phong học thuật',
            titleEn: '4-Pillar Academic Register Upgrade Frame',
            subtitleVi: 'So sánh cách chuyển đổi nhanh từ câu thông thường sang câu học thuật.',
            subtitleEn: 'Quick transformations from everyday phrasing to academic register.',
            items: [
              {
                badge: 'R1',
                label: 'Formal Lexical Choice',
                labelVi: 'Từ vựng trang trọng',
                formula: 'a lot of / big problem -> substantial / pressing challenge',
                explanationVi: 'Loại bỏ từ mơ hồ như thing, stuff, good, bad.',
                explanationEn: 'Eliminate vague words such as thing, stuff, good, or bad.',
                exampleEn:
                  'Urban congestion poses a pressing infrastructural challenge for rapidly growing cities.',
              },
              {
                badge: 'R2',
                label: 'Cautious Hedging',
                labelVi: 'Ngôn ngữ rào đón khách quan',
                formula: 'always causes -> tends to contribute to / may accelerate',
                explanationVi: 'Tránh tuyệt đối hóa bằng all, always, never trong lập luận.',
                explanationEn: 'Avoid absolute claims using all, always, or never.',
                exampleEn:
                  'Prolonged screen exposure tends to disrupt adolescents’ sleep cycles.',
              },
              {
                badge: 'R3',
                label: 'Nominalization',
                labelVi: 'Danh từ hóa cụm động từ',
                formula: 'Because people consume more... -> Rising consumption...',
                explanationVi: 'Cô đọng thông tin vào cụm danh từ chủ ngữ để câu gọn và học thuật hơn.',
                explanationEn: 'Pack actions into noun phrases to create concise academic subjects.',
                exampleEn:
                  'Rapid urbanization has intensified demand for affordable public transit.',
              },
              {
                badge: 'R4',
                label: 'Objective Impersonal Framing',
                labelVi: 'Cấu trúc phi nhân xưng',
                formula: 'We can see that -> It is evident that / Studies indicate that',
                explanationVi: 'Giữ trọng tâm vào dữ kiện thay vì cảm tính cá nhân.',
                explanationEn: 'Keep focus on evidence rather than personal impression.',
                exampleEn:
                  'Empirical studies indicate that early feedback improves writing retention.',
              },
            ],
          },
        ],
      },
      {
        id: 'handbook-clause-cohesion',
        order: 2,
        titleVi: 'Kiến trúc Mệnh đề & Thiết bị Liên kết (Cohesion)',
        titleEn: 'Complex Clause Architecture & Cohesion Devices',
        summaryVi:
          'Sự đa dạng cú pháp là tiêu chí phân biệt bài viết B2 và C1: kết hợp hài hòa câu đơn nhấn mạnh, câu ghép và câu phức nhiều tầng.',
        summaryEn:
          'Syntactic variety distinguishes B2 from C1 writing through deliberate mixing of simple, compound, and complex clauses.',
        keyPointsVi: [
          'Dùng mệnh đề quan hệ không xác định (, which + V) để bình luận kết quả của cả mệnh đề trước.',
          'Sử dụng mệnh đề nhượng bộ (Whereas, While, Even though) để tạo sự đối lập sắc nét.',
        ],
        keyPointsEn: [
          'Use non-defining relative clauses (, which + V) to evaluate the consequence of the preceding clause.',
          'Leverage concessive clauses (Whereas, While, Even though) to build balanced contrast.',
        ],
        models: [
          defineModel({
            id: 'handbook-cohesion-model',
            title: 'Annotated Model · Remote Work & Urban Sustainability',
            subtitleVi: 'Minh họa kết hợp Hedging, câu phức và từ nối học thuật',
            subtitleEn: 'Illustrating hedging, complex subordination, and cohesion',
            promptEn: 'Discuss how flexible remote work policies affect urban sustainability and workplace collaboration.',
            segments: [
              {
                id: 'ah1',
                text: 'Flexible remote work policies have emerged as a viable mechanism for reducing daily commuter emissions.',
                role: 'topic_sentence',
                noteVi: 'Câu chủ đề định vị ngay luận điểm về tác động môi trường của làm việc từ xa.',
                noteEn: 'Topic sentence establishing the environmental sustainability claim.',
              },
              { id: 'ah2', text: ' ' },
              {
                id: 'ah3',
                text: 'Specifically,',
                role: 'linking_device',
                noteVi: 'Trạng từ liên kết mở đầu phần làm rõ cơ chế tác động.',
                noteEn: 'Linking adverb narrowing down to a specific mechanism.',
              },
              { id: 'ah4', text: ' ' },
              {
                id: 'ah5',
                text: 'fewer peak-hour car journeys directly lower metropolitan carbon footprints and ease highway bottlenecks.',
                role: 'supporting_idea',
                noteVi: 'Ý hỗ trợ phân tích nguyên nhân – hệ quả trực tiếp.',
                noteEn: 'Supporting idea explaining the causal reduction in emissions.',
              },
              { id: 'ah6', text: ' ' },
              {
                id: 'ah7',
                text: 'Although extended isolation can weaken spontaneous team mentoring,',
                role: 'complex_clause',
                noteVi: 'Mệnh đề nhượng bộ thừa nhận hạn chế trước khi đưa giải pháp cân bằng.',
                noteEn: 'Concessive clause acknowledging a trade-off cleanly.',
              },
              { id: 'ah8', text: ' hybrid schedules preserve regular in-person workshops. ' },
              {
                id: 'ah9',
                text: 'For example, technology firms in Singapore reported a 22 percent drop in office energy usage after adopting three-day hybrid weeks.',
                role: 'example',
                noteVi: 'Ví dụ có số liệu cụ thể giúp tăng tính thuyết phục học thuật.',
                noteEn: 'Specific empirical example reinforcing the argument.',
              },
            ],
          }),
        ],
      },
    ],
  },
  {
    slug: 'sentences-and-paragraphs',
    title: 'Sentences & Paragraphs',
    subtitleVi: 'Từ nâng cấp câu 4 bước đến Khung Đoạn văn Học thuật 8 phần (8-Slot)',
    subtitleEn: 'From 4-stage sentence upgrade to the 8-Slot Academic Paragraph Frame',
    descriptionVi:
      'Xây dựng câu phức giàu thông tin theo 4 giai đoạn và triển khai trọn vẹn một đoạn văn học thuật chặt chẽ bằng khung 8 ô chuẩn hóa.',
    descriptionEn:
      'Upgrade basic sentences across four stages and construct cohesive academic paragraphs with the standardized 8-slot frame.',
    level: 'B1–B2',
    category: 'paragraph',
    estimatedMinutes: 30,
    isPublic: true,
    highlightsVi: [
      'Quy trình nâng cấp câu 4 giai đoạn',
      'Khung Đoạn văn 8-Slot đầy đủ (Slot 1 → Slot 8)',
      'Đoạn mẫu 8-Slot đánh dấu màu từng chức năng câu',
    ],
    highlightsEn: [
      '4-stage sentence expansion workflow',
      'Complete 8-Slot Academic Paragraph Frame (Slots 1–8)',
      'Annotated 8-slot model paragraph',
    ],
    steps: [
      {
        id: 'sentence-upgrade-stages',
        order: 1,
        titleVi: 'Nâng cấp Câu trong 4 Giai đoạn',
        titleEn: '4-Stage Sentence Upgrade Method',
        summaryVi:
          'Biến câu đơn giản thiếu chiều sâu thành câu học thuật giàu ngữ cảnh thông qua 4 bước mở rộng có kiểm soát.',
        summaryEn:
          'Transform flat simple sentences into context-rich academic statements across four controlled expansion stages.',
        keyPointsVi: [
          'Stage 1 (Core): Chủ ngữ + Động từ + Tân ngữ rõ ràng.',
          'Stage 2 (Detail): Thêm cụm giới từ hoặc tính từ học thuật xác định phạm vi.',
          'Stage 3 (Subordination): Gắn mệnh đề nguyên nhân/kết quả/nhượng bộ (because, although, which).',
          'Stage 4 (Polish): Kiểm tra collocation và lược bỏ từ thừa.',
        ],
        keyPointsEn: [
          'Stage 1 (Core): Establish a clear Subject–Verb–Object spine.',
          'Stage 2 (Detail): Add prepositional scope and precise modifiers.',
          'Stage 3 (Subordination): Attach causal, concessive, or relative clauses.',
          'Stage 4 (Polish): Verify collocations and eliminate wordiness.',
        ],
      },
      {
        id: 'eight-slot-paragraph-frame',
        order: 2,
        titleVi: 'Khung Đoạn văn Học thuật 8 Phần (8-Slot Paragraph Frame)',
        titleEn: 'The 8-Slot Academic Paragraph Frame',
        summaryVi:
          'Khung 8-Slot bảo đảm mỗi đoạn văn thân bài luôn có câu chủ đề rõ ràng, hai nhánh luận điểm phát triển cân đối (Giải thích + Ví dụ) và câu kết đúc rút.',
        summaryEn:
          'The 8-slot blueprint ensures every body paragraph pairs a clear topic sentence with two balanced Explanation + Example arcs and a concluding tie-back.',
        keyPointsVi: [
          'Không nhảy thẳng từ Topic Sentence sang Example; luôn có câu Explanation làm cầu nối logic.',
          'Độ dài lý tưởng cho một đoạn 8-slot là khoảng 130–170 từ.',
        ],
        keyPointsEn: [
          'Never jump directly from the topic sentence to an example; insert an explanation sentence first.',
          'Aim for 130–170 words for a balanced 8-slot paragraph.',
        ],
        frames: [
          {
            id: 'eight-slot-paragraph-grid',
            titleVi: 'Bảng cấu trúc Khung Đoạn văn 8-Slot (Slot 1 – Slot 8)',
            titleEn: '8-Slot Academic Paragraph Blueprint (Slots 1–8)',
            subtitleVi: 'Mỗi ô tương ứng 1 câu hoặc 1 cụm chức năng bắt buộc trong đoạn.',
            subtitleEn: 'Each slot represents one required functional move in the paragraph.',
            items: [
              {
                badge: 'Slot 1',
                label: 'Topic Sentence',
                labelVi: 'Câu chủ đề',
                formula: '[Topic] + [Controlling Idea]',
                explanationVi: 'Nêu rõ chủ đề đoạn và góc độ lập luận duy nhất của đoạn đó.',
                explanationEn: 'State the paragraph topic and single controlling claim.',
                exampleEn:
                  'Public libraries continue to play an indispensable role in promoting equitable digital literacy.',
              },
              {
                badge: 'Slot 2',
                label: 'Supporting Idea 1',
                labelVi: 'Luận điểm phụ 1',
                formula: 'First, [Reason 1 supporting the topic sentence]',
                explanationVi: 'Đưa ra lý do đầu tiên chứng minh cho câu chủ đề.',
                explanationEn: 'Introduce the first main reason backing the topic sentence.',
                exampleEn:
                  'First, they provide free high-speed internet and computer workstations for residents who cannot afford personal devices.',
              },
              {
                badge: 'Slot 3',
                label: 'Explanation 1',
                labelVi: 'Giải thích 1',
                formula: 'This means that / Because of this, [how it works]',
                explanationVi: 'Phân tích cơ chế vì sao luận điểm 1 lại tạo ra tác động.',
                explanationEn: 'Unpack how or why Supporting Idea 1 produces the claimed outcome.',
                exampleEn:
                  'As a result, students from low-income households can complete online research without falling behind their peers.',
              },
              {
                badge: 'Slot 4',
                label: 'Example 1',
                labelVi: 'Ví dụ minh họa 1',
                formula: 'For example, [concrete case / program]',
                explanationVi: 'Đưa dẫn chứng cụ thể cho nhánh lập luận 1.',
                explanationEn: 'Provide a concrete real-world instance for Idea 1.',
                exampleEn:
                  'For example, municipal library branches in Da Nang host weekly laptop workshops that train hundreds of learners.',
              },
              {
                badge: 'Slot 5',
                label: 'Supporting Idea 2',
                labelVi: 'Luận điểm phụ 2',
                formula: 'Furthermore, [Reason 2 adding a distinct dimension]',
                explanationVi: 'Bổ sung khía cạnh thứ hai không trùng lặp với ý 1.',
                explanationEn: 'Add a second distinct reason expanding the paragraph argument.',
                exampleEn:
                  'Furthermore, trained librarians guide visitors in evaluating credible academic sources.',
              },
              {
                badge: 'Slot 6',
                label: 'Explanation 2',
                labelVi: 'Giải thích 2',
                formula: 'In particular, [why this second mechanism matters]',
                explanationVi: 'Làm rõ giá trị của luận điểm phụ thứ hai.',
                explanationEn: 'Clarify why the second mechanism is academically significant.',
                exampleEn:
                  'When learners distinguish peer-reviewed data from misinformation, their analytical writing improves markedly.',
              },
              {
                badge: 'Slot 7',
                label: 'Example 2',
                labelVi: 'Ví dụ minh họa 2',
                formula: 'For instance, [specific scenario or evidence]',
                explanationVi: 'Minh họa cụ thể cho nhánh lập luận 2.',
                explanationEn: 'Supply a targeted illustration for Idea 2.',
                exampleEn:
                  'For instance, university prep cohorts using library citation clinics commit far fewer referencing errors.',
              },
              {
                badge: 'Slot 8',
                label: 'Concluding Sentence',
                labelVi: 'Câu kết đoạn',
                formula: 'Therefore, [restate claim / synthesize significance]',
                explanationVi: 'Khép lại đoạn bằng việc nhấn mạnh lại trọng tâm câu chủ đề.',
                explanationEn: 'Synthesize both supporting arcs and echo the controlling idea.',
                exampleEn:
                  'Therefore, sustained funding for public libraries remains vital to inclusive community education.',
              },
            ],
          },
        ],
      },
      {
        id: 'paragraph-annotated-model',
        order: 3,
        titleVi: 'Đoạn văn Mẫu 8-Slot & Kiểm tra Mệnh đề',
        titleEn: 'Annotated 8-Slot Model & Clause Inspection',
        summaryVi:
          'Quan sát cách 8 slot kết nối tự nhiên với nhau nhờ từ nối và câu phức trước khi tự thực hành trong Phòng luyện viết.',
        summaryEn:
          'Inspect how all eight functional slots connect seamlessly via transitions and complex clauses before practicing.',
        keyPointsVi: [
          'Bật/tắt chế độ tô màu để tự kiểm tra xem bạn đã nhận diện đúng Topic Sentence, Supporting Idea, Example và Linking Device hay chưa.',
        ],
        keyPointsEn: [
          'Toggle clause highlighting on and off to test your recognition of each functional sentence component.',
        ],
        models: [
          defineModel({
            id: 'eight-slot-model-paragraph',
            title: '8-Slot Model · Benefits of Peer Review in Writing Classes',
            subtitleVi: 'Đoạn văn hoàn chỉnh theo đúng trình tự 8 slot (Slot 1 – Slot 8)',
            subtitleEn: 'Full paragraph mapped cleanly onto all 8 functional slots',
            promptEn: 'Explain why structured peer review improves student academic writing.',
            segments: [
              {
                id: 'sp1',
                text: 'Structured peer review significantly accelerates academic writing improvement among university students across disciplines.',
                role: 'topic_sentence',
                noteVi: 'Slot 1 · Topic Sentence nêu rõ chủ đề (peer review) và tác động tích cực.',
                noteEn: 'Slot 1 · Topic Sentence stating the core claim.',
              },
              { id: 'sp2', text: ' ' },
              {
                id: 'sp3',
                text: 'First,',
                role: 'linking_device',
                noteVi: 'Từ nối mở đầu Slot 2.',
                noteEn: 'Transition opening Slot 2.',
              },
              { id: 'sp4', text: ' ' },
              {
                id: 'sp5',
                text: 'reading classmates’ early drafts trains learners to spot unclear thesis statements and weak paragraph transitions.',
                role: 'supporting_idea',
                noteVi: 'Slot 2 · Supporting Idea 1.',
                noteEn: 'Slot 2 · First supporting argument.',
              },
              { id: 'sp6', text: ' ' },
              {
                id: 'sp7',
                text: 'Because students evaluate rubric criteria from an authentic reader’s perspective,',
                role: 'complex_clause',
                noteVi: 'Slot 3 · Explanation 1 dùng mệnh đề nguyên nhân giải thích cơ chế nhận thức.',
                noteEn: 'Slot 3 · Explanation 1 using a causal clause for reader awareness.',
              },
              { id: 'sp8', text: ' they quickly transfer that critical eye back into their own subsequent revisions. ' },
              {
                id: 'sp9',
                text: 'For example, learners who annotate two peer essays routinely eliminate redundant sentences before submitting their final copy.',
                role: 'example',
                noteVi: 'Slot 4 · Example 1 minh họa cho nhánh 1.',
                noteEn: 'Slot 4 · Concrete classroom example for Idea 1.',
              },
              { id: 'sp10', text: ' ' },
              {
                id: 'sp11',
                text: 'Moreover,',
                role: 'linking_device',
                noteVi: 'Từ nối mở đầu Slot 5.',
                noteEn: 'Additive linker opening Slot 5.',
              },
              { id: 'sp12', text: ' ' },
              {
                id: 'sp13',
                text: 'timely constructive feedback from peers builds lasting confidence in revising multiple drafts.',
                role: 'supporting_idea',
                noteVi: 'Slot 5 · Supporting Idea 2.',
                noteEn: 'Slot 5 · Second supporting idea.',
              },
              { id: 'sp14', text: ' ' },
              {
                id: 'sp14b',
                text: 'In particular, receiving concrete suggestions before final grading reduces writing anxiety and clarifies exactly which grammar patterns need repair.',
                role: 'supporting_idea',
                noteVi: 'Slot 6 · Explanation 2 làm rõ cơ chế tâm lý và nhận diện lỗi từ phản hồi sớm.',
                noteEn: 'Slot 6 · Explanation 2 clarifying how early feedback lowers anxiety and targets errors.',
              },
              { id: 'sp14c', text: ' ' },
              {
                id: 'sp15',
                text: 'For instance, workshops pairing novice and senior writers consistently yield higher coherence scores on Attempt 2 submissions.',
                role: 'example',
                noteVi: 'Slot 7 · Example 2 về tiến bộ điểm ở Attempt 2.',
                noteEn: 'Slot 7 · Specific revision outcome example.',
              },
              { id: 'sp16', text: ' ' },
              {
                id: 'sp17',
                text: 'Consequently,',
                role: 'linking_device',
                noteVi: 'Từ nối mở đầu câu kết Slot 8.',
                noteEn: 'Concluding linker introducing Slot 8.',
              },
              { id: 'sp18', text: ' guided peer review fosters both sharper analytical reading and independent academic self-editing.' },
            ],
          }),
        ],
      },
    ],
  },
  {
    slug: 'nine-paragraph-types',
    title: '9 Academic Paragraph Types',
    subtitleVi: 'Cấu trúc, từ tín hiệu & bài mẫu cho 9 dạng đoạn văn học thuật',
    subtitleEn: 'Structures, signal words, and models across 9 academic paragraph genres',
    descriptionVi:
      'Phân biệt chính xác mục đích, trật tự sắp xếp ý và bộ từ nối đặc trưng của 9 thể loại đoạn văn phổ biến trong học thuật.',
    descriptionEn:
      'Distinguish rhetorical purpose, idea sequencing, and signature signal words across nine academic paragraph genres.',
    level: 'B1–C1',
    category: 'paragraph',
    estimatedMinutes: 35,
    isPublic: true,
    highlightsVi: [
      'Đủ 9 dạng đoạn văn học thuật chuẩn',
      'Bộ Signal Words riêng cho từng dạng',
      'Bài mẫu Cause–Effect & Problem–Solution phân tích màu',
    ],
    highlightsEn: [
      'All 9 canonical academic paragraph genres',
      'Genre-specific transition & signal word bank',
      'Annotated Cause–Effect & Problem–Solution models',
    ],
    steps: [
      {
        id: 'nine-types-matrix',
        order: 1,
        titleVi: 'Ma trận 9 Dạng Đoạn văn Học thuật & Từ tín hiệu',
        titleEn: 'Matrix of 9 Academic Paragraph Types & Signal Words',
        summaryVi:
          'Mỗi thể loại đoạn văn đòi hỏi một logic tổ chức và nhóm từ nối riêng để người đọc theo dõi mạch lập luận ngay từ câu đầu.',
        summaryEn:
          'Each paragraph genre demands a tailored organizational logic and transition repertoire.',
        keyPointsVi: [
          'Nhóm trình bày thông tin: Listing, Process, Classification, Definition, Description.',
          'Nhóm phân tích quan hệ & lập luận: Comparison/Contrast, Cause/Effect, Problem/Solution, Opinion.',
        ],
        keyPointsEn: [
          'Informative genres: Listing, Process, Classification, Definition, Description.',
          'Analytical & persuasive genres: Comparison/Contrast, Cause/Effect, Problem/Solution, Opinion.',
        ],
        frames: [
          {
            id: 'nine-paragraph-types-grid',
            titleVi: 'Danh mục đầy đủ 9 Dạng Đoạn văn Học thuật',
            titleEn: 'Complete 9 Academic Paragraph Genres Reference',
            subtitleVi: 'Gồm công thức câu chủ đề và từ nối đặc trưng cho từng thể loại.',
            subtitleEn: 'Topic sentence formulas and genre-specific connectors for all 9 types.',
            items: [
              {
                badge: 'Type 1',
                label: 'Listing / Enumeration',
                labelVi: 'Liệt kê',
                formula: 'First, ...; Second, ...; Finally, ...',
                explanationVi: 'Trình bày nhiều yếu tố, lợi ích hoặc đặc điểm song song.',
                explanationEn: 'Present parallel reasons, features, or benefits sequentially.',
                exampleEn:
                  'Regular reading yields three cognitive advantages: broader vocabulary, stronger focus, and deeper empathy.',
              },
              {
                badge: 'Type 2',
                label: 'Process / Chronological',
                labelVi: 'Quy trình / Thời gian',
                formula: 'Initially, ...; Next, ...; Subsequently, ...; Ultimately, ...',
                explanationVi: 'Mô tả các bước thực hiện hoặc chuỗi sự kiện theo trục thời gian.',
                explanationEn: 'Detail sequential stages or chronological developments.',
                exampleEn:
                  'Preparing an academic presentation involves four sequential stages, beginning with audience analysis.',
              },
              {
                badge: 'Type 3',
                label: 'Classification',
                labelVi: 'Phân loại',
                formula: '... can be categorized into [N] main groups based on [criterion].',
                explanationVi: 'Chia đối tượng thành các nhóm rạch ròi theo cùng một tiêu chí.',
                explanationEn: 'Divide a subject into distinct categories using one clear principle.',
                exampleEn:
                  'Renewable energy sources fall into three primary categories: solar, wind, and hydroelectric power.',
              },
              {
                badge: 'Type 4',
                label: 'Comparison & Contrast',
                labelVi: 'So sánh & Đối chiếu',
                formula: 'Similarly, ... / In contrast, ... / Whereas X..., Y...',
                explanationVi: 'Đối chiếu điểm giống (point-by-point) hoặc khác nhau (block).',
                explanationEn: 'Examine similarities and differences via block or point-by-point order.',
                exampleEn:
                  'Whereas synchronous lectures enable instant Q&A, recorded seminars offer flexible pacing.',
              },
              {
                badge: 'Type 5',
                label: 'Cause & Effect',
                labelVi: 'Nguyên nhân – Hệ quả',
                formula: 'stem from / give rise to / Consequently, ... / lead to',
                explanationVi: 'Phân tích nguồn gốc vấn đề hoặc chuỗi tác động kéo theo.',
                explanationEn: 'Trace root drivers and their resulting consequences.',
                exampleEn:
                  'Insufficient sleep directly impairs memory consolidation and daytime attention.',
              },
              {
                badge: 'Type 6',
                label: 'Problem & Solution',
                labelVi: 'Vấn đề – Giải pháp',
                formula: 'To address this issue, ... / A feasible measure is to ...',
                explanationVi: 'Mô tả thách thức cụ thể rồi đề xuất biện pháp khả thi kèm hiệu quả.',
                explanationEn: 'Define a concrete problem and propose actionable remedies.',
                exampleEn:
                  'To curb single-use plastic waste, municipalities should pair deposit refunds with campus refill stations.',
              },
              {
                badge: 'Type 7',
                label: 'Definition',
                labelVi: 'Định nghĩa mở rộng',
                formula: '[Term] refers to [class] that [distinguishing traits].',
                explanationVi: 'Giải thích khái niệm học thuật bằng định nghĩa chuẩn, đặc tính và ví dụ.',
                explanationEn: 'Clarify a concept via formal category, traits, and illustration.',
                exampleEn:
                  'Active recall refers to a study technique in which learners retrieve information without cues.',
              },
              {
                badge: 'Type 8',
                label: 'Opinion / Argumentative',
                labelVi: 'Nghị luận quan điểm',
                formula: 'It is compelling to argue that ... / Granted, ...; nevertheless, ...',
                explanationVi: 'Bảo vệ quan điểm rõ ràng bằng lý lẽ, dẫn chứng và phản biện ngắn.',
                explanationEn: 'Defend a clear stance using evidence and brief counter-argument.',
                exampleEn:
                  'Investing in preventive primary care delivers higher long-term savings than emergency expansion.',
              },
              {
                badge: 'Type 9',
                label: 'Description / Spatial',
                labelVi: 'Miêu tả không gian / biểu đồ',
                formula: 'In the foreground / At the upper tier / Adjacent to ...',
                explanationVi: 'Tổ chức chi tiết theo bố cục không gian hoặc đặc điểm nổi bật.',
                explanationEn: 'Organize sensory or visual details along a logical spatial order.',
                exampleEn:
                  'Located at the center of the campus, the innovation hub connects engineering labs with quiet study pods.',
              },
            ],
          },
        ],
      },
      {
        id: 'nine-types-models',
        order: 2,
        titleVi: 'Bài mẫu phân tích Cause–Effect & Problem–Solution',
        titleEn: 'Annotated Cause–Effect & Problem–Solution Models',
        summaryVi:
          'So sánh cách sử dụng từ nối đặc thù và câu phức trong hai dạng đoạn xuất hiện nhiều nhất ở đề thi VSTEP và IELTS.',
        summaryEn:
          'Compare genre-specific connectors and complex clauses in the two most frequently tested paragraph types.',
        keyPointsVi: [
          'Chú ý cách kết hợp động từ nhân quả (trigger, exacerbate, alleviate) thay vì lặp lại "because" nhiều lần.',
        ],
        keyPointsEn: [
          'Notice how causal verbs (trigger, exacerbate, alleviate) avoid repeating "because".',
        ],
        models: [
          defineModel({
            id: 'model-cause-effect',
            title: 'Cause & Effect Model · Urban Light Pollution',
            subtitleVi: 'Phân tích nguyên nhân và hệ quả sinh thái',
            subtitleEn: 'Tracing drivers and ecological effects',
            promptEn: 'Write a Cause & Effect paragraph explaining how excessive artificial lighting affects urban ecosystems.',
            segments: [
              {
                id: 'np1',
                text: 'Excessive nocturnal lighting in major cities triggers measurable disruptions across urban ecosystems.',
                role: 'topic_sentence',
                noteVi: 'Topic Sentence gắn kết trực tiếp nguyên nhân (nocturnal lighting) với hệ quả (disruptions).',
                noteEn: 'Topic sentence linking the cause to ecological disruption.',
              },
              { id: 'np2', text: ' ' },
              {
                id: 'np3',
                text: 'Specifically,',
                role: 'linking_device',
                noteVi: 'Từ nối dẫn vào hệ quả thứ nhất.',
                noteEn: 'Linking adverb introducing the primary effect.',
              },
              { id: 'np4', text: ' ' },
              {
                id: 'np5',
                text: 'unshielded LED billboards disorient nocturnal pollinators and alter bird migration routes.',
                role: 'supporting_idea',
                noteVi: 'Luận điểm hệ quả sinh học cụ thể.',
                noteEn: 'Supporting effect on pollinators and migratory birds.',
              },
              { id: 'np6', text: ' ' },
              {
                id: 'np7',
                text: 'When streetlamps remain at full brightness until dawn,',
                role: 'complex_clause',
                noteVi: 'Mệnh đề thời gian/điều kiện diễn tả bối cảnh tác động.',
                noteEn: 'Complex temporal clause framing the continuous trigger.',
              },
              { id: 'np8', text: ' insect populations decline sharply. ' },
              {
                id: 'np9',
                text: 'For instance, ecological surveys in coastal cities documented a 30 percent drop in nocturnal pollination near brightly lit avenues.',
                role: 'example',
                noteVi: 'Ví dụ thực địa minh họa định lượng.',
                noteEn: 'Quantified field survey example.',
              },
            ],
          }),
          defineModel({
            id: 'model-problem-solution',
            title: 'Problem & Solution Model · Antibiotic Misuse',
            subtitleVi: 'Mô tả vấn đề y tế công cộng và biện pháp kiểm soát',
            subtitleEn: 'Public health challenge and actionable remedies',
            promptEn: 'Write a Problem & Solution paragraph on reducing non-prescription antibiotic use.',
            segments: [
              {
                id: 'ps1',
                text: 'Curbing non-prescription antibiotic misuse requires combining stricter pharmacy enforcement with public health education.',
                role: 'topic_sentence',
                noteVi: 'Topic Sentence định khung cặp vấn đề – giải pháp kép.',
                noteEn: 'Topic sentence framing the dual policy and education solution.',
              },
              { id: 'ps2', text: ' ' },
              {
                id: 'ps3',
                text: 'First and foremost,',
                role: 'linking_device',
                noteVi: 'Từ nối ưu tiên giải pháp hành chính đầu tiên.',
                noteEn: 'Priority transition introducing the regulatory measure.',
              },
              { id: 'ps4', text: ' ' },
              {
                id: 'ps5',
                text: 'digital prescription verification prevents pharmacies from dispensing high-risk antibiotics without clinical review.',
                role: 'supporting_idea',
                noteVi: 'Giải pháp kỹ thuật giúp kiểm soát đầu ra.',
                noteEn: 'Supporting mechanism explaining digital verification.',
              },
              { id: 'ps6', text: ' ' },
              {
                id: 'ps7',
                text: 'Although patients often request quick medication for viral colds,',
                role: 'complex_clause',
                noteVi: 'Câu phức nhượng bộ phản ánh thói quen thực tế.',
                noteEn: 'Concessive clause capturing patient demand.',
              },
              { id: 'ps8', text: ' community campaigns explain why antibiotics fail against viruses. ' },
              {
                id: 'ps9',
                text: 'For example, hospital waiting-room infographics in Hanoi helped cut self-medication inquiries noticeably within six months.',
                role: 'example',
                noteVi: 'Ví dụ thực tế trong bối cảnh y tế Việt Nam.',
                noteEn: 'Contextualized healthcare example.',
              },
            ],
          }),
        ],
      },
    ],
  },
  {
    slug: 'essays-step-by-step',
    title: 'Essays Step-by-Step',
    subtitleVi: 'Quy trình 4 bước & Khung cấu trúc cho 6 dạng bài luận học thuật',
    subtitleEn: '4-step essay workflow and structural frames across 6 essay genres',
    descriptionVi:
      'Làm chủ quy trình lập dàn ý – viết mở bài – triển khai 2 thân bài – kết luận cho đầy đủ 6 dạng đề Essay phổ biến.',
    descriptionEn:
      'Master outlining, thesis crafting, dual body paragraphs, and concluding synthesis across all six standard essay types.',
    level: 'B2–C1',
    category: 'essay',
    estimatedMinutes: 40,
    isPublic: true,
    highlightsVi: [
      'Khung 6 dạng bài Essay chuẩn thi đấu',
      'Công thức Introduction & Conclusion không sáo rỗng',
      'Bài luận mẫu phân tích mệnh đề đầy đủ',
    ],
    highlightsEn: [
      'Complete 6-Essay-Type structural matrix',
      'Non-formulaic Introduction & Conclusion patterns',
      'Full annotated body-paragraph essay model',
    ],
    steps: [
      {
        id: 'essay-4-step-process',
        order: 1,
        titleVi: 'Quy trình Viết Essay 4 Bước (85 phút luyện tập)',
        titleEn: '4-Step Essay Workflow (85-Minute Practice)',
        summaryVi:
          'Tách rõ 4 chặng thời gian giúp bài luận có luận điểm nhất quán trước khi đặt bút viết câu đầu tiên.',
        summaryEn:
          'Separating planning, drafting, and revision prevents off-topic drift and strengthens thesis coherence.',
        keyPointsVi: [
          'Bước 1 (Analyze & Outline — 10′): Gạch chân từ khóa, xác định đúng 1 trong 6 dạng đề, chốt Thesis + 2 ý chính.',
          'Bước 2 (Introduction & Body 1 — 30′): Viết mở bài 2–3 câu + thân bài 1 (Topic Sentence + Explain + Example).',
          'Bước 3 (Body 2 & Conclusion — 30′): Triển khai thân bài 2 cân đối và viết kết luận tổng hợp.',
          'Bước 4 (Proofread & Upgrade — 15′): Soát lỗi S–V, mạo từ, lặp từ và nâng cấp ít nhất 2 câu thành câu phức.',
        ],
        keyPointsEn: [
          'Step 1 (Analyze & Outline — 10m): Identify the essay type and lock your thesis plus two main arguments.',
          'Step 2 (Intro & Body 1 — 30m): Draft a 2–3 sentence intro and Body 1 with explanation and example.',
          'Step 3 (Body 2 & Conclusion — 30m): Balance Body 2 and synthesize your thesis in the conclusion.',
          'Step 4 (Proofread & Upgrade — 15m): Audit agreement, articles, and elevate at least two sentences into complex structures.',
        ],
      },
      {
        id: 'six-essay-types-frame',
        order: 2,
        titleVi: 'Khung 6 Dạng Bài Essay Chuẩn (6 Essay Types)',
        titleEn: 'Structural Frames for the 6 Essay Types',
        summaryVi:
          'Nhận diện đúng câu hỏi đề bài để chọn bố cục Mở – Thân 1 – Thân 2 – Kết bài phù hợp tuyệt đối với tiêu chí Task Response.',
        summaryEn:
          'Match the exact prompt question to the right thesis and body-paragraph blueprint for maximum Task Response.',
        keyPointsVi: [
          'Không biến đề Discussion thành đề Opinion một chiều: bắt buộc bàn cả hai luồng quan điểm trước khi chốt ý cá nhân.',
        ],
        keyPointsEn: [
          'Never turn a Discussion prompt into a one-sided Opinion essay: examine both perspectives fairly.',
        ],
        frames: [
          {
            id: 'six-essay-types-grid',
            titleVi: 'Bảng cấu trúc 6 Dạng Bài Essay Học thuật',
            titleEn: '6 Academic Essay Types Blueprint',
            subtitleVi: 'Mỗi dạng gồm công thức Thesis Statement và phân bổ 2 đoạn thân bài.',
            subtitleEn: 'Thesis formula and body-paragraph allocation for each of the 6 types.',
            items: [
              {
                badge: 'Essay 1',
                label: 'Opinion (Agree / Disagree)',
                labelVi: 'Đồng ý hay Không đồng ý',
                formula: 'Intro (clear stance) -> Body 1 (Reason 1) -> Body 2 (Reason 2 / Concession) -> Conclusion',
                explanationVi: 'Giữ lập trường nhất quán từ Mở bài tới Kết bài; có thể nhượng bộ ngắn ở Body 2.',
                explanationEn: 'Maintain one consistent stance throughout; optionally address a brief counter-point in Body 2.',
                exampleEn:
                  'While AI tools accelerate initial drafting, I strongly agree that foundational writing instruction remains indispensable.',
              },
              {
                badge: 'Essay 2',
                label: 'Discussion (Discuss Both Views + Opinion)',
                labelVi: 'Thảo luận 2 quan điểm',
                formula: 'Intro (both views + stance) -> Body 1 (View A) -> Body 2 (View B + preference) -> Conclusion',
                explanationVi: 'Phân tích công bằng cả 2 luồng ý kiến ở 2 đoạn thân bài tách biệt.',
                explanationEn: 'Give balanced analysis to each viewpoint in dedicated body paragraphs.',
                exampleEn:
                  'Although tuition-free higher education widens social mobility, targeted scholarships appear more fiscally sustainable.',
              },
              {
                badge: 'Essay 3',
                label: 'Advantages & Disadvantages',
                labelVi: 'Ưu điểm & Nhược điểm',
                formula: 'Intro (balance / outweigh stance) -> Body 1 (Advantages) -> Body 2 (Disadvantages) -> Conclusion',
                explanationVi: 'Nếu đề hỏi "outweigh", phải nêu rõ bên nào nặng ký hơn ngay trong Thesis.',
                explanationEn: 'When asked whether benefits outweigh drawbacks, state the verdict explicitly in the thesis.',
                exampleEn:
                  'Despite privacy concerns, contactless digital health records offer advantages that clearly outweigh their administrative risks.',
              },
              {
                badge: 'Essay 4',
                label: 'Cause & Effect',
                labelVi: 'Nguyên nhân & Hệ quả',
                formula: 'Intro (phenomenon overview) -> Body 1 (Primary Causes) -> Body 2 (Major Effects) -> Conclusion',
                explanationVi: 'Tách bạch Nguyên nhân (Body 1) và Hệ quả (Body 2) để mạch logic không bị lẫn.',
                explanationEn: 'Separate root causes in Body 1 from downstream consequences in Body 2.',
                exampleEn:
                  'Rising urban living costs stem largely from housing shortages and in turn delay family formation.',
              },
              {
                badge: 'Essay 5',
                label: 'Problem & Solution',
                labelVi: 'Vấn đề & Giải pháp',
                formula: 'Intro (scope of issue) -> Body 1 (Key Problems) -> Body 2 (Targeted Solutions) -> Conclusion',
                explanationVi: 'Mỗi giải pháp ở Body 2 nên khớp trực tiếp với một vấn đề đã nêu ở Body 1.',
                explanationEn: 'Ensure each proposed solution in Body 2 directly remedies a problem analyzed in Body 1.',
                exampleEn:
                  'Addressing graduate skill gaps requires aligning university curricula with paid industry practicums.',
              },
              {
                badge: 'Essay 6',
                label: 'Two-Part / Direct Questions',
                labelVi: 'Đề 2 câu hỏi trực tiếp',
                formula: 'Intro (answer Q1 + Q2) -> Body 1 (Question 1) -> Body 2 (Question 2) -> Conclusion',
                explanationVi: 'Trả lời trực diện cả 2 câu hỏi ngay trong Thesis và dành 1 đoạn thân bài cho mỗi câu.',
                explanationEn: 'Preview direct answers to both questions in the thesis and dedicate one body paragraph to each.',
                exampleEn:
                  'Longer lifespans result primarily from preventive medicine and create urgent demand for community eldercare.',
              },
            ],
          },
        ],
      },
      {
        id: 'essay-annotated-model',
        order: 3,
        titleVi: 'Đoạn Thân bài Luận Mẫu & Phân tích Mệnh đề',
        titleEn: 'Annotated Essay Body Model & Clause Breakdown',
        summaryVi:
          'Quan sát cách viết một đoạn thân bài Discussion + Opinion kết hợp nhượng bộ, dẫn chứng và kết nối logic chặt chẽ.',
        summaryEn:
          'Examine how a Discussion + Opinion body paragraph weaves concession, evidence, and cohesive progression.',
        keyPointsVi: [
          'Không thêm ý mới ở câu kết bài; chỉ tổng hợp lại 2 trụ cột lập luận đã chứng minh.',
        ],
        keyPointsEn: [
          'Never introduce brand-new arguments in the conclusion; synthesize the claims already proven.',
        ],
        models: [
          defineModel({
            id: 'essay-model-discussion',
            title: 'Essay Body Model · Standardized Testing vs Continuous Assessment',
            subtitleVi: 'Đoạn thân bài mẫu cho dạng đề Discussion (Balanced View)',
            subtitleEn: 'Sample body paragraph for a Discussion essay prompt',
            promptEn:
              'Some educators prefer standardized final exams, whereas others favor continuous coursework assessment. Discuss both views and give your opinion.',
            segments: [
              {
                id: 'es1',
                text: 'Advocates of continuous assessment emphasize that ongoing projects measure authentic academic growth more reliably than a single high-stakes exam.',
                role: 'topic_sentence',
                noteVi: 'Câu chủ đề giới thiệu trọn vẹn quan điểm của nhóm ủng hộ đánh giá quá trình.',
                noteEn: 'Topic sentence framing the core argument for continuous assessment.',
              },
              { id: 'es2', text: ' ' },
              {
                id: 'es3',
                text: 'In particular,',
                role: 'linking_device',
                noteVi: 'Từ nối thu hẹp phạm vi để giải thích cụ thể.',
                noteEn: 'Focusing linker introducing concrete explanation.',
              },
              { id: 'es4', text: ' ' },
              {
                id: 'es5',
                text: 'portfolios and lab reports reward consistent effort and reduce the distorting impact of test-day anxiety.',
                role: 'supporting_idea',
                noteVi: 'Ý hỗ trợ chỉ rõ ưu điểm công bằng của đánh giá liên tục.',
                noteEn: 'Supporting idea explaining fairness and reduced anxiety.',
              },
              { id: 'es6', text: ' ' },
              {
                id: 'es7',
                text: 'Although standardized examinations offer efficient nationwide benchmarking,',
                role: 'complex_clause',
                noteVi: 'Câu phức nhượng bộ nhắc lại ưu điểm của thi chuẩn hóa để cân bằng lập luận.',
                noteEn: 'Concessive complex clause balancing the opposing view.',
              },
              { id: 'es8', text: ' they rarely capture iterative problem-solving skills. ' },
              {
                id: 'es9',
                text: 'For example, medical faculties combining clinical logbooks with written finals report stronger diagnostic readiness among graduates.',
                role: 'example',
                noteVi: 'Ví dụ ngành y chứng minh giá trị kết hợp đánh giá quá trình.',
                noteEn: 'Medical education example illustrating blended assessment.',
              },
            ],
          }),
        ],
      },
    ],
  },
  {
    slug: 'ck1-ch-exam-writing-clinic',
    title: 'CK1 / CH Class Writing Clinic & Exam Strategies',
    subtitleVi: 'Chuyên đề luyện thi sau đại học theo lớp CK1 / CH (Nội bộ lớp)',
    subtitleEn: 'Class-gated postgraduate writing clinic for CK1 / CH cohorts',
    descriptionVi:
      'Tổng hợp lỗi sai phổ biến từ các đợt chấm bài CK1–51 và CH–35, bộ mẫu câu ăn điểm VSTEP B1–B2 và chiến lược nâng cấp từ Attempt 1 lên Attempt 2.',
    descriptionEn:
      'Targeted review of recurring mistakes from CK1-51 and CH-35 cohorts, B1–B2 scoring templates, and Attempt 1 to Attempt 2 revision strategies.',
    level: 'B1–B2 · Class Only',
    category: 'vstep',
    estimatedMinutes: 25,
    isPublic: false,
    requiredCourseSlugs: ['ck1', 'ch'],
    highlightsVi: [
      'Tổng hợp Top lỗi GR, VOC, COH của lớp CK1 / CH',
      'Khung sửa bài nhanh khi nộp Revision Attempt 2+',
      'Bài mẫu hiệu chỉnh từ lỗi thực tế trong lớp',
    ],
    highlightsEn: [
      'Top recurring GR, VOC, and COH patterns in CK1 / CH cohorts',
      'Attempt 2+ revision checklist',
      'Annotated before-and-after class model response',
    ],
    steps: [
      {
        id: 'clinic-common-mistakes',
        order: 1,
        titleVi: 'Khắc phục 4 nhóm lỗi thường gặp ở lớp CK1 / CH',
        titleEn: 'Fixing the 4 Most Frequent Errors in CK1 / CH Cohorts',
        summaryVi:
          'Dữ liệu chấm bài thực tế cho thấy phần lớn điểm bị mất ở hòa hợp chủ–vị (GR), thiếu mạo từ, dùng sai giới từ và thiếu từ nối chuyển đoạn (COH).',
        summaryEn:
          'Historical cohort grading reveals most score loss stems from subject-verb agreement, missing articles, preposition slips, and abrupt transitions.',
        keyPointsVi: [
          'Lỗi GR: Luôn kiểm tra chia động từ sau danh từ tập hợp và mệnh đề quan hệ (which leads / which lead).',
          'Lỗi COH: Tránh mở đoạn thân bài bằng "Nowadays" hoặc "Beside that"; dùng "Furthermore," / "In addition,". ',
        ],
        keyPointsEn: [
          'GR errors: Verify verb agreement across relative clauses and compound subjects.',
          'COH errors: Replace informal "Beside that" with formal "Furthermore," or "In addition,". ',
        ],
        frames: [
          {
            id: 'clinic-revision-checklist',
            titleVi: 'Khung Rà soát 3 Bước trước khi Nộp Attempt 2',
            titleEn: '3-Step Revision Frame Before Submitting Attempt 2',
            subtitleVi: 'Áp dụng trực tiếp cùng nhận xét AnnotatedEssayViewer trên /my-results.',
            subtitleEn: 'Apply alongside AnnotatedEssayViewer feedback in /my-results.',
            items: [
              {
                badge: 'Fix 1',
                label: 'Repair Flagged GR & SP',
                labelVi: 'Sửa triệt để lỗi Ngữ pháp & Chính tả',
                formula: 'Check highlighted [GR] & [SP] tags -> Apply suggested correction -> Re-read full sentence',
                explanationVi: 'Mỗi lỗi được sửa sạch giúp lấy lại điểm Grammar Accuracy ngay lập tức.',
                explanationEn: 'Resolving tagged grammar and spelling spans directly recovers accuracy marks.',
                exampleEn:
                  'Corrected: "Regular exercise has many benefits for busy hospital staff."',
              },
              {
                badge: 'Fix 2',
                label: 'Upgrade COH Transitions',
                labelVi: 'Nâng cấp từ nối liên kết',
                formula: 'Replace repetitive "And / So / Beside" -> "Consequently / Moreover / Whereas"',
                explanationVi: 'Kết nối mạch giữa câu chủ đề, giải thích và ví dụ.',
                explanationEn: 'Tighten logical progression across topic, explanation, and example sentences.',
                exampleEn:
                  'Upgraded: "Consequently, short walking breaks boost afternoon concentration."',
              },
              {
                badge: 'Fix 3',
                label: 'Add Concrete Evidence',
                labelVi: 'Bổ sung ví dụ cụ thể',
                formula: 'Abstract claim -> For instance, [specific workplace/academic case]',
                explanationVi: 'Tránh viết chung chung; đưa ít nhất 1 tình huống cụ thể mỗi đoạn.',
                explanationEn: 'Anchor each body claim with at least one concrete scenario.',
                exampleEn:
                  'For instance, postgraduate residents practicing 15 minutes daily improved fluency scores within four weeks.',
              },
            ],
          },
        ],
        models: [
          defineModel({
            id: 'clinic-upgraded-model',
            title: 'Class Clinic Model · Balancing Clinical Work and Study',
            subtitleVi: 'Bản mẫu đã hiệu chỉnh theo Rubric VSTEP B1–B2 của lớp CK1/CH',
            subtitleEn: 'Calibrated model response aligned with the CK1/CH rubric',
            promptEn:
              'Discuss effective ways for postgraduate medical students to balance hospital shifts with English exam preparation.',
            segments: [
              {
                id: 'ck1',
                text: 'Postgraduate medical learners can sustain steady English progress alongside demanding hospital shifts by adopting micro-study blocks.',
                role: 'topic_sentence',
                noteVi: 'Câu chủ đề súc tích, đúng trọng tâm đối tượng học viên CK1/CH.',
                noteEn: 'Concise topic sentence tailored to postgraduate learners.',
              },
              { id: 'ck2', text: ' ' },
              {
                id: 'ck3',
                text: 'Specifically,',
                role: 'linking_device',
                noteVi: 'Từ nối dẫn vào giải pháp cụ thể.',
                noteEn: 'Transition introducing the concrete strategy.',
              },
              { id: 'ck4', text: ' ' },
              {
                id: 'ck5',
                text: 'scheduling two focused twenty-minute sessions before morning rounds prevents study fatigue.',
                role: 'supporting_idea',
                noteVi: 'Ý hỗ trợ phân tích tính khả thi của lịch học ngắn.',
                noteEn: 'Supporting idea explaining why short blocks prevent burnout.',
              },
              { id: 'ck6', text: ' ' },
              {
                id: 'ck7',
                text: 'Even when night shifts disrupt evening plans,',
                role: 'complex_clause',
                noteVi: 'Câu phức nhượng bộ xử lý tình huống trực đêm thực tế.',
                noteEn: 'Concessive clause addressing realistic shift disruptions.',
              },
              { id: 'ck8', text: ' fixed morning habits preserve weekly momentum. ' },
              {
                id: 'ck9',
                text: 'For example, CK1 trainees reviewing five academic collocations over breakfast retain vocabulary far better than cramming before exams.',
                role: 'example',
                noteVi: 'Ví dụ thực tiễn gắn với bối cảnh học viên CK1.',
                noteEn: 'Cohort-relevant example contrasting spaced review with cramming.',
              },
            ],
          }),
        ],
      },
    ],
  },
];

export function getWritingGuideBySlug(
  slug: string,
): WritingGuideDefinition | null {
  const normalized = typeof slug === 'string' ? slug.trim().toLowerCase() : '';
  if (!normalized) {
    return null;
  }
  return WRITING_GUIDES.find((guide) => guide.slug === normalized) ?? null;
}
