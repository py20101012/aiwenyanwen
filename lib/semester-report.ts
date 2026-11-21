import type { Progress } from './progress';
import { chinaDate, termKeyForDay } from './term-activity';
import { trainingData } from './training-data';
import { trainingMistakeTags, type TrainingAttempt } from './training-progress';

const groups = new Map([...trainingData.units, ...trainingData.cards].map(group => [group.id, group]));
const questions = new Map(trainingData.questions.map(question => [question.id, question]));

export function semesterDetails(key: string) {
  const match = /^(\d{4})-(spring|autumn)$/.exec(key);
  if (!match) throw new RangeError('学期格式无效');
  const year = Number(match[1]);
  const autumn = match[2] === 'autumn';
  return {
    label: `${year} 年${autumn ? '秋' : '春'}季学期`,
    start: `${year}-${autumn ? '09' : '02'}-01`,
    end: autumn ? `${year + 1}-01-31` : `${year}-08-31`,
  };
}

function submittedDay(attempt: TrainingAttempt) {
  const time = new Date(attempt.submittedAt);
  return Number.isFinite(time.getTime()) ? chinaDate(time) : '';
}

export function listSemesterKeys(progress: Progress, today = new Date()) {
  const current = termKeyForDay(chinaDate(today));
  const keys = new Set(Object.keys(progress.termActivity ?? {}).filter(key => /^20\d{2}-(spring|autumn)$/.test(key)));
  if (current) {
    const [year, season] = current.split('-');
    keys.add(current);
    if (season === 'autumn') keys.add(`${year}-spring`);
    else if (Number(year) > 2000) keys.add(`${Number(year) - 1}-autumn`);
  }
  for (const run of Object.values(progress.training?.groups ?? {})) {
    for (const attempt of run.attempts) {
      const day = submittedDay(attempt);
      const key = termKeyForDay(day);
      if (key) keys.add(key);
    }
  }
  return [...keys].sort((a, b) => semesterDetails(b).start.localeCompare(semesterDetails(a).start));
}

function tally() {
  return { submissions: 0, answered: 0, correct: 0, withHints: 0 };
}

export function buildSemesterReport(progress: Progress, key: string) {
  const activity = progress.termActivity?.[key];
  const days = new Set(activity?.days);
  const courseResults = Object.values(activity?.courseOutcomes ?? {});
  const examResults = Object.values(activity?.examOutcomes ?? {});
  const first = tally();
  const retry = tally();
  const short = { assessed: 0, pending: 0, earned: 0, maximumAssessed: 0 };
  const skills = new Map<string, { skill: string; correct: number; answered: number }>();
  const questionHistory = new Map<string, {
    id: string; title: string; number: number; skill: string; firstWrong: number; retryWrong: number;
    attempts: number; lastCorrect: boolean;
  }>();
  const tagCounts = new Map<string, number>();
  const groupIds = new Set<string>();
  for (const [groupId, run] of Object.entries(progress.training?.groups ?? {})) {
    const group = groups.get(groupId);
    if (!group || group.revision !== run.revision) continue;
    for (const attempt of run.attempts) {
      const day = submittedDay(attempt);
      if (!key || !day || termKeyForDay(day) !== key) continue;
      groupIds.add(groupId);
      days.add(day);
      const bucket = attempt.kind === 'first' ? first : retry;
      bucket.submissions++;
      if (Object.values(attempt.hints).some(n => n > 0)) bucket.withHints++;
      for (const id of group.questionIds) {
        const q = questions.get(id);
        if (!q || !attempt.answers[id]?.trim()) continue;
        const tag = attempt.mistakes[id];
        if (tag) {
          const label = trainingMistakeTags[tag];
          tagCounts.set(label, (tagCounts.get(label) ?? 0) + 1);
        }
        if (q.kind === 'short') {
          if (Object.hasOwn(attempt.rubric, id)) {
            short.assessed++;
            short.maximumAssessed += q.maxScore;
            short.earned += attempt.rubric[id].reduce((sum, point) => sum + q.rubricPoints[point], 0);
          } else {
            short.pending++;
          }
          continue;
        }
        const correct = Number(attempt.answers[id] === String(q.answerIndex));
        bucket.answered++;
        bucket.correct += correct;
        const item = questionHistory.get(id) ?? {
          id, title: group.title, number: group.questionIds.indexOf(id) + 1,
          skill: q.skill, firstWrong: 0, retryWrong: 0, attempts: 0, lastCorrect: false,
        };
        item.attempts++;
        item.lastCorrect = correct === 1;
        if (!correct) {
          if (attempt.kind === 'first') item.firstWrong++;
          else item.retryWrong++;
        }
        questionHistory.set(id, item);
        if (attempt.kind === 'first') {
          const evidence = skills.get(q.skill) ?? { skill: q.skill, answered: 0, correct: 0 };
          evidence.answered++;
          evidence.correct += correct;
          skills.set(q.skill, evidence);
        }
      }
    }
  }
  const skillResults = [...skills.values()].sort((a, b) =>
    (b.answered - b.correct) - (a.answered - a.correct) || b.answered - a.answered || a.skill.localeCompare(b.skill, 'zh-CN'));
  return {
    learningDays: days.size,
    courseResults: { checked: courseResults.length, correct: courseResults.filter(Boolean).length },
    examResults: { checked: examResults.length, correct: examResults.filter(Boolean).length },
    completedCourses: activity?.completedCourses.length ?? 0,
    courseAnswers: activity?.courseAnswers.length ?? 0,
    accumulationWords: activity?.accumulationWords.length ?? 0,
    inferenceWords: activity?.inferenceWords.length ?? 0,
    readResources: activity?.readResources.length ?? 0,
    examAnswers: activity?.examAnswers.length ?? 0,
    trainingGroups: groupIds.size, first, retry, short, skills: skillResults,
    repeatedChoices: [...questionHistory.values()].filter(item => item.firstWrong + item.retryWrong >= 2)
      .sort((a, b) => (b.firstWrong + b.retryWrong) - (a.firstWrong + a.retryWrong) || a.id.localeCompare(b.id)),
    mistakeTags: [...tagCounts.entries()].map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'zh-CN')),
  };
}

export type SemesterReportData = ReturnType<typeof buildSemesterReport>;
