import { libraryTexts, examSets } from "./resources";
import { examPractice } from "./exam-practice";
import { teachingRevision, teachingTasks } from "./teaching";

export type TeachingEntry = { revision: string; answers: Record<string, number> };

export type ResourceProgress = {
  selectedTextId: string | null;
  selectedExamId: string | null;
  bookmarks: string[];
  readIds: string[];
  notes: Record<string, string>;
  examAnswers: Record<string, Record<string, number>>;
  /** New v4 field; existing course/exam progress is not reset by new teaching. */
  teaching?: Record<string, TeachingEntry>;
};

export function answerTeaching(current: ResourceProgress, id: string, task: string, answer: number): ResourceProgress {
  if (!knownIds.has(id)) return current;
  const tasks = teachingTasks(id);
  if (!Object.hasOwn(tasks, task)) return current;
  const definition = tasks[task];
  if (!definition || !Number.isInteger(answer) || answer < 0 || answer >= definition.options.length) return current;
  const revision = teachingRevision(id);
  const prior = current.teaching?.[id];
  return { ...current, teaching: { ...current.teaching, [id]: { revision, answers: { ...(prior?.revision === revision ? prior.answers : {}), [task]: answer } } } };
}

export const emptyResources = (): ResourceProgress => ({ selectedTextId: null, selectedExamId: null, bookmarks: [], readIds: [], notes: {}, examAnswers: {} });
const knownIds = new Set([...libraryTexts, ...examSets].map((item) => item.id));
const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

// 答案存原始选项索引，而非显示字母；签名包含正文与配套题，修订后只重置受影响组。
export function resourceRevision(id: string): string {
  const source = JSON.stringify([examSets.find((item) => item.id === id)?.passages, examPractice[id]]);
  let first = 2166136261;
  let second = 2246822519;
  for (let i = 0; i < source.length; i++) {
    first = Math.imul(first ^ source.charCodeAt(i), 16777619);
    second = Math.imul(second ^ source.charCodeAt(i), 3266489917);
  }
  return `${(first >>> 0).toString(16)}-${(second >>> 0).toString(16)}`;
}

export const resourceRevisions = Object.fromEntries(examSets.map((item) => [item.id, resourceRevision(item.id)]));

export function restoreResources(value: unknown, signatures: unknown): { progress: ResourceProgress; resetIds: string[]; resetTeachingIds?: string[] } {
  const source = record(value);
  const revisions = record(signatures);
  const progress = emptyResources();
  const resetIds: string[] = [];
  const validIds = (value: unknown) => Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === "string" && knownIds.has(id)))] : [];
  progress.selectedTextId = libraryTexts.some((item) => item.id === source.selectedTextId) ? source.selectedTextId as string : null;
  progress.selectedExamId = examSets.some((item) => item.id === source.selectedExamId) ? source.selectedExamId as string : null;
  progress.bookmarks = validIds(source.bookmarks);
  progress.readIds = validIds(source.readIds);
  const notes = record(source.notes);
  for (const id of knownIds) if (Object.hasOwn(notes, id) && typeof notes[id] === "string") progress.notes[id] = notes[id].slice(0, 2000);
  const answers = record(source.examAnswers);
  for (const set of examSets) {
    if (!Object.hasOwn(answers, set.id)) continue;
    if (!Object.hasOwn(revisions, set.id) || revisions[set.id] !== resourceRevisions[set.id]) { resetIds.push(set.id); continue; }
    const saved = record(answers[set.id]);
    const clean: Record<string, number> = {};
    for (const question of examPractice[set.id] ?? []) {
      const answer = saved[question.id];
      if (Object.hasOwn(saved, question.id) && typeof answer === "number" && Number.isInteger(answer) && answer >= 0 && answer < question.options.length) clean[question.id] = answer;
    }
    if (Object.keys(clean).length) progress.examAnswers[set.id] = clean;
  }
  const teaching = record(source.teaching);
  const resetTeachingIds: string[] = [];
  for (const id of knownIds) {
    if (!Object.hasOwn(teaching, id)) continue;
    const entry = record(teaching[id]);
    const revision = teachingRevision(id);
    // Old or invalid guide answers must not be graded against changed teaching.
    if (entry.revision !== revision) { if (Object.keys(record(entry.answers)).length) resetTeachingIds.push(id); continue; }
    const saved = record(entry.answers);
    const answers: Record<string, number> = {};
    for (const [task, definition] of Object.entries(teachingTasks(id))) {
      const answer = saved[task];
      if (Object.hasOwn(saved, task) && typeof answer === 'number' && Number.isInteger(answer) && answer >= 0 && answer < definition.options.length) answers[task] = answer;
    }
    if (Object.keys(answers).length) {
      progress.teaching ??= {};
      progress.teaching[id] = { revision, answers };
    }
  }
  return { progress, resetIds, ...(resetTeachingIds.length ? { resetTeachingIds } : {}) };
}
