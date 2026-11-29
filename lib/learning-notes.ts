import { articles as allArticles, type Article } from './content';
import type { Progress } from './progress';
import { examSets, libraryTexts } from './resources';
import { examPractice } from './exam-practice';
import { trainingData } from './training-data';

export type NoteSource = { kind: 'course' | 'text' | 'exam' | 'training' | 'free'; id: string; questionId?: string };
export type LearningNote = { source: NoteSource; title: string; context: string; body: string };
export const NOTE_LENGTH = 2000;
export function noteKey({ kind, id, questionId }: NoteSource) {
  return [kind, id, ...(questionId === undefined ? [] : [questionId])].join(':');
}

type Location = { source: NoteSource; title: string; context: string; prompt?: string };
function makeLocations(articles: Article[]) {
  const catalog = new Map<string, Location>();
  function add(source: NoteSource, title: string, context: string, prompt?: string) {
    catalog.set(noteKey(source), { source, title, context, prompt });
  }
  for (const a of articles) {
    add({ kind: 'course', id: a.id }, a.title, '短课 · 解读手记');
    a.questions.forEach((q, i) => add({ kind: 'course', id: a.id, questionId: String(i) }, a.title, `篇后练习 · 第 ${i + 1} 题 · ${q.question}`, q.question));
  }
  for (const item of libraryTexts) add({ kind: 'text', id: item.id }, item.title, '名篇阅读');
  for (const item of examSets) {
    add({ kind: 'exam', id: item.id }, item.title, '真题研读');
    examPractice[item.id]?.forEach((q, i) => add({ kind: 'exam', id: item.id, questionId: q.id }, item.title, `配套练习 · 第 ${i + 1} 题 · ${q.prompt}`, q.prompt));
  }
  const questions = new Map(trainingData.questions.map(q => [q.id, q]));
  for (const g of [...trainingData.units, ...trainingData.cards]) {
    const context = `五级训练 · L${g.level} · ${'passages' in g ? '阅读单元' : '知识卡'}`;
    add({ kind: 'training', id: g.id }, g.title, context);
    g.questionIds.forEach((qid, i) => add({ kind: 'training', id: g.id, questionId: qid }, g.title,
      `${context} · 第 ${i + 1} 题 · ${questions.get(qid)?.prompt ?? ''}`, questions.get(qid)?.prompt));
  }
  return catalog;
}
const locations = makeLocations(allArticles);
const isFreeKey = (key: string) => /^free:[a-z0-9-]{1,80}$/.test(key);
function storedHere(source: NoteSource) {
  return source.kind === 'training' || source.kind === 'free' || source.questionId !== undefined;
}

export function notePrompts(notes: Record<string, string>, articles: Article[]) {
  const catalog = articles === allArticles ? locations : makeLocations(articles);
  const prompts: Record<string, string> = {};
  for (const key of Object.keys(notes)) {
    const prompt = catalog.get(key)?.prompt;
    if (prompt) prompts[key] = prompt;
  }
  return prompts;
}

export function restoreLearningNotes(value: unknown, articles: Article[], prompts: Record<string, unknown>) {
  const notes: Record<string, string> = {};
  let archived = 0;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { notes, archived };
  const catalog = articles === allArticles ? locations : makeLocations(articles);
  let nextArchive = 1;
  for (const [key, body] of Object.entries(value)) {
    if (typeof body !== 'string' || !body.trim()) continue;
    const owner = catalog.get(key);
    let dest = key;
    // Short lessons store a question's position. Use the original prompt to
    // keep a student's writing with the question when the curriculum changes.
    const prompt = Object.hasOwn(prompts, key) ? prompts[key] : undefined;
    if (typeof prompt === 'string' && prompt && /^(course|exam|training):[\w-]+:[\w-]+$/.test(key) && owner?.prompt !== prompt) {
      const [kind, id] = key.split(':');
      const matches = [...catalog.values()].filter(item => item.source.kind === kind && item.source.id === id && item.prompt === prompt);
      dest = matches.length === 1 ? noteKey(matches[0].source) : '';
    } else if (!isFreeKey(key) && !(owner && storedHere(owner.source))) continue;
    if (!dest || Object.hasOwn(notes, dest)) {
      do { dest = 'free:archived-' + nextArchive++; } while (Object.hasOwn(value, dest) || Object.hasOwn(notes, dest));
      archived++;
    }
    notes[dest] = body.slice(0, NOTE_LENGTH);
  }
  return { notes, archived };
}

export function readLearningNote(progress: Progress, source: NoteSource): string {
  if ((source.kind === 'text' || source.kind === 'exam') && source.questionId === undefined) return progress.resources.notes[source.id] ?? '';
  return progress.learningNotes?.[noteKey(source)] ?? '';
}

export function saveLearningNote(progress: Progress, source: NoteSource, body: string): Progress {
  const key = noteKey(source);
  if (source.kind === 'free' ? !isFreeKey(key) : !locations.has(key)) return progress;
  const text = body.trim() ? body.slice(0, NOTE_LENGTH) : '';
  if (readLearningNote(progress, source) === text) return progress;
  if (!storedHere(source)) {
    if (source.kind === 'course') return progress;
    const notes = { ...progress.resources.notes };
    if (text) notes[source.id] = text;
    else delete notes[source.id];
    return { ...progress, resources: { ...progress.resources, notes } };
  }
  const learningNotes = { ...progress.learningNotes };
  if (text) learningNotes[key] = text;
  else delete learningNotes[key];
  const updated: Progress = { ...progress, learningNotes };
  if (!Object.keys(learningNotes).length) delete updated.learningNotes;
  return updated;
}

export function collectLearningNotes(progress: Progress, articles: Article[]): LearningNote[] {
  const catalog = articles === allArticles ? locations : makeLocations(articles);
  const items: LearningNote[] = [];
  function include(key: string, body: string) {
    if (!body.trim()) return;
    if (isFreeKey(key)) {
      items.push({ source: { kind: 'free', id: key.slice(5) }, title: body.trim().split(/\r?\n/)[0].slice(0, 32), context: key.startsWith('free:archived-') ? '学习随笔 · 原题已修订' : '学习随笔', body });
    } else {
      const item = catalog.get(key);
      if (item) items.push({ ...item, body });
    }
  }
  for (const [key, body] of Object.entries(progress.learningNotes ?? {}).reverse()) include(key, body);
  for (const [id, entry] of Object.entries(progress.entries)) {
    const parts = [ ['画面',entry.reflection.scene], ['依据',entry.reflection.reasoning], ['整体理解',entry.reflection.whole] ];
    include('course:' + id, parts.filter(([,v]) => v.trim()).map(([k,v]) => k + ' · ' + v).join('\n'));
  }
  for (const [id, body] of Object.entries(progress.resources.notes)) include((catalog.has('text:' + id) ? 'text:' : 'exam:') + id, body);
  return items;
}
