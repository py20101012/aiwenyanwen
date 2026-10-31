const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
// Test-only TypeScript loader; production is built by Next.js.
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, filename);
const source = require('../lib/curriculum-source.json');
const { annotations } = require('../lib/curriculum-notes.ts');
assert.equal(source.length, 100); assert.equal(annotations.length, 100);
const invalid = [];
source.forEach((lesson, i) => {
  for (const key of ['term', 'focus', 'evidence']) if (!lesson.text.includes(annotations[i][key])) invalid.push(`${lesson.number} ${lesson.title}: ${key}=${annotations[i][key]}`);
});
assert.deepEqual(invalid, [], 'Every annotated word and evidence quote must occur verbatim in its source');
const { articles, classics } = require('../lib/content.ts');
const { orderOptions } = require('../lib/option-order.ts');
const { emptyProgress, emptyArticle, emptyWord, serializeProgress, restoreProgress, contentRevision } = require('../lib/progress.ts');
assert.equal(articles.length, 108); assert.equal(classics.length, 8);
assert.equal(new Set(articles.map(a => a.id)).size, articles.length);
for (let level = 1; level <= 4; level++) assert.equal(articles.filter(a => a.level === level).length, 25);
let questions = 0, notes = 0;
for (const article of articles) {
  const text = article.paragraphs.flat().map(s => s.text).join('');
  if (article.sourceNumber) assert.equal(text, source[article.sourceNumber - 1].text, `Original source changed: ${article.title}`);
  assert.ok(article.notes.some(n => n.category === '积累'));
  assert.ok(article.notes.some(n => n.category === '推理'));
  assert.equal(new Set(article.notes.map(n => n.id)).size, article.notes.length);
  for (const segment of article.paragraphs.flat()) if (segment.noteId) assert.ok(article.notes.some(n => n.id === segment.noteId), `${article.id}: dangling note`);
  assert.ok(article.compass.yang.length && article.compass.yin.length);
  assert.equal(new Set([article.compass.yin[0], ...article.compass.yinDecoys]).size, 3);
  assert.ok(article.questions.length >= 3 && article.questions.length <= 5);
  article.questions.forEach((q, i) => {
    assert.equal(new Set(q.options).size, q.options.length);
    assert.ok(Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < q.options.length);
    assert.ok(q.explanation.length > 0);
    const ordered = orderOptions(q.options, q.correctIndex, `${article.id}-q${i}`);
    assert.equal(ordered.options[ordered.correctIndex], q.options[q.correctIndex]);
    assert.deepEqual(ordered, orderOptions(q.options, q.correctIndex, `${article.id}-q${i}`));
  });
  for (const note of article.notes) {
    assert.ok(text.includes(note.term), `${article.id}: term not in source`);
    assert.equal(note.prompts.length, 3);
    assert.equal(new Set(note.evidenceOptions).size, note.evidenceOptions.length);
    if (article.sourceNumber) {
      assert.ok(note.evidenceOptions.every(quote => text.includes(quote)), `${article.id}: all evidence choices must be verbatim source`);
      if (note.category === '积累') assert.ok(note.transfer.text.includes(note.term), `${article.id}: vocabulary transfer must use the target word`);
    }
    assert.ok(note.evidenceAnswer.length && note.evidenceAnswer.every(i => Number.isInteger(i) && i >= 0 && i < note.evidenceOptions.length));
    assert.equal(new Set(note.transfer.options).size, note.transfer.options.length);
    assert.ok(note.transfer.answer >= 0 && note.transfer.answer < note.transfer.options.length);
  }
  questions += article.questions.length; notes += article.notes.length;
}
const extendedQuestions = articles.filter(a => a.level >= 3).flatMap(a => a.questions.slice(3).map(q => q.question));
assert.equal(extendedQuestions.length, 75);
assert.ok(new Set(extendedQuestions).size >= 70, 'Advanced questions should be article-specific, not one repeated template');
const a = articles[0], b = articles[1], n = a.notes[0];
const progress = emptyProgress(articles);
progress.entries[a.id] = { ...emptyArticle(), selectedNoteId: n.id, words: { [n.id]: { ...emptyWord(), focus: 3, revealed: true, evidence: n.evidenceAnswer, checked: true, transfer: n.transfer.answer } }, answers: Object.fromEntries(a.questions.map((q, i) => [i, orderOptions(q.options, q.correctIndex, `${a.id}-q${i}`).correctIndex])), completed: true, stage: 'result', facts: a.compass.yang.map((_, i) => i), factsChecked: true, conclusion: 0 };
progress.entries[b.id] = { ...emptyArticle(), stage: 'practice', answers: { 0: 1 } };
progress.entries[b.id].reflection.scene = '只写原文中的画面，保存这句手记。';
progress.view = 'result'; progress.favorites = [a.id]; progress.reviewed = [`${a.id}:${n.id}`]; progress.warmup = { step: 2, picked: 0 };
assert.deepEqual(restoreProgress(serializeProgress(progress, articles), articles), progress, 'State must survive a refresh');
for (const raw of [null, '', '{', 'null', '[]', '{"version":999}', '{"revision":"old"}']) assert.deepEqual(restoreProgress(raw, articles), emptyProgress(articles));
const corrupt = JSON.parse(serializeProgress(progress, articles));
corrupt.data.entries[a.id].answers = { 0: 99, 1: -1, 2: '0' };
corrupt.data.entries[a.id].words[n.id] = { focus: 999, revealed: false, evidence: [0, 0, -1, '0', 99], checked: true, transfer: 0 };
corrupt.data.entries[a.id].facts = [999]; corrupt.data.favorites = [a.id, a.id, 'unknown'];
corrupt.data.entries[a.id].reflection = { scene: '文'.repeat(1200), reasoning: 123, whole: null };
corrupt.data.entries['unknown'] = { completed: true };
const cleaned = restoreProgress(JSON.stringify(corrupt), articles);
assert.equal(cleaned.entries[a.id].completed, false); assert.equal(cleaned.view, 'library');
assert.deepEqual(cleaned.entries[a.id].answers, {});
assert.equal(cleaned.entries[a.id].words[n.id].transfer, null);
assert.equal(cleaned.entries[a.id].words[n.id].checked, false);
assert.equal(cleaned.entries[a.id].factsChecked, false);
assert.equal(cleaned.entries[a.id].reflection.scene.length, 1000);
assert.equal(cleaned.entries[a.id].reflection.reasoning, '');
assert.deepEqual(cleaned.favorites, [a.id]); assert.equal(cleaned.entries.unknown, undefined);
assert.equal(cleaned.entries[b.id].answers[0], 1, 'Other article progress remains independent');
const revised = structuredClone(articles); revised[0].questions[0].options.reverse();
assert.notEqual(contentRevision(revised), contentRevision(articles));
const migrated = restoreProgress(serializeProgress(progress, articles), revised);
assert.deepEqual(migrated.entries[a.id].answers, {});
assert.equal(migrated.entries[a.id].completed, false);
assert.deepEqual(migrated.entries[b.id], progress.entries[b.id], 'Only changed article resets; other entries survive');
assert.deepEqual(migrated.favorites, progress.favorites);
const { readingMethods } = require('../lib/reading-methods.ts');
assert.equal(readingMethods.length, 3);
for (const method of readingMethods) {
  assert.ok(method.source && method.cue && method.reason);
  for (const q of [method, method.transfer]) {
    assert.equal(new Set(q.options).size, q.options.length);
    assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length);
  }
}
console.log(`DATA CHECKS PASSED: ${articles.length} articles, ${notes} notes, ${questions} questions; 4 levels x 25 + 8 classics. Source fidelity, answer mappings, persistence and corrupt-data recovery passed.`);
