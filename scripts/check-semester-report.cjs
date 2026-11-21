const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { test } = require('node:test');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true };
for (const ext of ['.ts', '.tsx']) {
  require.extensions[ext] = (mod, filename) => mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions }).outputText, filename);
}
require.extensions['.css'] = () => {};
const originalRequire = Module.prototype.require;
Module.prototype.require = function (request) {
  if (request.startsWith('@cloudbase/')) throw new Error('This test must not use a live SDK');
  return originalRequire.call(this, request.startsWith('@/') ? path.join(__dirname, '..', request.slice(2)) : request);
};

const { articles } = require('../lib/content.ts');
const { emptyArticle, emptyWord, emptyProgress, serializeProgress, restoreProgressWithReport } = require('../lib/progress.ts');
const { chinaDate, termKeyForDay, recordTermActivity } = require('../lib/term-activity.ts');
const { buildSemesterReport, listSemesterKeys } = require('../lib/semester-report.ts');
const { buildMistakeNotebook } = require('../lib/mistake-notebook.ts');
const { orderOptions } = require('../lib/option-order.ts');
const { libraryTexts, examSets } = require('../lib/resources.ts');
const { examPractice } = require('../lib/exam-practice.ts');
const { trainingData } = require('../lib/training-data.ts');
const { trainingOptionFeedback } = require('../lib/training-option-feedback.ts');
const { emptyTraining, saveTrainingSummary, saveTrainingDraft, submitTraining, retryTraining, revealTrainingHint, scoreTrainingRubric } = require('../lib/training-progress.ts');

const fresh = () => emptyProgress(articles);
const article = articles.find(a => a.notes.some(note => note.category === '积累') && a.notes.some(note => note.category === '推理'));
const accumulation = article.notes.find(note => note.category === '积累');
const inference = article.notes.find(note => note.category === '推理');
const term = '2026-autumn';
const dayOne = new Date('2026-09-01T02:00:00.000Z');
const dayTwo = new Date('2026-09-02T02:00:00.000Z');
const change = (before, after, when = dayOne) => recordTermActivity(before, after, articles, when);

function withCourse(progress, entry, lesson = article) {
  return { ...progress, entries: { ...progress.entries, [lesson.id]: entry } };
}

function finishedEntry() {
  return { ...emptyArticle(), answers: Object.fromEntries(article.questions.map((_, i) => [i, 0])), completed: true, stage: 'result' };
}

function reorderedCourseQuestion() {
  for (const course of articles) {
    for (const [index, courseQ] of course.questions.entries()) {
      const shown = orderOptions(courseQ.options, courseQ.correctIndex, course.id + '-q' + index);
      if (courseQ.correctIndex !== shown.correctIndex) return { course, index, courseQ, shown };
    }
  }
  throw new Error('Fixture requires a course question with a reordered correct answer');
}

test('China school terms change at local midnight on February 1 and September 1', () => {
  const cases = [
    ['2026-01-31T15:59:59.999Z', '2026-01-31', '2025-autumn'],
    ['2026-01-31T16:00:00.000Z', '2026-02-01', '2026-spring'],
    ['2026-08-31T15:59:59.999Z', '2026-08-31', '2026-spring'],
    ['2026-08-31T16:00:00.000Z', '2026-09-01', '2026-autumn'],
    ['2026-12-31T16:00:00.000Z', '2027-01-01', '2026-autumn'],
    ['2028-02-28T16:00:00.000Z', '2028-02-29', '2028-spring'],
  ];
  for (const [iso, date, termKey] of cases) {
    assert.equal(chinaDate(new Date(iso)), date);
    assert.equal(termKeyForDay(date), termKey);
  }
});

test('opening, restoring and viewing undated legacy work do not create term activity', () => {
  const old = withCourse(fresh(), finishedEntry());
  const restored = restoreProgressWithReport(serializeProgress(old, articles), articles);
  assert.equal(restored.canRestore, true);
  const opened = change(restored.progress, { ...restored.progress, view: 'study' });
  assert.equal(opened.termActivity, undefined);
  const report = buildSemesterReport(opened, term);
  assert.equal(report.learningDays, 0);
  assert.equal(report.completedCourses, 0);
  assert.equal(report.courseAnswers, 0);
});

test('confirmed work is distinct per term and can recognize an active second day', () => {
  const before = fresh();
  const entry = finishedEntry();
  entry.words[accumulation.id] = { ...emptyWord(), revealed: true };
  entry.words[inference.id] = { ...emptyWord(), revealed: true };
  const exam = examSets.find(set => examPractice[set.id]?.length);
  const question = examPractice[exam.id][0];
  const done = change(before, {
    ...withCourse(before, entry),
    resources: { ...before.resources, readIds: [libraryTexts[0].id], examAnswers: { [exam.id]: { [question.id]: 0 } } },
  });
  const firstReport = buildSemesterReport(done, term);
  assert.equal(firstReport.learningDays, 1);
  assert.equal(firstReport.completedCourses, 1);
  assert.equal(firstReport.courseAnswers, article.questions.length);
  assert.equal(firstReport.accumulationWords, 1);
  assert.equal(firstReport.inferenceWords, 0, 'revealing meaning does not check evidence');
  assert.equal(firstReport.readResources, 1);
  assert.equal(firstReport.examAnswers, 1);
  const revised = withCourse(done, {
    ...entry, answers: { ...entry.answers, 0: 1 },
    words: { ...entry.words, [inference.id]: { ...entry.words[inference.id], evidence: inference.evidenceAnswer, checked: true } },
  });
  const second = change(done, revised, dayTwo);
  const report = buildSemesterReport(second, term);
  assert.equal(report.learningDays, 2);
  assert.equal(report.inferenceWords, 1);
  assert.equal(report.courseAnswers, firstReport.courseAnswers);
  assert.deepEqual(buildSemesterReport(change(second, second), term), report);
  const restored = restoreProgressWithReport(serializeProgress(second, articles), articles);
  assert.equal(restored.canRestore, true);
  assert.deepEqual(buildSemesterReport(restored.progress, term), report);
  assert.equal(buildSemesterReport(restored.progress, '2026-spring').learningDays, 0);
  assert.equal(before.termActivity, undefined, 'recording is immutable');
});

test('import filters unknown identifiers and out-of-term days without inventing records', () => {
  const base = fresh();
  const original = change(base, withCourse(base, finishedEntry()));
  const json = JSON.parse(serializeProgress(original, articles));
  const activity = json.data.termActivity[term];
  activity.days.push('2026-09-01', '2026-02-29', '2025-09-01', '2026-11-31', '2027-02-01');
  activity.completedCourses.push('nonexistent-course', article.id);
  activity.courseAnswers.push(article.id + ':999', '__proto__');
  Object.defineProperty(json.data.termActivity, '__proto__', { enumerable: true, value: activity });
  const restored = restoreProgressWithReport(JSON.stringify(json), articles);
  assert.equal(restored.canRestore, true);
  assert.deepEqual(restored.progress.termActivity[term], original.termActivity[term]);
  assert.equal(Object.hasOwn(restored.progress.termActivity, '__proto__'), false);
});

test('each term keeps the latest marking and a reviewable wrong option across corrections, resets and backups', () => {
  const { course, index, courseQ, shown } = reorderedCourseQuestion();
  const exam = examSets.find(set => examPractice[set.id]?.length);
  const examQ = examPractice[exam.id][0];
  const c = course.id + ':' + index, e = exam.id + ':' + examQ.id;
  const courseWrong = courseQ.correctIndex, examWrong = (examQ.correctIndex + 1) % examQ.options.length;
  function select(prev, courseChoice, examChoice) {
    const entry = { ...emptyArticle(), answers: courseChoice === undefined ? {} : { [index]: courseChoice } };
    const examAnswers = examChoice === undefined ? {} : { [exam.id]: { [examQ.id]: examChoice } };
    return { ...withCourse(prev, entry, course), resources: { ...prev.resources, examAnswers } };
  }
  const old = fresh();
  const lastDay = new Date('2026-08-31T15:59:59.999Z');
  const spring = change(old, select(old, courseWrong, examWrong), lastDay);
  const springActivity = spring.termActivity['2026-spring'];
  assert.deepEqual(springActivity.courseOutcomes, { [c]: false });
  assert.deepEqual(springActivity.examOutcomes, { [e]: false });
  assert.deepEqual(springActivity.courseMistakes, { [c]: courseWrong });
  assert.deepEqual(springActivity.examMistakes, { [e]: examWrong });
  const first = change(spring, select(spring, shown.correctIndex, examQ.correctIndex), dayOne);
  const oldReport = buildSemesterReport(first, '2026-spring');
  assert.deepEqual(oldReport.courseResults, { checked: 1, correct: 0 });
  assert.deepEqual(oldReport.examResults, { checked: 1, correct: 0 });
  assert.deepEqual(first.termActivity[term].courseOutcomes, { [c]: true });
  assert.deepEqual(first.termActivity[term].examOutcomes, { [e]: true });
  assert.deepEqual(first.termActivity[term].courseMistakes, { [c]: courseWrong });
  assert.deepEqual(first.termActivity[term].examMistakes, { [e]: examWrong });
  const newCourseWrong = (shown.correctIndex + 1) % shown.options.length;
  const newExamWrong = (examQ.correctIndex + examQ.options.length - 1) % examQ.options.length;
  const revised = change(first, select(first, newCourseWrong, newExamWrong), dayTwo);
  assert.deepEqual(revised.termActivity[term].courseMistakes, { [c]: newCourseWrong });
  assert.deepEqual(revised.termActivity[term].examMistakes, { [e]: newExamWrong });
  const corrected = change(revised, select(revised, shown.correctIndex, examQ.correctIndex), dayTwo);
  assert.deepEqual(buildMistakeNotebook(corrected, articles), []);
  const archive = buildMistakeNotebook(corrected, articles, true);
  assert.equal(archive.length, 2);
  const archivedCourse = archive.find(item => item.source === 'course');
  assert.equal(archivedCourse.corrected, true);
  assert.equal(archivedCourse.answer, shown.options[newCourseWrong]);
  assert.equal(archivedCourse.reference, shown.options[shown.correctIndex]);
  const archivedExam = archive.find(item => item.source === 'exam');
  assert.equal(archivedExam.corrected, true);
  assert.equal(archivedExam.answer, examQ.options[newExamWrong]);
  assert.equal(archivedExam.reference, examQ.options[examQ.correctIndex]);
  const reset = change(corrected, select(corrected), new Date('2026-09-03T04:00:00Z'));
  const { progress } = restoreProgressWithReport(serializeProgress(reset, articles), articles);
  assert.deepEqual(progress.termActivity, corrected.termActivity);
  assert.deepEqual(progress.termActivity['2026-spring'], springActivity);
  assert.deepEqual(progress.termActivity[term].courseAnswers, [c]);
  assert.deepEqual(progress.termActivity[term].examAnswers, [e]);
  assert.deepEqual(progress.termActivity[term].days, ['2026-09-01', '2026-09-02']);
  assert.deepEqual(progress.termActivity[term].courseMistakes, { [c]: newCourseWrong });
  assert.deepEqual(progress.termActivity[term].examMistakes, { [e]: newExamWrong });
  assert.deepEqual(progress.termActivity[term].courseOutcomes, { [c]: true });
  assert.deepEqual(progress.termActivity[term].examOutcomes, { [e]: true });
  const restoredCurrent = buildSemesterReport(progress, term);
  assert.deepEqual(restoredCurrent.courseResults, { checked: 1, correct: 1 });
  assert.deepEqual(restoredCurrent.examResults, { checked: 1, correct: 1 });
  assert.deepEqual(buildSemesterReport(progress, '2026-spring'), oldReport);

  // The first recorded interaction may correct an undated answer imported from an older release.
  const legacy = select(old, courseWrong, examWrong);
  assert.equal(legacy.termActivity, undefined);
  const dated = change(legacy, select(legacy, shown.correctIndex, examQ.correctIndex));
  assert.deepEqual(dated.termActivity[term], first.termActivity[term]);
  assert.deepEqual(Object.keys(dated.termActivity), [term]);
});

test('revising a course or an exam drops its saved marking and wrong choice even when the current answers were cleared', () => {
  const courses = articles.slice(0, 2), exams = examSets.filter(set => examPractice[set.id]?.length).slice(0, 2);
  const base = fresh();
  const entries = {}, examAnswers = {};
  for (const course of courses) {
    const q = course.questions[0], shown = orderOptions(q.options, q.correctIndex, course.id + '-q0');
    entries[course.id] = { ...emptyArticle(), answers: { 0: (shown.correctIndex + 1) % shown.options.length } };
  }
  for (const exam of exams) {
    const q = examPractice[exam.id][0];
    examAnswers[exam.id] = { [q.id]: (q.correctIndex + 1) % q.options.length };
  }
  const answered = change(base, { ...base, entries, resources: { ...base.resources, examAnswers, readIds: [exams[0].id] } });
  const cleared = change(answered, { ...base, termActivity: answered.termActivity, resources: { ...base.resources, readIds: [exams[0].id] } });
  const json = JSON.parse(serializeProgress(cleared, articles));
  const restore = (lessons = articles) => restoreProgressWithReport(JSON.stringify(json), lessons).progress;
  assert.deepEqual(restore().termActivity, answered.termActivity, 'signature matching must work without a current entry');
  const revised = articles.map(course => course === courses[0] ? { ...course, questions: course.questions.map((q, i) =>
    i === 0 ? { ...q, options: q.options.toReversed(), correctIndex: q.options.length - 1 - q.correctIndex } : q) } : course);
  json.resourceRevisions[exams[0].id] = 'older-version';
  const history = restore(revised).termActivity[term];
  const keptCourse = courses[1].id + ':0', keptExam = exams[1].id + ':' + examPractice[exams[1].id][0].id;
  assert.deepEqual(Object.keys(history.courseOutcomes), [keptCourse]);
  assert.deepEqual(Object.keys(history.courseMistakes), [keptCourse]);
  assert.deepEqual(Object.keys(history.examOutcomes), [keptExam]);
  assert.deepEqual(Object.keys(history.examMistakes), [keptExam]);
  assert.deepEqual(history.days, answered.termActivity[term].days);
  assert.deepEqual(history.readResources, [exams[0].id]);
  delete json.resourceRevisions; delete json.articleRevisions;
  const unsigned = restore().termActivity[term];
  assert.equal(unsigned.courseOutcomes, undefined);
  assert.equal(unsigned.courseMistakes, undefined);
  assert.equal(unsigned.examOutcomes, undefined);
  assert.equal(unsigned.examMistakes, undefined);
});

test('imports validate dated outcome and mistake maps and never reconstruct missing results from current answers', () => {
  const { course, index, shown } = reorderedCourseQuestion();
  const exam = examSets.find(set => examPractice[set.id]?.length >= 2);
  const [examQ, otherExamQ] = examPractice[exam.id];
  const c = course.id + ':' + index, otherC = course.id + ':' + ((index + 1) % course.questions.length);
  const e = exam.id + ':' + examQ.id, otherE = exam.id + ':' + otherExamQ.id;
  const wrong = (shown.correctIndex + 1) % shown.options.length;
  const examWrong = (examQ.correctIndex + 1) % examQ.options.length;
  const base = fresh();
  const seed = { ...withCourse(base, { ...emptyArticle(), answers: { [index]: wrong } }, course),
    resources: { ...base.resources, examAnswers: { [exam.id]: { [examQ.id]: examWrong } } } };
  const json = JSON.parse(serializeProgress(change(base, seed), articles));
  const entry = json.data.termActivity[term];
  const restored = () => restoreProgressWithReport(JSON.stringify(json), articles).progress.termActivity[term];
  entry.courseOutcomes = { [c]: false, [otherC]: true, unknown: true };
  entry.examOutcomes = { [e]: true, [otherE]: false, unknown: false };
  entry.courseMistakes = { [c]: wrong, [otherC]: 0 };
  entry.examMistakes = { [e]: examWrong, [otherE]: 0 };
  assert.deepEqual(restored().courseOutcomes, { [c]: false });
  assert.deepEqual(restored().examOutcomes, { [e]: true });
  assert.deepEqual(restored().courseMistakes, { [c]: wrong });
  assert.deepEqual(restored().examMistakes, { [e]: examWrong });
  for (const invalid of [0, 'false', null]) {
    entry.courseOutcomes[c] = invalid;
    entry.examOutcomes[e] = invalid;
    assert.equal(restored().courseOutcomes, undefined);
    assert.equal(restored().examOutcomes, undefined);
  }
  for (const [badCourse, badExam] of [[shown.correctIndex, examQ.correctIndex], [-1, -1], [100, 100], ['0', '0']]) {
    entry.courseMistakes[c] = badCourse;
    entry.examMistakes[e] = badExam;
    assert.equal(restored().courseMistakes, undefined);
    assert.equal(restored().examMistakes, undefined);
  }
  delete entry.courseOutcomes; delete entry.examOutcomes; delete entry.courseMistakes; delete entry.examMistakes;
  assert.deepEqual(restored().courseAnswers, [c]);
  assert.deepEqual(restored().examAnswers, [e]);
  assert.equal(restored().courseOutcomes, undefined);
  assert.equal(restored().examOutcomes, undefined);
  assert.equal(restored().courseMistakes, undefined);
  assert.equal(restored().examMistakes, undefined);
});

function submitGroup(training, group, iso, hint = false, wrongChoiceId) {
  const qs = trainingData.questions.filter(q => q.groupId === group.id);
  if ('passages' in group) training = saveTrainingSummary(training, group.id, '我用原文核对了判断。');
  for (const q of qs) {
    const choice = q.id === wrongChoiceId ? (q.answerIndex + 1) % q.options.length : q.answerIndex;
    training = saveTrainingDraft(training, group.id, q.id, q.kind === 'choice' ? String(choice) : '测试答卷');
  }
  if (hint) training = revealTrainingHint(training, group.id, qs.find(q => q.hints.length).id);
  return submitTraining(training, group.id, iso);
}

test('dated training attempts retain their terms across backup, and distinguish retries, ungraded and explicit zero', () => {
  const card = trainingData.cards[0], unit = trainingData.units[0];
  const short = trainingData.questions.filter(q => q.groupId === unit.id && q.kind === 'short');
  let training = submitGroup(emptyTraining(), card, '2026-08-31T15:59:59.999Z');
  training = submitGroup(retryTraining(training, card.id), card, '2026-08-31T16:00:00.000Z');
  training = submitGroup(training, unit, '2026-09-01T01:00:00.000Z', true);
  training = scoreTrainingRubric(training, unit.id, short[0].id, []);
  training = scoreTrainingRubric(training, unit.id, short[1].id, [0]);
  const { progress } = restoreProgressWithReport(serializeProgress({ ...fresh(), training }, articles), articles);
  const spring = buildSemesterReport(progress, '2026-spring');
  const autumn = buildSemesterReport(progress, term);
  assert.equal(spring.learningDays, 1);
  assert.equal(spring.first.submissions, 1);
  assert.equal(spring.retry.submissions, 0);
  assert.equal(spring.first.correct, 2);
  assert.equal(autumn.learningDays, 1, 'midnight and morning are the same China date');
  assert.equal(autumn.first.submissions, 1);
  assert.equal(autumn.retry.submissions, 1);
  assert.equal(autumn.retry.correct, 2);
  assert.equal(autumn.first.correct, 3);
  assert.equal(autumn.first.answered, 3);
  assert.equal(autumn.first.withHints, 1);
  assert.equal(autumn.short.assessed, 2);
  assert.equal(autumn.short.pending, 1);
  assert.equal(autumn.short.maximumAssessed, short[0].maxScore + short[1].maxScore);
  assert.equal(autumn.short.earned, short[1].rubricPoints[0]);
  assert.equal(autumn.skills.reduce((n, skill) => n + skill.answered, 0), 3);
  assert.ok(listSemesterKeys(progress, dayOne).includes('2026-spring'));
});

test('the report renders via its public component for an empty learning space', () => {
  const { SemesterReport } = require('../app/semester-report.tsx');
  const html = renderToStaticMarkup(React.createElement(SemesterReport, { progress: fresh() }));
  assert.match(html, /学期报告/);
  assert.doesNotMatch(html, /NaN|Infinity|Invalid Date/);
});

test('old training dates outside report coverage keep the semester selector usable', () => {
  const training = submitGroup(emptyTraining(), trainingData.cards[0], '1999-11-15T00:00:00.000Z');
  const { progress } = restoreProgressWithReport(serializeProgress({ ...fresh(), training }, articles), articles);
  const keys = listSemesterKeys(progress, dayOne);
  assert.ok(keys.includes(term));
  assert.ok(keys.every(key => /^20\d{2}-(spring|autumn)$/.test(key)));
  assert.equal(buildSemesterReport(progress, term).first.submissions, 0);
});

test('repeated choices count wrong submissions within the selected term and keep the last correction', () => {
  const group = trainingData.cards[0];
  const choice = trainingData.questions.find(q => q.groupId === group.id && q.kind === 'choice');
  let training = submitGroup(emptyTraining(), group, '2026-09-01T01:00:00.000Z', false, choice.id);
  training = submitGroup(retryTraining(training, group.id), group, '2026-09-05T01:00:00.000Z', false, choice.id);
  training = submitGroup(retryTraining(training, group.id), group, '2026-09-10T01:00:00.000Z');
  training = submitGroup(retryTraining(training, group.id), group, '2027-02-01T01:00:00.000Z', false, choice.id);
  const progress = { ...fresh(), training };
  const repeated = buildSemesterReport(progress, term).repeatedChoices;
  assert.equal(repeated.length, 1);
  assert.equal(repeated[0].id, choice.id);
  assert.equal(repeated[0].firstWrong, 1);
  assert.equal(repeated[0].retryWrong, 1);
  assert.equal(repeated[0].attempts, 3);
  assert.equal(repeated[0].lastCorrect, true);
  assert.deepEqual(buildSemesterReport(progress, '2027-spring').repeatedChoices, []);
});

test('published training option explanations cover every choice and stay paired with its source revision', () => {
  let workbook = 0, supplemented = 0, short = 0;
  for (const q of trainingData.questions) {
    const notes = trainingOptionFeedback(q);
    if (q.kind === 'short') {
      short++;
      assert.deepEqual(notes, [], q.id);
      continue;
    }
    assert.equal(notes.length, q.options.length, q.id);
    if (q.optionNotes.length) {
      workbook++;
      assert.deepEqual(notes, q.optionNotes, q.id);
      continue;
    }
    supplemented++;
    notes.forEach((note, i) => {
      const prefix = String.fromCharCode(65 + i) + '：';
      assert.ok(note.startsWith(prefix) && note.slice(prefix.length).trim(), q.id + ' ' + prefix);
      if (i === q.answerIndex) assert.equal(note, prefix + q.explanation, q.id);
    });
    assert.deepEqual(trainingOptionFeedback({ ...q, revision: 'changed-option-order' }), [], q.id);
  }
  assert.deepEqual({ workbook, supplemented, short }, { workbook: 95, supplemented: 75, short: 90 });
});

test('notebook uses displayed indexes for short courses and original indexes for exam questions', () => {
  const progress = fresh();
  const { course, index, courseQ, shown } = reorderedCourseQuestion();
  // The original correct index is deliberately an incorrect *displayed* index.
  const coursePicked = courseQ.correctIndex;
  progress.entries[course.id] = { ...emptyArticle(), answers: { [index]: coursePicked } };
  const exam = examSets.find(set => examPractice[set.id]?.length);
  const examQ = examPractice[exam.id][0], examPicked = (examQ.correctIndex + 1) % examQ.options.length;
  progress.resources.examAnswers[exam.id] = { [examQ.id]: examPicked };
  const items = buildMistakeNotebook(progress, articles);
  assert.equal(items.length, 2);
  const c = items.find(item => item.source === 'course');
  assert.equal(c.questionId, String(index));
  assert.equal(c.answer, shown.options[coursePicked]);
  assert.equal(c.reference, shown.options[shown.correctIndex]);
  const e = items.find(item => item.source === 'exam');
  assert.equal(e.questionId, examQ.id);
  assert.equal(e.answer, examQ.options[examPicked]);
  assert.equal(e.reference, examQ.options[examQ.correctIndex]);
  assert.equal(e.evidence, examQ.evidence.quote);
  progress.entries[course.id].answers[index] = shown.correctIndex;
  progress.resources.examAnswers[exam.id][examQ.id] = examQ.correctIndex;
  assert.deepEqual(buildMistakeNotebook(progress, articles), []);
});

test('training notebook separates wrong choices, missed rubric points and unassessed short responses', () => {
  const unit = trainingData.units[0], qs = trainingData.questions.filter(q => q.groupId === unit.id);
  const [choice] = qs.filter(q => q.kind === 'choice');
  const [partial, pending, full] = qs.filter(q => q.kind === 'short');
  const allPoints = q => q.rubric.map((_, i) => i);
  const notebook = training => buildMistakeNotebook({ ...fresh(), training }, articles);
  const wrong = String((choice.answerIndex + 1) % choice.options.length);
  const draft = saveTrainingDraft(emptyTraining(), unit.id, choice.id, wrong);
  assert.deepEqual(notebook(draft), []);
  assert.deepEqual(buildMistakeNotebook({ ...fresh(), training: draft }, articles, true), []);
  let training = submitGroup(draft, unit, '2026-10-10T00:00:00.000Z', false, choice.id);
  training = scoreTrainingRubric(training, unit.id, partial.id, [0]);
  training = scoreTrainingRubric(training, unit.id, full.id, allPoints(full));
  const feedback = notebook(training);
  assert.equal(feedback.length, 3);
  assert.ok(feedback.every(item => item.source === 'training' && item.groupId === unit.id));
  const wrongChoice = feedback.find(item => item.questionId === choice.id);
  assert.equal(wrongChoice.answer, choice.options[Number(wrong)]);
  assert.equal(wrongChoice.reference, choice.options[choice.answerIndex]);
  assert.equal(wrongChoice.pending, false);
  const shortPartial = feedback.find(item => item.questionId === partial.id);
  assert.deepEqual(shortPartial.missedPoints, partial.rubric.slice(1));
  assert.equal(shortPartial.pending, false);
  const shortPending = feedback.find(item => item.questionId === pending.id);
  assert.equal(shortPending.pending, true);
  assert.equal(shortPending.missedPoints, undefined);
  const retry = retryTraining(training, unit.id);
  assert.deepEqual(notebook(retry), feedback);
  const retryDraft = saveTrainingDraft(retry, unit.id, choice.id, String(choice.answerIndex));
  assert.deepEqual(buildMistakeNotebook({ ...fresh(), training: retryDraft }, articles, true), feedback);
  training = submitGroup(retry, unit, '2026-10-11T00:00:00.000Z');
  for (const q of [partial, pending, full]) training = scoreTrainingRubric(training, unit.id, q.id, allPoints(q));
  assert.deepEqual(notebook(training), []);
  const archive = buildMistakeNotebook({ ...fresh(), training }, articles, true);
  assert.ok(archive.every(item => item.corrected && item.source === 'training' && !item.pending));
  assert.deepEqual(archive.map(item => item.questionId).sort(), [choice.id, partial.id].sort());
  assert.equal(archive.find(item => item.questionId === choice.id).answer, choice.options[Number(wrong)]);
});
