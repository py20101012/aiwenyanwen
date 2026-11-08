import resourceData from './resource-data.json';

/** A reading edition, not a claim that the text is a complete work or a current required lesson. */
export type LibraryText = {
  id: string;
  title: string;
  author: string;
  stage: string;
  group: string;
  kind: string;
  scope: string;
  text: string;
  /** Han characters only; punctuation and whitespace are excluded. */
  wordCount: number;
  sourceUrl: string;
  /** Separate textbook/edition reference when it differs from the original-text source. */
  scopeSourceUrl?: string;
};

export type ExamSet = {
  id: string;
  title: string;
  stage: string;
  /** Retains the source's school-year/term wording instead of guessing a calendar year. */
  year: string;
  region: string;
  questionRange: string;
  /** Numbered questions, not sub-questions or locally available exercises. */
  questionCount: number;
  skills: string;
  sourceUrl: string;
  backupUrl?: string;
  /** Located means a matching source entry was found, never an official answer certification. */
  sourceStatus: 'located' | 'pending';
  sourceNote: string;
  passages: { label: string; title: string; scope: string; text: string }[];
};

// Keep IDs tied to the original catalogue, even when the reading order changes.
// Imported editions and source statuses are checked by scripts/check-resources.cjs.
export const libraryTexts: LibraryText[] = resourceData.libraryTexts;
export const examSets: ExamSet[] = resourceData.examSets as ExamSet[];

export const resourceSummary = {
  checkedAt: '2026-11-08',
  libraryTextCount: libraryTexts.length,
  proseCount: libraryTexts.filter(text => text.kind === '文言散文').length,
  supplementCount: libraryTexts.filter(text => text.kind !== '文言散文').length,
  examSetCount: examSets.length,
  paperCount: 15,
  passageCount: examSets.reduce((sum, exam) => sum + exam.passages.length, 0),
  numberedQuestionCount: examSets.reduce((sum, exam) => sum + exam.questionCount, 0),
  locatedNumberedQuestionCount: examSets.filter(exam => exam.sourceStatus === 'located').reduce((sum, exam) => sum + exam.questionCount, 0),
  pendingNumberedQuestionCount: examSets.filter(exam => exam.sourceStatus === 'pending').reduce((sum, exam) => sum + exam.questionCount, 0),
  notice: '这是本次整理范围，不是历年全部试卷。84 篇阅读材料未收录配套原题；真题提供选文与原题、答案来源入口，不是离线完整题库。已找到来源不等于答案获命题方认证。',
} as const;
