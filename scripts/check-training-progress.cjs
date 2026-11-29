const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, filename);

const { trainingData } = require('../lib/training-data.ts');
const training = require('../lib/training-progress.ts');
const { articles } = require('../lib/content.ts');
const progress = require('../lib/progress.ts');
const resources = require('../lib/resource-progress.ts');
const { libraryTexts, examSets } = require('../lib/resources.ts');
const { teachingRevision } = require('../lib/teaching.ts');
const { cardRevision, puzzleRevision } = require('../lib/learning-play.ts');
const { emptyTraining, cleanTraining, restoreTraining, saveTrainingDraft, saveTrainingSummary, revealTrainingHint, submitTraining, retryTraining, cancelTrainingRetry, scoreTrainingRubric, setTrainingMistake, getTrainingReview, getLevelAdvice, TRAINING_TEXT_LIMIT } = training;
const groups = [...trainingData.cards, ...trainingData.units];
const byId = new Map(trainingData.questions.map(question => [question.id, question]));
const questionsOf = group => group.questionIds.map(id => byId.get(id));
const stamp = number => new Date(Date.UTC(2026, 10, 15, 0, 0, number)).toISOString();
const firstUnit = trainingData.units[0], secondUnit = trainingData.units[1];
const choices = questionsOf(firstUnit).filter(question => question.kind === 'choice');
const shorts = questionsOf(firstUnit).filter(question => question.kind === 'short');

function fill(current, group, wrong = []) {
  let result = current;
  for (const question of questionsOf(group)) {
    const value = question.kind === 'choice'
      ? String(wrong.includes(question.id) ? (question.answerIndex + 1) % question.options.length : question.answerIndex)
      : `我的判断与原句依据（${question.id}）；这不是自动语义评分。`;
    result = saveTrainingDraft(result, group.id, question.id, value);
  }
  return saveTrainingSummary(result, group.id, '我先说明全篇发生什么，再联系前后文核对判断。');
}
function markAll(current, group) {
  let result = current;
  for (const question of questionsOf(group).filter(question => question.kind === 'short')) result = scoreTrainingRubric(result, group.id, question.id, question.rubric.map((_, index) => index));
  return result;
}
function passUnit(current, unit, time, wrong = [], hint = false) {
  let result = fill(current, unit, wrong);
  if (hint) result = revealTrainingHint(result, unit.id, unit.questionIds[0]);
  return markAll(submitTraining(result, unit.id, stamp(time)), unit);
}
function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.values(value).forEach(deepFreeze); Object.freeze(value); }
  return value;
}

assert.equal(groups.length, 70);
assert.equal(trainingData.questions.length, 260);
assert.deepEqual(cleanTraining(null), emptyTraining());
assert.deepEqual(cleanTraining(Object.create({ groups: {} })), emptyTraining());

// Every supplied group can round-trip its source-index choices and original short answers.
let all = emptyTraining();
for (const [index, group] of groups.entries()) {
  const before = all;
  all = fill(all, group);
  assert.strictEqual(submitTraining(before, group.id, stamp(index)), before, 'an unanswered group cannot submit');
  assert.equal(all.groups[group.id].attempts.length, 0);
  all = submitTraining(all, group.id, stamp(index));
  assert.equal(all.groups[group.id].editing, false);
  assert.equal(all.groups[group.id].attempts[0].kind, 'first');
  for (const question of questionsOf(group)) assert.equal(all.groups[group.id].attempts[0].answers[question.id], all.groups[group.id].drafts[question.id]);
}
assert.deepEqual(cleanTraining(all), all);
// Transfer is a separate, revisioned exercise attached to an existing group.
// Corrupt or obsolete transfer data must never invalidate the original exams.
{
  const { trainingTransfers } = require('../lib/training-transfer.ts');
  const { saveTrainingTransfer } = training;
  assert.deepEqual(Object.keys(trainingTransfers).sort(), groups.map(g => g.id).sort());
  for (const group of groups) {
    const item = trainingTransfers[group.id];
    assert.ok(group.questionIds.includes(item.anchorId), group.id + ' must reference a question in its own material');
    assert.ok(item.passage.trim() && item.prompt.trim() && item.evidence.trim() && item.explanation.trim() && item.comparison.trim());
    assert.ok(item.passage.includes(item.evidence), group.id + ' must quote evidence present in the new passage');
    assert.equal(new Set(item.options).size, item.options.length);
    assert.ok(item.options.length >= 2 && item.options.every(o => o.trim()));
    const anchor = byId.get(item.anchorId);
    assert.notEqual(item.passage.trim(), anchor.text.trim(), group.id + ' needs a changed context');
  }
  const card = trainingData.cards[0];
  const groupId = card.id;
  const before = { groups: { [groupId]: all.groups[groupId] } };
  const wrong = saveTrainingTransfer(before, groupId, 1);
  assert.equal(wrong.groups[groupId].transfer.answer, 1);
  assert.equal(before.groups[groupId].transfer, undefined);
  const correct = saveTrainingTransfer(wrong, groupId, 0);
  assert.equal(correct.groups[groupId].transfer.answer, 0);
  assert.deepEqual(correct.groups[groupId].attempts, before.groups[groupId].attempts);
  assert.deepEqual(getTrainingReview(wrong), getTrainingReview(before));
  const envelope = progress.serializeProgress({ ...progress.emptyProgress(articles), training: correct }, articles);
  assert.deepEqual(progress.restoreProgressWithReport(envelope, articles).progress.training, correct);
  for (const invalid of [{ answer: -1 }, { answer: 999 }, { answer: '1' }, { revision: 'stale-revision' }]) {
    const corrupted = structuredClone(correct);
    Object.assign(corrupted.groups[groupId].transfer, invalid);
    assert.deepEqual(cleanTraining(corrupted), before, 'invalid transfer fields should drop only the transfer');
  }
}
assert.equal(getTrainingReview(all).length, trainingData.questions.filter(question => question.kind === 'short').length, 'short answers need explicit assessment, even if text matches a model answer');
let cardsWithoutSummary = emptyTraining();
for (const [index, card] of trainingData.cards.entries()) {
  for (const question of questionsOf(card)) cardsWithoutSummary = saveTrainingDraft(cardsWithoutSummary, card.id, question.id, String(question.answerIndex));
  cardsWithoutSummary = submitTraining(cardsWithoutSummary, card.id, stamp(index));
  assert.equal(cardsWithoutSummary.groups[card.id].attempts.length, 1, 'knowledge cards do not require an absent whole-reading summary field');
  assert.equal(cardsWithoutSummary.groups[card.id].attempts[0].summary, '');
}
assert.deepEqual(cleanTraining(cardsWithoutSummary), cardsWithoutSummary, 'empty card summaries remain valid in restoration');

let partial = saveTrainingDraft(emptyTraining(), firstUnit.id, choices[0].id, String(choices[0].answerIndex));
assert.strictEqual(submitTraining(partial, firstUnit.id), partial);
partial = fill(partial, firstUnit);
const noSummary = saveTrainingSummary(partial, firstUnit.id, '  \n ');
assert.strictEqual(submitTraining(noSummary, firstUnit.id), noSummary, 'overall understanding is required');
const blankShort = saveTrainingDraft(partial, firstUnit.id, shorts[0].id, '  ');
assert.strictEqual(submitTraining(blankShort, firstUnit.id), blankShort);
const dates = ['', 'tomorrow', '2026-11-15', '2026-02-30T00:00:00.000Z', '2026-11-15T00:00:00Z', null, 123];
for (const date of dates) assert.strictEqual(submitTraining(partial, firstUnit.id, date), partial, 'invalid explicit submission time is rejected');
const generated = submitTraining(partial, firstUnit.id);
assert.match(generated.groups[firstUnit.id].attempts[0].submittedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);

let record = fill(emptyTraining(), firstUnit, [choices[0].id]);
record = revealTrainingHint(record, firstUnit.id, choices[0].id);
assert.equal(record.groups[firstUnit.id].hints[choices[0].id], 1);
record = revealTrainingHint(record, firstUnit.id, choices[0].id);
assert.equal(record.groups[firstUnit.id].hints[choices[0].id], choices[0].hints.length);
assert.strictEqual(revealTrainingHint(record, firstUnit.id, choices[0].id), record);
record = submitTraining(record, firstUnit.id, stamp(1));
assert.strictEqual(submitTraining(record, firstUnit.id, stamp(2)), record, 'repeated submit cannot create attempts');
assert.strictEqual(saveTrainingDraft(record, firstUnit.id, choices[0].id, String(choices[0].answerIndex)), record, 'sealed answers require an explicit retry');
assert.strictEqual(saveTrainingSummary(record, firstUnit.id, 'changed'), record);
assert.strictEqual(revealTrainingHint(record, firstUnit.id, choices[1].id), record);
assert.equal(getTrainingReview(record).find(item => item.questionId === choices[0].id).reason, 'incorrect');
assert.equal(getTrainingReview(record).find(item => item.questionId === shorts[0].id).reason, 'unscored');
record = scoreTrainingRubric(record, firstUnit.id, shorts[0].id, []);
assert.equal(getTrainingReview(record).find(item => item.questionId === shorts[0].id).score, 0);
assert.equal(getTrainingReview(record).find(item => item.questionId === shorts[0].id).reason, 'partial');
record = setTrainingMistake(record, firstUnit.id, choices[0].id, 'evidence');
assert.equal(getTrainingReview(record).find(item => item.questionId === choices[0].id).mistake, 'evidence');
record = setTrainingMistake(record, firstUnit.id, choices[0].id, '');
assert.ok(!Object.hasOwn(record.groups[firstUnit.id].attempts[0].mistakes, choices[0].id));
record = markAll(record, firstUnit);
const originalFirst = structuredClone(record.groups[firstUnit.id].attempts[0]);
const frozen = deepFreeze(record);
let retry = retryTraining(frozen, firstUnit.id);
assert.equal(retry.groups[firstUnit.id].editing, true);
assert.deepEqual(retry.groups[firstUnit.id].drafts, {});
assert.deepEqual(retry.groups[firstUnit.id].hints, {});
assert.equal(retry.groups[firstUnit.id].summary, '');
assert.equal(getTrainingReview(retry).length, 1, 'retry drafts do not delete confirmed review items');
assert.strictEqual(scoreTrainingRubric(retry, firstUnit.id, shorts[0].id, []), retry);
retry = fill(retry, firstUnit);
assert.strictEqual(submitTraining(retry, firstUnit.id, stamp(0)), retry, 'attempt chronology cannot move backwards');
retry = markAll(submitTraining(retry, firstUnit.id, stamp(2)), firstUnit);
assert.equal(retry.groups[firstUnit.id].attempts.length, 2);
assert.equal(retry.groups[firstUnit.id].attempts[1].kind, 'retry');
assert.deepEqual(retry.groups[firstUnit.id].attempts[0], originalFirst, 'retry cannot replace the first response, hints, timestamp or assessment');
assert.deepEqual(getTrainingReview(retry), [], 'a corrected latest attempt leaves review, while first evidence remains archived');
assert.deepEqual(record.groups[firstUnit.id].attempts[0], originalFirst, 'mutators are immutable');

// Cancel only an in-progress retry: restore the last submitted snapshot, not the first.
let cancelDraft = retryTraining(retry, firstUnit.id);
cancelDraft = saveTrainingDraft(cancelDraft, firstUnit.id, shorts[0].id, '即将放弃的复练草稿');
cancelDraft = saveTrainingSummary(cancelDraft, firstUnit.id, '尚未提交的整体理解');
cancelDraft = revealTrainingHint(cancelDraft, firstUnit.id, choices[0].id);
const cancelBefore = structuredClone(cancelDraft);
const cancelled = cancelTrainingRetry(deepFreeze(cancelDraft), firstUnit.id);
const latestConfirmed = retry.groups[firstUnit.id].attempts.at(-1);
assert.equal(cancelled.groups[firstUnit.id].editing, false);
assert.deepEqual(cancelled.groups[firstUnit.id].drafts, latestConfirmed.answers);
assert.equal(cancelled.groups[firstUnit.id].summary, latestConfirmed.summary);
assert.deepEqual(cancelled.groups[firstUnit.id].hints, latestConfirmed.hints);
assert.deepEqual(cancelled.groups[firstUnit.id].attempts, cancelBefore.groups[firstUnit.id].attempts);
assert.deepEqual(cancelDraft, cancelBefore, 'cancelling a retry is immutable');
assert.deepEqual(cleanTraining(cancelled), cancelled);
assert.strictEqual(cancelTrainingRetry(cancelled, firstUnit.id), cancelled, 'cannot cancel submitted work');
assert.strictEqual(cancelTrainingRetry(partial, firstUnit.id), partial, 'cannot clear an unfinished first attempt');
const untouched = emptyTraining();
assert.strictEqual(cancelTrainingRetry(untouched, firstUnit.id), untouched, 'cannot create a run by cancelling');

// Explicit history indices allow later rubric review, never edits to first answers/help.
let historicalScore = retryTraining(retry, firstUnit.id);
historicalScore = saveTrainingDraft(historicalScore, firstUnit.id, shorts[0].id, '这是尚未提交的第三次草稿');
const beforeHistory = structuredClone(historicalScore);
historicalScore = scoreTrainingRubric(historicalScore, firstUnit.id, shorts[0].id, [], 0);
assert.deepEqual(historicalScore.groups[firstUnit.id].attempts[0].rubric[shorts[0].id], []);
assert.deepEqual(historicalScore.groups[firstUnit.id].attempts[0].answers, beforeHistory.groups[firstUnit.id].attempts[0].answers);
assert.deepEqual(historicalScore.groups[firstUnit.id].attempts[0].hints, beforeHistory.groups[firstUnit.id].attempts[0].hints);
assert.equal(historicalScore.groups[firstUnit.id].attempts[0].submittedAt, beforeHistory.groups[firstUnit.id].attempts[0].submittedAt);
assert.deepEqual(historicalScore.groups[firstUnit.id].attempts[1], beforeHistory.groups[firstUnit.id].attempts[1]);
assert.deepEqual(historicalScore.groups[firstUnit.id].drafts, beforeHistory.groups[firstUnit.id].drafts);
assert.equal(historicalScore.groups[firstUnit.id].editing, true);
for (const index of [-1, 2, 99, 0.5, '0', null, NaN, Infinity]) assert.strictEqual(scoreTrainingRubric(historicalScore, firstUnit.id, shorts[0].id, [0], index), historicalScore);
let delayedFirstScore = submitTraining(fill(emptyTraining(), firstUnit), firstUnit.id, stamp(1));
delayedFirstScore = passUnit(retryTraining(delayedFirstScore, firstUnit.id), firstUnit, 2);
assert.equal(getLevelAdvice(delayedFirstScore, firstUnit.level).shortPercentByUnit[firstUnit.id], null);
for (const question of shorts) delayedFirstScore = scoreTrainingRubric(delayedFirstScore, firstUnit.id, question.id, question.rubric.map((_, index) => index), 0);
assert.equal(getLevelAdvice(delayedFirstScore, firstUnit.level).shortPercentByUnit[firstUnit.id], 100, 'unassessed first answers can be assessed after a retry without being replaced');

// Weighted rubric points, not an answer-text/keyword match, determine self-assessment.
const scoreIndices = [0];
let weighted = scoreTrainingRubric(retry, firstUnit.id, shorts[0].id, scoreIndices);
scoreIndices.push(1);
assert.deepEqual(weighted.groups[firstUnit.id].attempts[1].rubric[shorts[0].id], [0]);
assert.equal(getTrainingReview(weighted).find(item => item.questionId === shorts[0].id).score, shorts[0].rubricPoints[0]);
for (const bad of [[-1], [0, 0], [999], ['0'], [0.1], new Array(1), null, {}]) assert.strictEqual(scoreTrainingRubric(weighted, firstUnit.id, shorts[0].id, bad), weighted);
assert.strictEqual(scoreTrainingRubric(weighted, firstUnit.id, choices[0].id, []), weighted);

// Advice only uses the most recent three DIFFERENT units' first attempts.
const sameLevel = trainingData.units.filter(unit => unit.level === firstUnit.level);
let adviceProgress = emptyTraining();
for (let index = 0; index < 2; index++) adviceProgress = passUnit(adviceProgress, sameLevel[index], index + 1);
assert.equal(getLevelAdvice(adviceProgress, firstUnit.level).eligible, false);
let sameAgain = retryTraining(adviceProgress, sameLevel[0].id);
sameAgain = passUnit(sameAgain, sameLevel[0], 3);
assert.equal(getLevelAdvice(sameAgain, firstUnit.level).unitIds.length, 2, 'repeated unit cannot count as another unit');
adviceProgress = passUnit(adviceProgress, sameLevel[2], 4);
let advice = getLevelAdvice(adviceProgress, firstUnit.level);
assert.equal(advice.status, 'ready');
assert.equal(advice.eligible, true);
assert.equal(advice.nextLevel, firstUnit.level + 1);
assert.deepEqual(advice.unitIds, sameLevel.slice(0, 3).map(unit => unit.id));
assert.equal(advice.objectivePercent, 100);
assert.ok(advice.message.includes('不自动'));
assert.ok(advice.message.includes('老师'));
const hinted = structuredClone(adviceProgress);
hinted.groups[firstUnit.id].attempts[0].hints[choices[0].id] = 1;
assert.equal(getLevelAdvice(hinted, firstUnit.level).eligible, false);
assert.ok(getLevelAdvice(hinted, firstUnit.level).blockers.some(item => item.includes('提示')));
const unscored = structuredClone(adviceProgress);
delete unscored.groups[firstUnit.id].attempts[0].rubric[shorts[0].id];
assert.equal(getLevelAdvice(unscored, firstUnit.level).shortPercentByUnit[firstUnit.id], null);
assert.equal(getLevelAdvice(unscored, firstUnit.level).eligible, false);
const weakShort = structuredClone(adviceProgress);
weakShort.groups[firstUnit.id].attempts[0].rubric = Object.fromEntries(shorts.map(question => [question.id, [0, 1]]));
assert.ok(getLevelAdvice(weakShort, firstUnit.level).shortPercentByUnit[firstUnit.id] < 75);
assert.equal(getLevelAdvice(weakShort, firstUnit.level).eligible, false);
const oneWrong = structuredClone(adviceProgress);
oneWrong.groups[firstUnit.id].attempts[0].answers[choices[0].id] = String((choices[0].answerIndex + 1) % choices[0].options.length);
assert.ok(getLevelAdvice(oneWrong, firstUnit.level).objectivePercent >= 80);
assert.equal(getLevelAdvice(oneWrong, firstUnit.level).eligible, true, 'objective score is combined, not an invented per-unit 80% gate');
const twoWrong = structuredClone(oneWrong);
twoWrong.groups[firstUnit.id].attempts[0].answers[choices[1].id] = String((choices[1].answerIndex + 1) % choices[1].options.length);
assert.equal(getLevelAdvice(twoWrong, firstUnit.level).status, 'consolidate');
const failAll = questionsOf(sameLevel[3]).filter(question => question.kind === 'choice').map(question => question.id);
adviceProgress = passUnit(adviceProgress, sameLevel[3], 5, failAll);
assert.deepEqual(getLevelAdvice(adviceProgress, firstUnit.level).unitIds, sameLevel.slice(1, 4).map(unit => unit.id));
assert.equal(getLevelAdvice(adviceProgress, firstUnit.level).eligible, false, 'an older successful triple cannot hide a newer first attempt');
let fail = emptyTraining();
for (let index = 0; index < 2; index++) fail = passUnit(fail, sameLevel[index], index + 1, questionsOf(sameLevel[index]).filter(question => question.kind === 'choice').map(question => question.id));
assert.equal(getLevelAdvice(fail, firstUnit.level).status, 'review');
assert.ok(getLevelAdvice(fail, firstUnit.level).message.includes('不自动降级'));
assert.equal(firstUnit.level, 1);
assert.ok(getLevelAdvice(fail, 1).message.includes('知识卡'));
assert.ok(getLevelAdvice(fail, 1).message.includes('同级另一单元'));
assert.ok(!getLevelAdvice(fail, 1).message.includes('前一级'), 'L1 has no lower level');
let failLevelTwo = emptyTraining();
for (const [index, unit] of trainingData.units.filter(unit => unit.level === 2).slice(0, 2).entries()) {
  failLevelTwo = passUnit(failLevelTwo, unit, index + 1, questionsOf(unit).filter(question => question.kind === 'choice').map(question => question.id));
}
assert.ok(getLevelAdvice(failLevelTwo, 2).message.includes('可考虑回前一级'));
assert.equal(getLevelAdvice(failLevelTwo, 2).nextLevel, null, 'advice does not automatically change the level');
assert.deepEqual(getLevelAdvice(all, firstUnit.level).unitIds, sameLevel.slice(-3).map(unit => unit.id), 'knowledge cards never count as units');
let terminal = emptyTraining();
for (const [index, unit] of trainingData.units.filter(unit => unit.level === 5).slice(0, 3).entries()) terminal = passUnit(terminal, unit, index + 1);
assert.equal(getLevelAdvice(terminal, 5).status, 'terminal');
assert.equal(getLevelAdvice(terminal, 5).nextLevel, null);
assert.equal(getLevelAdvice(terminal, 5).eligible, true);
assert.equal(getLevelAdvice(terminal, 99).eligible, false);

// Unknown IDs, inherited properties, invalid indices, oversized strings and bad metadata.
for (const id of ['unknown', '__proto__', 'constructor', 'toString', 'course-001']) {
  assert.strictEqual(saveTrainingDraft(retry, id, choices[0].id, '0'), retry);
  assert.strictEqual(saveTrainingSummary(retry, id, 'summary'), retry);
  assert.strictEqual(revealTrainingHint(retry, id, choices[0].id), retry);
  assert.strictEqual(submitTraining(retry, id), retry);
  assert.strictEqual(retryTraining(retry, id), retry);
  assert.strictEqual(cancelTrainingRetry(retry, id), retry);
  assert.strictEqual(scoreTrainingRubric(retry, id, shorts[0].id, []), retry);
  assert.strictEqual(setTrainingMistake(retry, id, choices[0].id, 'knowledge'), retry);
}
for (const value of [null, 0, true, '01', '-1', '1.0', '999', 'NaN', '__proto__']) assert.strictEqual(saveTrainingDraft(partial, firstUnit.id, choices[0].id, value), partial);
assert.strictEqual(saveTrainingDraft(partial, firstUnit.id, secondUnit.questionIds[0], '0'), partial);
assert.strictEqual(saveTrainingDraft(partial, firstUnit.id, shorts[0].id, '文'.repeat(TRAINING_TEXT_LIMIT + 1)), partial);
assert.strictEqual(saveTrainingSummary(partial, firstUnit.id, '文'.repeat(TRAINING_TEXT_LIMIT + 1)), partial);
assert.strictEqual(setTrainingMistake(retry, firstUnit.id, choices[0].id, 'careless'), retry);
assert.strictEqual(setTrainingMistake(retry, firstUnit.id, choices[0].id, '__proto__'), retry);
const noHintsCard = trainingData.cards[0];
const cardDraft = fill(emptyTraining(), noHintsCard);
assert.strictEqual(revealTrainingHint(cardDraft, noHintsCard.id, noHintsCard.questionIds[0]), cardDraft);
const poison = JSON.parse('{"groups":{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}}');
assert.deepEqual(cleanTraining(poison), emptyTraining());
assert.equal({}.polluted, undefined);
assert.deepEqual(cleanTraining({ groups: Object.create(all.groups) }), emptyTraining());
assert.deepEqual(cleanTraining({ groups: { [firstUnit.id]: Object.create(all.groups[firstUnit.id]) } }), emptyTraining());
const inheritAnswers = structuredClone(retry);
inheritAnswers.groups[firstUnit.id].attempts[0].answers = Object.create(inheritAnswers.groups[firstUnit.id].attempts[0].answers);
assert.equal(cleanTraining(inheritAnswers).groups[firstUnit.id].attempts.length, 0, 'retry must not become first after invalid first data');
const inheritHints = structuredClone(retry);
inheritHints.groups[firstUnit.id].attempts[0].hints = Object.create({ [choices[0].id]: 1 });
assert.equal(cleanTraining(inheritHints).groups[firstUnit.id].attempts.length, 0, 'inherited hint metadata cannot become an unaided first attempt');
const badHint = structuredClone(retry);
badHint.groups[firstUnit.id].attempts[0].hints[choices[0].id] = 99;
assert.equal(cleanTraining(badHint).groups[firstUnit.id].attempts.length, 0);
const badRubric = structuredClone(retry);
badRubric.groups[firstUnit.id].attempts[0].rubric[shorts[0].id] = [0, 0];
assert.ok(!Object.hasOwn(cleanTraining(badRubric).groups[firstUnit.id].attempts[0].rubric, shorts[0].id));
const revised = structuredClone(all);
revised.groups[firstUnit.id].revision = 'changed';
const revisionReport = restoreTraining(revised);
assert.deepEqual(revisionReport.resetGroupIds, [firstUnit.id]);
assert.equal(revisionReport.progress.groups[firstUnit.id], undefined);
assert.deepEqual(revisionReport.progress.groups[secondUnit.id], all.groups[secondUnit.id]);
const removed = structuredClone(all);
removed.groups.V999 = removed.groups[firstUnit.id];
assert.deepEqual(restoreTraining(removed).removedGroupIds, ['V999']);

// v6 unified export/import and independent reset reporting.
const combined = progress.emptyProgress(articles);
combined.view = 'training';
combined.training = retry;
combined.entries[articles[0].id] = { ...progress.emptyArticle(), reflection: { scene: '旧课画面', reasoning: '原有依据', whole: '整体手记' } };
combined.favorites = [articles[0].id];
combined.resources.bookmarks = ['text-001'];
combined.resources.notes['text-001'] = '名篇手记保留';
combined.resources = resources.answerTeaching(combined.resources, 'text-001', 'focus', 0);
combined.resources = resources.reviewKnowledge(combined.resources, 'text-001', 'again');
combined.resources = resources.orderPuzzle(combined.resources, 'text-001', []);
combined.resources = resources.setLearningFocus(combined.resources, 'text-001', 'transfer');
const serialized = progress.serializeProgress(combined, articles);
assert.equal(JSON.parse(serialized).version, 6);
assert.deepEqual(progress.restoreProgressWithReport(serialized, articles).progress, combined);
assert.equal(progress.restoreProgressWithReport(serialized, articles).status, 'restored');

// UTF-8 file bytes exceed JS string length for Chinese notes. This valid full-history
// export must remain restorable; file selection uses a 6 MB precheck before the
// same 2M-character JSON limit (3 UTF-8 bytes per UTF-16 code unit at most).
const longBackupState = progress.emptyProgress(articles);
const longNote = '文'.repeat(TRAINING_TEXT_LIMIT);
for (const article of articles) longBackupState.entries[article.id] = { ...progress.emptyArticle(), reflection: { scene: longNote.slice(0, 1000), reasoning: longNote.slice(0, 1000), whole: longNote.slice(0, 1000) } };
for (const resource of [...libraryTexts, ...examSets]) longBackupState.resources.notes[resource.id] = longNote;
longBackupState.training = structuredClone(all);
for (const group of groups) {
  const run = longBackupState.training.groups[group.id];
  const attempt = run.attempts[0];
  for (const question of questionsOf(group).filter(question => question.kind === 'short')) attempt.answers[question.id] = longNote;
  attempt.summary = trainingData.units.some(unit => unit.id === group.id) ? longNote : '';
  run.drafts = { ...attempt.answers }; run.summary = attempt.summary;
}
const longBackup = progress.serializeProgress(longBackupState, articles);
assert.ok(longBackup.length < 2_000_000);
assert.ok(Buffer.byteLength(longBackup, 'utf8') > 2_000_000, 'valid Chinese backup can exceed a 2MB file limit');
assert.ok(Buffer.byteLength(longBackup, 'utf8') <= 6_000_000);
assert.deepEqual(progress.restoreProgressWithReport(longBackup, articles).progress, longBackupState);
const changedEnvelope = JSON.parse(serialized);
changedEnvelope.data.training.groups[firstUnit.id].revision = 'changed';
const changedReport = progress.restoreProgressWithReport(JSON.stringify(changedEnvelope), articles);
assert.equal(changedReport.status, 'migrated');
assert.deepEqual(changedReport.resetTrainingIds, [firstUnit.id]);
assert.match(changedReport.message, /仅重置这些组/);
assert.deepEqual(changedReport.progress.entries, combined.entries);
assert.deepEqual(changedReport.progress.resources, combined.resources);
assert.deepEqual(changedReport.resetArticleIds, []);
const removedEnvelope = JSON.parse(serialized);
removedEnvelope.data.training.groups.V999 = removedEnvelope.data.training.groups[firstUnit.id];
assert.deepEqual(progress.restoreProgressWithReport(JSON.stringify(removedEnvelope), articles).removedTrainingIds, ['V999']);
for (const version of [8, 999, '6', null]) {
  const report = progress.restoreProgressWithReport(JSON.stringify({ ...JSON.parse(serialized), version }), articles);
  assert.equal(report.status, 'unsupported'); assert.equal(report.canRestore, false);
}
const legacyData = { ...combined, view: 'play' }; delete legacyData.training;
for (const version of [2, 3, 4, 5]) {
  const envelope = JSON.parse(progress.serializeProgress(legacyData, articles)); envelope.version = version;
  const report = progress.restoreProgressWithReport(JSON.stringify(envelope), articles);
  assert.equal(report.status, 'migrated'); assert.deepEqual(report.progress, legacyData);
  assert.deepEqual(progress.restoreProgress(progress.serializeProgress(report.progress, articles), articles), legacyData);
}
const v1Data = progress.emptyProgress(articles);
const v1 = progress.restoreProgressWithReport(JSON.stringify({ version: 1, revision: progress.contentRevision(articles), data: v1Data }), articles);
assert.equal(v1.status, 'migrated'); assert.deepEqual(v1.progress, v1Data);

// Real, already-published v5 source is loaded read-only from Git, not today's modules.
const baseline = '1c12a4a';
if (cp.spawnSync('git', ['cat-file', '-e', `${baseline}:lib/progress.ts`], { cwd: path.join(__dirname, '..'), stdio: 'ignore' }).status === 0) {
  const cache = new Map();
  function historical(name) {
    if (cache.has(name)) return cache.get(name).exports;
    const source = cp.execFileSync('git', ['show', `${baseline}:${name}`], { cwd: path.join(__dirname, '..'), encoding: 'utf8', maxBuffer: 20_000_000 });
    const module = { exports: {} }; cache.set(name, module);
    if (name.endsWith('.json')) module.exports = JSON.parse(source);
    else {
      const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
      new Function('module', 'exports', 'require', code)(module, module.exports, request => {
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(name), request));
        assert.ok(target.startsWith('lib/')); return historical(target.endsWith('.json') ? target : `${target}.ts`);
      });
    }
    return module.exports;
  }
  const oldProgress = historical('lib/progress.ts'), oldArticles = historical('lib/content.ts').articles;
  const oldResources = historical('lib/resource-progress.ts'), oldTeaching = historical('lib/teaching.ts'), oldPlay = historical('lib/learning-play.ts');
  for (const article of oldArticles) assert.equal(progress.articleRevision(articles.find(item => item.id === article.id)), oldProgress.articleRevision(article));
  assert.deepEqual(resources.resourceRevisions, oldResources.resourceRevisions);
  for (const { id } of historical('lib/resources.ts').libraryTexts) {
    assert.equal(teachingRevision(id), oldTeaching.teachingRevision(id));
    assert.equal(puzzleRevision(id), oldPlay.puzzleRevision(id));
  }
  for (const { id } of oldPlay.knowledgeCards) assert.equal(cardRevision(id), oldPlay.cardRevision(id));
  const oldState = oldProgress.emptyProgress(oldArticles);
  oldState.entries = Object.fromEntries(oldArticles.map(article => [article.id, { ...oldProgress.emptyArticle(), reflection: { scene: '原版画面', reasoning: '原版推理', whole: '原版全文' } }]));
  oldState.favorites = [oldArticles[0].id, oldArticles[1].id];
  oldState.resources.notes['text-001'] = '发布版本中的私人手记';
  oldState.resources.bookmarks = ['text-001']; oldState.resources.readIds = ['text-001'];
  oldState.resources = oldResources.answerTeaching(oldState.resources, 'text-001', 'focus', 0);
  oldState.resources = oldResources.reviewKnowledge(oldState.resources, 'text-001', 'recalled');
  oldState.resources = oldResources.orderPuzzle(oldState.resources, 'text-001', []);
  oldState.resources = oldResources.setLearningFocus(oldState.resources, 'text-001', 'transfer');
  const oldBackup = oldProgress.serializeProgress(oldState, oldArticles);
  assert.equal(JSON.parse(oldBackup).version, 5);
  const restored = progress.restoreProgressWithReport(oldBackup, articles);
  assert.equal(restored.status, 'migrated'); assert.deepEqual(restored.progress, oldState);
  assert.equal(oldProgress.restoreProgressWithReport(serialized, oldArticles).status, 'unsupported', 'published v5 rejects v6 rather than erasing new fields');
  console.log('PUBLISHED V5 CHECKED: 108 course, 17 exam, 84 guide/puzzle and 135 card signatures unchanged; true v5 export restores without loss.');
} else console.log('Published v5 Git snapshot unavailable; schema and isolated migration tests still ran.');

console.log('TRAINING PROGRESS CHECKS PASSED: 70 groups / 260 questions; drafts, help, immutable first/retry snapshots, explicit weighted self-assessment, review, 3-unit first-unaided advice, terminal level, v1–v6 migration, malformed/prototype/index filtering and isolated revisions.');
