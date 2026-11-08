const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { libraryTexts, examSets } = require('../lib/resource-data.json');
const manifest = require('./resource-integrity.json');

// This suite uses only checked-in data. It never needs the original private F: drive,
// a source-site login, or network access in CI.
const sha256 = value => crypto.createHash('sha256').update(value).digest('hex');
const hanCount = value => (value.match(/[\u3400-\u9fff\u{20000}-\u{323af}〇]/gu) || []).length;
const nonempty = (value, name) => assert.ok(typeof value === 'string' && value.trim().length > 0, `${name}: missing text`);
function safeUrl(value, name) {
  nonempty(value, name);
  const url = new URL(value);
  assert.equal(url.protocol, 'https:', `${name}: HTTPS source required`);
  assert.ok(url.hostname.includes('.') && !url.username && !url.password, `${name}: public source without credentials required`);
  assert.ok(!/^(localhost|127\.|0\.|10\.|192\.168\.|169\.254\.|\[)/i.test(url.hostname), `${name}: private address is not a source`);
}
function checkText(id, title, scope, text) {
  nonempty(title, `${id}.title`);
  nonempty(scope, `${id}.scope`);
  nonempty(text, `${id}.text`);
  assert.ok(hanCount(text) > 15, `${id}: implausibly short text`);
  assert.ok(!/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text), `${id}: email leaked into text`);
  assert.ok(!/https?:\/\/|<\/?(?:script|div|p|span|a)\b|点击下载|扫码|公众号|登录后|版权所有|参考答案|答案解析|译文|注释|赏析|[①②③④⑤⑥⑦⑧⑨⑩]/i.test(text), `${id}: webpage, annotation, or answer noise`);
  assert.equal(sha256(scope + '\n' + text), manifest.scopeTextSha256[id], `${id}: checked reading range/text changed; re-review the edition before updating its manifest`);
}

assert.equal(libraryTexts.length, 84);
assert.equal(new Set(libraryTexts.map(row => row.id)).size, 84);
assert.deepEqual(libraryTexts.map(row => row.id).sort(), Array.from({ length: 84 }, (_, index) => `text-${String(index + 1).padStart(3, '0')}`));
assert.equal(libraryTexts.filter(row => row.kind === '文言散文').length, 81);
assert.equal(libraryTexts.filter(row => row.kind.startsWith('附录')).length, 3);
for (const row of libraryTexts) {
  for (const key of ['author', 'stage', 'group', 'kind']) nonempty(row[key], `${row.id}.${key}`);
  checkText(row.id, row.title, row.scope, row.text);
  safeUrl(row.sourceUrl, `${row.id}.sourceUrl`);
  if (row.scopeSourceUrl) safeUrl(row.scopeSourceUrl, `${row.id}.scopeSourceUrl`);
  assert.equal(row.wordCount, hanCount(row.text), `${row.id}: displayed Han-character count`);
  assert.ok(!('questions' in row) && !('answers' in row), `${row.id}: this catalogue is not 84 sets of original questions`);
}

assert.equal(examSets.length, 17);
assert.equal(new Set(examSets.map(row => row.id)).size, 17);
assert.deepEqual(examSets.map(row => row.id).sort(), [
  ...Array.from({ length: 10 }, (_, index) => `CZ${String(index + 1).padStart(2, '0')}`),
  ...Array.from({ length: 7 }, (_, index) => `GZ${String(index + 1).padStart(2, '0')}`),
]);
const paperNames = new Set(examSets.map(row => row.title.replace(/（课[内外]）$/, '')));
assert.equal(paperNames.size, 15, '17 reading groups belong to 15 papers');
let passageCount = 0;
let numberedQuestionCount = 0;
let locatedQuestionCount = 0;
let pendingQuestionCount = 0;
for (const exam of examSets) {
  for (const key of ['title', 'stage', 'year', 'region', 'skills', 'sourceNote']) nonempty(exam[key], `${exam.id}.${key}`);
  safeUrl(exam.sourceUrl, `${exam.id}.sourceUrl`);
  if (exam.backupUrl) safeUrl(exam.backupUrl, `${exam.id}.backupUrl`);
  assert.ok(['located', 'pending'].includes(exam.sourceStatus), `${exam.id}: unknown source state`);
  const range = exam.questionRange.match(/^(\d+)—(\d+)$/);
  assert.ok(range, `${exam.id}: numbered-question range`);
  assert.equal(exam.questionCount, Number(range[2]) - Number(range[1]) + 1, `${exam.id}: count sub-questions as part of the numbered question`);
  assert.ok(!('questions' in exam) && !('answers' in exam), `${exam.id}: original questions and modern answers must remain source links`);
  assert.equal(new Set(exam.passages.map(passage => passage.label)).size, exam.passages.length);
  exam.passages.forEach((passage, index) => {
    nonempty(passage.label, `${exam.id}.passages[${index}].label`);
    checkText(`${exam.id}-${index + 1}`, passage.title, passage.scope, passage.text);
  });
  passageCount += exam.passages.length;
  numberedQuestionCount += exam.questionCount;
  if (exam.sourceStatus === 'located') {
    locatedQuestionCount += exam.questionCount;
    assert.ok(exam.sourceNote.includes('不代表命题方认证'));
  } else {
    pendingQuestionCount += exam.questionCount;
    assert.equal(exam.id, 'GZ07');
    assert.ok(exam.sourceNote.includes('未找到可确认同卷的配套答案'));
    assert.ok(exam.sourceNote.includes('正确／不正确'));
  }
}
assert.equal(passageCount, 34);
assert.equal(numberedQuestionCount, 75);
assert.equal(locatedQuestionCount, 70);
assert.equal(pendingQuestionCount, 5);
assert.equal(Object.keys(manifest.scopeTextSha256).length, 118);
assert.deepEqual(manifest.counts, {
  libraryTexts: 84, prose: 81, supplements: 3, examSets: 17, papers: 15,
  passages: 34, numberedQuestions: 75, locatedNumberedQuestions: 70, pendingNumberedQuestions: 5,
});

// Regression sentinels for the specific scope errors repaired in the source bundle.
const byId = id => libraryTexts.find(row => row.id === id);
assert.ok(byId('text-056').text.endsWith('壹是皆以修身为本。'), '大学之道 must not regain the excluded 知本 paragraph');
assert.ok(byId('text-047').text.startsWith('沛公军霸上'), '鸿门宴 starts at the checked excerpt, not the earlier narrative');
assert.ok(byId('text-047').text.endsWith('立诛杀曹无伤。'));
assert.ok(byId('text-071').text.endsWith('杀之以应陈涉。'), '陈涉世家 must not regain the later biography');
assert.ok(byId('text-073').text.endsWith('乃自刎而死。'), '项羽之死 must not regain the excluded dismemberment narrative');
assert.ok(!byId('text-066').text.includes('项脊生曰'));
assert.ok(!byId('text-075').text.includes('魏禧论曰'));
assert.notEqual(byId('text-003').text, byId('text-055').text, 'Keep the junior and senior Analects selections distinct');
const examJiezi = examSets.find(row => row.id === 'CZ02').passages[0];
assert.ok(examJiezi.text.startsWith('夫学须静也'));
assert.notEqual(examJiezi.text, byId('text-004').text, 'Do not replace an exam excerpt with the full reading edition');
assert.ok(!examSets.find(row => row.id === 'CZ01').passages[0].text.includes('同游者'));
assert.ok(examSets.find(row => row.id === 'CZ03').passages[2].scope.includes('非文言散文'));

const serialized = JSON.stringify({ libraryTexts, examSets });
assert.ok(!/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(serialized), 'No recipient email or contact data in public assets');
assert.ok(!/(?:^|["\s])[A-Z]:[\\/]/i.test(serialized), 'No private absolute filesystem paths in public assets');
for (const url of ['javascript:alert(1)', 'http://example.com', 'https://name:secret@example.com', 'https://localhost/a']) {
  assert.throws(() => safeUrl(url, 'unsafe URL fixture'));
}
console.log('RESOURCE CHECKS PASSED: 84 readings (81 prose + 3 supplements), 17 groups / 15 papers / 34 passages, 70 located + 5 pending numbered questions; all 118 reading editions match the checked scope/text fingerprints.');
