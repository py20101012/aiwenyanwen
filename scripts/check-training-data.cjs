#!/usr/bin/env node
/** Structural/provenance checks, not a substitute for teacher review. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const ROOT = path.resolve(__dirname, '..');
const digest = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const normal = value => value.replace(/[^\p{L}\p{N}]/gu, '');
const lines = value => value.split(/\r?\n/).map(v => v.trim()).filter(Boolean);
const ids = records => records.map(r => r.id);
function nonempty(value, context) { assert(typeof value === 'string' && value.trim(), `${context}: missing text`); }
function unique(records, context) { assert.equal(new Set(ids(records)).size, records.length, `${context}: duplicate IDs`); }
function provenance(value, context) {
  assert(value && typeof value.sheet === 'string' && value.sheet.trim(), `${context}: missing source sheet`);
  assert(Number.isSafeInteger(value.row) && value.row >= 5, `${context}: invalid source row`);
}
function webLinks(value, context) {
  for (const url of lines(value)) {
    const parsed = new URL(url);
    assert(['http:', 'https:'].includes(parsed.protocol) && parsed.hostname && !parsed.username && !parsed.password,
      `${context}: unsafe or credentialed URL`);
  }
}
function table(table, context) {
  assert(table.headers.length > 0, `${context}: no headers`);
  assert.equal(table.rows.length, table.sourceRows.length, `${context}: source-row mismatch`);
  assert(table.headers.every(v => typeof v === 'string'));
  table.rows.forEach((row, i) => {
    assert(row.every(v => typeof v === 'string'), `${context}: non-string cell`);
    provenance(table.sourceRows[i], context);
  });
}

function checkTrainingData(data) {
  assert.equal(data.source.fileName, '高考文言文分级训练_完整表格版.xlsx');
  assert.match(data.source.sha256, /^[a-f0-9]{64}$/);
  nonempty(data.source.notice, 'source notice');
  assert.deepEqual(ids(data.levels), [1, 2, 3, 4, 5]);
  assert.equal(data.cards.length, 40); assert.equal(data.units.length, 30);
  assert.equal(data.questions.length, 260); assert.equal(data.examSamples.length, 11);
  assert.equal(data.sourceRecords.rows.length, 28); assert.equal(data.passageSources.rows.length, 29);
  assert.equal(data.units.filter(u => u.materialKind === 'AI原创虚构短文').length, 10);
  assert.equal(data.units.filter(u => u.materialKind === '古代作品节选').length, 20);
  assert.equal(data.units.filter(u => u.passages.length > 1).length, 6);
  assert.equal(data.questions.filter(q => q.kind === 'short').length, 90);
  assert.equal(data.questions.filter(q => q.kind === 'choice').length, 170);
  assert.equal(data.corrections.length, 3, 'editorial audit log missing');
  assert.equal(data.questions.filter(q => q.kind === 'choice' && q.optionNotes.length === 0).length, 75, 'source workbook has 75 missing per-option explanations; do not invent them');
  assert.deepEqual(ids(data.cards), Array.from({ length: 40 }, (_, i) => `K${String(i + 1).padStart(3, '0')}`));
  assert.deepEqual(ids(data.units), Array.from({ length: 30 }, (_, i) => `V${String(i + 1).padStart(2, '0')}`));
  unique([...data.cards, ...data.units, ...data.questions, ...data.examSamples], 'all IDs');
  const groups = new Map([...data.cards, ...data.units].map(g => [g.id, g]));
  const questions = new Map(data.questions.map(q => [q.id, q]));
  for (const correction of data.corrections) {
    const q = questions.get(correction.questionId);
    assert(q, 'unknown correction target');
    assert(['answer', 'prompt', 'options[0]'].includes(correction.field), 'unsupported correction field');
    ['original', 'revised', 'reason'].forEach(k => nonempty(correction[k], `${q.id}.correction.${k}`));
    assert.notEqual(correction.original, correction.revised);
    provenance(correction.sourceRow, `${q.id}.correction`);
    assert.deepEqual(correction.sourceRow, correction.field === 'answer' ? q.answerSourceRow : q.sourceRow);
    assert.equal(correction.field === 'options[0]' ? q.options[0] : q[correction.field], correction.revised);
  }
  for (const level of data.levels) {
    provenance(level.sourceRow, `L${level.id}`);
    for (const key of ['name', 'wordRange', 'vocabulary', 'syntax', 'evidenceSpan', 'tasks', 'support', 'goal']) nonempty(level[key], `L${level.id}.${key}`);
    assert(level.minutes > 0);
  }
  for (const card of data.cards) {
    for (const key of ['module', 'title', 'rule', 'boundary', 'examples', 'exampleSource']) nonempty(card[key], `${card.id}.${key}`);
    assert.equal(card.questionIds.length, 2);
    assert(card.questionIds.every(id => /^I\d{3}$/.test(id)));
  }
  for (const unit of data.units) {
    assert.equal(unit.questionIds.length, 6);
    assert.deepEqual(unit.questionIds, Array.from({ length: 6 }, (_, i) => `${unit.id}Q${i + 1}`));
    for (const key of ['title', 'materialKind', 'goals', 'difficulty', 'method', 'source', 'teacher', 'boundary']) nonempty(unit[key], `${unit.id}.${key}`);
    assert(unit.wordCount > 0 && unit.minutes > 0);
    assert(unit.passages.length >= 1);
    for (const passage of unit.passages) {
      for (const key of ['label', 'title', 'text', 'source']) nonempty(passage[key], `${unit.id}.passage.${key}`);
      assert(passage.sourceRows.length >= 1);
      passage.sourceRows.forEach(s => provenance(s, `${unit.id}.passage`));
    }
    if (unit.materialKind === 'AI原创虚构短文') assert(unit.source.includes('虚构') && unit.source.includes('不出自古籍'));
    assert.equal(unit.questionIds.reduce((n, id) => n + questions.get(id).maxScore, 0), 12, `${unit.id}: expected 12 practice points`);
  }
  for (const group of groups.values()) {
    assert(data.levels.some(l => l.id === group.level), `${group.id}: invalid level`);
    provenance(group.sourceRow, group.id);
    assert.equal(new Set(group.questionIds).size, group.questionIds.length);
    for (const id of group.questionIds) assert.equal(questions.get(id)?.groupId, group.id, `${group.id}: broken question reference`);
    const { revision, ...content } = group;
    assert.equal(revision, digest({ ...content, questions: group.questionIds.map(id => questions.get(id)) }), `${group.id}: stale revision`);
  }

  let evidenceFragments = 0;
  for (const q of data.questions) {
    const group = groups.get(q.groupId);
    assert(group && group.questionIds.includes(q.id), `${q.id}: unknown or unlinked group`);
    assert.equal(q.level, group.level);
    assert(['choice', 'short'].includes(q.kind));
    for (const key of ['skill', 'prompt', 'answer', 'explanation', 'evidence', 'grading']) nonempty(q[key], `${q.id}.${key}`);
    provenance(q.sourceRow, q.id); provenance(q.answerSourceRow, `${q.id}.answer`);
    assert.equal(q.answerSourceRow.sheet, '答案解析');
    assert(Number.isSafeInteger(q.maxScore) && q.maxScore > 0);
    if (q.kind === 'choice') {
      assert.equal(q.options.length, 4);
      const sourceHasOptionNotes = q.groupId.startsWith('K') || Number(q.groupId.slice(1)) >= 26;
      assert.equal(q.optionNotes.length, sourceHasOptionNotes ? 4 : 0, `${q.id}: per-option explanation source mismatch`);
      assert.equal(new Set(q.options.map(normal)).size, 4, `${q.id}: duplicate options`);
      assert(Number.isSafeInteger(q.answerIndex) && q.answerIndex >= 0 && q.answerIndex < 4);
      assert.equal(q.answer, 'ABCD'[q.answerIndex]);
      q.options.forEach(o => nonempty(o, `${q.id}.option`));
      q.optionNotes.forEach((o, i) => assert(o.startsWith(`${'ABCD'[i]}：`), `${q.id}: option explanation order`));
      assert.equal(q.maxScore, 1); assert.deepEqual(q.rubric, []); assert.deepEqual(q.rubricPoints, []);
    } else {
      assert.equal(q.answerIndex, null); assert.deepEqual(q.options, []); assert.deepEqual(q.optionNotes, []);
      assert.equal(q.rubric.length, 3); assert.equal(q.rubricPoints.length, 3);
      assert(q.rubricPoints.every(n => Number.isFinite(n) && n > 0));
      assert.equal(q.rubricPoints.reduce((n, p) => n + p, 0), q.maxScore);
      assert.equal(q.maxScore, 3);
      assert(q.grading.includes('人工') || q.grading.includes('教师'), `${q.id}: missing manual grading limitation`);
    }
    assert.equal(q.hints.length, q.groupId.startsWith('V') ? 2 : 0, `${q.id}: hints lost or invented`);
    q.hints.forEach((h, i) => assert(h.startsWith(`提示${i + 1}：`), `${q.id}: hint order`));
    const bodies = q.text ? [normal(q.text)] : group.passages.map(p => normal(p.text));
    for (const fragment of lines(q.evidence)) {
      const quote = normal(fragment);
      assert(quote && bodies.some(body => body.includes(quote)), `${q.id}: evidence not found within a given material: ${fragment}`);
      evidenceFragments++;
    }
    const { revision, ...content } = q;
    assert.equal(revision, digest(content), `${q.id}: stale question revision`);
  }

  for (const key of ['skills', 'sourceRecords', 'examTypes', 'generationTemplate', 'overview', 'levelNotes', 'passageSources']) table(data[key], key);
  const sourceIds = new Set(data.sourceRecords.rows.map(r => r[0]));
  assert.equal(sourceIds.size, 28, 'duplicate source records');
  data.sourceRecords.rows.forEach(r => { nonempty(r[5], `${r[0]} source URL`); webLinks(r[5], r[0]); });
  data.passageSources.rows.forEach(r => {
    assert(groups.has(r[0]) && r[0].startsWith('V'));
    webLinks(r[7] || '', `${r[0]} passage source`);
    assert.match(r[9], /^[a-f0-9]{64}$/, `${r[0]} source version SHA256`);
    const unit = groups.get(r[0]);
    assert(unit.passages.some(p => normal(p.text).includes(normal(r[5])) && normal(p.text).includes(normal(r[6]))), `${r[0]}: passage boundary absent`);
  });
  const sampleIds = new Set(data.examSamples.map(s => s.id));
  for (const sample of data.examSamples) {
    assert.equal(sample.use, 'archive-only');
    ['title', 'text', 'boundary', 'examType'].forEach(k => nonempty(sample[k], `${sample.id}.${k}`));
    assert(sample.sourceIds.length && sample.sourceIds.every(id => sourceIds.has(id)), `${sample.id}: missing source reference`);
    sample.sourceRows.forEach(s => provenance(s, sample.id));
  }
  data.examTypes.rows.forEach((r, i) => {
    if (data.examTypes.sourceRows[i].row > 19) return; // Subsequent rows are the original teaching bridge table.
    for (const id of lines(r[8] || '')) assert(sampleIds.has(id), `${r[0]}: missing exam sample ${id}`);
    for (const id of lines(r[9] || '')) assert(sourceIds.has(id), `${r[0]}: missing source ${id}`);
  });
  const disputed = data.examSamples.find(s => s.id === 'AUTO-TJ2025-03');
  assert(disputed && disputed.boundary.includes('禁入自动评分'), 'disputed transcription warning lost');
  assert(!data.units.some(u => u.passages.some(p => p.title.includes('吕祖谦'))), 'disputed sample leaked into training');
  return { units: 30, cards: 40, questions: 260, choice: 170, short: 90, evidenceFragments };
}

function readGenerated() {
  const code = fs.readFileSync(path.join(ROOT, 'lib/training-data.ts'), 'utf8');
  const match = /export const trainingData: TrainingData = ([\s\S]*);\s*$/.exec(code);
  assert(match, 'generated data must contain a literal JSON value');
  return JSON.parse(match[1]);
}
function main() {
  const data = readGenerated();
  const result = checkTrainingData(data);
  const args = process.argv.slice(2);
  assert(args.length === 0 || (args.length === 2 && args[0] === '--input'), 'Usage: node scripts/check-training-data.cjs [--input <workbook-cells.json>]');
  if (args.length) {
    const cells = JSON.parse(fs.readFileSync(path.resolve(args[1]), 'utf8').replace(/^\uFEFF/, ''));
    const { buildTrainingData } = require('./import-training.cjs');
    assert.deepEqual(buildTrainingData(cells), data, 'source extraction does not reproduce committed data');
    const privateMarker = 'PRIVATE_ANSWER_MUST_NEVER_BE_EXPORTED';
    let personalCells = 0;
    for (const sheet of cells.sheets.filter(s => ['不变量练习', '变量练习'].includes(s.name))) {
      for (const row of sheet.values.slice(4)) if (row[0]) { row[7] = privateMarker; personalCells++; }
    }
    assert.equal(personalCells, 260);
    const privacyData = buildTrainingData(cells);
    assert.deepEqual(privacyData, data, 'personal answer columns altered exported teaching data');
    assert(!JSON.stringify(privacyData).includes(privateMarker));
    console.log('IMPORT PRIVACY CHECK PASSED: all 260 personal answer cells excluded.');
  }
  assert(!/(?:^|[\s"'(])(?:[A-Za-z]:[\\/]|\\\\)/m.test(JSON.stringify(data)), 'machine-local absolute path leaked into public data');
  // Reconstruct source wording to prove each explicit edit invalidates exactly
  // its question and dependent group, without invalidating unrelated learning.
  const sourceVersion = structuredClone(data);
  for (const edit of sourceVersion.corrections) {
    const q = sourceVersion.questions.find(q => q.id === edit.questionId);
    if (edit.field === 'options[0]') q.options[0] = edit.original;
    else q[edit.field] = edit.original;
  }
  for (const q of sourceVersion.questions) {
    const { revision, ...content } = q; q.revision = digest(content);
  }
  const sourceQuestions = new Map(sourceVersion.questions.map(q => [q.id, q]));
  for (const group of [...sourceVersion.cards, ...sourceVersion.units]) {
    const { revision, ...content } = group;
    group.revision = digest({ ...content, questions: group.questionIds.map(id => sourceQuestions.get(id)) });
  }
  assert.deepEqual(data.questions.filter((q, i) => q.revision !== sourceVersion.questions[i].revision).map(q => q.id), ['V11Q5', 'V11Q6', 'V24Q2']);
  assert.deepEqual(data.units.filter((u, i) => u.revision !== sourceVersion.units[i].revision).map(u => u.id), ['V11', 'V24']);
  assert(data.cards.every((c, i) => c.revision === sourceVersion.cards[i].revision));
  for (const [label, mutate] of [
    ['broken reference', d => { d.units[0].questionIds[0] = 'missing'; }],
    ['changed answer', d => { d.questions[0].answerIndex = 9; }],
    ['unsafe source', d => { d.sourceRecords.rows[0][5] = 'javascript:alert(1)'; }],
    ['lost warning', d => { d.examSamples.find(s => s.id === 'AUTO-TJ2025-03').boundary = 'verified'; }],
    ['false evidence', d => { d.questions[0].evidence = '这句话不在原文'; }],
  ]) {
    const copy = structuredClone(data); mutate(copy);
    assert.throws(() => checkTrainingData(copy), `${label} should fail`);
  }
  console.log(`TRAINING DATA CHECKS PASSED ${JSON.stringify(result)}; 5 negative cases rejected. Semantic grading remains human review.`);
}

module.exports = { checkTrainingData, readGenerated };
if (require.main === module) main();
