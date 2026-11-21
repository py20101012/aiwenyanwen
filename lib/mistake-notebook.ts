import type { Article, Question } from './content';
import { examPractice } from './exam-practice';
import { examSets } from './resources';
import { orderOptions } from './option-order';
import { semesterDetails } from './semester-report';
import type { Progress } from './progress';
import { trainingData } from './training-data';
import { getTrainingReview, trainingMistakeTags } from './training-progress';

export type ReviewTarget = { source: 'course' | 'exam' | 'training'; groupId: string; questionId: string };
export type NotebookItem = ReviewTarget & {
  title: string; number: number; prompt: string; skill: string; pending: boolean;
  answer: string; reference: string; explanation: string; evidence: string;
  corrected?: boolean; missedPoints?: string[]; mistake?: string;
};

const trainingQuestions = new Map(trainingData.questions.map(q => [q.id, q]));
const trainingGroups = new Map([...trainingData.units, ...trainingData.cards].map(g => [g.id, g]));

/** Prefer quotations that actually occur in this article. A question can rely on the whole text. */
export function courseClues(article: Article, question: Question) {
  const quoted = Array.from((question.question + question.explanation).matchAll(/“([^”]+)”/g), match => match[1]);
  const relevantNotes = article.notes.filter(note => quoted.includes(note.term));
  const paragraphs = article.paragraphs.map(parts => parts.map(part => part.text).join(''));
  const evidence = paragraphs.find(p => quoted.some(quote => quote.length > 1 && p.includes(quote)))
    ?? paragraphs.find((_, i) => article.paragraphs[i].some(part => relevantNotes.some(note => note.id === part.noteId)));
  return { evidence: evidence ?? '', skill: relevantNotes.length ? relevantNotes.map(n => n.category).includes('推理') ? '词义推断' : '字词积累' : '篇后理解' };
}

export function buildMistakeNotebook(progress: Progress, articles: Article[], includeCorrected = false): NotebookItem[] {
  // A correction can happen in a later term. Keep the most recent recorded wrong option for each question.
  const courseMistakes: Record<string, number> = {}, examMistakes: Record<string, number> = {};
  if (includeCorrected) {
    const terms = Object.entries(progress.termActivity ?? {}).sort(([a], [b]) => semesterDetails(a).start.localeCompare(semesterDetails(b).start));
    for (const [, term] of terms) {
      Object.assign(courseMistakes, term.courseMistakes);
      Object.assign(examMistakes, term.examMistakes);
    }
  }
  const items: NotebookItem[] = [];
  for (const article of articles) {
    const answers = progress.entries[article.id]?.answers;
    if (!answers) continue;
    article.questions.forEach((q, index) => {
      const selected = answers[index];
      if (selected === undefined) return;
      const ordered = orderOptions(q.options, q.correctIndex, article.id + '-q' + index);
      const corrected = selected === ordered.correctIndex;
      const previous = corrected ? courseMistakes[article.id + ':' + index] : selected;
      if (previous === undefined || previous === ordered.correctIndex || ordered.options[previous] === undefined) return;
      items.push({ source: 'course', groupId: article.id, questionId: String(index), title: article.title,
        number: index + 1, prompt: q.question, pending: false, corrected, answer: ordered.options[previous],
        reference: q.options[q.correctIndex], explanation: q.explanation, ...courseClues(article, q) });
    });
  }
  for (const exam of examSets) {
    const answers = progress.resources.examAnswers[exam.id];
    if (!answers) continue;
    (examPractice[exam.id] ?? []).forEach((q, index) => {
      const selected = answers[q.id];
      if (selected === undefined) return;
      const corrected = selected === q.correctIndex;
      const previous = corrected ? examMistakes[exam.id + ':' + q.id] : selected;
      if (previous === undefined || previous === q.correctIndex || q.options[previous] === undefined) return;
      items.push({ source: 'exam', groupId: exam.id, questionId: q.id, title: exam.title, number: index + 1,
        prompt: q.prompt, skill: q.skill, pending: false, corrected, answer: q.options[previous], reference: q.options[q.correctIndex],
        explanation: q.explanation, evidence: q.evidence.quote });
    });
  }
  if (progress.training) for (const entry of getTrainingReview(progress.training)) {
    const q = trainingQuestions.get(entry.questionId), group = trainingGroups.get(entry.groupId);
    if (!q || !group) continue;
    const attempt = progress.training.groups[entry.groupId].attempts.at(-1);
    items.push({ source: 'training', groupId: group.id, questionId: q.id, title: group.title,
      number: group.questionIds.indexOf(q.id) + 1, prompt: q.prompt, skill: q.skill, pending: entry.reason === 'unscored',
      answer: q.kind === 'choice' ? q.options[Number(entry.answer)] : entry.answer,
      reference: q.kind === 'choice' && q.answerIndex !== null ? q.options[q.answerIndex] : q.answer,
      explanation: q.explanation, evidence: q.evidence, mistake: entry.mistake && trainingMistakeTags[entry.mistake],
      missedPoints: entry.reason === 'partial' ? q.rubric.filter((_, index) => !attempt?.rubric[q.id]?.includes(index)) : undefined });
  }
  if (includeCorrected) for (const [groupId, run] of Object.entries(progress.training?.groups ?? {})) {
    const group = trainingGroups.get(groupId);
    const latest = run.attempts.at(-1);
    if (!group || !latest || run.attempts.length < 2 || group.revision !== run.revision) continue;
    for (const [index, id] of group.questionIds.entries()) {
      const q = trainingQuestions.get(id);
      if (!q) continue;
      const full = q.kind === 'choice' ? Number(latest.answers[id]) === q.answerIndex : latest.rubric[id]?.length === q.rubric.length;
      if (!full) continue;
      const prior = run.attempts.slice(0, -1).reverse().find(attempt => q.kind === 'choice'
        ? Number(attempt.answers[id]) !== q.answerIndex
        : Object.hasOwn(attempt.rubric, id) && attempt.rubric[id].length < q.rubric.length);
      if (!prior) continue;
      items.push({ source: 'training', groupId, questionId: id, number: index + 1, title: group.title, skill: q.skill, prompt: q.prompt,
        corrected: true, pending: false, answer: q.kind === 'choice' ? q.options[Number(prior.answers[id])] : prior.answers[id],
        reference: q.kind === 'choice' && q.answerIndex !== null ? q.options[q.answerIndex] : q.answer,
        explanation: q.explanation, evidence: q.evidence });
    }
  }
  return items;
}
