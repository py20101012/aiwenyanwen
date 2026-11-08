import { classicsTeachingA } from './classics-teaching-a';
import { classicsTeachingB } from './classics-teaching-b';
import { examCoaching } from './exam-coaching';
import { examPractice } from './exam-practice';
import { libraryTexts, examSets } from './resources';
import type { ReadingLesson } from './teaching-types';

export const readingLessons: Record<string, ReadingLesson> = { ...classicsTeachingA, ...classicsTeachingB };
export { examCoaching };

/** Keep guided-work revisions separate: adding teaching must not erase prior exam answers. */
export function teachingRevision(id: string): string {
  const lesson = Object.hasOwn(readingLessons, id) ? readingLessons[id] : undefined;
  const source = JSON.stringify(lesson ? [libraryTexts.find(item => item.id === id)?.text, lesson] : [examSets.find(item => item.id === id)?.passages, (Object.hasOwn(examPractice, id) ? examPractice[id] : []).map(question => [question, examCoaching[question.id]])]);
  let hash = 2166136261;
  for (let i = 0; i < source.length; i++) hash = Math.imul(hash ^ source.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16);
}

export function teachingTasks(id: string): Record<string, { options: string[]; correctIndex: number }> {
  const lesson = Object.hasOwn(readingLessons, id) ? readingLessons[id] : undefined;
  if (lesson) return { focus: lesson.focus, evidence: lesson.inquiry, transfer: lesson.transfer };
  return Object.fromEntries((Object.hasOwn(examPractice, id) ? examPractice[id] : []).flatMap(question => {
    const guide = examCoaching[question.id];
    return guide ? [[`${question.id}:evidence`, { options: guide.evidenceOptions.map(e => e.quote), correctIndex: guide.evidenceCorrectIndex }], [`${question.id}:transfer`, guide.transfer]] : [];
  }));
}

export const teachingNotice = '依据所提供的会议、学习图谱和参考内容编写的导学草案，待老师审定；不是老师逐字授课或官方答案。围绕关键处精读，不是全文逐字注释。';
