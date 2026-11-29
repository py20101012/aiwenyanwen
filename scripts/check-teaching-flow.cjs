const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

// Test-only transpilation and alias resolution. No browser/dependencies/network,
// filesystem edits or production exports are required to inspect local components.
// SSR and the hook scheduler verify rendered content and callback contracts, not
// browser layout, DOM focus or native radio keyboard behaviour.
const root = path.resolve(__dirname, '..');
const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true };
const originalRequire = Module.prototype.require;
Module.prototype.require = function (request) {
  return originalRequire.call(this, request.startsWith('@/') ? path.join(root, request.slice(2)) : request);
};
for (const extension of ['.ts', '.tsx']) require.extensions[extension] = (loaded, filename) => loaded._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions }).outputText, filename);
require.extensions['.css'] = () => {};

const componentCode = new Map();
function componentModule(relative, names = [], mockReact) {
  const filename = path.join(root, relative);
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  if (mockReact) loaded.require = request => request === 'react' ? mockReact : Module.prototype.require.call(loaded, request);
  const key = `${relative}:${names.join(',')}`;
  if (!componentCode.has(key)) {
    const source = fs.readFileSync(filename, 'utf8') + (names.length ? `\nexport { ${names.join(', ')} };` : '');
    componentCode.set(key, ts.transpileModule(source, { compilerOptions }).outputText);
  }
  loaded._compile(componentCode.get(key), filename);
  return loaded.exports;
}
const markup = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));
const escaped = text => markup('span', { children: text }).slice(6, -7);
const occurrences = (text, part) => text.split(part).length - 1;
const noop = () => {};
function nodes(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return [];
  if (Array.isArray(node)) return node.flatMap(nodes);
  return typeof node === 'object' ? [node, ...nodes(node.props?.children)] : [];
}
const textOf = node => node === null || node === undefined || typeof node === 'boolean' ? '' : Array.isArray(node) ? node.map(textOf).join('') : typeof node === 'object' ? textOf(node.props?.children) : String(node);

// Parent-only hook harness: child AttemptChoice remains an actual React element,
// so this checks the exact options/callbacks supplied by the integration. Its own
// draft/confirmation handlers are exercised by check-attempt-choice.cjs.
function makeHarness(relative, name, initialProps) {
  const slots = [];
  let cursor = 0, changed = false, effects = [], tree, props = initialProps;
  const sameDeps = (left, right) => left && right && left.length === right.length && left.every((value, index) => Object.is(value, right[index]));
  const hooks = {
    ...React,
    useState(initial) {
      const index = cursor++;
      if (!slots[index]) slots[index] = { value: typeof initial === 'function' ? initial() : initial };
      return [slots[index].value, next => {
        const value = typeof next === 'function' ? next(slots[index].value) : next;
        if (!Object.is(value, slots[index].value)) { slots[index].value = value; changed = true; }
      }];
    },
    useMemo(factory, deps) {
      const index = cursor++;
      if (!slots[index] || !sameDeps(slots[index].deps, deps)) slots[index] = { value: factory(), deps };
      return slots[index].value;
    },
    useRef(initial) { const index = cursor++; if (!slots[index]) slots[index] = { current: initial }; return slots[index]; },
    useEffect(effect, deps) {
      const index = cursor++, previous = slots[index];
      if (!previous || !sameDeps(previous.deps, deps)) {
        slots[index] = { deps, cleanup: previous?.cleanup };
        effects.push(() => { slots[index].cleanup?.(); slots[index].cleanup = effect(); });
      }
    },
  };
  const Component = componentModule(relative, [name], hooks)[name];
  const api = {
    render() {
      let turns = 0;
      do {
        assert.ok(++turns < 20, `${name} must settle without an effect loop`);
        cursor = 0; changed = false; effects = []; tree = Component(props);
        for (const effect of effects) effect();
      } while (changed);
      return tree;
    },
    update(next) { props = { ...props, ...next }; return api.render(); },
    find(predicate) { return nodes(tree).find(predicate); },
    all(predicate) { return nodes(tree).filter(predicate); },
    unmount() { for (const slot of slots) slot?.cleanup?.(); },
  };
  api.render();
  return api;
}

const { articles } = require('../lib/content.ts');
const { emptyArticle } = require('../lib/progress.ts');
const { orderOptions } = require('../lib/option-order.ts');
const { AttemptChoice } = require('../app/attempt-choice.tsx');
const { WordTransferExercise } = require('../app/course-transfer.tsx');
const { transferClues } = require('../lib/transfer-clues.ts');
const { Practice, Reading } = componentModule('app/page.tsx', ['Practice', 'Reading']);
const { ExamTraining } = componentModule('app/resources.tsx', ['ExamTraining']);
const { examSets } = require('../lib/resources.ts');
const { examPractice } = require('../lib/exam-practice.ts');
const { examCoaching } = require('../lib/teaching.ts');
const { readingMethods } = require('../lib/reading-methods.ts');

let courseQuestions = 0, readingNotes = 0, savedExamAnswers = 0, examQuestions = 0;
for (const article of articles) {
  const base = { article, answers: {}, onAnswer: noop, onFinish: noop, onBack: noop };
  const fresh = markup(Practice, base);
  const paragraphs = article.paragraphs.map(paragraph => paragraph.map(segment => segment.text).join(''));
  assert.ok(fresh.includes('id="practice-source"'), `${article.id}: practice must retain source text`);
  const displayedParagraphs = [...fresh.matchAll(/<p\b[^>]*class="practice-original-paragraph"[^>]*>([\s\S]*?)<\/p>/g)].map(match => match[1]);
  assert.deepEqual(displayedParagraphs, paragraphs.map(escaped), `${article.id}: original paragraphs must remain complete and in source order`);
  assert.equal(occurrences(fresh, 'class="attempt-options"'), article.questions.length);
  assert.equal(occurrences(fresh, '想好了，核对判断'), article.questions.length);
  assert.equal(occurrences(fresh, 'class="attempt-explanation"'), 0, `${article.id}: feedback must not reveal before confirmation`);
  assert.match(fresh, /class="primary-button finish" disabled=""/);

  const correctAnswers = Object.fromEntries(article.questions.map((question, index) => [index, orderOptions(question.options, question.correctIndex, `${article.id}-q${index}`).correctIndex]));
  const completed = markup(Practice, { ...base, answers: correctAnswers });
  assert.equal(occurrences(completed, 'class="attempt-explanation"'), article.questions.length);
  assert.doesNotMatch(completed, /class="primary-button finish" disabled=""/);
  for (const question of article.questions) assert.ok(completed.includes(escaped(question.explanation)), `${article.id}: correct-answer explanation missing`);

  const writes = [];
  const harness = makeHarness('app/page.tsx', 'Practice', { ...base, answers: correctAnswers, onAnswer: (question, answer) => writes.push([question, answer]) });
  const choices = harness.all(node => node.type === AttemptChoice);
  assert.equal(choices.length, article.questions.length);
  article.questions.forEach((question, index) => {
    const ordered = orderOptions(question.options, question.correctIndex, `${article.id}-q${index}`);
    assert.deepEqual(choices[index].props.options, ordered.options.map((label, value) => ({ label, value })), `${article.id}/${index}: persisted display values changed`);
    assert.equal(choices[index].props.correctValue, ordered.correctIndex);
    assert.equal(choices[index].props.answer, ordered.correctIndex);
    ordered.options.forEach((_, value) => {
      choices[index].props.onConfirm(value);
      assert.deepEqual(writes.at(-1), [index, value], `${article.id}/${index}: confirm must retain display index`);
    });
    const wrong = ordered.correctIndex === 0 ? 1 : 0;
    const incorrect = markup(Practice, { ...base, answers: { [index]: wrong } });
    assert.ok(incorrect.includes(escaped(`这次选的是“${ordered.options[wrong]}”，参考判断是“${ordered.options[ordered.correctIndex]}”。`)), `${article.id}/${index}: wrong-answer contrast missing`);
    assert.ok(incorrect.includes(escaped(question.explanation)), `${article.id}/${index}: correction evidence missing`);
    assert.ok(incorrect.includes('不补造理由'), `${article.id}/${index}: uncertainty boundary missing`);
    courseQuestions++;
  });
  const finish = () => harness.find(node => node.type === 'button' && node.props.className === 'primary-button finish');
  assert.equal(finish().props.disabled, false);
  choices[0].props.onDraftChange(true); harness.render();
  assert.equal(finish().props.disabled, true, 'an unconfirmed retry blocks finish even with previously saved answers');
  harness.all(node => node.type === AttemptChoice)[0].props.onDraftChange(false); harness.render();
  assert.equal(finish().props.disabled, false, 'confirm/cancel releases the unfinished guard');
  harness.unmount();

  for (const note of article.notes) {
    const reading = markup(Reading, {
      article, selectedNote: note, hintLevel: 0, revealed: false, onSelect: noop, onReveal: noop, onPickLevel: noop,
      evidenceSelected: [], evidenceChecked: false, transferAnswer: null, onToggleEvidence: noop,
      onCheckEvidence: noop, onTransferAnswer: noop, trail: emptyArticle(), onTrail: noop, onPractice: noop, onBack: noop,
    });
    assert.ok(reading.includes('id="course-original"'), `${article.id}/${note.id}: source must remain available`);
    assert.ok(reading.includes(escaped(note.evidencePrompt)), `${article.id}/${note.id}: evidence task unavailable before meaning reveal`);
    for (const option of note.evidenceOptions) assert.ok(reading.includes(escaped(option)), `${article.id}/${note.id}: evidence option missing`);
    assert.equal(occurrences(reading, 'class="evidence-choice"'), note.evidenceOptions.length);
    assert.ok(reading.indexOf('class="evidence-box"') < reading.indexOf('我已尝试，核对释义'), `${article.id}/${note.id}: evidence must precede meaning reveal`);
    assert.ok(!reading.includes('class="answer"'), `${article.id}/${note.id}: final meaning panel revealed early`);
    for (const prompt of note.prompts) assert.ok(reading.includes(escaped(prompt)), `${article.id}/${note.id}: parallel context clue missing`);
    const exercise = { article, note, onConfirm: noop };
    const freshTransfer = markup(WordTransferExercise, exercise);
    const excerpt = freshTransfer.match(/<blockquote>(.*?)<\/blockquote>/s)?.[1]?.replace(/<\/?mark>/g, '');
    assert.ok(excerpt && paragraphs.some(text => escaped(text).includes(excerpt)), article.id + '/' + note.id + ' must quote an actual original sentence');
    assert.ok(freshTransfer.includes(escaped(note.transfer.text)));
    assert.doesNotMatch(freshTransfer, /class="transfer-comparison"/);
    const clue = transferClues[note.transfer.text] ?? note.transfer.reason;
    for (const answer of [note.transfer.answer, (note.transfer.answer + 1) % note.transfer.options.length]) {
      const marked = markup(WordTransferExercise, { ...exercise, answer });
      assert.match(marked, /class="transfer-comparison"/);
      assert.ok(marked.includes(escaped(clue)) && marked.includes(escaped(note.finalMeaning)));
    }
    readingNotes++;
  }
}

for (const set of examSets) {
  const base = { set, answers: {}, guidedAnswers: {}, onTeach: noop, onAnswer: noop, onReset: noop, onLocate: noop };
  const fresh = markup(ExamTraining, base);
  assert.ok(occurrences(fresh, 'class="attempt-options"') >= 3, 'exam main questions retain confirmation controls alongside their subtasks');
  for (const question of examPractice[set.id]) assert.equal(occurrences(fresh, `<legend class="attempt-sr-only">${escaped(question.prompt)}</legend>`), 1, `${question.id}: main confirmation group missing`);
  assert.equal(occurrences(fresh, 'class="exam-transfer-disclosure"'), 3, 'every exam transfer is independently available');
  assert.ok(!fresh.includes('逐项拆解：错在何处'), 'main explanations start unrevealed');
  assert.ok(fresh.includes('回忆之后，翻开可调用的知识'));
  const writes = [];
  const harness = makeHarness('app/resources.tsx', 'ExamTraining', { ...base, onAnswer: (id, answer) => writes.push([id, answer]) });
  const choices = harness.all(node => node.type === AttemptChoice);
  examPractice[set.id].forEach((question, index) => {
    const ordered = orderOptions(question.options, question.correctIndex, question.id);
    assert.deepEqual(choices[index].props.options, ordered.options.map(label => ({ label, value: question.options.indexOf(label) })), `${question.id}: exam must retain original index values`);
    assert.equal(choices[index].props.correctValue, question.correctIndex);
    for (let answer = 0; answer < question.options.length; answer++) {
      choices[index].props.onConfirm(answer);
      assert.deepEqual(writes.at(-1), [question.id, answer]);
      const checked = markup(ExamTraining, { ...base, answers: { [question.id]: answer } });
      assert.ok(checked.includes(escaped(examCoaching[question.id].optionNotes[answer])), `${question.id}: selected-option note missing`);
      assert.ok(checked.includes(escaped(question.explanation)), `${question.id}: explanation missing`);
      assert.ok(checked.includes(escaped(question.evidence.quote)), `${question.id}: source quote missing`);
      assert.ok(checked.includes('逐项拆解：错在何处'), `${question.id}: comparison missing`);
      for (const note of examCoaching[question.id].optionNotes) assert.ok(checked.includes(escaped(note)), `${question.id}: comparison option note missing`);
      savedExamAnswers++;
    }
    examQuestions++;
  });
  harness.unmount();
}

const workshop = makeHarness('app/method-lab.tsx', 'MethodLab', {});
for (let index = 0; index < readingMethods.length; index++) {
  const method = readingMethods[index];
  workshop.find(node => node.type === 'button' && textOf(node) === method.title).props.onClick();
  workshop.render();
  const choices = workshop.all(node => node.type === AttemptChoice);
  assert.equal(choices.length, 2, `${method.id}: main and transfer must render without unlock`);
  const main = orderOptions([...method.options], method.answer, `${method.id}-method`);
  const transfer = orderOptions([...method.transfer.options], method.transfer.answer, `${method.id}-new-context`);
  for (const [position, ordered] of [[0, main], [1, transfer]]) {
    assert.deepEqual(choices[position].props.options, ordered.options.map((label, value) => ({ label, value })));
    assert.equal(choices[position].props.correctValue, ordered.correctIndex);
    choices[position].props.onConfirm(ordered.correctIndex); workshop.render();
    assert.equal(workshop.all(node => node.type === AttemptChoice)[position].props.answer, ordered.correctIndex, `${method.id}: workshop saved display value changed`);
  }
  // SSR of each selected method with no recorded attempts.
  let stateCall = 0;
  const mocked = { ...React, useState() { stateCall++; return [stateCall === 1 ? index : {}, noop]; } };
  const { MethodLab } = componentModule('app/method-lab.tsx', [], mocked);
  const fresh = markup(MethodLab);
  assert.equal(occurrences(fresh, 'class="attempt-options"'), 2);
  assert.ok(fresh.includes(escaped(method.text)) && fresh.includes(escaped(method.transfer.text)));
  assert.ok(!fresh.includes(escaped(method.reason)), `${method.id}: main explanation shown before confirmation`);
  assert.ok(!fresh.includes(escaped(method.transfer.reason)), `${method.id}: transfer explanation shown before confirmation`);
}
workshop.unmount();

// A correction receipt describes the final, confirmed answers in this practice visit.
const lesson = articles[0];
const keyed = lesson.questions.map((q, i) => orderOptions(q.options, q.correctIndex, lesson.id + '-q' + i).correctIndex);
const wrong = (keyed[0] + 1) % lesson.questions[0].options.length;
let savedAnswers = { ...keyed, 0: wrong };
let completion;
const replay = makeHarness('app/page.tsx', 'Practice', {
  article: lesson, answers: savedAnswers, previouslyCompleted: true, onBack: noop,
  onAnswer(index, value) { savedAnswers = { ...savedAnswers, [index]: value }; },
  onFinish(value) { completion = value; },
});
function checkConfirmed(answer, expectedCorrections) {
  replay.find(node => node.type === AttemptChoice).props.onConfirm(answer);
  replay.update({ answers: savedAnswers, previouslyCompleted: false });
  replay.find(node => node.type === 'button' && node.props.className === 'primary-button finish').props.onClick();
  assert.deepEqual(completion, { firstCompletion: false, correctedQuestions: expectedCorrections });
}
checkConfirmed(wrong, []);
const restored = makeHarness('app/page.tsx', 'Practice', {
  article: lesson, answers: savedAnswers, previouslyCompleted: false, onBack: noop, onAnswer: noop,
  onFinish(value) { completion = value; },
});
restored.find(node => node.type === 'button' && node.props.className === 'primary-button finish').props.onClick();
assert.deepEqual(completion, { firstCompletion: false, correctedQuestions: [] }, 'undated, fully answered work has no proof of a first completion');
checkConfirmed(keyed[0], [0]);
checkConfirmed(keyed[0], [0]);
checkConfirmed(wrong, []);
replay.unmount();

// Checkbox edits are local. Only the explicit confirm action publishes a score.
const { trainingData } = require('../lib/training-data.ts');
const { trainingTransfers } = require('../lib/training-transfer.ts');
const { TrainingTransferPractice } = require('../app/training-transfer.tsx');
for (const group of [...trainingData.cards, ...trainingData.units]) {
  const exercise = trainingTransfers[group.id];
  const questions = trainingData.questions.filter(q => group.questionIds.includes(q.id));
  const props = { groupId: group.id, questions, onConfirm: noop };
  const fresh = markup(TrainingTransferPractice, props);
  assert.ok(fresh.includes(escaped(exercise.passage)) && fresh.includes(escaped(exercise.prompt)));
  assert.doesNotMatch(fresh, /class="transfer-comparison"/);
  const anchor = questions.find(q => q.id === exercise.anchorId);
  for (const answer of [0, 1]) {
    const checked = markup(TrainingTransferPractice, { ...props, answer });
    assert.match(checked, /class="transfer-comparison"/);
    for (const text of [anchor.evidence, exercise.evidence, exercise.explanation, exercise.comparison]) {
      assert.ok(checked.includes(escaped(text)), group.id + ': missing evidence for comparing both passages');
    }
  }
}
const essay = trainingData.questions.find(question => question.kind === 'short');
const { TrainingGrading } = require('../app/training-grading.tsx');
const grading = (rubric, celebrate) => markup(TrainingGrading, {
  title: '回归测试', questions: [essay], attemptNumber: 1, currentId: null, celebrate,
  attempt: { answers: { [essay.id]: '原答' }, rubric },
  onPick: noop, onConfirm: noop, onLeave: noop, onReport: noop,
});
assert.doesNotMatch(grading({}, false), /本次简答核评完成/);
const explicitZero = grading({ [essay.id]: [] }, true);
assert.match(explicitZero, /本次简答核评完成/);
assert.ok(explicitZero.includes('自评 0 / ' + essay.maxScore + ' 分'));
assert.doesNotMatch(explicitZero, /写到了全部评分点/);
const fullReview = grading({ [essay.id]: essay.rubric.map((_, i) => i) }, false);
assert.ok(fullReview.includes('自评 ' + essay.maxScore + ' / ' + essay.maxScore + ' 分'));
assert.match(fullReview, /全部评分点/);
assert.doesNotMatch(fullReview, /data-celebrate="true"/);
const confirmedPoints = [];
let pauses = 0;
const checklistProps = {
  question: essay, hasNext: true,
  onConfirm: points => confirmedPoints.push([...points]), onLeave: () => { pauses++; },
};
const checklist = makeHarness('app/training-grading.tsx', 'PointChecklist', checklistProps);
const tick = (component, checked) => {
  component.find(node => node.type === 'input' && node.props.type === 'checkbox').props.onChange({ target: { checked } });
  component.render();
};
const action = (component, label) => component.find(node => node.type === 'button' && label.test(textOf(node))).props.onClick();
tick(checklist, true);
assert.deepEqual(confirmedPoints, []);
action(checklist, /稍后核评/);
assert.equal(pauses, 1);
assert.deepEqual(confirmedPoints, []);
checklist.unmount();
const reopened = makeHarness('app/training-grading.tsx', 'PointChecklist', checklistProps);
assert.equal(reopened.find(node => node.type === 'input').props.checked, false);
assert.equal(reopened.find(node => node.type === 'button' && /确认 0 分/.test(textOf(node))).props.disabled, true);
reopened.find(node => node.type === 'label' && /本题评 0 分/.test(textOf(node))).props.children[0].props.onChange({ target: { checked: true } });
reopened.render();
action(reopened, /确认 0 分/);
assert.deepEqual(confirmedPoints, [[]], 'explicit zero remains distinguishable from pending');
tick(reopened, true);
action(reopened, /下一题/);
assert.deepEqual(confirmedPoints, [[], [0]]);
reopened.unmount();
const revisit = makeHarness('app/training-grading.tsx', 'PointChecklist', { ...checklistProps, saved: [0], hasNext: false });
assert.equal(revisit.find(node => node.type === 'input').props.checked, true);
assert.ok(revisit.find(node => node.type === 'button' && /完成核评/.test(textOf(node))));
revisit.unmount();

assert.equal(articles.length, 108);
assert.equal(courseQuestions, 399);
assert.equal(readingNotes, 218);
assert.equal(examQuestions, 51);
assert.equal(readingMethods.length * 2, 6);
console.log(`TEACHING FLOW CHECKS PASSED: ${articles.length} course originals / ${courseQuestions} explicit-confirm questions / ${readingNotes} evidence-before-meaning tasks; ${examSets.length} exam sets / ${examQuestions} main questions / ${savedExamAnswers} saved-answer explanations; 6 workshop questions with independent transfer. Original index conventions and finish-draft guard preserved.`);

const { rubricExcerpt, rubricContextNote } = require('../app/training-grading-excerpts.ts');
const { TrainingRubricFeedback } = require('../app/training-grading.tsx');
const { TrainingEvidenceProvider } = require('../app/training-evidence.tsx');
const { locateTrainingEvidence, trainingParagraphs } = require('../lib/training-evidence.ts');

function receiptFor(unit, question, saved) {
  return markup(TrainingEvidenceProvider, { group: unit, enabled: true,
    children: React.createElement(TrainingRubricFeedback, { question, saved }) });
}

let linkedPoints = 0;
let scoringStates = 0;
for (const unit of trainingData.units) {
  let linksForUnit = 0;
  for (const q of trainingData.questions.filter(q => q.groupId === unit.id && q.kind === 'short')) {
    for (const [i] of q.rubric.entries()) {
      const quote = rubricExcerpt(q, i);
      if (!quote) continue;
      linksForUnit++;
      const fragments = locateTrainingEvidence(unit, q, quote);
      assert.equal(fragments.length, quote.split('\n').length, q.id);
      for (const fragment of fragments) {
        assert.ok(fragment.locations.length, q.id + ' point ' + (i + 1) + ' must locate every part of the quote');
        for (const location of fragment.locations) {
          const text = trainingParagraphs(unit.passages[location.passageIndex].text)[location.paragraphIndex];
          assert.equal(text.slice(location.start, location.end), fragment.quote, q.id);
        }
      }
      assert.equal(rubricExcerpt({ ...q, revision: 'changed' }, i), undefined, 'never attach an old excerpt to revised scoring points');
    }
    for (let mask = -1; mask < 2 ** q.rubric.length; mask++) {
      const saved = mask < 0 ? undefined : q.rubric.map((_, i) => i).filter(i => (1 << i) & mask);
      const status = !saved ? 'pending' : !saved.length ? 'zero' : saved.length === q.rubric.length ? 'full' : 'partial';
      const html = receiptFor(unit, q, saved);
      assert.ok(html.includes('data-state="' + status + '"'), q.id);
      if (saved) {
        assert.ok(html.includes('定位原句'), q.id + ': every confirmed answer must have evidence');
        assert.equal(html.includes('下一处可补'), status !== 'full', q.id);
        if (saved.some(i => rubricExcerpt(q, i))) assert.ok(html.includes('grading-earned-evidence'), q.id);
      } else assert.ok(!html.includes('定位原句'), q.id + ': do not invent confirmed feedback for a pending question');
      scoringStates++;
    }
  }
  assert.ok(linksForUnit > 0, unit.id + ': re-review excerpts if all reviewed point links disappear');
  linkedPoints += linksForUnit;
}
const essayById = id => trainingData.questions.find(q => q.id === id);
const unitFor = q => trainingData.units.find(u => u.id === q.groupId);
const eitherExample = essayById('V13Q4');
assert.equal(rubricExcerpt(eitherExample, 0), undefined);
assert.equal(rubricExcerpt(eitherExample, 1), undefined);
assert.ok(rubricContextNote(eitherExample).includes('任选一例'), 'accept both allowed examples');
const negative = essayById('V20Q5');
assert.equal(rubricExcerpt(negative, 0), undefined);
assert.equal(rubricExcerpt(negative, 1), undefined);
const negativeReceipt = receiptFor(unitFor(negative), negative, []);
assert.ok(negativeReceipt.includes('不宜') && negativeReceipt.includes('本题原文依据 · 结合上下文核对'));
assert.ok(!negativeReceipt.includes('<details'), 'fallback evidence must already be visible');
assert.match(rubricExcerpt(essayById('V24Q5'), 1), /非.*则/, 'retain the complete conditional');
const dual = essayById('V22Q4');
const dualReceipt = receiptFor(unitFor(dual), dual, [0]);
assert.ok(dualReceipt.includes('grading-earned-evidence') && dualReceipt.includes('grading-gap-evidence'));
assert.ok(dualReceipt.includes('data-passage-index="0"') && dualReceipt.includes('data-passage-index="1"'),
  'earned and missing points in this cross-text question must point to their respective passages');
assert.deepEqual(rubricExcerpt(essayById('V20Q4'), 2).split('\n'), ['宫中之事', '营中之事']);
assert.equal(rubricContextNote({ ...negative, revision: 'changed' }), undefined);
console.log('RUBRIC FEEDBACK CHECKED:', scoringStates, 'scoring states and', linkedPoints, 'reviewed point-level source links.');
