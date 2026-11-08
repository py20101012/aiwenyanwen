import { libraryTexts, examSets } from "./resources";
import { examPractice } from "./exam-practice";

export type ResourceProgress = {
  selectedTextId: string | null;
  selectedExamId: string | null;
  bookmarks: string[];
  readIds: string[];
  notes: Record<string, string>;
  examAnswers: Record<string, Record<string, number>>;
};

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

export function restoreResources(value: unknown, signatures: unknown): { progress: ResourceProgress; resetIds: string[] } {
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
  return { progress, resetIds };
}
