import type { Article } from './content';
import type { Progress } from './progress';
import { examPractice } from './exam-practice';
import { orderOptions } from './option-order';
import { examSets, libraryTexts } from './resources';

export type TermActivity = {
  days: string[];
  completedCourses: string[];
  courseAnswers: string[];
  accumulationWords: string[];
  inferenceWords: string[];
  readResources: string[];
  examAnswers: string[];
  courseOutcomes?: Record<string, boolean>;
  examOutcomes?: Record<string, boolean>;
  courseMistakes?: Record<string, number>;
  examMistakes?: Record<string, number>;
};
export type TermHistory = Record<string, TermActivity>;
const activityFields = ['completedCourses', 'courseAnswers', 'accumulationWords', 'inferenceWords', 'readResources', 'examAnswers'] as const;
const resourceIds = new Set([...libraryTexts, ...examSets].map(item => item.id));
type Marking = { options: string[]; correctIndex: number };
const examKeys = new Set(Object.entries(examPractice).flatMap(([id, questions]) =>
  questions.map(question => `${id}:${question.id}`)));

const emptyActivity = (): TermActivity => ({
  days: [], completedCourses: [], courseAnswers: [], accumulationWords: [],
  inferenceWords: [], readResources: [], examAnswers: [],
});

/** Modern Chinese school terms use UTC+8 regardless of the device time zone. */
export function chinaDate(date: Date): string {
  if (!Number.isFinite(date.getTime())) return '';
  return new Date(date.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function termKeyForDay(day: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return '';
  const parsed = new Date(day + 'T00:00:00Z');
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== day) return '';
  const month = parsed.getUTCMonth() + 1;
  const startYear = parsed.getUTCFullYear() - (month === 1 ? 1 : 0);
  if (startYear < 2000 || startYear > 2099) return '';
  return `${startYear}-${month >= 2 && month <= 8 ? 'spring' : 'autumn'}`;
}

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

function isWrongOption(value: unknown, question: Marking): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 &&
    value < question.options.length && value !== question.correctIndex;
}

export function restoreTermActivity(value: unknown, articles: Article[], compatibleCourses: ReadonlySet<string>, compatibleExams: ReadonlySet<string>): TermHistory | undefined {
  if (!record(value)) return undefined;
  const courseQuestions = new Map<string, Marking>(articles.filter(article => compatibleCourses.has(article.id)).flatMap(article => article.questions.map((q, index) =>
    [`${article.id}:${index}`, orderOptions(q.options, q.correctIndex, article.id + '-q' + index)] as const)));
  const compatibleExamQuestions = new Map<string, Marking>(Object.entries(examPractice)
    .filter(([id]) => compatibleExams.has(id))
    .flatMap(([id, questions]) => questions.map(q => [`${id}:${q.id}`, q] as const)));
  const allowed = {
    completedCourses: new Set(articles.map(article => article.id)),
    courseAnswers: new Set(articles.flatMap(article => article.questions.map((_, index) => `${article.id}:${index}`))),
    accumulationWords: new Set<string>(),
    inferenceWords: new Set<string>(),
    readResources: resourceIds,
    examAnswers: examKeys,
  };
  for (const article of articles) {
    for (const note of article.notes) {
      const ids = note.category === '积累' ? allowed.accumulationWords : allowed.inferenceWords;
      ids.add(`${article.id}:${note.id}`);
    }
  }
  const history: TermHistory = {};
  for (const [term, raw] of Object.entries(value)) {
    if (!/^20\d{2}-(spring|autumn)$/.test(term) || !record(raw) || !Array.isArray(raw.days)) continue;
    const entry = emptyActivity();
    entry.days = [...new Set(raw.days.filter((day): day is string =>
      typeof day === 'string' && termKeyForDay(day) === term))].sort();
    if (!entry.days.length) continue;
    for (const field of activityFields) {
      const items = raw[field];
      if (Array.isArray(items)) {
        entry[field] = [...new Set(items.filter((id): id is string => typeof id === 'string' && allowed[field].has(id)))];
      }
    }
    for (const [field, answered, questions] of [
      ['courseOutcomes', 'courseAnswers', courseQuestions], ['examOutcomes', 'examAnswers', compatibleExamQuestions],
    ] as const) {
      const outcomes = raw[field];
      if (!record(outcomes)) continue;
      const checked: Record<string, boolean> = {};
      for (const id of entry[answered]) {
        if (questions.has(id) && Object.hasOwn(outcomes, id) && typeof outcomes[id] === 'boolean') checked[id] = outcomes[id];
      }
      if (Object.keys(checked).length) entry[field] = checked;
    }
    for (const [field, answered, questions] of [
      ['courseMistakes', 'courseAnswers', courseQuestions], ['examMistakes', 'examAnswers', compatibleExamQuestions],
    ] as const) {
      const mistakes = raw[field];
      if (!record(mistakes)) continue;
      const checked: Record<string, number> = {};
      for (const id of entry[answered]) {
        const q = questions.get(id);
        const choice = mistakes[id];
        if (q && Object.hasOwn(mistakes, id) && isWrongOption(choice, q)) checked[id] = choice;
      }
      if (Object.keys(checked).length) entry[field] = checked;
    }
    history[term] = entry;
  }
  return Object.keys(history).length ? history : undefined;
}

/** Called only for a learner's edit. Loading, importing and replacing complete snapshots bypass this path. */
export function recordTermActivity(previous: Progress, next: Progress, articles: Article[], when = new Date()): Progress {
  if (previous.entries === next.entries && previous.resources === next.resources) return next;
  const changed = emptyActivity();
  const courseOutcomes: Record<string, boolean> = {}, examOutcomes: Record<string, boolean> = {};
  const courseMistakes: Record<string, number> = {}, examMistakes: Record<string, number> = {};
  if (previous.entries !== next.entries) {
    for (const article of articles) {
      const before = previous.entries[article.id];
      const after = next.entries[article.id];
      if (!after || before === after) continue;
      if (after.completed && !before?.completed) changed.completedCourses.push(article.id);
      if (before?.answers !== after.answers) {
        article.questions.forEach((question, index) => {
          const answer = after.answers[index];
          if (Number.isInteger(answer) && answer >= 0 && answer < question.options.length && before?.answers[index] !== answer) {
            const id = `${article.id}:${index}`;
            changed.courseAnswers.push(id);
            const shown = orderOptions(question.options, question.correctIndex, article.id + '-q' + index);
            courseOutcomes[id] = answer === shown.correctIndex;
            const lastWrong = courseOutcomes[id] ? before?.answers[index] : answer;
            if (isWrongOption(lastWrong, shown)) courseMistakes[id] = lastWrong;
          }
        });
      }
      if (before?.words !== after.words) {
        for (const note of article.notes) {
          const word = after.words[note.id];
          const prior = before?.words[note.id];
          if (note.category === '积累' && word?.revealed && !prior?.revealed) {
            changed.accumulationWords.push(`${article.id}:${note.id}`);
          } else if (note.category === '推理' && word?.checked && word.evidence.length && !prior?.checked) {
            changed.inferenceWords.push(`${article.id}:${note.id}`);
          }
        }
      }
    }
  }
  const oldResources = previous.resources, resources = next.resources;
  if (oldResources.readIds !== resources.readIds) {
    changed.readResources = resources.readIds.filter(id => resourceIds.has(id) && !oldResources.readIds.includes(id));
  }
  if (oldResources.examAnswers !== resources.examAnswers) {
    for (const exam of examSets) {
      const answers = resources.examAnswers[exam.id];
      const prior = oldResources.examAnswers[exam.id];
      if (!answers || prior === answers) continue;
      for (const question of examPractice[exam.id] ?? []) {
        const answer = answers[question.id];
        if (Number.isInteger(answer) && answer >= 0 && answer < question.options.length && prior?.[question.id] !== answer) {
          const id = `${exam.id}:${question.id}`;
          changed.examAnswers.push(id);
          examOutcomes[id] = answer === question.correctIndex;
          const lastWrong = examOutcomes[id] ? prior?.[question.id] : answer;
          if (isWrongOption(lastWrong, question)) examMistakes[id] = lastWrong;
        }
      }
    }
  }
  const fields = activityFields.filter(field => changed[field].length);
  if (!fields.length) return next;
  const day = chinaDate(when), term = termKeyForDay(day);
  if (!term) return next;
  const last = previous.termActivity?.[term] ?? emptyActivity();
  const activity = { ...last };
  for (const field of fields) activity[field] = [...new Set([...last[field], ...changed[field]])];
  if (changed.courseAnswers.length) activity.courseOutcomes = { ...last.courseOutcomes, ...courseOutcomes };
  if (changed.examAnswers.length) activity.examOutcomes = { ...last.examOutcomes, ...examOutcomes };
  if (Object.keys(courseMistakes).length) activity.courseMistakes = { ...last.courseMistakes, ...courseMistakes };
  if (Object.keys(examMistakes).length) activity.examMistakes = { ...last.examMistakes, ...examMistakes };
  if (!activity.days.includes(day)) activity.days = [...activity.days, day].sort();
  return { ...next, termActivity: { ...previous.termActivity, [term]: activity } };
}
