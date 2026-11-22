const assert = require('node:assert/strict');
const fs = require('node:fs');
const cp = require('node:child_process');
const path = require('node:path');
const ts = require('typescript');

// Test-only loader: these pure progress utilities also work without window/storage.
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, filename);
const { articles } = require('../lib/content.ts');
const { orderOptions } = require('../lib/option-order.ts');
const { emptyArticle, emptyProgress, emptyWord, contentRevision, articleRevision, serializeProgress, restoreProgress, restoreProgressWithReport } = require('../lib/progress.ts');

const [first, second] = articles;
const note = first.notes[0];
const progress = emptyProgress(articles);
const fullEntry = (article) => ({
  ...emptyArticle(),
  selectedNoteId: article.notes[0].id,
  words: Object.fromEntries(article.notes.map((item) => [item.id, { ...emptyWord(), focus: 3, revealed: true, evidence: item.evidenceAnswer, checked: true, transfer: item.transfer.answer }])),
  answers: Object.fromEntries(article.questions.map((question, i) => [i, orderOptions(question.options, question.correctIndex, `${article.id}-q${i}`).correctIndex])),
  completed: true,
  stage: 'result',
  facts: article.compass.yang.map((_, i) => i),
  factsChecked: true,
  conclusion: orderOptions([article.compass.yin[0], ...article.compass.yinDecoys], 0, `${article.id}-insight`).correctIndex,
  reflection: { scene: '原文画面与我的观察。', reasoning: '根据上下文作出推断。', whole: '我理解的全文主旨。' },
});
progress.entries[first.id] = fullEntry(first);
progress.entries[second.id] = fullEntry(second);
progress.view = 'result';
progress.favorites = [first.id, second.id];
progress.reviewed = [`${first.id}:${first.notes[0].id}`, `${second.id}:${second.notes[0].id}`];
progress.warmup = { step: 2, picked: 0 };

const backup = serializeProgress(progress, articles);
assert.equal(JSON.parse(backup).version, 6);
assert.deepEqual(restoreProgress(backup, articles), progress, 'v6 round-trip must keep every supported field');
assert.equal(restoreProgressWithReport(backup, articles).status, 'restored');
assert.deepEqual(restoreProgress(backup, [...articles].reverse()), progress, 'Reordering the library cannot invalidate lesson answers');

const legacy = JSON.stringify({ version: 1, revision: contentRevision(articles), data: progress });
const legacyReport = restoreProgressWithReport(legacy, articles);
const withoutOldConclusions = (state) => ({ ...state, entries: Object.fromEntries(Object.entries(state.entries).map(([id, entry]) => [id, { ...entry, conclusion: null }])) });
assert.deepEqual(legacyReport.progress, withoutOldConclusions(progress), 'v1 matching content keeps all progress except independently versioned old conclusion indices');
assert.deepEqual(legacyReport.resetArticleIds, []);
assert.deepEqual(legacyReport.resetConclusionArticleIds, [first.id, second.id]);
assert.match(legacyReport.message, /仅重置结论选择/);
assert.equal(legacyReport.status, 'migrated');
assert.equal(legacyReport.canRestore, true);
assert.match(legacyReport.message, /旧版/);

// When repository history is present, independently rebuild the actually published
// v1 snapshot. No temporary checkout and no reading from today's edited modules.
const hasPublishedSnapshot = cp.spawnSync('git', ['cat-file', '-e', 'a4979a7:lib/content.ts'], { cwd: path.join(__dirname, '..'), stdio: 'ignore' }).status === 0;
if (hasPublishedSnapshot) {
  const cache = new Map();
  const historicalModule = (name) => {
    if (cache.has(name)) return cache.get(name).exports;
    const source = cp.execFileSync('git', ['show', `a4979a7:${name}`], { cwd: path.join(__dirname, '..'), encoding: 'utf8', maxBuffer: 10_000_000 });
    const module = { exports: {} };
    cache.set(name, module);
    if (name.endsWith('.json')) module.exports = JSON.parse(source);
    else {
      const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
      new Function('module', 'exports', 'require', code)(module, module.exports, (request) => {
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(name), request));
        assert.ok(target.startsWith('lib/'));
        return historicalModule(target.endsWith('.json') ? target : `${target}.ts`);
      });
    }
    return module.exports;
  };
  const published = historicalModule('lib/content.ts').articles;
  assert.equal(contentRevision(published), '95c097ac', 'Published snapshot global signature must stay exact');
  const publishedData = emptyProgress(published);
  publishedData.entries = Object.fromEntries(published.map((article) => [article.id, fullEntry(article)]));
  const publishedBackup = JSON.stringify({ version: 1, revision: '95c097ac', data: publishedData });
  // Reorder to invalidate the global signature without changing any per-article data.
  const publishedReport = restoreProgressWithReport(publishedBackup, [...published].reverse());
  assert.deepEqual(publishedReport.resetArticleIds, [], 'All 108 published migration signatures must match independent Git reconstruction');
  assert.deepEqual(publishedReport.progress.entries, withoutOldConclusions(publishedData).entries);
  assert.equal(publishedReport.resetConclusionArticleIds.length, 108);
  const edited = structuredClone(published);
  edited[0].questions[0].options.reverse();
  const editedReport = restoreProgressWithReport(publishedBackup, edited);
  assert.deepEqual(editedReport.resetArticleIds, [published[0].id]);
  for (const article of published.slice(1)) assert.deepEqual(editedReport.progress.entries[article.id], { ...publishedData.entries[article.id], conclusion: null });
  console.log('PUBLISHED V1 SNAPSHOT CHECKED: all 108 signatures independently match a4979a7.');
} else console.log('Historical Git snapshot is not available; current-format and migration safety tests still run.');

const revised = structuredClone(articles);
revised[0].questions[0].options.reverse();
// A result-page word exercise may be confirmed before its optional reading evidence task.
{
  const afterLesson = structuredClone(progress);
  afterLesson.entries[first.id].words[note.id] = { ...emptyWord(), transfer: note.transfer.answer, transferFromResult: true };
  const snapshot = serializeProgress(afterLesson, articles);
  assert.deepEqual(restoreProgress(snapshot, articles), afterLesson);
  const changedWord = restoreProgress(snapshot, revised).entries[first.id].words[note.id];
  assert.equal(changedWord.transfer, null, 'old answers cannot be attached to edited material');
  assert.equal(changedWord.transferFromResult, undefined);
  const malformed = JSON.parse(snapshot);
  malformed.data.entries[first.id].words[note.id].transfer = 1234;
  const invalid = restoreProgress(JSON.stringify(malformed), articles).entries[first.id].words[note.id];
  assert.equal(invalid.transfer, null);
  assert.equal(invalid.transferFromResult, undefined);
}
assert.notEqual(articleRevision(revised[0]), articleRevision(first));
assert.equal(articleRevision(revised[1]), articleRevision(second));
const migrated = restoreProgressWithReport(backup, revised);
assert.equal(migrated.canRestore, true);
assert.deepEqual(migrated.resetArticleIds, [first.id]);
assert.match(migrated.message, /1 篇/);
assert.deepEqual(migrated.progress.entries[second.id], progress.entries[second.id], 'Unchanged lesson survives a different lesson edit');
assert.deepEqual(migrated.progress.entries[first.id].answers, {});
assert.equal(migrated.progress.entries[first.id].completed, false);
assert.deepEqual(migrated.progress.entries[first.id].facts, []);
assert.equal(migrated.progress.entries[first.id].conclusion, null);
assert.equal(migrated.progress.entries[first.id].words[note.id].transfer, null);
assert.deepEqual(migrated.progress.entries[first.id].words[note.id].evidence, []);
assert.equal(migrated.progress.entries[first.id].words[note.id].checked, false);
assert.equal(migrated.progress.entries[first.id].words[note.id].focus, 3);
assert.equal(migrated.progress.entries[first.id].words[note.id].revealed, false, 'New interpretations must not be revealed by an older read flag');
assert.equal(migrated.progress.entries[first.id].selectedNoteId, note.id);
assert.deepEqual(migrated.progress.entries[first.id].reflection, progress.entries[first.id].reflection);
assert.deepEqual(migrated.progress.favorites, progress.favorites);
assert.deepEqual(migrated.progress.reviewed, [`${second.id}:${second.notes[0].id}`]);
assert.deepEqual(migrated.progress.warmup, progress.warmup, 'Unchanged warmup is independent of article changes');

const unknownLegacy = JSON.stringify({ version: 1, revision: 'unknown-old-course-version', data: progress });
const uncertain = restoreProgressWithReport(unknownLegacy, revised);
assert.deepEqual(uncertain.resetArticleIds, [first.id, second.id], 'A v1 global mismatch cannot identify any safe answer indices');
assert.deepEqual(uncertain.progress.entries[first.id].reflection, progress.entries[first.id].reflection);
assert.deepEqual(uncertain.progress.entries[second.id].reflection, progress.entries[second.id].reflection);
assert.deepEqual(uncertain.progress.favorites, progress.favorites);
assert.deepEqual(uncertain.progress.entries[second.id].answers, {});
assert.equal(uncertain.progress.warmup.picked, null);

const missingSignatures = JSON.parse(backup);
delete missingSignatures.articleRevisions;
assert.deepEqual(restoreProgressWithReport(JSON.stringify(missingSignatures), articles).resetArticleIds, [first.id, second.id]);
const algorithmChange = JSON.parse(backup);
algorithmChange.articleRevisions[first.id] = 'different-question-order-version';
algorithmChange.warmupRevision = 'warmup-v2';
assert.deepEqual(restoreProgress(JSON.stringify(algorithmChange), articles).entries[first.id].answers, {});
assert.equal(restoreProgress(JSON.stringify(algorithmChange), articles).warmup.picked, null);
const conclusionChange = JSON.parse(backup);
conclusionChange.conclusionOrderRevision = 'future-insight-order';
const conclusionReport = restoreProgressWithReport(JSON.stringify(conclusionChange), articles);
assert.deepEqual(conclusionReport.progress, withoutOldConclusions(progress));
assert.deepEqual(conclusionReport.resetArticleIds, []);
assert.deepEqual(conclusionReport.resetConclusionArticleIds, [first.id, second.id]);
assert.match(conclusionReport.message, /已核对事实及其他答案保留/);
const reindexed = restoreProgress(backup, [...articles].reverse());
for (const article of [first, second]) assert.equal(reindexed.entries[article.id].conclusion, orderOptions([article.compass.yin[0], ...article.compass.yinDecoys], 0, `${article.id}-insight`).correctIndex, 'A stable article id controls conclusion ordering, not library position');

const expanded = [...articles, { ...structuredClone(first), id: 'new-lesson' }];
assert.deepEqual(restoreProgress(backup, expanded).entries, progress.entries, 'New content cannot erase prior content progress');
const removed = restoreProgressWithReport(backup, articles.slice(1));
assert.equal(removed.removedArticleCount, 1);
assert.match(removed.message, /保留原始备份/);
assert.equal(removed.progress.entries[first.id], undefined);
assert.deepEqual(removed.progress.entries[second.id], progress.entries[second.id]);

for (const raw of [null, '', '{', 'null', '[]', '{"version":999}', '{"version":1}', '{"version":2,"data":{"entries":[]}}', '文'.repeat(2_000_001)]) {
  const report = restoreProgressWithReport(raw, articles);
  assert.equal(report.canRestore, false);
  assert.deepEqual(report.progress, emptyProgress(articles));
}
assert.deepEqual(restoreProgress(null, []), emptyProgress([]), 'An empty catalog does not crash storage restoration');
assert.equal(restoreProgressWithReport(null, articles).status, 'empty', 'No storage (including a fresh private session) starts cleanly');

const corrupt = JSON.parse(backup);
const entry = corrupt.data.entries[first.id];
entry.answers = { 0: 99, 1: -1, 2: '0', 999: 0 };
entry.facts = [999, -1, '0'];
entry.words[note.id] = { focus: 999, revealed: false, evidence: [-1, '0', 99], checked: true, transfer: 0 };
entry.reflection = { scene: '文'.repeat(20000), reasoning: 123, whole: '<script>doNotExecute()</script>' };
entry.selectedNoteId = 'no-such-note';
corrupt.data.entries.unknown = { completed: true };
corrupt.data.favorites = [first.id, first.id, 'unknown', '__proto__'];
corrupt.data.reviewed = [progress.reviewed[0], progress.reviewed[0], 'unknown'];
corrupt.data.warmup = { step: -1, picked: '0' };
const cleaned = restoreProgress(JSON.stringify(corrupt), articles);
assert.equal(cleaned.entries[first.id].completed, false);
assert.equal(cleaned.view, 'library');
assert.deepEqual(cleaned.entries[first.id].answers, {});
assert.equal(cleaned.entries[first.id].selectedNoteId, null);
assert.equal(cleaned.entries[first.id].words[note.id].transfer, null);
assert.equal(cleaned.entries[first.id].words[note.id].checked, false);
assert.equal(cleaned.entries[first.id].words[note.id].focus, 0);
assert.equal(cleaned.entries[first.id].factsChecked, false);
assert.equal(cleaned.entries[first.id].reflection.scene.length, 1000);
assert.equal(cleaned.entries[first.id].reflection.reasoning, '');
assert.equal(cleaned.entries[first.id].reflection.whole, '<script>doNotExecute()</script>', 'User notes remain plain text for React rendering, never executable markup');
assert.deepEqual(cleaned.favorites, [first.id]);
assert.deepEqual(cleaned.reviewed, [progress.reviewed[0]]);
assert.equal(cleaned.entries.unknown, undefined);
assert.deepEqual(cleaned.entries[second.id], progress.entries[second.id]);
assert.deepEqual(cleaned.warmup, { step: 0, picked: null });

// Evidence can be attempted before revealing a meaning; selected relevant facts
// do not require ticking every supplied fact. Both survive refresh and export.
const independentAttempt = structuredClone(progress);
independentAttempt.entries[first.id].words[note.id].revealed = false;
const severalFacts = articles.find(article => article.compass.yang.length > 1);
assert.ok(severalFacts);
independentAttempt.entries[severalFacts.id] = { ...fullEntry(severalFacts), facts: [0] };
assert.deepEqual(restoreProgress(serializeProgress(independentAttempt, articles), articles), independentAttempt);
assert.equal(independentAttempt.entries[first.id].words[note.id].checked, true);
assert.equal(independentAttempt.entries[severalFacts.id].factsChecked, true);

const polluted = JSON.parse(backup);
polluted.data.entries = JSON.parse('{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}');
assert.deepEqual(restoreProgress(JSON.stringify(polluted), articles).entries, {});
assert.equal({}.polluted, undefined);

// Migrated records must stay stable on the following refresh/export.
assert.deepEqual(restoreProgress(serializeProgress(migrated.progress, revised), revised), migrated.progress);
console.log('PROGRESS CHECKS PASSED: v1 migration, per-article v2 preservation, independent warmup, invalid/oversized/prototype payloads, empty storage and stable re-export.');
