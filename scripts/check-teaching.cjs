const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, filename);
const { libraryTexts, examSets } = require('../lib/resources.ts');
const { examPractice } = require('../lib/exam-practice.ts');
const { readingLessons, examCoaching, teachingTasks, teachingRevision } = require('../lib/teaching.ts');
const { emptyResources, answerTeaching, restoreResources, resourceRevisions } = require('../lib/resource-progress.ts');
const { emptyProgress, serializeProgress, restoreProgressWithReport } = require('../lib/progress.ts');
const { articles } = require('../lib/content.ts');
const { orderOptions } = require('../lib/option-order.ts');

function meaningful(value, label) { assert.equal(typeof value, 'string', label); assert.ok(value.trim().length >= 4, label); }
function quoteIn(text, quote, label) {
  meaningful(quote, label);
  assert.ok(text.split(/\n+/).some(paragraph => paragraph.includes(quote)), `${label}: not a verbatim single-paragraph quote: ${quote}`);
}
function choice(value, label) {
  meaningful(value.prompt ?? value.question, `${label} prompt`);
  assert.equal(value.options.length, 3, `${label}: 3 plausible choices`);
  assert.equal(new Set(value.options).size, 3, `${label}: distinct choices`);
  assert.ok(value.options.every(v => typeof v === 'string' && v.trim()));
  assert.ok(Number.isInteger(value.correctIndex) && value.correctIndex >= 0 && value.correctIndex < 3, `${label}: answer`);
  const ordered = orderOptions(value.options, value.correctIndex, label);
  assert.equal(ordered.options[ordered.correctIndex], value.options[value.correctIndex], `${label}: shuffle mapping`);
}
assert.deepEqual(Object.keys(readingLessons).sort(), libraryTexts.map(t => t.id).sort());
assert.equal(Object.keys(readingLessons).length, 84);
const transferTexts = new Set();
for (const text of libraryTexts) {
  const guide = readingLessons[text.id];
  meaningful(guide.orientation, text.id);
  assert.ok(guide.route.length >= (text.wordCount >= 600 ? 3 : 2), `${text.id}: whole-text route`);
  for (const step of guide.route) { quoteIn(text.text, step.quote, `${text.id} route`); meaningful(step.gist, `${text.id} route meaning`); }
  meaningful(guide.focus.knowledge, `${text.id}: accumulated knowledge`);
  quoteIn(text.text, guide.focus.quote, `${text.id}: focus`);
  assert.equal(guide.focus.hints.length, 3);
  for (const hint of guide.focus.hints) meaningful(hint, `${text.id}: hint`);
  choice(guide.focus, `${text.id} focus`);
  assert.equal(guide.focus.optionNotes.length, guide.focus.options.length);
  guide.focus.optionNotes.forEach(note => meaningful(note, `${text.id}: option diagnosis`));
  meaningful(guide.focus.reason, `${text.id}: substitution reasoning`);
  choice(guide.inquiry, `${text.id} evidence`);
  guide.inquiry.options.forEach(quote => quoteIn(text.text, quote, `${text.id}: evidence choice`));
  for (const key of ['explanation', 'yang', 'yin', 'boundary']) meaningful(guide.inquiry[key], `${text.id}: ${key}`);
  choice(guide.transfer, `${text.id} transfer`);
  meaningful(guide.transfer.text, `${text.id}: concrete new context`);
  meaningful(guide.transfer.explanation, `${text.id}: transfer explanation`);
  assert.ok(guide.transfer.text.includes('自拟') || text.text.includes(guide.transfer.text), `${text.id}: transfer provenance`);
  transferTexts.add(guide.transfer.text);
  assert.ok(guide.accumulation.length >= 2);
  guide.accumulation.forEach(item => meaningful(item, `${text.id}: accumulation`));
}
assert.ok(transferTexts.size >= 80, 'No one-size-fits-all transfer template across the classics');
assert.deepEqual(Object.keys(examCoaching).sort(), Object.values(examPractice).flat().map(q => q.id).sort());
for (const set of examSets) for (const question of examPractice[set.id]) {
  const guide = examCoaching[question.id];
  for (const key of ['known', 'variable', 'evidenceReason', 'yang', 'yin', 'boundary']) meaningful(guide[key], `${question.id}: ${key}`);
  assert.equal(guide.hints.length, 3);
  guide.hints.forEach(hint => meaningful(hint, question.id));
  assert.equal(guide.evidenceOptions.length, 3);
  assert.equal(new Set(guide.evidenceOptions.map(e => e.quote)).size, 3, `${question.id}: unique evidence options`);
  guide.evidenceOptions.forEach(e => { assert.ok(set.passages[e.passageIndex], `${question.id}: passage index`); quoteIn(set.passages[e.passageIndex].text, e.quote, `${question.id}: evidence`); });
  assert.ok(Number.isInteger(guide.evidenceCorrectIndex) && guide.evidenceCorrectIndex >= 0 && guide.evidenceCorrectIndex < 3);
  assert.equal(guide.optionNotes.length, question.options.length);
  guide.optionNotes.forEach(note => meaningful(note, `${question.id}: diagnosis`));
  choice(guide.transfer, `${question.id}: transfer`);
  meaningful(guide.transfer.text, `${question.id}: transfer context`);
  meaningful(guide.transfer.explanation, `${question.id}: transfer reason`);
  assert.ok(guide.transfer.text.includes('自拟') || set.passages.some(p => p.text.includes(guide.transfer.text)), `${question.id}: transfer provenance`);
}

// Every original-index choice survives combined v4 backup. Old v3 has no teaching field.
let resources = emptyResources();
for (const item of [...libraryTexts, ...examSets]) for (const [key, task] of Object.entries(teachingTasks(item.id))) {
  resources = answerTeaching(resources, item.id, key, task.correctIndex);
}
assert.equal(Object.keys(resources.teaching).length, 101);
assert.equal(Object.values(resources.teaching).reduce((sum, item) => sum + Object.keys(item.answers).length, 0), 354);
const progress = emptyProgress(articles);
progress.resources = resources;
assert.deepEqual(restoreProgressWithReport(serializeProgress(progress, articles), articles).progress, progress);
const oldProgress = emptyProgress(articles);
oldProgress.resources.examAnswers = { CZ01: { 'CZ01-word': 1 } };
oldProgress.resources.notes = { 'text-001': '保留我的手记' };
assert.deepEqual(restoreProgressWithReport(serializeProgress(oldProgress, articles), articles).progress, oldProgress);
assert.equal(restoreProgressWithReport(serializeProgress(oldProgress, articles), articles).status, 'restored');
const v3Envelope = JSON.parse(serializeProgress(oldProgress, articles));
v3Envelope.version = 3;
const v3Restored = restoreProgressWithReport(JSON.stringify(v3Envelope), articles);
assert.equal(v3Restored.status, 'migrated');
assert.deepEqual(v3Restored.progress, oldProgress);
assert.match(v3Restored.message, /原有课程、主问题、收藏与手记保留/);
for (const bad of [-1, 3, 0.5, '0', null, true, Infinity]) assert.equal(answerTeaching(resources, 'text-001', 'focus', bad), resources);
assert.equal(answerTeaching(resources, 'unknown', 'focus', 0), resources);
for (const badTask of ['unknown', '__proto__', 'constructor', 'toString']) assert.equal(answerTeaching(resources, 'text-001', badTask, 0), resources);
const poisoned = structuredClone(resources);
poisoned.teaching['text-001'].answers = JSON.parse('{"focus":0,"evidence":-1,"transfer":99,"__proto__":{"polluted":true},"unknown":1}');
poisoned.teaching.constructor = { revision: 'oops', answers: { focus: 0 } };
const clean = restoreResources(poisoned, resourceRevisions).progress;
assert.deepEqual(clean.teaching['text-001'].answers, { focus: 0 });
assert.equal(Object.hasOwn(clean.teaching, 'constructor'), false);
assert.equal({}.polluted, undefined);
const changed = structuredClone(oldProgress);
changed.resources = { ...changed.resources, teaching: structuredClone(resources.teaching) };
changed.resources.teaching['text-001'].revision = 'older-guide';
const recovered = restoreProgressWithReport(serializeProgress(changed, articles), articles);
assert.equal(recovered.status, 'migrated');
assert.match(recovered.message, /导学有修订/);
assert.equal(recovered.progress.resources.teaching['text-001'], undefined);
assert.deepEqual(recovered.progress.resources.notes, oldProgress.resources.notes);
assert.deepEqual(recovered.progress.resources.examAnswers, oldProgress.resources.examAnswers);
assert.deepEqual(recovered.progress.resources.teaching.CZ01, resources.teaching.CZ01);
const revision = teachingRevision('text-001');
const source = libraryTexts.find(t => t.id === 'text-001');
const original = source.text;
try { source.text += '修订'; assert.notEqual(teachingRevision('text-001'), revision); } finally { source.text = original; }
console.log('TEACHING CHECKS PASSED: 84 unique reading guides, 51 question guides, 354 added tasks, exact evidence, v3-to-v4 and v4 round-trip, isolated revisions.');
