import { trainingData } from './training-data';
import { trainingTransfers, trainingTransferRevisions } from './training-transfer';
import type { TrainingCard, TrainingQuestion, TrainingUnit } from './training-types';

export const TRAINING_TEXT_LIMIT = 2000;
export const trainingMistakeTags = {
  knowledge: '知识缺口', structure: '结构错误', context: '语境误判',
  evidence: '证据不足', scope: '范围过大', expression: '表达遗漏',
} as const;
export type TrainingMistakeTag = keyof typeof trainingMistakeTags;
export type TrainingAttempt = {
  kind: 'first' | 'retry';
  submittedAt: string;
  answers: Record<string, string>;
  summary: string;
  hints: Record<string, number>;
  /** An absent key means not assessed; [] is an explicit self-assessment of zero. */
  rubric: Record<string, number[]>;
  mistakes: Record<string, TrainingMistakeTag>;
};
export type TrainingRun = {
  revision: string;
  drafts: Record<string, string>;
  summary: string;
  hints: Record<string, number>;
  attempts: TrainingAttempt[];
  editing: boolean;
  transfer?: { revision: string; answer: number };
};
export type TrainingProgress = { groups: Record<string, TrainingRun> };
export type TrainingReviewItem = {
  groupId: string;
  questionId: string;
  level: number;
  kind: 'choice' | 'short';
  reason: 'incorrect' | 'unscored' | 'partial';
  answer: string;
  score: number | null;
  maxScore: number;
  attemptKind: TrainingAttempt['kind'];
  submittedAt: string;
  mistake?: TrainingMistakeTag;
};
export type TrainingLevelAdvice = {
  level: number;
  status: 'insufficient' | 'review' | 'consolidate' | 'ready' | 'terminal';
  eligible: boolean;
  nextLevel: number | null;
  unitIds: string[];
  objectivePercent: number | null;
  shortPercentByUnit: Record<string, number | null>;
  blockers: string[];
  message: string;
};

type Group = TrainingCard | TrainingUnit;
const groups = new Map<string, Group>([...trainingData.cards, ...trainingData.units].map(group => [group.id, group]));
const unitIds = new Set(trainingData.units.map(unit => unit.id));
const questions = new Map(trainingData.questions.map(question => [question.id, question]));
const own = (value: object, key: PropertyKey) => Object.hasOwn(value, key);
const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object'
  && !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const record = (value: unknown): Record<string, unknown> => isRecord(value) ? value : {};
const text = (value: unknown): value is string => typeof value === 'string' && value.length <= TRAINING_TEXT_LIMIT;
const timestamp = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString() === value;
};
const groupQuestions = (group: Group) => group.questionIds.flatMap(id => {
  const question = questions.get(id);
  return question?.groupId === group.id ? [question] : [];
});
function validDraft(value: unknown, question: TrainingQuestion): value is string {
  if (!text(value)) return false;
  if (question.kind === 'short' || value === '') return true;
  return /^(0|[1-9]\d*)$/.test(value) && Number(value) < question.options.length;
}
function completeAnswers(value: Record<string, string>, group: Group): boolean {
  const items = groupQuestions(group);
  return items.length > 0 && items.length === group.questionIds.length
    && items.every(question => own(value, question.id) && validDraft(value[question.id], question) && value[question.id].trim().length > 0);
}
function cleanDrafts(value: unknown, group: Group): Record<string, string> {
  const source = record(value), drafts: Record<string, string> = {};
  for (const question of groupQuestions(group)) {
    const candidate = source[question.id];
    if (own(source, question.id) && validDraft(candidate, question)) drafts[question.id] = candidate;
  }
  return drafts;
}
function cleanHints(value: unknown, group: Group): Record<string, number> | null {
  if (!isRecord(value)) return null;
  const hints: Record<string, number> = {};
  for (const question of groupQuestions(group)) {
    if (!own(value, question.id)) continue;
    const count = value[question.id];
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 0 || count > question.hints.length) return null;
    if (count > 0) hints[question.id] = count;
  }
  return hints;
}
function validRubric(value: unknown, question: TrainingQuestion): value is number[] {
  if (question.kind !== 'short' || !Array.isArray(value) || value.length > question.rubric.length) return false;
  const used = new Set<number>();
  for (let position = 0; position < value.length; position++) {
    if (!own(value, position)) return false;
    const item: unknown = value[position];
    if (typeof item !== 'number' || !Number.isInteger(item) || item < 0 || item >= question.rubric.length || used.has(item)) return false;
    used.add(item);
  }
  return true;
}
function cleanAttempt(value: unknown, group: Group, index: number, previousTime?: string): TrainingAttempt | null {
  const source = record(value);
  const kind = index === 0 ? 'first' : 'retry';
  if (!own(source, 'kind') || source.kind !== kind) return null;
  if (!own(source, 'submittedAt') || !timestamp(source.submittedAt) || previousTime && source.submittedAt < previousTime) return null;
  if (!own(source, 'answers') || !isRecord(source.answers) || !own(source, 'summary') || !text(source.summary) || unitIds.has(group.id) && !source.summary.trim()) return null;
  const answers = cleanDrafts(source.answers, group);
  if (!completeAnswers(answers, group)) return null;
  const hints = own(source, 'hints') ? cleanHints(source.hints, group) : null;
  // Invalid help metadata cannot be silently changed into an unaided first attempt.
  if (!hints) return null;
  const savedRubric = own(source, 'rubric') ? record(source.rubric) : {};
  const savedMistakes = own(source, 'mistakes') ? record(source.mistakes) : {};
  const rubric: TrainingAttempt['rubric'] = {}, mistakes: TrainingAttempt['mistakes'] = {};
  for (const question of groupQuestions(group)) {
    const indices = savedRubric[question.id];
    if (own(savedRubric, question.id) && validRubric(indices, question)) rubric[question.id] = [...indices].sort((a, b) => a - b);
    const tag = savedMistakes[question.id];
    if (own(savedMistakes, question.id) && typeof tag === 'string' && own(trainingMistakeTags, tag)) mistakes[question.id] = tag as TrainingMistakeTag;
  }
  return { kind, submittedAt: source.submittedAt, answers, summary: source.summary, hints, rubric, mistakes };
}
const emptyRun = (group: Group): TrainingRun => ({ revision: group.revision, drafts: {}, summary: '', hints: {}, attempts: [], editing: true });
export const emptyTraining = (): TrainingProgress => ({ groups: {} });

export function restoreTraining(value: unknown): { progress: TrainingProgress; resetGroupIds: string[]; removedGroupIds: string[] } {
  const source = record(value);
  const savedGroups = own(source, 'groups') ? record(source.groups) : {};
  const progress = emptyTraining();
  const resetGroupIds: string[] = [];
  const removedGroupIds = Object.keys(savedGroups).filter(id => !groups.has(id));
  for (const [id, group] of groups) {
    if (!own(savedGroups, id)) continue;
    const saved = record(savedGroups[id]);
    if (!own(saved, 'revision') || saved.revision !== group.revision) { resetGroupIds.push(id); continue; }
    const attempts: TrainingAttempt[] = [];
    const history = own(saved, 'attempts') && Array.isArray(saved.attempts) ? saved.attempts : [];
    for (let position = 0; position < history.length; position++) {
      if (!own(history, position)) break;
      const attempt = cleanAttempt(history[position], group, position, attempts.at(-1)?.submittedAt);
      // Preserve a valid prefix; never promote a later retry to a first attempt.
      if (!attempt) break;
      attempts.push(attempt);
    }
    const latest = attempts.at(-1);
    const transfer = own(saved, 'transfer') ? record(saved.transfer) : {};
    const exercise = trainingTransfers[id];
    const canRestoreTransfer = latest && exercise && own(transfer, 'revision') && transfer.revision === trainingTransferRevisions[id]
      && own(transfer, 'answer') && typeof transfer.answer === 'number' && Number.isInteger(transfer.answer) && transfer.answer >= 0 && transfer.answer < exercise.options.length;
    const editing = !latest || !own(saved, 'editing') || saved.editing !== false;
    if (!editing && latest) {
      progress.groups[id] = { revision: group.revision, drafts: { ...latest.answers }, summary: latest.summary, hints: { ...latest.hints }, attempts, editing: false };
    } else {
      const hints = own(saved, 'hints') ? cleanHints(saved.hints, group) : null;
      progress.groups[id] = {
        revision: group.revision,
        drafts: hints && own(saved, 'drafts') ? cleanDrafts(saved.drafts, group) : {},
        summary: hints && own(saved, 'summary') && text(saved.summary) ? saved.summary : '',
        hints: hints ?? {}, attempts, editing: true,
      };
    }
    if (canRestoreTransfer) progress.groups[id].transfer = { revision: trainingTransferRevisions[id], answer: transfer.answer as number };
  }
  return { progress, resetGroupIds, removedGroupIds };
}

export function cleanTraining(value: unknown): TrainingProgress { return restoreTraining(value).progress; }

function getRun(current: TrainingProgress, group: Group): TrainingRun {
  return cleanTraining(current).groups[group.id] ?? emptyRun(group);
}
function withRun(current: TrainingProgress, group: Group, run: TrainingRun): TrainingProgress {
  const clean = cleanTraining(current);
  return { groups: { ...clean.groups, [group.id]: run } };
}
function getQuestion(group: Group, id: string): TrainingQuestion | undefined {
  const question = questions.get(id);
  return group.questionIds.includes(id) && question?.groupId === group.id ? question : undefined;
}

export function saveTrainingDraft(current: TrainingProgress, groupId: string, questionId: string, value: string): TrainingProgress {
  const group = groups.get(groupId);
  if (!group) return current;
  const question = getQuestion(group, questionId);
  if (!question || !validDraft(value, question)) return current;
  const run = getRun(current, group);
  if (!run.editing || run.drafts[questionId] === value) return current;
  return withRun(current, group, { ...run, drafts: { ...run.drafts, [questionId]: value } });
}
export function saveTrainingSummary(current: TrainingProgress, groupId: string, summary: string): TrainingProgress {
  const group = groups.get(groupId);
  if (!group || !text(summary)) return current;
  const run = getRun(current, group);
  if (!run.editing || run.summary === summary) return current;
  return withRun(current, group, { ...run, summary });
}
export function revealTrainingHint(current: TrainingProgress, groupId: string, questionId: string): TrainingProgress {
  const group = groups.get(groupId);
  if (!group) return current;
  const question = getQuestion(group, questionId);
  if (!question || question.hints.length === 0) return current;
  const run = getRun(current, group);
  const count = run.hints[questionId] ?? 0;
  if (!run.editing || count >= question.hints.length) return current;
  return withRun(current, group, { ...run, hints: { ...run.hints, [questionId]: count + 1 } });
}
export function submitTraining(current: TrainingProgress, groupId: string, now?: string): TrainingProgress {
  const group = groups.get(groupId);
  if (!group) return current;
  const submittedAt = now === undefined ? new Date().toISOString() : now;
  if (!timestamp(submittedAt)) return current;
  const run = getRun(current, group);
  if (!run.editing || unitIds.has(group.id) && !run.summary.trim() || !completeAnswers(run.drafts, group) || run.attempts.at(-1)?.submittedAt && submittedAt < run.attempts.at(-1)!.submittedAt) return current;
  const attempt: TrainingAttempt = {
    kind: run.attempts.length ? 'retry' : 'first', submittedAt,
    answers: { ...run.drafts }, summary: run.summary, hints: { ...run.hints }, rubric: {}, mistakes: {},
  };
  return withRun(current, group, { ...run, attempts: [...run.attempts, attempt], editing: false });
}
export function retryTraining(current: TrainingProgress, groupId: string): TrainingProgress {
  const group = groups.get(groupId);
  if (!group) return current;
  const run = getRun(current, group);
  if (run.editing || !run.attempts.length) return current;
  return withRun(current, group, { ...run, drafts: {}, summary: '', hints: {}, editing: true });
}
export function cancelTrainingRetry(current: TrainingProgress, groupId: string): TrainingProgress {
  const group = groups.get(groupId);
  if (!group) return current;
  const run = getRun(current, group), latest = run.attempts.at(-1);
  if (!run.editing || !latest) return current;
  return withRun(current, group, {
    ...run, drafts: { ...latest.answers }, summary: latest.summary, hints: { ...latest.hints }, editing: false,
  });
}
export function scoreTrainingRubric(current: TrainingProgress, groupId: string, questionId: string, checkedIndices: number[], attemptIndex?: number): TrainingProgress {
  const group = groups.get(groupId);
  if (!group) return current;
  const question = getQuestion(group, questionId);
  if (!question || !validRubric(checkedIndices, question)) return current;
  const run = getRun(current, group);
  const target = attemptIndex === undefined ? run.attempts.length - 1 : attemptIndex;
  if (attemptIndex === undefined && run.editing || !Number.isInteger(target) || target < 0 || target >= run.attempts.length) return current;
  const attempt = run.attempts[target];
  const rubric = { ...attempt.rubric, [questionId]: [...checkedIndices].sort((a, b) => a - b) };
  return withRun(current, group, { ...run, attempts: run.attempts.map((item, index) => index === target ? { ...item, rubric } : item) });
}
export function saveTrainingTransfer(current: TrainingProgress, groupId: string, answer: number): TrainingProgress {
  const group = groups.get(groupId);
  const exercise = trainingTransfers[groupId];
  if (!group || !exercise || !Number.isInteger(answer) || answer < 0 || answer >= exercise.options.length) return current;
  const run = getRun(current, group);
  if (!run.attempts.length || run.transfer?.answer === answer) return current;
  return withRun(current, group, { ...run, transfer: { revision: trainingTransferRevisions[groupId], answer } });
}

export function setTrainingMistake(current: TrainingProgress, groupId: string, questionId: string, tag: TrainingMistakeTag | ''): TrainingProgress {
  const group = groups.get(groupId);
  if (!group || typeof tag !== 'string' || tag !== '' && !own(trainingMistakeTags, tag)) return current;
  if (!getQuestion(group, questionId)) return current;
  const run = getRun(current, group), latest = run.attempts.at(-1);
  if (run.editing || !latest) return current;
  const mistakes = { ...latest.mistakes };
  if (tag) mistakes[questionId] = tag;
  else delete mistakes[questionId];
  return withRun(current, group, { ...run, attempts: [...run.attempts.slice(0, -1), { ...latest, mistakes }] });
}

function questionScore(question: TrainingQuestion, attempt: TrainingAttempt): number | null {
  if (question.kind === 'choice') return attempt.answers[question.id] === String(question.answerIndex) ? question.maxScore : 0;
  if (!own(attempt.rubric, question.id)) return null;
  return attempt.rubric[question.id].reduce((sum, index) => sum + question.rubricPoints[index], 0);
}
export function getTrainingReview(current: TrainingProgress): TrainingReviewItem[] {
  const clean = cleanTraining(current), review: TrainingReviewItem[] = [];
  for (const [groupId, run] of Object.entries(clean.groups)) {
    const group = groups.get(groupId)!, attempt = run.attempts.at(-1);
    if (!attempt) continue;
    for (const question of groupQuestions(group)) {
      const score = questionScore(question, attempt);
      if (score !== null && score >= question.maxScore) continue;
      review.push({
        groupId, questionId: question.id, level: group.level, kind: question.kind,
        reason: question.kind === 'choice' ? 'incorrect' : score === null ? 'unscored' : 'partial',
        answer: attempt.answers[question.id], score, maxScore: question.maxScore,
        attemptKind: attempt.kind, submittedAt: attempt.submittedAt,
        ...(own(attempt.mistakes, question.id) ? { mistake: attempt.mistakes[question.id] } : {}),
      });
    }
  }
  return review;
}

export function getLevelAdvice(current: TrainingProgress, level: number): TrainingLevelAdvice {
  const base: TrainingLevelAdvice = { level, status: 'insufficient', eligible: false, nextLevel: null, unitIds: [], objectivePercent: null, shortPercentByUnit: {}, blockers: [], message: '' };
  if (!Number.isInteger(level) || !trainingData.levels.some(item => item.id === level)) return { ...base, blockers: ['未知训练等级'], message: '请先选择表格中已有的训练等级。' };
  const clean = cleanTraining(current);
  const latest = trainingData.units.filter(unit => unit.level === level && clean.groups[unit.id]?.attempts[0])
    .map((unit, order) => ({ unit, first: clean.groups[unit.id].attempts[0], order }))
    .sort((left, right) => left.first.submittedAt.localeCompare(right.first.submittedAt) || left.order - right.order).slice(-3);
  base.unitIds = latest.map(item => item.unit.id);
  if (latest.length < 3) base.blockers.push(`同级不同单元的首次提交不足3个（当前${latest.length}个）`);
  let objectiveScore = 0, objectiveMax = 0;
  const unitObjective: number[] = [];
  for (const { unit, first } of latest) {
    const items = groupQuestions(unit), choice = items.filter(question => question.kind === 'choice'), short = items.filter(question => question.kind === 'short');
    const maximum = choice.reduce((sum, question) => sum + question.maxScore, 0);
    const earned = choice.reduce((sum, question) => sum + (questionScore(question, first) ?? 0), 0);
    objectiveScore += earned; objectiveMax += maximum;
    unitObjective.push(maximum ? earned / maximum * 100 : 0);
    if (Object.values(first.hints).some(count => count > 0)) base.blockers.push(`${unit.id}首次提交使用过提示`);
    const shortMaximum = short.reduce((sum, question) => sum + question.maxScore, 0);
    const shortScores = short.map(question => questionScore(question, first));
    const shortPercent = short.length > 0 && shortMaximum > 0 && shortScores.every(score => score !== null)
      ? shortScores.reduce<number>((sum, score) => sum + (score ?? 0), 0) / shortMaximum * 100 : null;
    base.shortPercentByUnit[unit.id] = shortPercent;
    if (shortPercent === null) base.blockers.push(`${unit.id}首次简答尚未逐点评分`);
    else if (shortPercent < 75) base.blockers.push(`${unit.id}首次简答自评不足75%`);
  }
  base.objectivePercent = objectiveMax > 0 ? objectiveScore / objectiveMax * 100 : null;
  if (base.objectivePercent === null) base.blockers.push('尚无可核对的首次客观题成绩');
  else if (base.objectivePercent < 80) base.blockers.push('最近同级单元首次客观题合计不足80%');
  const boundary = '这是所供训练方案的自查建议，不是正式能力测评；简答为自评，仍需老师判断，所有等级都可自主进入。';
  if (!base.blockers.length) {
    const next = trainingData.levels.find(item => item.id === level + 1);
    return { ...base, status: next ? 'ready' : 'terminal', eligible: true, nextLevel: next?.id ?? null,
      message: next ? `最近同级3个不同单元的首次无提示记录符合表内参考条件，可尝试L${next.id}，不自动升级或锁定。${boundary}` : `最近同级3个不同单元的首次无提示记录符合表内参考条件。L${level}已是本方案终级，可继续综合互证与探究，不生成下一等级。${boundary}` };
  }
  if (base.objectivePercent !== null && base.objectivePercent < 60) {
    base.status = 'review';
    const twice = unitObjective.length >= 2 && unitObjective.slice(-2).every(score => score < 60);
    const repeatedAdvice = twice ? level === 1
      ? '最近两个不同单元均低于60%；L1已是起始级，建议先用知识卡积累，增加提示后再练同级另一单元；不自动降级。'
      : '最近两个不同单元均低于60%，可考虑回前一级练习，之后再试；不自动降级。' : '';
    base.message = `目前首次客观题合计低于60%，建议先回原文复习积累和核心证据，按错因复习知识卡，再练同级另一单元。${repeatedAdvice}${boundary}`;
  } else if (base.objectivePercent !== null && base.objectivePercent < 80) {
    base.status = 'consolidate'; base.message = `目前首次客观题合计在60%至不足80%之间，建议同级巩固，补足证据与表达。${boundary}`;
  } else {
    base.message = `暂不能给出升阶建议：${base.blockers.join('；')}。复练用于订正，不覆盖首次记录，也不抵作新的单元。${boundary}`;
  }
  return base;
}
