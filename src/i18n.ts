import type { Difficulty, Language, QuestionType } from './types';

export interface Translations {
  brand: string;
  navExams: string;
  navAttempts: string;
  navStudio: string;
  navAnalytics: string;
  navProfile: string;
  signInGoogle: string;
  signOut: string;
  switchLang: string;
  roleProfessor: string;
  roleStudent: string;
  previewStudent: string;
  exitPreview: string;
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  heroFeature1Title: string;
  heroFeature1Body: string;
  heroFeature2Title: string;
  heroFeature2Body: string;
  heroFeature3Title: string;
  heroFeature3Body: string;
  samplePreviewHeading: string;
  samplePreviewSub: string;
  onboardingTitle: string;
  onboardingSub: string;
  fullName: string;
  universityId: string;
  academicGroup: string;
  email: string;
  saveProfile: string;
  saving: string;
  profileSaved: string;
  examsHeading: string;
  examsSub: string;
  filterAllCourses: string;
  filterAllSections: string;
  searchPlaceholder: string;
  questionsLabel: string;
  minutesLabel: string;
  startExam: string;
  noExamsTitle: string;
  noExamsStudentSub: string;
  noExamsAdminSub: string;
  loadSampleData: string;
  seedingData: string;
  sampleLoaded: string;
  statusPublished: string;
  statusDraft: string;
  publishExam: string;
  unpublishExam: string;
  deleteExam: string;
  confirmDeleteExam: string;
  difficultyLabels: Record<Difficulty, string>;
  typeLabels: Record<QuestionType, string>;
  examExit: string;
  questionOf: string;
  remainingTime: string;
  submitExam: string;
  confirmSubmitTitle: string;
  confirmSubmitBody: string;
  answeredCount: string;
  unansweredWarning: string;
  cancel: string;
  confirmSubmitAction: string;
  previous: string;
  next: string;
  questionNavigator: string;
  flagQuestion: string;
  flagged: string;
  resultHeading: string;
  passedLabel: string;
  needsReviewLabel: string;
  yourScore: string;
  correctAnswers: string;
  timeSpent: string;
  aiBreakdownTitle: string;
  generatingAiFeedback: string;
  regenerateFeedback: string;
  masteredTopics: string;
  reviewTopics: string;
  noneYet: string;
  answerReviewTitle: string;
  yourAnswer: string;
  correctAnswerLabel: string;
  notAnswered: string;
  explanationLabel: string;
  backToExams: string;
  viewMyAttempts: string;
  attemptsHeading: string;
  attemptsSub: string;
  progressionChartTitle: string;
  noAttemptsTitle: string;
  noAttemptsSub: string;
  tableExam: string;
  tableCourse: string;
  tableScore: string;
  tableStatus: string;
  tableDate: string;
  tableTime: string;
  tableAction: string;
  viewReport: string;
  studioHeading: string;
  studioSub: string;
  uploadPdfLabel: string;
  uploadPdfHint: string;
  orPasteText: string;
  pasteTextPlaceholder: string;
  courseNameLabel: string;
  sectionTitleLabel: string;
  examTitleLabel: string;
  questionCountLabel: string;
  mcqRatioLabel: string;
  tfRatioLabel: string;
  difficultyLabel: string;
  examLangLabel: string;
  durationLabel: string;
  generateQuestions: string;
  generating: string;
  reviewDraftHeading: string;
  reviewDraftSub: string;
  addQuestion: string;
  regenerateBtn: string;
  regenerating: string;
  deleteBtn: string;
  saveDraft: string;
  publishNow: string;
  promptLabel: string;
  optionsLabel: string;
  topicLabel: string;
  analyticsHeading: string;
  analyticsSub: string;
  filterExamAll: string;
  kpiAttempts: string;
  kpiAverage: string;
  kpiPassRate: string;
  kpiWeakestTopic: string;
  scoreDistributionTitle: string;
  topMissedTitle: string;
  topMissedEmpty: string;
  missedByPct: string;
  weakTopicsTitle: string;
  aiCohortBriefTitle: string;
  generateCohortBrief: string;
  studentResultsTitle: string;
  exportCsv: string;
  sortById: string;
  sortByScore: string;
  sortByDate: string;
  studentNameCol: string;
  universityIdCol: string;
  groupCol: string;
  correctCol: string;
  demoBadge: string;
  emptyAnalyticsTitle: string;
  emptyAnalyticsSub: string;
  trueOption: string;
  falseOption: string;
  clearDemoData: string;
}

const AR: Translations = {
  brand: 'مِقياس',
  navExams: 'الاختبارات',
  navAttempts: 'محاولاتي',
  navStudio: 'إنشاء اختبار',
  navAnalytics: 'التحليلات',
  navProfile: 'الملف الأكاديمي',
  signInGoogle: 'تسجيل الدخول بـ Google',
  signOut: 'تسجيل الخروج',
  switchLang: 'English',
  roleProfessor: 'أستاذ / مشرف',
  roleStudent: 'طالب',
  previewStudent: 'معاينة كطالب',
  exitPreview: 'العودة للوحة الأستاذ',
  heroEyebrow: 'منصة جامعية ذكية للتقييم الأكاديمي',
  heroTitle: 'حوّل ملفات المحاضرات إلى اختبارات تفاعلية مع تحليلات دقيقة للأداء',
  heroSubtitle: 'ارفع ملف الـ PDF الخاص بالسكشن أو المحاضرة ليقوم النظام بتوليد أسئلة اختيار من متعدد وصح/خطأ تلقائياً، مع تصحيح فوري وتحديد نقاط القوة والضعف لكل طالب والدفعة بالكامل.',
  heroFeature1Title: 'توليد ذكي من ملفات PDF',
  heroFeature1Body: 'استخراج المحتوى العربي والإنجليزي وصياغة أسئلة MCQ من 4 خيارات وصح/خطأ قابلة للتعديل قبل النشر.',
  heroFeature2Title: 'محاكي اختبار خالٍ من التشتيت',
  heroFeature2Body: 'مؤقت تنازلي، شريط تقدم، لوحة تنقل بين الأسئلة، وتأكيد قبل التسليم مع تصحيح فوري.',
  heroFeature3Title: 'تشخيص فجوات الدفعة',
  heroFeature3Body: 'لوحة تحليلات تكشف أكثر الأسئلة والمواضيع إخفاقاً قبل امتحانات منتصف ونهاية الفصل الدراسي.',
  samplePreviewHeading: 'نظرة سريعة على قدرات المنصة',
  samplePreviewSub: 'سجّل الدخول بحسابك الجامعي لبدء محاكاة الاختبارات أو إدارة اختبارات مقرراتك الدراسية.',
  onboardingTitle: 'استكمال البيانات الأكاديمية',
  onboardingSub: 'تُستخدم هذه البيانات لتوثيق محاولاتك داخل تقارير المقرر الدراسي.',
  fullName: 'الاسم الكامل',
  universityId: 'الرقم الجامعي / الكود',
  academicGroup: 'الفرقة / الشعبة / السكشن',
  email: 'البريد الإلكتروني',
  saveProfile: 'حفظ البيانات والمتابعة',
  saving: 'جارٍ الحفظ...',
  profileSaved: 'تم حفظ البيانات الأكاديمية بنجاح.',
  examsHeading: 'الاختبارات المتاحة',
  examsSub: 'تصفّح اختبارات السكاشن والمحاضرات حسب المقرر وابدأ المحاكاة الفورية.',
  filterAllCourses: 'كل المقررات',
  filterAllSections: 'كل السكاشن',
  searchPlaceholder: 'ابحث باسم الاختبار أو المقرر...',
  questionsLabel: 'سؤال',
  minutesLabel: 'دقيقة',
  startExam: 'بدء الاختبار',
  noExamsTitle: 'لا توجد اختبارات منشورة حالياً',
  noExamsStudentSub: 'ستظهر هنا الاختبارات فور نشرها من قِبل أستاذ المقرر.',
  noExamsAdminSub: 'يمكنك رفع ملف PDF لتوليد اختبار جديد أو تحميل البيانات التجريبية لتجربة المحاكي والتحليلات فوراً.',
  loadSampleData: 'تحميل بيانات تجريبية',
  seedingData: 'جارٍ تحميل البيانات...',
  sampleLoaded: 'تم إضافة اختبار هياكل البيانات و 14 محاولة طلابية بنجاح.',
  statusPublished: 'منشور',
  statusDraft: 'مسودة',
  publishExam: 'نشر للطلاب',
  unpublishExam: 'إلغاء النشر',
  deleteExam: 'حذف',
  confirmDeleteExam: 'هل تريد حذف هذا الاختبار وجميع أسئلته نهائياً؟',
  difficultyLabels: {
    easy: 'سهل',
    medium: 'متوسط',
    hard: 'صعب',
  },
  typeLabels: {
    mcq: 'اختيار من متعدد',
    true_false: 'صح / خطأ',
  },
  examExit: 'الخروج من الاختبار',
  questionOf: 'السؤال',
  remainingTime: 'الوقت المتبقي',
  submitExam: 'تسليم الاختبار',
  confirmSubmitTitle: 'تأكيد تسليم الاختبار',
  confirmSubmitBody: 'بعد التسليم سيتم احتساب الدرجة فوراً وعرض الإجابات الصحيحة والتفسير العلمي.',
  answeredCount: 'تمت الإجابة على',
  unansweredWarning: 'توجد أسئلة لم تتم الإجابة عليها وسيتم احتسابها كإجابات خاطئة.',
  cancel: 'إلغاء',
  confirmSubmitAction: 'تأكيد التسليم',
  previous: 'السابق',
  next: 'التالي',
  questionNavigator: 'خريطة الأسئلة',
  flagQuestion: 'تحديد للمراجعة',
  flagged: 'محدد للمراجعة',
  resultHeading: 'نتيجة المحاولة والتقرير التشخيصي',
  passedLabel: 'ناجح',
  needsReviewLabel: 'يحتاج مراجعة',
  yourScore: 'الدرجة النهائية',
  correctAnswers: 'الإجابات الصحيحة',
  timeSpent: 'الزمن المستغرق',
  aiBreakdownTitle: 'التحليل الذكي للأداء',
  generatingAiFeedback: 'جارٍ إعداد التوصية الأكاديمية...',
  regenerateFeedback: 'تحديث التحليل',
  masteredTopics: 'مواضيع متقنة',
  reviewTopics: 'مواضيع تحتاج مراجعة من الـ PDF',
  noneYet: 'لا يوجد',
  answerReviewTitle: 'مراجعة الإجابات والتفسير',
  yourAnswer: 'إجابتك',
  correctAnswerLabel: 'الإجابة الصحيحة',
  notAnswered: 'لم تُجب',
  explanationLabel: 'التفسير العلمي',
  backToExams: 'العودة للاختبارات',
  viewMyAttempts: 'عرض سجل محاولاتي',
  attemptsHeading: 'محاولاتي السابقة',
  attemptsSub: 'تابع تطور درجاتك عبر الوقت وراجع تقارير الأسئلة السابقة.',
  progressionChartTitle: 'تطور الدرجات عبر المحاولات',
  noAttemptsTitle: 'لم تسجّل أي محاولة بعد',
  noAttemptsSub: 'ابدأ أول اختبار لك من صفحة الاختبارات ليظهر تقريرك وتطور درجاتك هنا.',
  tableExam: 'الاختبار',
  tableCourse: 'المقرر',
  tableScore: 'الدرجة',
  tableStatus: 'الحالة',
  tableDate: 'التاريخ',
  tableTime: 'المدة',
  tableAction: 'التقرير',
  viewReport: 'عرض التقرير',
  studioHeading: 'استوديو توليد الاختبارات من PDF',
  studioSub: 'ارفع ملف المحاضرة أو السكشن واضبط إعدادات التوليد، ثم راجع كل سؤال وعدّله قبل النشر للطلاب.',
  uploadPdfLabel: 'رفع ملف PDF للمحاضرة أو السكشن',
  uploadPdfHint: 'الحد الأقصى 15 ميجابايت · يدعم العربية والإنجليزية',
  orPasteText: 'أو الصق نص المحاضرة مباشرة (اختياري أو بديل عن الملف)',
  pasteTextPlaceholder: 'الصق مقتطفات المحاضرة أو ملخص السكشن هنا...',
  courseNameLabel: 'اسم المقرر',
  sectionTitleLabel: 'عنوان السكشن / المحاضرة',
  examTitleLabel: 'عنوان الاختبار (اختياري)',
  questionCountLabel: 'عدد الأسئلة',
  mcqRatioLabel: 'نسبة أسئلة الاختيار من متعدد',
  tfRatioLabel: 'نسبة أسئلة صح / خطأ',
  difficultyLabel: 'مستوى الصعوبة',
  examLangLabel: 'لغة الأسئلة',
  durationLabel: 'مدة الاختبار (دقائق)',
  generateQuestions: 'توليد الأسئلة بالذكاء الاصطناعي',
  generating: 'جارٍ تحليل الملف وتوليد الأسئلة...',
  reviewDraftHeading: 'مراجعة وتحرير الأسئلة قبل النشر',
  reviewDraftSub: 'يمكنك تعديل نص أي سؤال أو خياراته أو إعادة توليده أو حذفه قبل حفظه أو نشره.',
  addQuestion: 'إضافة سؤال يدوي',
  regenerateBtn: 'إعادة توليد',
  regenerating: 'جارٍ التوليد...',
  deleteBtn: 'حذف',
  saveDraft: 'حفظ كمسودة',
  publishNow: 'اعتماد ونشر الاختبار',
  promptLabel: 'نص السؤال',
  optionsLabel: 'الخيارات (حدد الإجابة الصحيحة)',
  topicLabel: 'الموضوع / الوسم',
  analyticsHeading: 'لوحة تحليلات الدفعة ونتائج الطلاب',
  analyticsSub: 'راقب متوسط الدرجات ونسبة النجاح واكتشف أكثر الأسئلة إخفاقاً قبل الامتحانات الرسمية.',
  filterExamAll: 'جميع الاختبارات',
  kpiAttempts: 'إجمالي المحاولات',
  kpiAverage: 'متوسط الدفعة',
  kpiPassRate: 'نسبة النجاح',
  kpiWeakestTopic: 'أضعف موضوع',
  scoreDistributionTitle: 'توزيع درجات الطلاب',
  topMissedTitle: 'أكثر الأسئلة إخفاقاً والمواضيع الحرجة',
  topMissedEmpty: 'لا توجد أخطاء مسجلة بعد في هذا النطاق.',
  missedByPct: 'نسبة الخطأ',
  weakTopicsTitle: 'نسبة الإتقان حسب الموضوع',
  aiCohortBriefTitle: 'الملخص التنفيذي للدفعة',
  generateCohortBrief: 'إنشاء تحليل للدفعة',
  studentResultsTitle: 'سجل نتائج الطلاب',
  exportCsv: 'تصدير CSV / Excel',
  sortById: 'الرقم الجامعي',
  sortByScore: 'الدرجة',
  sortByDate: 'التاريخ',
  studentNameCol: 'اسم الطالب',
  universityIdCol: 'الرقم الجامعي',
  groupCol: 'الشعبة',
  correctCol: 'الصحيحة',
  demoBadge: 'تجريبي',
  emptyAnalyticsTitle: 'لا توجد محاولات طلابية لتحليلها بعد',
  emptyAnalyticsSub: 'حمّل البيانات التجريبية لمعاينة الرسوم البيانية وتقرير الأسئلة الأكثر إخفاقاً، أو انتظر تسليم الطلاب لاختباراتهم.',
  trueOption: 'صحيح',
  falseOption: 'خطأ',
  clearDemoData: 'حذف البيانات التجريبية',
};

const EN: Translations = {
  brand: 'Miqyas',
  navExams: 'Exams',
  navAttempts: 'My Attempts',
  navStudio: 'Create Exam',
  navAnalytics: 'Analytics',
  navProfile: 'Profile',
  signInGoogle: 'Sign in with Google',
  signOut: 'Sign Out',
  switchLang: 'العربية',
  roleProfessor: 'Professor / Admin',
  roleStudent: 'Student',
  previewStudent: 'Preview Student View',
  exitPreview: 'Return to Professor View',
  heroEyebrow: 'University Assessment & Diagnostics Platform',
  heroTitle: 'Turn lecture PDFs into interactive exams with instant gap analytics',
  heroSubtitle: 'Upload a section or lecture PDF to generate structured 4-option MCQ and True/False exams. Grade attempts immediately and uncover strengths and weak topics for every student and the whole cohort.',
  heroFeature1Title: 'AI PDF-to-Exam Generation',
  heroFeature1Body: 'Extracts Arabic and English lecture material into editable MCQ and True/False items ready for review before publishing.',
  heroFeature2Title: 'Distraction-Free Simulator',
  heroFeature2Body: 'Countdown timer, progress tracking, question navigator, flag-for-review, and instant grading confirmation.',
  heroFeature3Title: 'Cohort Gap Detection',
  heroFeature3Body: 'Highlights top missed questions and weak topics so professors can target revision before midterms and finals.',
  samplePreviewHeading: 'Built for modern university coursework',
  samplePreviewSub: 'Sign in with your university Google account to take published exams or manage your course assessments.',
  onboardingTitle: 'Complete Your Academic Profile',
  onboardingSub: 'These details identify your submissions in course analytics and exportable grade reports.',
  fullName: 'Full Name',
  universityId: 'University ID / Code',
  academicGroup: 'Year / Section / Group',
  email: 'Email',
  saveProfile: 'Save Profile & Continue',
  saving: 'Saving...',
  profileSaved: 'Academic profile saved.',
  examsHeading: 'Available Exams',
  examsSub: 'Browse section and lecture assessments by course and start a timed simulation.',
  filterAllCourses: 'All Courses',
  filterAllSections: 'All Sections',
  searchPlaceholder: 'Search exams or courses...',
  questionsLabel: 'questions',
  minutesLabel: 'min',
  startExam: 'Start Exam',
  noExamsTitle: 'No published exams yet',
  noExamsStudentSub: 'Exams will appear here as soon as your professor publishes them.',
  noExamsAdminSub: 'Upload a PDF to create an exam, or load sample seed data to test the simulator and analytics immediately.',
  loadSampleData: 'Load Sample Data',
  seedingData: 'Loading sample data...',
  sampleLoaded: 'Added sample Data Structures exam and 14 student attempts.',
  statusPublished: 'Published',
  statusDraft: 'Draft',
  publishExam: 'Publish',
  unpublishExam: 'Unpublish',
  deleteExam: 'Delete',
  confirmDeleteExam: 'Delete this exam and all of its questions permanently?',
  difficultyLabels: {
    easy: 'Easy',
    medium: 'Medium',
    hard: 'Hard',
  },
  typeLabels: {
    mcq: 'MCQ',
    true_false: 'True / False',
  },
  examExit: 'Exit Exam',
  questionOf: 'Question',
  remainingTime: 'Time Remaining',
  submitExam: 'Submit Exam',
  confirmSubmitTitle: 'Confirm Exam Submission',
  confirmSubmitBody: 'Submitting will grade your answers immediately and show explanations for each question.',
  answeredCount: 'Answered',
  unansweredWarning: 'Some questions remain unanswered and will be marked incorrect.',
  cancel: 'Cancel',
  confirmSubmitAction: 'Submit Now',
  previous: 'Previous',
  next: 'Next',
  questionNavigator: 'Question Navigator',
  flagQuestion: 'Flag for review',
  flagged: 'Flagged',
  resultHeading: 'Attempt Score & Diagnostic Report',
  passedLabel: 'Passed',
  needsReviewLabel: 'Needs Review',
  yourScore: 'Final Score',
  correctAnswers: 'Correct Answers',
  timeSpent: 'Time Spent',
  aiBreakdownTitle: 'AI Study Breakdown',
  generatingAiFeedback: 'Preparing personalized study guidance...',
  regenerateFeedback: 'Refresh Analysis',
  masteredTopics: 'Mastered Topics',
  reviewTopics: 'Topics to Review in PDF',
  noneYet: 'None',
  answerReviewTitle: 'Answer Review & Explanations',
  yourAnswer: 'Your Answer',
  correctAnswerLabel: 'Correct Answer',
  notAnswered: 'Unanswered',
  explanationLabel: 'Explanation',
  backToExams: 'Back to Exams',
  viewMyAttempts: 'View My Attempts',
  attemptsHeading: 'My Attempts',
  attemptsSub: 'Track your score progression over time and revisit past diagnostic reports.',
  progressionChartTitle: 'Score Progression Over Time',
  noAttemptsTitle: 'No attempts recorded yet',
  noAttemptsSub: 'Complete your first exam simulation to see your history and score trend here.',
  tableExam: 'Exam',
  tableCourse: 'Course',
  tableScore: 'Score',
  tableStatus: 'Status',
  tableDate: 'Date',
  tableTime: 'Duration',
  tableAction: 'Report',
  viewReport: 'View Report',
  studioHeading: 'PDF-to-Exam Generation Studio',
  studioSub: 'Upload a lecture or section PDF, configure the question mix, and edit or regenerate items before publishing.',
  uploadPdfLabel: 'Upload Lecture / Section PDF',
  uploadPdfHint: 'Max 15 MB · Supports Arabic and English PDFs',
  orPasteText: 'Or paste lecture notes directly (optional fallback)',
  pasteTextPlaceholder: 'Paste lecture excerpts or section notes here...',
  courseNameLabel: 'Course Name',
  sectionTitleLabel: 'Section / Lecture Title',
  examTitleLabel: 'Exam Title (Optional)',
  questionCountLabel: 'Question Count',
  mcqRatioLabel: 'MCQ Share',
  tfRatioLabel: 'True/False Share',
  difficultyLabel: 'Difficulty',
  examLangLabel: 'Question Language',
  durationLabel: 'Duration (minutes)',
  generateQuestions: 'Generate Questions with AI',
  generating: 'Analyzing PDF and generating questions...',
  reviewDraftHeading: 'Review & Edit Generated Questions',
  reviewDraftSub: 'Edit wording, options, explanations, regenerate individual items, or remove any question before publishing.',
  addQuestion: 'Add Question',
  regenerateBtn: 'Regenerate',
  regenerating: 'Regenerating...',
  deleteBtn: 'Delete',
  saveDraft: 'Save Draft',
  publishNow: 'Publish Exam',
  promptLabel: 'Question Prompt',
  optionsLabel: 'Options (select correct answer)',
  topicLabel: 'Topic Tag',
  analyticsHeading: 'Cohort Analytics & Student Results',
  analyticsSub: 'Track class average, pass rate, and top missed questions to close knowledge gaps before midterms.',
  filterExamAll: 'All Exams',
  kpiAttempts: 'Total Attempts',
  kpiAverage: 'Class Average',
  kpiPassRate: 'Pass Rate',
  kpiWeakestTopic: 'Weakest Topic',
  scoreDistributionTitle: 'Score Distribution',
  topMissedTitle: 'Top Missed Questions & Weak Topics',
  topMissedEmpty: 'No missed questions recorded in this scope yet.',
  missedByPct: 'Missed Rate',
  weakTopicsTitle: 'Accuracy by Topic',
  aiCohortBriefTitle: 'Executive Cohort Brief',
  generateCohortBrief: 'Generate Cohort Brief',
  studentResultsTitle: 'Student Results Table',
  exportCsv: 'Export CSV / Excel',
  sortById: 'University ID',
  sortByScore: 'Score',
  sortByDate: 'Date',
  studentNameCol: 'Student Name',
  universityIdCol: 'University ID',
  groupCol: 'Group',
  correctCol: 'Correct',
  demoBadge: 'Sample',
  emptyAnalyticsTitle: 'No student submissions to analyze yet',
  emptyAnalyticsSub: 'Load sample data to inspect the distribution charts and missed-question diagnostics, or wait for students to submit exams.',
  trueOption: 'True',
  falseOption: 'False',
  clearDemoData: 'Clear Sample Data',
};

export function getTranslations(lang: Language): Translations {
  return lang === 'ar' ? AR : EN;
}
