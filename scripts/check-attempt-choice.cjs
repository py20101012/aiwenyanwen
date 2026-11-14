const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

// No DOM/browser substitute is installed. This checks state transitions, callback
// semantics and server markup; keyboard/visual QA belongs to the page's browser QA.
const filename = path.resolve(__dirname, '../app/attempt-choice.tsx');
const source = fs.readFileSync(filename, 'utf8');
const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true };
const code = ts.transpileModule(`${source}\nexport { initialAttempt, updateAttempt, showsFeedback, hasDraft };`, { compilerOptions }).outputText;
function loadComponent(react = React) {
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const requireFromFile = Module.createRequire(filename);
  loaded.require = (request) => request === 'react' ? react : request.endsWith('.css') ? {} : requireFromFile(request);
  loaded._compile(code, filename);
  return loaded.exports;
}
const { AttemptChoice, initialAttempt, updateAttempt, showsFeedback, hasDraft } = loadComponent();
const values = [7, 3, 9];
let attempt = initialAttempt(undefined);
assert.equal(showsFeedback(attempt, undefined), false);
assert.equal(hasDraft(attempt, undefined), false);
assert.equal(updateAttempt(attempt, { type: 'confirm' }, values), attempt, 'empty draft cannot confirm');
assert.equal(updateAttempt(attempt, { type: 'select', value: -1 }, values), attempt, 'invalid value cannot select');
attempt = updateAttempt(attempt, { type: 'select', value: 3 }, values);
assert.equal(hasDraft(attempt, undefined), true);
assert.equal(showsFeedback(attempt, undefined), false);
attempt = updateAttempt(attempt, { type: 'confirm' }, values);
assert.equal(showsFeedback(attempt, 3), true);
attempt = updateAttempt(attempt, { type: 'select', value: 7 }, values);
assert.equal(showsFeedback(attempt, 3), false, 'draft must hide a previous explanation');
assert.equal(hasDraft(attempt, 3), true);
attempt = updateAttempt(initialAttempt(3), { type: 'retry' }, values);
assert.equal(attempt.draft, undefined);
assert.equal(hasDraft(attempt, 3), true, 'retry remains unfinished even before selecting');
attempt = updateAttempt(attempt, { type: 'select', value: 3 }, values);
assert.equal(showsFeedback(attempt, 3), false, 'same saved answer is still an unconfirmed attempt');
attempt = updateAttempt(attempt, { type: 'confirm' }, values);
assert.equal(showsFeedback(attempt, 3), true);
assert.equal(hasDraft(initialAttempt(3), 3), false, 'cancel returns to saved state');

const fixture = {
  id: 'old-course:q1', label: '从哪里可以找到依据？',
  options: [{ value: 7, label: '句内线索' }, { value: 3, label: '上下文线索' }, { value: 9, label: '只凭印象' }],
  correctValue: 3, explanation: 'CORRECT_EXPLANATION', incorrectExplanation: 'WRONG_EXPLANATION', onConfirm: () => {},
};
function html(props = {}) { return renderToStaticMarkup(React.createElement(AttemptChoice, { ...fixture, ...props })); }
const initialHtml = html();
assert.equal((initialHtml.match(/type="radio"/g) || []).length, 3);
assert.match(initialHtml, /<fieldset[^>]+aria-describedby=/);
assert.match(initialHtml, /<legend[^>]*>从哪里可以找到依据？<\/legend>/);
assert.match(initialHtml, /disabled=""/);
assert.doesNotMatch(initialHtml, /CORRECT_EXPLANATION|WRONG_EXPLANATION/);
assert.match(html({ answer: 3 }), /CORRECT_EXPLANATION/);
assert.doesNotMatch(html({ answer: 3 }), /WRONG_EXPLANATION/);
assert.match(html({ answer: 9 }), /WRONG_EXPLANATION/);
assert.doesNotMatch(html({ answer: 100 }), /CORRECT_EXPLANATION|WRONG_EXPLANATION/);
assert.doesNotMatch(html({ answer: null }), /CORRECT_EXPLANATION|WRONG_EXPLANATION/);
assert.match(html({ options: [{ value: 3, label: '甲' }, { value: 3, label: '乙' }] }), /暂时无法核对/);
assert.match(html({ correctValue: 100 }), /暂时无法核对/);
assert.match(html({ answer: 3 }), /不代表已经掌握/);

// Execute the component with a small deterministic hook scheduler. This calls
// the real component handlers rather than duplicating their behaviour in tests.
function makeHarness(initialProps) {
  const slots = [];
  let cursor = 0, changed = false, effects = [], tree, props = { ...initialProps };
  const depsEqual = (a, b) => a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  const fakeReact = {
    useState(initial) {
      const index = cursor++;
      if (!slots[index]) slots[index] = { value: typeof initial === 'function' ? initial() : initial };
      return [slots[index].value, (next) => {
        const value = typeof next === 'function' ? next(slots[index].value) : next;
        if (!Object.is(value, slots[index].value)) { slots[index].value = value; changed = true; }
      }];
    },
    useRef(initial) { const index = cursor++; if (!slots[index]) slots[index] = { current: initial }; return slots[index]; },
    useId() { const index = cursor++; if (!slots[index]) slots[index] = { id: `test-${index}` }; return slots[index].id; },
    useEffect(effect, deps) {
      const index = cursor++;
      const previous = slots[index];
      if (!previous || !depsEqual(previous.deps, deps)) {
        slots[index] = { deps, cleanup: previous?.cleanup };
        effects.push(() => { slots[index].cleanup?.(); slots[index].cleanup = effect(); });
      }
    },
  };
  const Component = loadComponent(fakeReact).AttemptChoice;
  function render() {
    let turns = 0;
    do {
      assert.ok(++turns < 20, 'component must settle without an effect loop');
      cursor = 0; changed = false; effects = [];
      tree = Component(props);
      for (const run of effects) run();
    } while (changed);
    return tree;
  }
  function nodes(node) {
    if (node === null || node === undefined || typeof node === 'boolean') return [];
    if (Array.isArray(node)) return node.flatMap(item => nodes(item));
    if (typeof node !== 'object') return [];
    return [node, ...nodes(node.props?.children)];
  }
  const text = (node) => node === null || node === undefined || typeof node === 'boolean' ? '' : Array.isArray(node) ? node.map(text).join('') : typeof node === 'object' ? text(node.props?.children) : String(node);
  const api = {
    render,
    update(next) { props = { ...props, ...next }; render(); },
    radio(value) { return nodes(tree).find(node => node.type === 'input' && Number(node.props.value) === value); },
    button(label) { return nodes(tree).find(node => node.type === 'button' && text(node).includes(label)); },
    select(value) { const input = api.radio(value); assert.ok(input); input.props.onChange(); render(); },
    click(label) { const button = api.button(label); assert.ok(button, `missing button ${label}`); assert.notEqual(button.props.disabled, true); button.props.onClick(); render(); },
    hasText(needle) { return text(tree).includes(needle); },
    unmount() { for (const slot of slots) slot?.cleanup?.(); },
  };
  render();
  return api;
}

const writes = [], dirtyEvents = [];
let harness;
harness = makeHarness({ ...fixture, onConfirm: value => { writes.push(value); harness.update({ answer: value }); }, onDraftChange: dirty => dirtyEvents.push(dirty) });
assert.equal(dirtyEvents.at(-1), false);
harness.select(3);
assert.deepEqual(writes, [], 'selecting must not persist or reveal an answer');
assert.equal(harness.hasText('CORRECT_EXPLANATION'), false);
assert.equal(dirtyEvents.at(-1), true);
harness.click('想好了');
assert.deepEqual(writes, [3], 'confirmation persists the supplied value, not display position');
assert.equal(harness.hasText('CORRECT_EXPLANATION'), true);
assert.equal(dirtyEvents.at(-1), false);
harness.select(9);
assert.equal(harness.hasText('CORRECT_EXPLANATION'), false, 'changed draft hides saved explanation');
assert.deepEqual(writes, [3]);
harness.click('取消草稿');
assert.equal(harness.hasText('CORRECT_EXPLANATION'), true);
assert.deepEqual(writes, [3], 'cancel does not replace saved answer');
harness.click('收起解释');
assert.equal(dirtyEvents.at(-1), true);
assert.equal(harness.hasText('CORRECT_EXPLANATION'), false);
assert.equal(harness.button('想好了').props.disabled, true);
harness.select(3);
harness.click('想好了');
assert.deepEqual(writes, [3, 3], 'same answer after retry can be confirmed again');
assert.equal(harness.hasText('CORRECT_EXPLANATION'), true);
harness.select(7);
harness.click('想好了');
assert.deepEqual(writes, [3, 3, 7]);
assert.equal(harness.hasText('WRONG_EXPLANATION'), true);
harness.select(9);
harness.update({ id: 'different-question', answer: null });
assert.equal(harness.hasText('WRONG_EXPLANATION'), false);
assert.equal(harness.button('想好了').props.disabled, true);
assert.equal(dirtyEvents.at(-1), false, 'question change releases unfinished old draft');
harness.select(9);
harness.update({ answer: 3 });
assert.equal(harness.hasText('CORRECT_EXPLANATION'), true, 'external restoration clears stale local attempt');
harness.select(7);
harness.unmount();
assert.equal(dirtyEvents.at(-1), false, 'unmount releases parent unfinished flag');

// Verify every legacy data mapping without changing persisted index conventions.
require.extensions['.ts'] = (loaded, file) => loaded._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions }).outputText, file);
const { articles } = require('../lib/content.ts');
const { orderOptions } = require('../lib/option-order.ts');
let courseQuestions = 0, wordTransfers = 0, conclusions = 0;
for (const article of articles) {
  article.questions.forEach((question, index) => {
    const ordered = orderOptions(question.options, question.correctIndex, `${article.id}-q${index}`);
    const options = ordered.options.map((label, value) => ({ label, value }));
    assert.equal(options.find(item => item.value === ordered.correctIndex).label, question.options[question.correctIndex]);
    assert.match(html({ options, correctValue: ordered.correctIndex, answer: ordered.correctIndex }), /CORRECT_EXPLANATION/);
    courseQuestions++;
  });
  article.notes.forEach(note => {
    const ordered = orderOptions(note.transfer.options, note.transfer.answer, `${article.id}-${note.id}-transfer`);
    const options = ordered.options.map(label => ({ label, value: note.transfer.options.indexOf(label) }));
    assert.equal(options.find(item => item.value === note.transfer.answer).label, note.transfer.options[note.transfer.answer]);
    assert.match(html({ options, correctValue: note.transfer.answer, answer: note.transfer.answer }), /CORRECT_EXPLANATION/);
    wordTransfers++;
  });
  const original = [article.compass.yin[0], ...article.compass.yinDecoys];
  const ordered = orderOptions(original, 0, `${article.id}-insight`);
  const options = ordered.options.map((label, value) => ({ label, value }));
  assert.equal(options.find(item => item.value === ordered.correctIndex).label, original[0]);
  assert.match(html({ options, correctValue: ordered.correctIndex, answer: ordered.correctIndex }), /CORRECT_EXPLANATION/);
  conclusions++;
}
assert.equal(courseQuestions, 399);
assert.equal(wordTransfers, 218);
assert.equal(conclusions, 108);
console.log(`ATTEMPT CHOICE CHECKS PASSED: draft/confirm/retry/cancel, same-answer retry, parent dirty cleanup, external restore, SSR accessibility, and ${courseQuestions} questions / ${wordTransfers} transfers / ${conclusions} conclusions preserve saved values.`);
