import type { AttemptAnswer, DraftQuestion, Exam } from '../types';
import { createAttempt, saveExamWithQuestions } from './firebase';

const SAMPLE_QUESTIONS_AR: DraftQuestion[] = [
  {
    tempId: 'seed_q1',
    type: 'mcq',
    prompt: 'ما هو التعقيد الزمني لعملية البحث الثنائي (Binary Search) في مصفوفة مرتبة تحتوي على n عنصر؟',
    options: ['O(log n)', 'O(n)', 'O(n log n)', 'O(1)'],
    correctIndex: 0,
    explanation: 'في كل خطوة يتم تقسيم نطاق البحث إلى النصف، لذلك ينخفض عدد العناصر المتبقية بشكل لوغاريتمي O(log n).',
    topic: 'تحليل التعقيد الزمني',
    difficulty: 'easy',
  },
  {
    tempId: 'seed_q2',
    type: 'mcq',
    prompt: 'أي بنية بيانات تعمل وفق مبدأ الداخل أولاً يخرج أولاً (FIFO)؟',
    options: ['المكدس (Stack)', 'الطابور (Queue)', 'شجرة البحث الثنائية (BST)', 'جدول التجزئة (Hash Table)'],
    correctIndex: 1,
    explanation: 'الطابور (Queue) يُضيف العناصر في النهاية ويحذفها من البداية وفق مبدأ First In, First Out.',
    topic: 'المكدس والطابور',
    difficulty: 'easy',
  },
  {
    tempId: 'seed_q3',
    type: 'mcq',
    prompt: 'ما أسوأ تعقيد زمني للبحث داخل شجرة بحث ثنائية غير متوازنة (Unbalanced BST)؟',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
    correctIndex: 2,
    explanation: 'عند إدخال العناصر بترتيب تصاعدي أو تنازلي تتحول الشجرة إلى قائمة متصلة بطول n فيصبح البحث O(n).',
    topic: 'الأشجار المتوازنة',
    difficulty: 'medium',
  },
  {
    tempId: 'seed_q4',
    type: 'mcq',
    prompt: 'عند حدوث تصادم في جدول تجزئة (Hash Collision)، أي تقنية تستخدم قائمة متصلة داخل كل خانة لتخزين القيم المتصادمة؟',
    options: ['العنونة المفتوحة (Open Addressing)', 'التسلسل المنفصل (Separate Chaining)', 'الاستقصاء الخطي (Linear Probing)', 'الفرز السريع (Quick Sort)'],
    correctIndex: 1,
    explanation: 'التسلسل المنفصل (Separate Chaining) يربط العناصر التي لها نفس قيمة التجزئة ضمن قائمة متصلة في نفس الفهرس.',
    topic: 'جداول التجزئة',
    difficulty: 'medium',
  },
  {
    tempId: 'seed_q5',
    type: 'mcq',
    prompt: 'أي ترتيب اجتياز (Traversal) لشجرة البحث الثنائية يطبع القيم بترتيب تصاعدي؟',
    options: ['الاجتياز القبلي (Pre-order)', 'الاجتياز البيني (In-order)', 'الاجتياز البعدي (Post-order)', 'الاجتياز بالمستويات (Level-order)'],
    correctIndex: 1,
    explanation: 'الاجتياز البيني يزور الفرع الأيسر ثم الجذر ثم الفرع الأيمن، وهو ما يُرتب مفاتيح BST تصاعدياً.',
    topic: 'الأشجار المتوازنة',
    difficulty: 'medium',
  },
  {
    tempId: 'seed_q6',
    type: 'mcq',
    prompt: 'ما التعقيد الزمني لأسوأ حالة في خوارزمية الدمج (Merge Sort)؟',
    options: ['O(n²)', 'O(n log n)', 'O(n)', 'O(log n)'],
    correctIndex: 1,
    explanation: 'تقسم Merge Sort المصفوفة دائماً إلى نصفين متساويين وتدمجهما في زمن خطي، فتحافظ على O(n log n) في جميع الحالات.',
    topic: 'خوارزميات الفرز',
    difficulty: 'hard',
  },
  {
    tempId: 'seed_q7',
    type: 'mcq',
    prompt: 'ما هو شرط التوازن الأساسي في شجرة AVL عند كل عقدة؟',
    options: [
      'الفرق المطلق بين ارتفاع الفرع الأيمن والأيسر لا يتجاوز 1',
      'عدد العقد في الفرع الأيسر يساوي ضعف الفرع الأيمن',
      'كل ورقة يجب أن تحتوي على مؤشر للأعلى',
      'ارتفاع الشجرة يجب أن يكون عدداً زوجياً دائماً',
    ],
    correctIndex: 0,
    explanation: 'تُعرّف شجرة AVL بأن معامل التوازن لكل عقدة يقع ضمن {-1, 0, +1}.',
    topic: 'الأشجار المتوازنة',
    difficulty: 'hard',
  },
  {
    tempId: 'seed_q8',
    type: 'true_false',
    prompt: 'يمكن تطبيق خوارزمية البحث الثنائي بنجاح على مصفوفة غير مرتبة دون أي معالجة مسبقة.',
    options: ['صحيح', 'خطأ'],
    correctIndex: 1,
    explanation: 'يشترط البحث الثنائي أن تكون البيانات مرتبة مسبقاً ليتمكن من استبعاد نصف مجال البحث في كل خطوة.',
    topic: 'تحليل التعقيد الزمني',
    difficulty: 'easy',
  },
  {
    tempId: 'seed_q9',
    type: 'true_false',
    prompt: 'الوصول إلى عنصر عشوائي عبر الفهرس (Index) في المصفوفة الثابتة يتم بزمن ثابت O(1).',
    options: ['صحيح', 'خطأ'],
    correctIndex: 0,
    explanation: 'لأن عناصر المصفوفة مخزنة بشكل متجاور في الذاكرة، يُحسب عنوان أي عنصر بعملية حسابية واحدة بزمن O(1).',
    topic: 'تحليل التعقيد الزمني',
    difficulty: 'easy',
  },
  {
    tempId: 'seed_q10',
    type: 'true_false',
    prompt: 'تضمن تقنية الاستقصاء الخطي (Linear Probing) عدم حدوث التكتل الأولي (Primary Clustering) أبداً.',
    options: ['صحيح', 'خطأ'],
    correctIndex: 1,
    explanation: 'بالعكس، يُعد التكتل الأولي (Primary Clustering) العيب الأشهر في الاستقصاء الخطي نتيجة فحص الخانات المتجاورة بالتسلسل.',
    topic: 'جداول التجزئة',
    difficulty: 'hard',
  },
];

const SAMPLE_STUDENTS = [
  { name: 'أحمد محمود حسن', id: '20261004', group: 'الفرقة الثالثة - سكشن أ', time: 620, missed: [] },
  { name: 'سارة علي إبراهيم', id: '20261011', group: 'الفرقة الثالثة - سكشن أ', time: 710, missed: [6] },
  { name: 'عمر خالد الشريف', id: '20261019', group: 'الفرقة الثالثة - سكشن أ', time: 805, missed: [2, 6, 9] },
  { name: 'مريم يوسف عبدالرحمن', id: '20261025', group: 'الفرقة الثالثة - سكشن أ', time: 590, missed: [9] },
  { name: 'زياد طارق المنصور', id: '20261032', group: 'الفرقة الثالثة - سكشن ب', time: 870, missed: [2, 3, 5, 6, 9] },
  { name: 'نور الهدى محمد', id: '20261040', group: 'الفرقة الثالثة - سكشن ب', time: 650, missed: [6, 9] },
  { name: 'كريم أشرف الدسوقي', id: '20261048', group: 'الفرقة الثالثة - سكشن ب', time: 920, missed: [0, 2, 3, 4, 6, 9] },
  { name: 'ليلى حسن النجار', id: '20261053', group: 'الفرقة الثالثة - سكشن أ', time: 605, missed: [3, 6] },
  { name: 'يوسف عماد فتحي', id: '20261061', group: 'الفرقة الثالثة - سكشن ب', time: 745, missed: [2, 6, 9] },
  { name: 'هبة الله سامي', id: '20261067', group: 'الفرقة الثالثة - سكشن أ', time: 680, missed: [6, 9] },
  { name: 'مصطفى وليد عيسى', id: '20261074', group: 'الفرقة الثالثة - سكشن ب', time: 830, missed: [2, 3, 6, 7, 9] },
  { name: 'رنا أيمن فؤاد', id: '20261082', group: 'الفرقة الثالثة - سكشن أ', time: 615, missed: [5] },
  { name: 'محمود سعيد بدر', id: '20261089', group: 'الفرقة الثالثة - سكشن ب', time: 895, missed: [1, 2, 3, 6, 8, 9] },
  { name: 'آية ناصر العتيبي', id: '20261095', group: 'الفرقة الثالثة - سكشن أ', time: 640, missed: [6] },
];

export async function seedSampleCourseData(adminUid: string): Promise<string> {
  const examDraft: Omit<Exam, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'> = {
    title: 'هياكل البيانات والخوارزميات — اختبار السكشن الرابع',
    courseName: 'هياكل البيانات (CS204)',
    sectionTitle: 'السكشن ٤: الأشجار المتوازنة وجداول التجزئة',
    language: 'ar',
    difficulty: 'medium',
    durationMinutes: 20,
    status: 'published',
    questionCount: SAMPLE_QUESTIONS_AR.length,
    mcqRatio: 70,
    topics: ['تحليل التعقيد الزمني', 'المكدس والطابور', 'الأشجار المتوازنة', 'جداول التجزئة', 'خوارزميات الفرز'],
    sourceFileName: 'CS204_Section04_Trees_Hashing.pdf',
    sourceSummary:
      'يتناول السكشن الرابع مقارنة التعقيد الزمني بين البحث الثنائي وهياكل البيانات الخطية، وشروط التوازن في أشجار AVL، وآليات معالجة التصادم في جداول التجزئة (Separate Chaining و Linear Probing) وتأثير التكتل الأولي.',
    isDemo: true,
  };

  const examId = await saveExamWithQuestions(examDraft, SAMPLE_QUESTIONS_AR, adminUid);

  // Save sample cohort attempts tied to admin UID with isDemo=true (strictly obeys security rules)
  for (const stu of SAMPLE_STUDENTS) {
    const missedSet = new Set(stu.missed);
    const answers: AttemptAnswer[] = SAMPLE_QUESTIONS_AR.map((q, idx) => {
      const isCorrect = !missedSet.has(idx);
      const wrongIdx = q.type === 'true_false' ? (q.correctIndex === 0 ? 1 : 0) : (q.correctIndex + 1) % 4;
      return {
        questionId: `q_${String(idx + 1).padStart(2, '0')}`,
        prompt: q.prompt,
        topic: q.topic,
        type: q.type,
        selectedIndex: isCorrect ? q.correctIndex : wrongIdx,
        correctIndex: q.correctIndex,
        isCorrect,
      };
    });

    const correctCount = answers.filter((a) => a.isCorrect).length;
    const score = Math.round((correctCount / answers.length) * 100);
    const topicTotals = new Map<string, { ok: number; total: number }>();
    answers.forEach((a) => {
      const cur = topicTotals.get(a.topic) || { ok: 0, total: 0 };
      cur.total += 1;
      if (a.isCorrect) cur.ok += 1;
      topicTotals.set(a.topic, cur);
    });

    const masteredTopics: string[] = [];
    const reviewTopics: string[] = [];
    topicTotals.forEach((val, topic) => {
      if (val.ok / val.total >= 0.7) masteredTopics.push(topic);
      else reviewTopics.push(topic);
    });

    await createAttempt({
      examId,
      examTitle: examDraft.title,
      courseName: examDraft.courseName,
      sectionTitle: examDraft.sectionTitle,
      userId: adminUid,
      studentName: stu.name,
      universityId: stu.id,
      academicGroup: stu.group,
      answers,
      score,
      correctCount,
      totalQuestions: answers.length,
      passed: score >= 60,
      timeSpentSeconds: stu.time,
      masteredTopics,
      reviewTopics,
      aiFeedback:
        reviewTopics.length > 0
          ? `أداء جيد في ${masteredTopics.join('، ') || 'الأساسيات'}. يُنصح بمراجعة ${reviewTopics.join('، ')} من ملف السكشن الرابع قبل الاختبار النصفي.`
          : 'أداء متميز وإتقان كامل لجميع مفاهيم السكشن الرابع.',
      isDemo: true,
    });
  }

  return examId;
}
