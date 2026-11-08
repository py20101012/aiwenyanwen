const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

// Pure-data regression tests: no browser, network, credentials, or private source drive.
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, filename);
const { articles } = require('../lib/content.ts');
const { libraryTexts, examSets, resourceSummary } = require('../lib/resources.ts');
const { examPractice } = require('../lib/exam-practice.ts');
const { orderOptions } = require('../lib/option-order.ts');
const { emptyResources, restoreResources, resourceRevision, resourceRevisions } = require('../lib/resource-progress.ts');
const { emptyProgress, emptyArticle, serializeProgress, restoreProgress, restoreProgressWithReport } = require('../lib/progress.ts');

// Every exercise must reference the actual final excerpt, not a full-work replacement.
assert.deepEqual(Object.keys(examPractice).sort(), examSets.map(exam => exam.id).sort());
const questionIds = new Set();
let questionCount = 0;
for (const exam of examSets) {
  const questions = examPractice[exam.id];
  assert.equal(questions.length, 3, `${exam.id}: exactly three explicitly self-authored exercises`);
  for (const question of questions) {
    assert.ok(question.id.startsWith(`${exam.id}-`), `${question.id}: stable group-specific id`);
    assert.ok(!questionIds.has(question.id), `${question.id}: duplicate id`);
    questionIds.add(question.id);
    for (const key of ['skill', 'prompt', 'explanation']) assert.ok(typeof question[key] === 'string' && question[key].trim().length > 0, `${question.id}.${key}`);
    assert.ok(question.options.length >= 2 && question.options.every(option => typeof option === 'string' && option.trim().length > 0));
    assert.equal(new Set(question.options).size, question.options.length, `${question.id}: unique option text is required to recover original indices`);
    assert.ok(Number.isInteger(question.correctIndex) && question.correctIndex >= 0 && question.correctIndex < question.options.length, `${question.id}: answer index`);
    const evidence = question.evidence;
    assert.ok(Number.isInteger(evidence.passageIndex) && evidence.passageIndex >= 0 && evidence.passageIndex < exam.passages.length, `${question.id}: evidence passage index`);
    assert.ok(typeof evidence.quote === 'string' && evidence.quote.trim().length >= 4, `${question.id}: useful nonempty evidence quote`);
    const passage = exam.passages[evidence.passageIndex];
    assert.ok(passage.text.includes(evidence.quote), `${question.id}: quote must be verbatim in ${exam.id}-${evidence.passageIndex + 1} (${passage.title})`);
    assert.ok(passage.text.split(/\n+/).some(paragraph => paragraph.includes(evidence.quote)), `${question.id}: browser highlight must fit a displayed paragraph`);
    const ordered = orderOptions(question.options, question.correctIndex, question.id);
    assert.equal(ordered.options[ordered.correctIndex], question.options[question.correctIndex]);
    assert.deepEqual(ordered, orderOptions(question.options, question.correctIndex, question.id));
    // The UI stores the original choice index; display letters must never become saved answers.
    for (const visibleOption of ordered.options) {
      const originalIndex = question.options.indexOf(visibleOption);
      const restored = restoreResources({ examAnswers: { [exam.id]: { [question.id]: originalIndex } } }, resourceRevisions);
      assert.equal(restored.progress.examAnswers[exam.id][question.id], originalIndex);
      assert.equal(question.options[restored.progress.examAnswers[exam.id][question.id]], visibleOption);
    }
    questionCount++;
  }
  assert.equal(resourceRevisions[exam.id], resourceRevision(exam.id));
}
assert.equal(questionCount, 51);
assert.equal(resourceSummary.locatedNumberedQuestionCount, 70, '51 self-authored exercises are not counted as original exam questions');
assert.equal(resourceSummary.pendingNumberedQuestionCount, 5);
assert.equal(examSets.find(exam => exam.id === 'GZ07').sourceStatus, 'pending', 'Self-authored exercises do not verify the pending original paper');

const firstText = libraryTexts[0];
const secondText = libraryTexts[1];
const [firstExam, secondExam] = examSets;
const firstQuestion = examPractice[firstExam.id][0];
const resources = {
  selectedTextId: firstText.id,
  selectedExamId: firstExam.id,
  bookmarks: [firstText.id, firstExam.id, secondExam.id],
  readIds: [secondText.id, firstExam.id],
  notes: { [firstText.id]: '原文的景象与我的观察。', [firstExam.id]: '依据明确时作判断，不补写节选之外的经历。' },
  examAnswers: Object.fromEntries(examSets.map((exam, i) => [exam.id, Object.fromEntries(examPractice[exam.id].map((question, j) => [question.id, (i + j) % question.options.length]))])),
};
assert.deepEqual(restoreResources(resources, resourceRevisions), { progress: resources, resetIds: [] });
assert.notEqual(emptyResources().notes, emptyResources().notes, 'Fresh resource states must not share mutable containers');

const progress = emptyProgress(articles);
progress.resources = structuredClone(resources);
progress.view = 'texts';
progress.favorites = [articles[0].id];
progress.warmup = { step: 2, picked: 0 };
progress.entries[articles[0].id] = { ...emptyArticle(), stage: 'practice', answers: { 0: 0 }, reflection: { scene: '旧课程手记', reasoning: '', whole: '' } };
const backup = serializeProgress(progress, articles);
const envelope = JSON.parse(backup);
assert.equal(envelope.version, 4);
assert.deepEqual(envelope.resourceRevisions, resourceRevisions);
const report = restoreProgressWithReport(backup, articles);
assert.equal(report.canRestore, true);
assert.equal(report.status, 'restored');
assert.deepEqual(report.progress, progress, 'v4 preserves all valid resource and course fields');
assert.deepEqual(report.resetResourceIds, []);
for (const view of ['texts', 'exams']) {
  const viewed = { ...progress, view };
  assert.equal(restoreProgress(serializeProgress(viewed, articles), articles).view, view);
}

// Actual v2-shaped backups have no resources or resource signatures at all.
const previous = structuredClone(envelope);
previous.version = 2;
previous.data.view = 'practice';
delete previous.data.resources;
delete previous.resourceRevisions;
const oldReport = restoreProgressWithReport(JSON.stringify(previous), articles);
assert.equal(oldReport.status, 'migrated');
assert.equal(oldReport.canRestore, true);
assert.deepEqual(oldReport.resetArticleIds, []);
assert.deepEqual(oldReport.resetResourceIds, []);
assert.deepEqual(oldReport.progress, { ...progress, view: 'practice', resources: emptyResources() }, 'v2 upgrade keeps prior course answers, favorites, notes and warmup');
assert.match(oldReport.message, /原有课程进度保留/);
assert.deepEqual(restoreProgress(serializeProgress(oldReport.progress, articles), articles), oldReport.progress, 'Second refresh after v2 migration is stable');

const changed = structuredClone(envelope);
changed.resourceRevisions[firstExam.id] = 'a-prior-text-or-question-edition';
const changedReport = restoreProgressWithReport(JSON.stringify(changed), articles);
assert.equal(changedReport.status, 'migrated');
assert.deepEqual(changedReport.resetResourceIds, [firstExam.id]);
assert.equal(changedReport.progress.resources.examAnswers[firstExam.id], undefined);
assert.deepEqual(changedReport.progress.resources.examAnswers[secondExam.id], resources.examAnswers[secondExam.id]);
assert.deepEqual(changedReport.progress.entries, progress.entries, 'Changing a resource group cannot reset course work');
assert.deepEqual(changedReport.progress.resources.notes, resources.notes);
assert.deepEqual(changedReport.progress.resources.bookmarks, resources.bookmarks);
assert.deepEqual(changedReport.progress.resources.readIds, resources.readIds);
assert.equal(changedReport.progress.resources.selectedTextId, resources.selectedTextId);
assert.equal(changedReport.progress.resources.selectedExamId, resources.selectedExamId);
assert.match(changedReport.message, /1 组配套练习已修订/);
assert.deepEqual(restoreProgress(serializeProgress(changedReport.progress, articles), articles), changedReport.progress);

const missing = restoreResources(resources, {});
assert.deepEqual(missing.resetIds, examSets.map(exam => exam.id));
assert.deepEqual(missing.progress.examAnswers, {});
assert.deepEqual(missing.progress.notes, resources.notes);
const oneSignatureMissing = { ...resourceRevisions };
delete oneSignatureMissing[firstExam.id];
assert.deepEqual(restoreResources(resources, oneSignatureMissing).resetIds, [firstExam.id]);
const futureGroup = { ...resources, examAnswers: { ...resources.examAnswers, 'GZ99': { unknown: 0 } } };
assert.deepEqual(restoreResources(futureGroup, resourceRevisions).progress, resources);

// Ensure revision rules really depend on this group's text and question meaning.
const signatureBefore = resourceRevision(firstExam.id);
const independentBefore = resourceRevision(secondExam.id);
const originalText = firstExam.passages[0].text;
try {
  firstExam.passages[0].text += '修订测试';
  assert.notEqual(resourceRevision(firstExam.id), signatureBefore);
  assert.equal(resourceRevision(secondExam.id), independentBefore);
} finally { firstExam.passages[0].text = originalText; }
const originalOption = firstQuestion.options[0];
try {
  firstQuestion.options[0] += '修订测试';
  assert.notEqual(resourceRevision(firstExam.id), signatureBefore);
  assert.equal(resourceRevision(secondExam.id), independentBefore);
} finally { firstQuestion.options[0] = originalOption; }
const originalCorrect = firstQuestion.correctIndex;
try {
  firstQuestion.correctIndex = (originalCorrect + 1) % firstQuestion.options.length;
  assert.notEqual(resourceRevision(firstExam.id), signatureBefore);
} finally { firstQuestion.correctIndex = originalCorrect; }
assert.equal(resourceRevision(firstExam.id), signatureBefore);

const malformed = {
  selectedTextId: firstExam.id,
  selectedExamId: firstText.id,
  bookmarks: [firstText.id, firstText.id, firstExam.id, 'unknown', '__proto__', 'constructor', null, 0],
  readIds: [firstExam.id, firstExam.id, 'unknown'],
  notes: { [firstText.id]: '文'.repeat(5000), [firstExam.id]: '<script>notExecutable()</script>', [secondText.id]: 42, unknown: 'discard' },
  examAnswers: { [firstExam.id]: { [firstQuestion.id]: 0, unknown: 0 }, [firstText.id]: { unknown: 0 } },
};
const clean = restoreResources(malformed, resourceRevisions).progress;
assert.equal(clean.selectedTextId, null);
assert.equal(clean.selectedExamId, null);
assert.deepEqual(clean.bookmarks, [firstText.id, firstExam.id]);
assert.deepEqual(clean.readIds, [firstExam.id]);
assert.equal(clean.notes[firstText.id].length, 2000);
assert.equal(clean.notes[firstExam.id], '<script>notExecutable()</script>', 'Notes are plain text; React must escape them at render time');
assert.equal(clean.notes[secondText.id], undefined);
assert.equal(clean.notes.unknown, undefined);
assert.deepEqual(clean.examAnswers, { [firstExam.id]: { [firstQuestion.id]: 0 } });
for (const invalid of [-1, firstQuestion.options.length, 999, 0.5, NaN, Infinity, '0', true, null, {}, []]) {
  const saved = { examAnswers: { [firstExam.id]: { [firstQuestion.id]: invalid } } };
  assert.deepEqual(restoreResources(saved, resourceRevisions).progress.examAnswers, {}, `Reject non-index answer ${String(invalid)}`);
}
for (const value of [undefined, null, false, 4, 'payload', [], { notes: [], examAnswers: [] }]) {
  assert.deepEqual(restoreResources(value, resourceRevisions).progress, emptyResources());
}

const poison = JSON.parse('{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}');
const poisoned = { notes: poison, examAnswers: poison, bookmarks: ['__proto__', 'constructor'], readIds: ['__proto__'] };
assert.deepEqual(restoreResources(poisoned, poison).progress, emptyResources());
assert.equal({}.polluted, undefined);
const inheritedNotes = Object.create({ [firstText.id]: 'inherited note must not import' });
const inheritedAnswers = Object.create({ [firstQuestion.id]: 0 });
const ownContainer = { notes: inheritedNotes, examAnswers: { [firstExam.id]: inheritedAnswers } };
assert.deepEqual(restoreResources(ownContainer, resourceRevisions).progress.notes, {});
assert.deepEqual(restoreResources(ownContainer, resourceRevisions).progress.examAnswers, {});
const inheritedSignatures = Object.create({ [firstExam.id]: resourceRevisions[firstExam.id] });
assert.deepEqual(restoreResources({ examAnswers: { [firstExam.id]: { [firstQuestion.id]: 0 } } }, inheritedSignatures).resetIds, [firstExam.id]);

console.log('RESOURCE PROGRESS CHECKS PASSED: 51 self-authored exercises with exact excerpt evidence; v2-to-v4 course preservation; resource bookmarks, reads, notes, selections and original-index answers round-trip; per-group revisions; invalid/prototype payload filtering; texts/exams navigation restoration.');
