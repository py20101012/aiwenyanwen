import { libraryTexts, examSets } from "./resources";
import { examPractice } from "./exam-practice";
import { readingLessons, teachingRevision, teachingTasks } from "./teaching";
import { knowledgeCards, cardRevision, puzzleRevision } from './learning-play';

export type TeachingEntry = { revision: string; answers: Record<string, number> };
export type KnowledgeReviewStatus = 'again' | 'recalled';
export type LearningFocusMode = 'knowledge' | 'transfer';
export type LearningPlayProgress = {
  cards: Record<string, { revision: string; status: KnowledgeReviewStatus }>;
  puzzles: Record<string, { revision: string; order: number[]; checked: boolean }>;
  focus?: { cardId: string; mode: LearningFocusMode };
};

export type ResourceProgress = {
  selectedTextId: string | null;
  selectedExamId: string | null;
  bookmarks: string[];
  readIds: string[];
  notes: Record<string, string>;
  examAnswers: Record<string, Record<string, number>>;
  /** New v4 field; existing course/exam progress is not reset by new teaching. */
  teaching?: Record<string, TeachingEntry>;
  /** v5: self-recall and structure play are independent of existing answers. */
  play?: LearningPlayProgress;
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
const knownCardIds = new Set(knowledgeCards.map(card => card.id));
const knownPuzzleIds = new Set(libraryTexts.map(text => text.id));
const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

function cleanLearningFocus(value: unknown): LearningPlayProgress['focus'] {
  const focus = record(value);
  if (!Object.hasOwn(focus, 'cardId') || typeof focus.cardId !== 'string' || !knownCardIds.has(focus.cardId)) return undefined;
  if (!Object.hasOwn(focus, 'mode') || focus.mode !== 'knowledge' && focus.mode !== 'transfer') return undefined;
  return { cardId: focus.cardId, mode: focus.mode };
}

function focusPart(play: LearningPlayProgress | undefined): Pick<LearningPlayProgress, 'focus'> {
  const focus = play && Object.hasOwn(play, 'focus') ? cleanLearningFocus(play.focus) : undefined;
  return focus ? { focus } : {};
}

export function setLearningFocus(current: ResourceProgress, id: string, mode: LearningFocusMode): ResourceProgress {
  if (!knownCardIds.has(id) || mode !== 'knowledge' && mode !== 'transfer') return current;
  const focus = focusPart(current.play).focus;
  if (focus?.cardId === id && focus.mode === mode) return current;
  return { ...current, play: { cards: { ...current.play?.cards }, puzzles: { ...current.play?.puzzles }, focus: { cardId: id, mode } } };
}

function validPuzzleOrder(value: unknown, size: number): value is number[] {
  if (!Array.isArray(value) || value.length > size) return false;
  const used = new Set<number>();
  for (let position = 0; position < value.length; position++) {
    if (!Object.hasOwn(value, position)) return false;
    const item: unknown = value[position];
    if (typeof item !== 'number' || !Number.isInteger(item) || item < 0 || item >= size || used.has(item)) return false;
    used.add(item);
  }
  return true;
}

export function reviewKnowledge(current: ResourceProgress, id: string, status: KnowledgeReviewStatus): ResourceProgress {
  if (!knownCardIds.has(id) || status !== 'again' && status !== 'recalled') return current;
  const revision = cardRevision(id);
  if (!revision) return current;
  return { ...current, play: { cards: { ...current.play?.cards, [id]: { revision, status } }, puzzles: { ...current.play?.puzzles }, ...focusPart(current.play) } };
}

export function orderPuzzle(current: ResourceProgress, id: string, order: number[]): ResourceProgress {
  if (!knownPuzzleIds.has(id) || !Object.hasOwn(readingLessons, id)) return current;
  if (!validPuzzleOrder(order, readingLessons[id].route.length)) return current;
  const revision = puzzleRevision(id);
  if (!revision) return current;
  return { ...current, play: { cards: { ...current.play?.cards }, puzzles: { ...current.play?.puzzles, [id]: { revision, order: [...order], checked: false } }, ...focusPart(current.play) } };
}

export function checkPuzzle(current: ResourceProgress, id: string): ResourceProgress {
  if (!knownPuzzleIds.has(id) || !Object.hasOwn(readingLessons, id)) return current;
  const puzzles = current.play?.puzzles;
  if (!puzzles || !Object.hasOwn(puzzles, id)) return current;
  const entry = puzzles[id];
  const size = readingLessons[id].route.length;
  if (!entry || !Object.hasOwn(entry, 'revision') || !Object.hasOwn(entry, 'order') || !Object.hasOwn(entry, 'checked') || entry.revision !== puzzleRevision(id) || !validPuzzleOrder(entry.order, size) || entry.order.length !== size || typeof entry.checked !== 'boolean' || entry.checked === true) return current;
  return { ...current, play: { cards: { ...current.play?.cards }, puzzles: { ...puzzles, [id]: { revision: entry.revision, order: [...entry.order], checked: true } }, ...focusPart(current.play) } };
}

export function resetPuzzle(current: ResourceProgress, id: string): ResourceProgress {
  if (!knownPuzzleIds.has(id) || !Object.hasOwn(readingLessons, id) || !current.play || !Object.hasOwn(current.play.puzzles, id)) return current;
  const puzzles = { ...current.play.puzzles };
  delete puzzles[id];
  const next = { ...current };
  const savedFocus = focusPart(current.play);
  if (Object.keys(current.play.cards).length || Object.keys(puzzles).length || savedFocus.focus) next.play = { cards: { ...current.play.cards }, puzzles, ...savedFocus };
  else delete next.play;
  return next;
}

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

export function restoreResources(value: unknown, signatures: unknown): { progress: ResourceProgress; resetIds: string[]; resetTeachingIds?: string[]; resetPlayIds?: string[] } {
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
  const play = Object.hasOwn(source, 'play') ? record(source.play) : {};
  const savedCards = Object.hasOwn(play, 'cards') ? record(play.cards) : {};
  const savedPuzzles = Object.hasOwn(play, 'puzzles') ? record(play.puzzles) : {};
  const focus = Object.hasOwn(play, 'focus') ? cleanLearningFocus(play.focus) : undefined;
  const cards: LearningPlayProgress['cards'] = {};
  const puzzles: LearningPlayProgress['puzzles'] = {};
  const resetPlayIds: string[] = [];
  for (const id of knownCardIds) {
    if (!Object.hasOwn(savedCards, id)) continue;
    const entry = record(savedCards[id]);
    const revision = cardRevision(id);
    if (!Object.hasOwn(entry, 'revision') || entry.revision !== revision) { resetPlayIds.push(`card:${id}`); continue; }
    if (Object.hasOwn(entry, 'status') && (entry.status === 'again' || entry.status === 'recalled')) cards[id] = { revision, status: entry.status };
  }
  for (const id of knownPuzzleIds) {
    if (!Object.hasOwn(savedPuzzles, id) || !Object.hasOwn(readingLessons, id)) continue;
    const entry = record(savedPuzzles[id]);
    const revision = puzzleRevision(id);
    if (!Object.hasOwn(entry, 'revision') || entry.revision !== revision) { resetPlayIds.push(`puzzle:${id}`); continue; }
    const size = readingLessons[id].route.length;
    if (!Object.hasOwn(entry, 'order') || !Object.hasOwn(entry, 'checked') || !validPuzzleOrder(entry.order, size) || typeof entry.checked !== 'boolean') continue;
    if (entry.checked && entry.order.length !== size) continue;
    puzzles[id] = { revision, order: [...entry.order], checked: entry.checked };
  }
  if (Object.keys(cards).length || Object.keys(puzzles).length || focus) progress.play = { cards, puzzles, ...(focus ? { focus } : {}) };
  return { progress, resetIds, ...(resetTeachingIds.length ? { resetTeachingIds } : {}), ...(resetPlayIds.length ? { resetPlayIds } : {}) };
}
