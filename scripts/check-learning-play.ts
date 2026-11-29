import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';

// Keep project imports compatible with the existing extensionless TypeScript source.
// This script runs with Node's type stripping; project modules are compiled in memory.
const load = createRequire(import.meta.url);
load.extensions['.ts'] = (module, filename) => {
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  (module as unknown as { _compile: (source: string, path: string) => void })._compile(compiled, filename);
};

const { knowledgeCards, cardRevision, puzzleRevision }: typeof import('../lib/learning-play') = load('../lib/learning-play.ts');
const { libraryTexts, examSets }: typeof import('../lib/resources') = load('../lib/resources.ts');
const { readingLessons, examCoaching, teachingRevision }: typeof import('../lib/teaching') = load('../lib/teaching.ts');
const { examPractice }: typeof import('../lib/exam-practice') = load('../lib/exam-practice.ts');
const { emptyResources, reviewKnowledge, orderPuzzle, checkPuzzle, resetPuzzle, setLearningFocus, answerTeaching, restoreResources, resourceRevisions }: typeof import('../lib/resource-progress') = load('../lib/resource-progress.ts');
const { emptyProgress, emptyArticle, contentRevision, serializeProgress, restoreProgressWithReport }: typeof import('../lib/progress') = load('../lib/progress.ts');
const { articles }: typeof import('../lib/content') = load('../lib/content.ts');
type LearningPlayProgress = import('../lib/resource-progress').LearningPlayProgress;

assert.equal(knowledgeCards.length, 135);
assert.equal(new Set(knowledgeCards.map(card => card.id)).size, 135);
assert.equal(knowledgeCards.filter(card => card.kind === 'texts').length, 84);
assert.equal(knowledgeCards.filter(card => card.kind === 'exams').length, 51);
for (const card of knowledgeCards) {
  assert.ok(card.title && card.term && card.quote && card.knowledge);
  assert.ok(cardRevision(card.id));
  assert.equal(cardRevision(card.id), cardRevision(card.id), 'stable card revision');
  if (card.kind === 'texts') {
    const text = libraryTexts.find(item => item.id === card.sourceId)!;
    const lesson = readingLessons[card.sourceId];
    assert.ok(text.text.split(/\n+/).some(paragraph => paragraph.includes(card.quote)));
    assert.equal(card.id, text.id);
    assert.equal(card.knowledge, lesson.focus.knowledge);
    assert.deepEqual(card.transfer, lesson.transfer);
    assert.equal(card.task, 'transfer');
  } else {
    const set = examSets.find(item => item.id === card.sourceId)!;
    const question = examPractice[card.sourceId].find(item => item.id === card.id)!;
    assert.ok(question);
    assert.equal(card.quote, question.evidence.quote);
    assert.ok(set.passages[question.evidence.passageIndex].text.split(/\n+/).some(paragraph => paragraph.includes(card.quote)));
    assert.equal(card.knowledge, examCoaching[question.id].known);
    assert.deepEqual(card.transfer, examCoaching[question.id].transfer);
    assert.equal(card.task, `${question.id}:transfer`);
  }
}
for (const text of libraryTexts) {
  const route = readingLessons[text.id].route;
  assert.ok(route.length >= 2);
  let previous = -1;
  for (const part of route) {
    assert.ok(part.quote.length >= 4 && part.gist.length >= 4);
    assert.ok(text.text.split(/\n+/).some(paragraph => paragraph.includes(part.quote)));
    const offset = text.text.indexOf(part.quote);
    assert.ok(offset > previous, `${text.id}: route follows original text order`);
    previous = offset;
  }
  assert.ok(puzzleRevision(text.id));
}
for (const id of ['unknown', '__proto__', 'constructor', 'toString']) {
  assert.equal(cardRevision(id), '');
  assert.equal(puzzleRevision(id), '');
}
assert.equal(puzzleRevision('CZ01'), '', 'exam groups are not automatically assigned a structural puzzle');

let baseline = emptyResources();
baseline.bookmarks = ['text-001', 'CZ01'];
baseline.readIds = ['text-002'];
baseline.notes = { 'text-001': '我的原有研读手记', CZ01: '原题依据仍须核对' };
baseline.examAnswers = { CZ01: { 'CZ01-word': 1 } };
baseline = answerTeaching(baseline, 'text-001', 'focus', 0);
baseline = answerTeaching(baseline, 'CZ01', 'CZ01-word:transfer', 0);
const baselineSnapshot = structuredClone(baseline);
const savedFocus = { cardId: knowledgeCards[99].id, mode: 'transfer' as const };
let all = setLearningFocus(baseline, savedFocus.cardId, savedFocus.mode);
const expectedFocusOnly: LearningPlayProgress = { cards: {}, puzzles: {}, focus: savedFocus };
assert.deepEqual(all.play, expectedFocusOnly);
assert.strictEqual(setLearningFocus(all, savedFocus.cardId, savedFocus.mode), all, 're-saving unchanged focus is a no-op');
for (const [index, card] of knowledgeCards.entries()) all = reviewKnowledge(all, card.id, index % 2 ? 'again' : 'recalled');
for (const text of libraryTexts) {
  const order = readingLessons[text.id].route.map((_, index) => index).reverse();
  const input = [...order];
  all = orderPuzzle(all, text.id, input);
  input.length = 0;
  assert.deepEqual(all.play!.puzzles[text.id].order, order, 'do not retain caller-owned arrays');
  all = checkPuzzle(all, text.id);
  assert.equal(all.play!.puzzles[text.id].checked, true, 'a complete incorrect attempt can be checked');
}
assert.deepEqual(baseline, baselineSnapshot, 'mutators are immutable');
assert.equal(Object.keys(all.play!.cards).length, 135);
assert.equal(Object.keys(all.play!.puzzles).length, 84);
assert.deepEqual(all.play!.focus, savedFocus, 'card review, puzzle order and check preserve position');
assert.deepEqual(all.teaching, baseline.teaching);
assert.deepEqual(all.notes, baseline.notes);
assert.deepEqual(all.examAnswers, baseline.examAnswers);
assert.deepEqual(restoreResources(all, resourceRevisions).progress, all);

const partial = orderPuzzle(all, 'text-001', [1]);
assert.equal(partial.play!.puzzles['text-001'].checked, false, 'reordering clears old check');
assert.strictEqual(checkPuzzle(partial, 'text-001'), partial, 'incomplete order cannot be checked');
const removed = resetPuzzle(partial, 'text-001');
assert.ok(!Object.hasOwn(removed.play!.puzzles, 'text-001'));
assert.deepEqual(removed.play!.cards, partial.play!.cards);
assert.deepEqual(removed.play!.focus, savedFocus, 'puzzle reset preserves the 100th card and transfer tab');
assert.deepEqual(removed.teaching, partial.teaching);
assert.equal(Object.keys(removed.play!.puzzles).length, 83);
const onlyPuzzle = orderPuzzle(emptyResources(), 'text-001', []);
assert.deepEqual(resetPuzzle(onlyPuzzle, 'text-001'), emptyResources(), 'remove an empty play container after reset');
const focusOnly = setLearningFocus(emptyResources(), 'text-084', 'knowledge');
assert.deepEqual(restoreResources(focusOnly, resourceRevisions).progress, focusOnly, 'focus-only state is preserved');
const focusWithPuzzle = orderPuzzle(focusOnly, 'text-001', []);
assert.deepEqual(resetPuzzle(focusWithPuzzle, 'text-001'), focusOnly, 'focus prevents deletion of otherwise empty play container');
assert.deepEqual(setLearningFocus(all, 'text-002', 'knowledge').play!.cards, all.play!.cards);
assert.deepEqual(setLearningFocus(all, 'text-002', 'knowledge').play!.puzzles, all.play!.puzzles);

for (const id of ['unknown', '__proto__', 'constructor', 'toString', 'CZ01']) {
  assert.strictEqual(orderPuzzle(all, id, [0]), all);
  assert.strictEqual(checkPuzzle(all, id), all);
  assert.strictEqual(resetPuzzle(all, id), all);
}
for (const id of ['unknown', '__proto__', 'constructor', 'toString', 'CZ01']) assert.strictEqual(reviewKnowledge(all, id, 'again'), all);
for (const id of ['unknown', '__proto__', 'constructor', 'toString', 'CZ01']) assert.strictEqual(setLearningFocus(all, id, 'knowledge'), all);
for (const mode of ['', null, true, 0, 'puzzle', '__proto__']) assert.strictEqual(setLearningFocus(all, 'text-001', mode as never), all);
for (const status of ['', null, 1, true, 'mastered', '__proto__']) assert.strictEqual(reviewKnowledge(all, 'text-001', status as never), all);
const sparse = new Array(2);
const inheritedOrder = Object.assign(Object.create([0, 1]), { length: 2 });
for (const invalid of [null, '0,1', {}, [0, 0], [-1], [999], [0.5], [NaN], ['0'], [true], sparse, inheritedOrder, [0, 1, 2, 3, 4, 5]]) {
  assert.strictEqual(orderPuzzle(all, 'text-001', invalid as never), all, `invalid order ${String(invalid)}`);
}
const staleCheck = structuredClone(all);
staleCheck.play!.puzzles['text-001'].revision = 'old';
assert.strictEqual(checkPuzzle(staleCheck, 'text-001'), staleCheck);
const inheritedEntry = structuredClone(all);
inheritedEntry.play!.puzzles['text-001'] = Object.create(all.play!.puzzles['text-001']);
assert.strictEqual(checkPuzzle(inheritedEntry, 'text-001'), inheritedEntry, 'inherited entry fields are not trusted');

const progress = emptyProgress(articles);
progress.view = 'play';
progress.resources = all;
progress.entries[articles[0].id] = { ...emptyArticle(), answers: { 0: 0 }, reflection: { scene: '保留画面', reasoning: '保留依据', whole: '保留整体' } };
const serialized = serializeProgress(progress, articles);
assert.equal(JSON.parse(serialized).version, 6);
assert.deepEqual(restoreProgressWithReport(serialized, articles).progress, progress);
assert.equal(restoreProgressWithReport(serialized, articles).status, 'restored');
const oldProgress = { ...progress, view: 'texts' as const, resources: baseline };
const oldEnvelope = JSON.parse(serializeProgress(oldProgress, articles));
oldEnvelope.version = 4;
const legacy = restoreProgressWithReport(JSON.stringify(oldEnvelope), articles);
assert.equal(legacy.status, 'migrated');
assert.ok(legacy.message.includes('原有课程、导学、主问题、收藏与手记保留'));
assert.deepEqual(legacy.progress, oldProgress, 'v4 course, teaching, original questions, notes and bookmarks survive');
for (const version of [2, 3]) {
  const envelope = { ...oldEnvelope, version };
  assert.deepEqual(restoreProgressWithReport(JSON.stringify(envelope), articles).progress, oldProgress);
}
const v1Progress = { ...oldProgress, resources: emptyResources() };
const v1Envelope = { version: 1, revision: contentRevision(articles), data: v1Progress };
assert.deepEqual(restoreProgressWithReport(JSON.stringify(v1Envelope), articles).progress, v1Progress, 'current-content v1 course backup remains compatible');
assert.equal(restoreProgressWithReport(JSON.stringify({ ...oldEnvelope, version: 8 }), articles).status, 'unsupported');

const changed = structuredClone(all);
changed.play!.cards['text-001'].revision = 'old';
changed.play!.puzzles['text-002'].revision = 'old';
const changedRestore = restoreResources(changed, resourceRevisions);
assert.deepEqual(changedRestore.resetPlayIds, ['card:text-001', 'puzzle:text-002']);
assert.ok(!changedRestore.progress.play!.cards['text-001']);
assert.ok(!changedRestore.progress.play!.puzzles['text-002']);
assert.deepEqual(changedRestore.progress.play!.puzzles['text-001'], all.play!.puzzles['text-001']);
assert.deepEqual(changedRestore.progress.play!.cards['text-002'], all.play!.cards['text-002']);
assert.deepEqual(changedRestore.progress.teaching, all.teaching);
assert.deepEqual(changedRestore.progress.examAnswers, all.examAnswers);
assert.deepEqual(changedRestore.progress.notes, all.notes);
assert.deepEqual(changedRestore.progress.play!.focus, savedFocus, 'changed interaction signatures do not move the learner');
const report = restoreProgressWithReport(serializeProgress({ ...progress, resources: changed }, articles), articles);
assert.equal(report.status, 'migrated');
assert.deepEqual(report.resetPlayIds, changedRestore.resetPlayIds);
assert.ok(report.message.includes('2 项积累卡或篇章拼图有修订'));

const card = knowledgeCards[0];
const oldCardRevision = cardRevision(card.id);
const oldPuzzleRevision = puzzleRevision(card.sourceId);
const oldTeachingRevision = teachingRevision(card.sourceId);
const originalKnowledge = card.knowledge;
try {
  card.knowledge += '测试修订';
  assert.notEqual(cardRevision(card.id), oldCardRevision);
  assert.equal(puzzleRevision(card.sourceId), oldPuzzleRevision);
  assert.equal(teachingRevision(card.sourceId), oldTeachingRevision);
  const restored = restoreResources(all, resourceRevisions);
  assert.deepEqual(restored.resetPlayIds, [`card:${card.id}`]);
  assert.deepEqual(restored.progress.play!.puzzles, all.play!.puzzles);
  assert.deepEqual(restored.progress.teaching, all.teaching);
} finally { card.knowledge = originalKnowledge; }
const routePart = readingLessons[card.sourceId].route[0];
const originalGist = routePart.gist;
try {
  routePart.gist += '测试结构修订';
  assert.notEqual(puzzleRevision(card.sourceId), oldPuzzleRevision);
  assert.equal(cardRevision(card.id), oldCardRevision, 'structure explanation revision does not reset an unrelated knowledge card');
} finally { routePart.gist = originalGist; }
const originalText = libraryTexts[0].text;
try {
  libraryTexts[0].text += '\n测试正文修订。';
  assert.notEqual(cardRevision(card.id), oldCardRevision, 'source context participates in card revision');
  assert.notEqual(puzzleRevision(card.sourceId), oldPuzzleRevision, 'source context participates in puzzle revision');
} finally { libraryTexts[0].text = originalText; }

function restorePlay(play: unknown): LearningPlayProgress | undefined {
  return restoreResources({ ...emptyResources(), play }, resourceRevisions).progress.play;
}
const cardEntry = { revision: cardRevision('text-001'), status: 'again' };
const puzzleEntry = { revision: puzzleRevision('text-001'), order: [0, 1, 2], checked: false };
for (const entry of [null, {}, { ...cardEntry, status: 'mastered' }, { ...cardEntry, status: 1 }, Object.create(cardEntry)]) {
  assert.equal(restorePlay({ cards: { 'text-001': entry }, puzzles: {} }), undefined);
}
for (const entry of [null, {}, { ...puzzleEntry, order: [0, 0] }, { ...puzzleEntry, order: [99] }, { ...puzzleEntry, order: [0], checked: true }, { ...puzzleEntry, checked: 1 }, Object.create(puzzleEntry)]) {
  assert.equal(restorePlay({ cards: {}, puzzles: { 'text-001': entry } }), undefined);
}
assert.equal(restorePlay(Object.create({ cards: { 'text-001': cardEntry }, puzzles: {} })), undefined);
assert.equal(restorePlay({ cards: Object.create({ 'text-001': cardEntry }), puzzles: {} }), undefined);
assert.equal(restoreResources(Object.create({ play: all.play }), resourceRevisions).progress.play, undefined);
const malicious = JSON.parse('{"cards":{"__proto__":{"polluted":true},"constructor":{"status":"recalled"},"unknown":{}},"puzzles":{"__proto__":{"polluted":true},"toString":{},"CZ01":{}}}');
assert.equal(restorePlay(malicious), undefined);
assert.equal(({} as { polluted?: boolean }).polluted, undefined);
const dirtyKnown = restorePlay({ cards: { ...malicious.cards, 'text-001': cardEntry }, puzzles: {} });
assert.deepEqual(Object.keys(dirtyKnown!.cards), ['text-001']);
assert.deepEqual(Object.keys(dirtyKnown!.puzzles), []);
for (const focus of [null, {}, { cardId: 'unknown', mode: 'knowledge' }, { cardId: '__proto__', mode: 'transfer' }, { cardId: 'text-001', mode: 'puzzle' }, { cardId: 'text-001', mode: 1 }, Object.create(savedFocus)]) {
  assert.equal(restorePlay({ focus }), undefined, 'invalid focus alone is discarded');
  const mixed = restorePlay({ cards: { 'text-001': cardEntry }, puzzles: { 'text-001': puzzleEntry }, focus });
  assert.equal(mixed!.focus, undefined);
  assert.ok(mixed!.cards['text-001']);
  assert.ok(mixed!.puzzles['text-001']);
}
assert.deepEqual(restorePlay({ focus: savedFocus }), { cards: {}, puzzles: {}, focus: savedFocus });
assert.equal(restorePlay(Object.create({ focus: savedFocus })), undefined);
const oldV5NoFocus = structuredClone(progress);
delete oldV5NoFocus.resources.play!.focus;
assert.deepEqual(restoreProgressWithReport(serializeProgress(oldV5NoFocus, articles), articles).progress, oldV5NoFocus, 'pre-focus v5 data remains compatible');

console.log('LEARNING PLAY CHECKS PASSED: 135 sourced knowledge cards, 84 ordered verbatim routes, immutable and validated interactions, saved card/mode focus, v5 round-trip, v1-v4 preservation, isolated signatures and prototype/invalid payload rejection.');
