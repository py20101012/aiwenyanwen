import { libraryTexts, examSets } from './resources';
import { readingLessons, examCoaching } from './teaching';
import { examPractice } from './exam-practice';
import type { ReadingLesson } from './teaching-types';

/** Existing, teacher-review-pending knowledge; these are not new questions. */
export type KnowledgeCard = {
  id: string;
  sourceId: string;
  kind: 'texts' | 'exams';
  title: string;
  term: string;
  quote: string;
  knowledge: string;
  transfer: ReadingLesson['transfer'];
  task: string;
};

export const knowledgeCards: KnowledgeCard[] = [
  ...libraryTexts.map(text => {
    const lesson = readingLessons[text.id];
    return {
      id: text.id, sourceId: text.id, kind: 'texts' as const, title: text.title,
      term: lesson.focus.term, quote: lesson.focus.quote, knowledge: lesson.focus.knowledge,
      transfer: lesson.transfer, task: 'transfer',
    };
  }),
  ...examSets.flatMap(set => (examPractice[set.id] ?? []).map(question => {
    const guide = examCoaching[question.id];
    return {
      id: question.id, sourceId: set.id, kind: 'exams' as const, title: set.title,
      // Some cards concern comparison or evidence, not an individual word.
      term: question.skill, quote: question.evidence.quote, knowledge: guide.known,
      transfer: guide.transfer, task: `${question.id}:transfer`,
    };
  })),
];

function fingerprint(value: unknown): string {
  const source = JSON.stringify(value);
  let first = 2166136261;
  let second = 2246822519;
  for (let index = 0; index < source.length; index++) {
    const code = source.charCodeAt(index);
    first = Math.imul(first ^ code, 16777619);
    second = Math.imul(second ^ code, 3266489917);
  }
  return `${(first >>> 0).toString(16)}-${(second >>> 0).toString(16)}`;
}

/** Each card is independent of unrelated teaching and of the other cards. */
export function cardRevision(id: string): string {
  const card = knowledgeCards.find(item => item.id === id);
  if (!card) return '';
  const source = card.kind === 'texts'
    ? libraryTexts.find(text => text.id === card.sourceId)?.text
    : examSets.find(set => set.id === card.sourceId)?.passages;
  return fingerprint(['knowledge-card-v1', card, source]);
}

/** Only the source text and structural route govern a puzzle's saved order. */
export function puzzleRevision(id: string): string {
  if (!Object.hasOwn(readingLessons, id)) return '';
  const source = libraryTexts.find(text => text.id === id);
  if (!source) return '';
  return fingerprint(['reading-puzzle-v1', source.text, readingLessons[id].route]);
}
