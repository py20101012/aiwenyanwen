import type { Article } from "./content";

export const STORAGE_KEY = "wenyan-path-progress-v1";
export type View = "library" | "study" | "reading" | "practice" | "result";
export type WordProgress = { focus: number; revealed: boolean; evidence: number[]; checked: boolean; transfer: number | null };
export type ArticleProgress = {
  selectedNoteId: string | null;
  words: Record<string, WordProgress>;
  answers: Record<number, number>;
  completed: boolean;
  stage: "reading" | "practice" | "result";
  facts: number[];
  factsChecked: boolean;
  conclusion: number | null;
  reflection: { scene: string; reasoning: string; whole: string };
};
export type Progress = { view: View; articleId: string; entries: Record<string, ArticleProgress>; favorites: string[]; reviewed: string[]; warmup: { step: number; picked: number | null } };
export const emptyWord = (): WordProgress => ({ focus: 0, revealed: false, evidence: [], checked: false, transfer: null });
export const emptyArticle = (): ArticleProgress => ({ selectedNoteId: null, words: {}, answers: {}, completed: false, stage: "reading", facts: [], factsChecked: false, conclusion: null, reflection: { scene: "", reasoning: "", whole: "" } });
export const emptyProgress = (articles: Article[]): Progress => ({ view: "library", articleId: articles[0].id, entries: {}, favorites: [], reviewed: [], warmup: { step: 0, picked: null } });

// 内容或答案顺序算法调整后不沿用旧答案，避免把旧索引判作新的答案。
export function contentRevision(articles: Article[]): string {
  let hash = 2166136261;
  for (const character of "option-order-v1:" + JSON.stringify(articles)) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return (hash >>> 0).toString(16);
}

const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const index = (value: unknown, size: number): number | null => typeof value === "number" && Number.isInteger(value) && value >= 0 && value < size ? value : null;
const indices = (value: unknown, size: number): number[] => Array.isArray(value) ? [...new Set(value.filter((item): item is number => index(item, size) !== null))] : [];

export function restoreProgress(raw: string | null, articles: Article[]): Progress {
  const fallback = emptyProgress(articles);
  if (!raw) return fallback;
  try {
    const saved = record(JSON.parse(raw));
    if (saved.version !== 1 || saved.revision !== contentRevision(articles)) return fallback;
    const data = record(saved.data);
    const result = emptyProgress(articles);
    const entries = record(data.entries);
    for (const article of articles) {
      if (!Object.hasOwn(entries, article.id)) continue;
      const source = record(entries[article.id]);
      const entry = emptyArticle();
      const words = record(source.words);
      for (const note of article.notes) {
        if (!Object.hasOwn(words, note.id)) continue;
        const word = record(words[note.id]);
        const evidence = indices(word.evidence, note.evidenceOptions.length);
        const revealed = word.revealed === true;
        const checked = revealed && evidence.length > 0 && word.checked === true;
        const evidencePass = checked && evidence.length === note.evidenceAnswer.length && note.evidenceAnswer.every((item) => evidence.includes(item));
        entry.words[note.id] = { focus: index(word.focus, 4) ?? 0, revealed, evidence, checked, transfer: evidencePass ? index(word.transfer, note.transfer.options.length) : null };
      }
      entry.selectedNoteId = article.notes.some((note) => note.id === source.selectedNoteId) ? source.selectedNoteId as string : null;
      const answers = record(source.answers);
      article.questions.forEach((question, i) => { const answer = index(answers[i], question.options.length); if (answer !== null) entry.answers[i] = answer; });
      entry.completed = source.completed === true && Object.keys(entry.answers).length === article.questions.length;
      entry.stage = source.stage === "practice" ? "practice" : source.stage === "result" && entry.completed ? "result" : "reading";
      entry.facts = indices(source.facts, article.compass.yang.length);
      entry.factsChecked = entry.facts.length === article.compass.yang.length && source.factsChecked === true;
      entry.conclusion = entry.factsChecked ? index(source.conclusion, 3) : null;
      const reflection = record(source.reflection);
      for (const key of ["scene", "reasoning", "whole"] as const) entry.reflection[key] = typeof reflection[key] === "string" ? reflection[key].slice(0, 1000) : "";
      result.entries[article.id] = entry;
    }
    if (articles.some((article) => article.id === data.articleId)) result.articleId = data.articleId as string;
    result.favorites = articles.filter((article) => Array.isArray(data.favorites) && data.favorites.includes(article.id)).map((article) => article.id);
    const noteKeys = articles.flatMap((article) => article.notes.map((note) => `${article.id}:${note.id}`));
    result.reviewed = noteKeys.filter((key) => Array.isArray(data.reviewed) && data.reviewed.includes(key));
    const active = result.entries[result.articleId];
    result.view = data.view === "reading" || data.view === "practice" || data.view === "study" ? data.view : data.view === "result" && active?.completed ? "result" : "library";
    const warmup = record(data.warmup);
    result.warmup = { step: index(warmup.step, 3) ?? 0, picked: index(warmup.picked, 3) };
    return result;
  } catch { return fallback; }
}

export function serializeProgress(data: Progress, articles: Article[]): string {
  return JSON.stringify({ version: 1, revision: contentRevision(articles), data });
}
