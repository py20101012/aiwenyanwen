// Run against pnpm build output. Provide Playwright with NODE_PATH or install it
// locally for QA. Set CHROMIUM_EXECUTABLE_PATH to use an existing Chrome.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const ts = require('typescript');
const { readFileSync } = require('node:fs');

require.extensions['.ts'] = (module, file) => {
  module._compile(ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText, file);
};

const { articles } = require('../lib/content.ts');
const { orderOptions } = require('../lib/option-order.ts');
const { STORAGE_KEY } = require('../lib/progress.ts');
const { trainingData } = require('../lib/training-data.ts');
const { checkFiveLevelResults, locateOriginal } = require('./training-results-browser.cjs');
const out = path.resolve(__dirname, '../out');
const origin = 'http://localhost:30247';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain' };

async function loadOffline(context) {
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const name = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const file = path.resolve(out, '.' + name);
    if (!file.startsWith(out + path.sep)) return route.abort();
    try {
      await route.fulfill({ body: await fs.readFile(file), contentType: types[path.extname(file)] });
    } catch {
      await route.fulfill({ status: 404, body: 'Not found' });
    }
  });
}

const nav = page => page.getByRole('navigation', { name: '主导航' });
const menu = page => nav(page).getByRole('button', { name: '栏目菜单', exact: true });
async function goTo(page, destination) {
  const trigger = menu(page);
  if (await trigger.getAttribute('aria-expanded') !== 'true') await trigger.click();
  await nav(page).getByRole('button', { name: destination, exact: true }).click();
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false', 'selecting a destination closes the menu');
}
async function checkMenu(page) {
  const trigger = menu(page);
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
  assert.equal(await nav(page).getByRole('button').count(), 1, 'collapsed destinations must not be exposed as active controls');
  await trigger.focus();
  await page.keyboard.press('Enter');
  const destinations = {
    '学习书房': 'library', '五级训练': 'training', '名篇阅读': 'texts',
    '真题研读': 'exams', '互动练习': 'play', '我的学习': 'study',
  };
  const panel = await trigger.getAttribute('aria-controls');
  assert.ok(panel && await page.evaluate(id => !!document.getElementById(id), panel));
  for (const destination of Object.keys(destinations)) {
    assert.equal(await nav(page).getByRole('button', { name: destination, exact: true }).isVisible(), true);
  }
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(id => document.getElementById(id).contains(document.activeElement), panel));
  await page.keyboard.press('Escape');
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
  assert.ok(await trigger.evaluate(node => document.activeElement === node));
  await page.keyboard.press('Space');
  assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
  await page.locator('.site-footer').click({ position: { x: 8, y: 8 } });
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false', 'outside pointer action dismisses the menu');
  await trigger.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  assert.ok(await nav(page).getByRole('button', { name: '五级训练', exact: true }).evaluate(node => document.activeElement === node));
  await page.keyboard.press('Enter');
  await page.waitForFunction(key => JSON.parse(localStorage.getItem(key))?.data.view === 'training', STORAGE_KEY);
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
  assert.equal(await page.evaluate(() => !!document.activeElement.closest('[hidden]')), false);
  for (const destination of ['五级训练', '名篇阅读', '真题研读', '互动练习', '我的学习', '学习书房']) {
    await goTo(page, destination);
    await page.waitForFunction(([key, view]) => JSON.parse(localStorage.getItem(key))?.data.view === view, [STORAGE_KEY, destinations[destination]]);
    await trigger.click();
    assert.equal(await nav(page).getByRole('button', { name: destination, exact: true }).getAttribute('aria-current'), 'page');
    await trigger.click();
  }
}
const focused = (page, id) => page.waitForFunction(expected => document.activeElement?.id === expected, id);
const progress = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)).data, STORAGE_KEY);
const rubric = async page => (await progress(page)).training.groups.V01.attempts.at(-1).rubric;
const confirmChoice = (section, n) => section.locator('label').filter({ has: section.page().locator('input[type="radio"][value="' + n + '"]') }).click();

async function milestone(scope, fresh) {
  const card = scope.locator('.learning-milestone');
  await card.waitFor();
  assert.equal(await card.getAttribute('data-celebrate') === 'true', fresh, 'celebration must follow an actual completion transition');
  const style = await card.locator('.learning-milestone-seal').evaluate(seal => {
    const css = getComputedStyle(seal);
    return { name: css.animationName, repeat: css.animationIterationCount, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches };
  });
  if (fresh && !style.reduced) {
    assert.equal(style.name, 'learning-stamp-in');
    assert.equal(style.repeat, '1');
  } else {
    assert.equal(style.name, 'none', 'no stamp animation on replay or when reduced motion is enabled');
  }
  return (await card.innerText()).replace(/\s+/g, ' ').trim();
}

async function checkCourseTransfer(page, lesson) {
  const { transferClues } = require('../lib/transfer-clues.ts');
  const before = (await progress(page)).entries[lesson.id];
  const open = () => page.getByRole('button', { name: /^举一反三/ }).click();
  await open();
  const exercise = page.getByRole('region', { name: '短课举一反三' });
  const choice = exercise.locator('.attempt-choice');
  const prompt = await choice.locator('legend').textContent();
  const note = lesson.notes.find(n => n.transfer.question === prompt);
  assert.ok(note, 'result-page transfer uses a real exercise belonging to this lesson');
  assert.ok((await exercise.innerText()).includes(note.transfer.text));
  assert.equal(await choice.locator('.attempt-explanation').count(), 0);
  const explanation = transferClues[note.transfer.text] ?? note.transfer.reason;
  assert.equal((await exercise.innerText()).includes(explanation), false);
  const wrong = (note.transfer.answer + 1) % note.transfer.options.length;
  const pick = index => choice.getByText(note.transfer.options[index], { exact: true }).click();
  const check = () => choice.getByRole('button', { name: '想好了，核对判断' }).click();
  await pick(wrong);
  assert.equal(await choice.locator('.attempt-explanation').count(), 0, 'drafts do not reveal a comparison');
  await check();
  const compared = await choice.locator('.transfer-comparison').innerText();
  assert.ok(compared.includes(explanation) && compared.includes(note.finalMeaning));
  assert.match(compared, /对照原句/);
  assert.match(compared, /再看新句/);
  const marked = (await progress(page)).entries[lesson.id];
  assert.equal(marked.words[note.id].transfer, wrong);
  assert.deepEqual(marked.answers, before.answers);
  assert.equal(marked.completed, before.completed);
  await choice.getByRole('button', { name: /收起解释，再试一次/ }).click();
  await pick(note.transfer.answer);
  assert.equal((await progress(page)).entries[lesson.id].words[note.id].transfer, wrong);
  await check();
  assert.equal((await progress(page)).entries[lesson.id].words[note.id].transfer, note.transfer.answer);
  await exercise.getByRole('button', { name: '返回学习结果' }).click();
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-controls') === 'course-transfer-panel');
  await page.reload();
  await page.locator('#course-result-next').waitFor();
  const restored = (await progress(page)).entries[lesson.id];
  assert.equal(restored.words[note.id].transfer, note.transfer.answer);
  assert.deepEqual(restored.answers, before.answers);
  await open();
  await exercise.getByRole('combobox', { name: '选一个词句' }).selectOption(note.id);
  await exercise.locator('.transfer-comparison').waitFor();
  assert.ok((await choice.locator('.attempt-feedback').innerText()).includes(explanation));
  await exercise.getByRole('button', { name: '返回学习结果' }).click();
}

async function checkTrainingTransfer(page, groupId, host) {
  const { trainingTransfers } = require('../lib/training-transfer.ts');
  const task = trainingTransfers[groupId];
  const disclosure = host.locator('details.training-transfer');
  await disclosure.locator('summary').click();
  const comparison = disclosure.locator('.transfer-comparison');
  const before = (await progress(page)).training.groups[groupId];
  assert.equal(await comparison.count(), 0, 'students should try the new passage first');
  assert.ok((await disclosure.innerText()).includes(task.passage));
  const mark = async index => {
    await disclosure.getByText(task.options[index], { exact: true }).click();
    assert.equal(await comparison.count(), 0, 'a selected option is only a draft');
    await disclosure.getByRole('button', { name: '核对迁移判断' }).click();
    await comparison.waitFor();
    const explanation = await comparison.innerText();
    assert.ok(explanation.includes(task.evidence), groupId + ' should quote the new material');
    assert.ok(explanation.includes(task.comparison), groupId + ' should relate the two contexts');
    const after = (await progress(page)).training.groups[groupId];
    assert.equal(after.transfer.answer, index);
    assert.deepEqual(after.attempts, before.attempts, 'transfer must not change any original score, rubric or answer');
  };
  await mark(1);
  await disclosure.getByRole('button', { name: '再试一次' }).click();
  assert.equal((await progress(page)).training.groups[groupId].transfer.answer, 1);
  await mark(0);
  await disclosure.locator('summary').click();
  assert.equal(await comparison.isVisible(), false);
}

async function checkCourse(page) {
  await page.locator('.scholar-start-button').click();
  const after = page.locator('#course-after-reading');
  await after.getByRole('button').first().click();
  await focused(page, 'word-hints');
  const hints = page.locator('#word-hints');
  assert.equal(await hints.locator('.answer').count(), 0);
  await hints.locator('.evidence-choice').first().click();
  await hints.locator('.evidence-check').click();
  await hints.getByRole('button', { name: /核对释义/ }).click();
  await hints.getByRole('button', { name: /篇后练习/ }).click();
  await page.locator('#course-practice-next button').click();
  await focused(page, 'course-question-0');
  const current = await progress(page);
  const lesson = articles.find(a => a.id === current.articleId);
  for (let index = 0; index < lesson.questions.length; index++) {
    const section = page.locator('#course-question-' + index);
    const q = lesson.questions[index];
    const ordered = orderOptions(q.options, q.correctIndex, lesson.id + '-q' + index);
    const answer = index === 0 ? (ordered.correctIndex + 1) % q.options.length : ordered.correctIndex;
    const choices = section.locator('.attempt-choice');
    if (index === 0) {
      await choices.locator('.attempt-locate').click();
      await focused(page, 'practice-source');
      assert.equal(await page.locator('#practice-source mark').count(), 0);
      await page.locator('.practice-question-return').click();
    }
    await confirmChoice(choices, answer);
    assert.equal(await choices.locator('.attempt-explanation').count(), 0);
    await choices.getByRole('button', { name: '想好了，核对判断' }).click();
    await choices.locator('.attempt-explanation').waitFor();
    if (index === 0) {
      const evidence = choices.locator('.attempt-explanation blockquote');
      if (await evidence.count()) {
        await choices.locator('.attempt-locate').click();
        await page.waitForFunction(() => document.activeElement?.matches('.practice-original-paragraph') && !!document.activeElement.querySelector('mark'));
        assert.equal(await page.locator('#practice-source mark').innerText(), await evidence.innerText());
        await page.locator('.practice-question-return').click();
        await focused(page, 'course-question-0');
      }
    }
    await section.locator('.course-followup').click();
    if (index + 1 < lesson.questions.length) await focused(page, 'course-question-' + (index + 1));
  }
  const firstResult = await milestone(page, true);
  assert.ok(firstResult.includes('首次完成《' + lesson.title + '》'));
  assert.doesNotMatch(firstResult, /全部答对|满分|全部掌握/);
  assert.equal(await page.locator('#course-result-next button').count(), 1);
  await page.reload();
  const history = await milestone(page, false);
  assert.ok(history.includes(lesson.title));
  await page.locator('#course-result-next').getByRole('button', { name: /订正第 1 题/ }).click();
  await focused(page, 'course-question-0');
  const first = lesson.questions[0];
  const section = page.locator('#course-question-0');
  await section.getByRole('button', { name: /收起解释，再试一次/ }).click();
  const correct = orderOptions(first.options, first.correctIndex, lesson.id + '-q0').correctIndex;
  await confirmChoice(section.locator('.attempt-choice'), correct);
  assert.equal(await section.locator('.course-correction-receipt').count(), 0, 'an unconfirmed selection is not a correction');
  await section.getByRole('button', { name: '想好了，核对判断' }).click();
  assert.match(await section.locator('.course-correction-receipt').innerText(), /第\s*1\s*题已订正/);
  await section.locator('.course-followup').click();
  const correction = await milestone(page, true);
  assert.match(correction, /本轮订正\s*1\s*题/);
  assert.match(correction, /第\s*1\s*题/);
  assert.ok(correction.includes(lesson.questions.length + ' 道题全部答对'));
  await checkCourseTransfer(page, lesson);
  await page.locator('#course-result-next').getByRole('button', { name: /学习《/ }).click();
  await page.locator('#course-after-reading').waitFor();
  assert.notEqual((await progress(page)).articleId, lesson.id);
}

async function checkGrading(page) {
  await goTo(page, '五级训练');
  await page.getByRole('button', { name: /开始本级训练.*借灯与还衣/ }).click();
  await page.locator('.training-reading-next button').click();
  await focused(page, 'training-summary-input');
  await page.locator('#training-summary-input').fill('我想核对文中借衣和还衣的顺序。');
  await page.locator('.training-inline-next button').click();
  await focused(page, 'training-q-V01Q1');
  const q = n => page.locator('#training-q-V01Q' + n);
  // An out-of-order answer should point back to the first missing question.
  await q(2).locator('.training-options label').first().click();
  await q(2).locator('.training-inline-next button').click();
  await focused(page, 'training-q-V01Q1');
  for (const n of [1, 3, 4, 5, 6]) {
    if (n < 4) await q(n).locator('.training-options label').first().click();
    else await q(n).locator('textarea').fill('我的原答 ' + n);
    await q(n).locator('.training-inline-next button').click();
    await focused(page, n === 6 ? 'training-submit' : 'training-q-V01Q' + (n === 1 ? 3 : n + 1));
  }
  assert.equal(await page.locator('.training-feedback').count(), 0);
  assert.equal(await page.locator('#training-grading').count(), 0);
  await page.locator('#training-submit').getByRole('button', { name: /提交整组/ }).click();

  const panel = page.locator('#training-grading');
  const heading = panel.locator('#grading-question-heading');
  await focused(page, 'grading-question-heading');
  const visibleHeader = await panel.locator('header').boundingBox();
  assert.ok(visibleHeader && visibleHeader.y >= -1 && visibleHeader.y < 300, 'show grading title and progress immediately after submission');
  assert.equal(await panel.getByRole('progressbar').getAttribute('value'), '0');
  assert.equal(await panel.locator('.learning-milestone[data-celebrate="true"]').count(), 0);
  assert.match(await heading.innerText(), /第\s*4\s*题/);
  assert.match(await panel.innerText(), /我的原答 4/);
  await panel.getByRole('checkbox').first().check();
  assert.deepEqual(await rubric(page), {}, 'a checked draft must not mark the answer as assessed');
  await panel.getByRole('button', { name: /确认.*1.*分/ }).click();
  await focused(page, 'grading-question-heading');
  assert.match(await heading.innerText(), /第\s*5\s*题/);
  assert.deepEqual(await rubric(page), { V01Q4: [0] });
  const gradingNote = panel.locator('.learning-note-editor');
  await gradingNote.getByRole('button', { name: '记学习笔记' }).click();
  await gradingNote.getByRole('textbox', { name: '笔记内容' }).fill('核评第五题时记下：漏了原句。');
  await gradingNote.getByRole('button', { name: '保存笔记' }).click();
  assert.deepEqual(await rubric(page), { V01Q4: [0] }, 'recording a note must not confirm or change the grade');
  await panel.getByRole('checkbox').first().check();
  await panel.getByRole('button', { name: /稍后核评/ }).click();
  await page.reload();
  await page.getByRole('button', { name: /继续核评/ }).first().click();
  await heading.waitFor();
  assert.match(await heading.innerText(), /第\s*5\s*题/);
  assert.deepEqual(await rubric(page), { V01Q4: [0] });
  assert.equal(await panel.locator('input:checked').count(), 0, 'an unconfirmed edit must remain pending after refresh');
  assert.equal(await panel.getByRole('button', { name: /确认.*0.*分/ }).isDisabled(), true);
  await panel.getByRole('checkbox', { name: /本题评 0 分/ }).check();
  await panel.getByRole('button', { name: /确认.*0.*分/ }).click();
  assert.match(await heading.innerText(), /第\s*6\s*题/);
  assert.equal(await panel.locator('.learning-milestone[data-celebrate="true"]').count(), 0, 'pending essays must not earn a completion stamp');
  await panel.getByRole('checkbox').first().check();
  await panel.getByRole('button', { name: /确认.*1.*分/ }).click();
  assert.deepEqual(await rubric(page), { V01Q4: [0], V01Q5: [], V01Q6: [0] });
  assert.equal(await panel.getByRole('progressbar').getAttribute('value'), '3');
  const complete = await milestone(panel, true);
  assert.match(complete, /简答核评完成/);
  assert.match(complete, /自评.{0,10}2\s*\/\s*9\s*分/);
  assert.doesNotMatch(complete, /全部答对|覆盖了全部|全部掌握|满分/);
  await checkTrainingTransfer(page, 'V01', panel);
  await page.getByRole('button', { name: /修改第 4 题核评/ }).click();
  await heading.waitFor();
  assert.match(await heading.innerText(), /第\s*4\s*题/);
  assert.equal(await panel.getByRole('checkbox').first().isChecked(), true);
  await panel.getByRole('button', { name: /确认.*1.*分/ }).click();
  assert.match(await milestone(panel, false), /2\s*\/\s*9/);
  await page.reload();
  await page.locator('.training-book').filter({ hasText: 'V01 /' }).click();
  await page.getByRole('button', { name: /查看核评结果/ }).first().click();
  assert.match(await milestone(panel, false), /2\s*\/\s*9/);
  await panel.locator('.training-transfer summary').click();
  await panel.locator('.transfer-comparison').waitFor();
  assert.equal((await progress(page)).training.groups.V01.transfer.answer, 0);
}

async function checkCard(page) {
  await page.getByRole('navigation', { name: '五级训练栏目' }).getByRole('button', { name: '积累与运用' }).click();
  await page.locator('.training-book').filter({ hasText: 'K001 /' }).click();
  await page.locator('.training-question').nth(1).waitFor();
  assert.equal(await page.locator('.training-question').count(), 2);
  const correctOptions = [];
  for (const q of await page.locator('.training-question').all()) {
    const id = (await q.getAttribute('id')).replace('training-q-', '');
    const item = trainingData.questions.find(question => question.id === id);
    const index = correctOptions.length ? item.answerIndex : (item.answerIndex + 1) % item.options.length;
    correctOptions.push(item.answerIndex);
    const choice = q.locator('.training-options label').nth(index);
    if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await choice.tap();
    else await choice.click();
    assert.equal(await q.locator('input:checked').count(), 1, 'card ' + await q.getAttribute('id') + ' should accept the chosen option');
  }
  await page.locator('#training-submit').getByRole('button', { name: /提交整组/ }).click();
  await page.locator('.training-feedback').first().waitFor();
  assert.equal(await page.locator('#grading-question-heading').count(), 0);
  const saved = (await progress(page)).training.groups.K001.attempts;
  assert.equal(saved.length, 1);
  assert.deepEqual(saved[0].rubric, {});
  const result = await milestone(page.locator('#training-submit'), true);
  assert.match(result, /知识卡完成/);
  assert.match(result, /答对\s*1\s*题/);
  assert.doesNotMatch(result, /全部答对|满分|全部掌握/);
  assert.doesNotMatch(result, /上次答错/);
  const card = trainingData.cards.find(item => item.id === 'K001');
  const first = trainingData.questions.find(item => item.id === card.questionIds[0]);
  await locateOriginal(page, page.locator('#training-q-' + first.id), card, first, first.evidence.split(/\r?\n/)[0]);
  await checkTrainingTransfer(page, 'K001', page.locator('#training-submit'));
  await page.reload();
  await page.getByRole('navigation', { name: '五级训练栏目' }).getByRole('button', { name: '积累与运用' }).click();
  await page.locator('.training-book').filter({ hasText: 'K001 /' }).click();
  await milestone(page.locator('#training-submit'), false);
  await page.locator('#training-submit .training-transfer summary').click();
  await page.locator('#training-submit .transfer-comparison').waitFor();
  assert.equal((await progress(page)).training.groups.K001.transfer.answer, 0);
  await page.getByRole('button', { name: /另起一次复练/ }).click();
  assert.equal(await page.locator('#training-submit .learning-milestone').count(), 0);
  const questions = page.locator('.training-question');
  for (const [index, answer] of correctOptions.entries()) {
    await questions.nth(index).locator('.training-options label').nth(answer).click();
  }
  await page.locator('#training-submit').getByRole('button', { name: /提交整组/ }).click();
  const retry = await milestone(page.locator('#training-submit'), true);
  assert.match(retry, /2\s*题全部答对/);
  assert.match(retry, /上次答错的第\s*1\s*题，这次答对了/);
  assert.equal((await progress(page)).training.groups.K001.attempts.length, 2);
}

async function checkPuzzle(page) {
  const { readingLessons } = require('../lib/teaching.ts');
  await goTo(page, '名篇阅读');
  await page.locator('.resource-card').first().click();
  const id = (await progress(page)).resources.selectedTextId;
  const route = readingLessons[id].route;
  const puzzle = page.locator('.reading-puzzle');
  const check = puzzle.locator('.reading-puzzle-check');
  // Swap the first two quotes before checking, then fix them in the actual board.
  const swapped = [route[1], route[0], ...route.slice(2)];
  for (const part of swapped) {
    await puzzle.locator('.reading-puzzle-pick').filter({ hasText: part.quote }).click();
  }
  await check.click();
  await puzzle.locator('.reading-puzzle-result').waitFor();
  assert.equal(await puzzle.locator('.learning-milestone').count(), 0);
  await puzzle.locator('.reading-puzzle-sequence li').nth(1).getByRole('button', { name: /上移$/ }).click();
  await check.click();
  assert.match(await milestone(puzzle, true), /你拼出了/);
  await page.reload();
  assert.match(await milestone(puzzle, false), /行文顺序/);
}

async function checkNotebook(page) {
  const { noteKey } = require('../lib/learning-notes.ts');
  const scores = async () => {
    const p = await progress(page);
    return {
      courses: Object.fromEntries(Object.entries(p.entries).filter(([, e]) => e.completed || Object.keys(e.answers).length)
        .map(([id, e]) => [id, { answers: e.answers, completed: e.completed }])),
      exams: p.resources.examAnswers,
      attempts: Object.fromEntries(Object.entries(p.training.groups).map(([id, group]) => [id, group.attempts])),
    };
  };
  const beforeScores = await scores();
  assert.ok(beforeScores.attempts.V01.at(-1).rubric.V01Q4.length, 'exercise a previously graded essay');
  const editor = source => page.locator('[id="learning-note-' + noteKey(source) + '"]');
  const notebook = page.getByRole('region', { name: '学习笔记', exact: true });
  const openBook = async () => {
    if (!await notebook.isVisible()) {
      await goTo(page, '我的学习');
      await page.getByRole('button', { name: '学习笔记', exact: true }).click();
    }
    await notebook.waitFor();
  };
  const byBody = text => notebook.getByRole('article').filter({ hasText: text });
  const atSource = async (source, text) => {
    const field = editor(source).getByRole('textbox', { name: '笔记内容' });
    await field.waitFor();
    assert.equal(await field.inputValue(), text);
    const id = 'learning-note-' + noteKey(source);
    await page.waitForFunction(id => {
      const input = document.getElementById(id)?.querySelector('textarea');
      const top = input?.getBoundingClientRect().top;
      return input && input === document.activeElement && top >= 0 && top < innerHeight;
    }, id).catch(async error => {
      throw new Error(id + ' must reopen, receive focus and scroll into view. Active element/field position: ' +
        await page.evaluate(id => [document.activeElement?.tagName, document.activeElement?.id,
          document.getElementById(id)?.querySelector('textarea')?.getBoundingClientRect().top].join(' '), id), { cause: error });
    });
  };
  const openQuestion = async (source, text) => {
    await openBook();
    await byBody(text).getByRole('button', { name: '回到原题' }).click();
    await atSource(source, text);
  };
  const write = async (source, text) => {
    const panel = editor(source);
    await panel.getByRole('button', { name: '记学习笔记' }).click();
    const field = panel.getByRole('textbox', { name: '笔记内容' });
    const save = panel.getByRole('button', { name: '保存笔记' });
    assert.equal(await save.isDisabled(), true);
    await field.fill(text);
    assert.equal((await progress(page)).learningNotes?.[noteKey(source)], undefined, 'unconfirmed text is not a saved note');
    await save.click();
    await panel.getByRole('button', { name: '查看学习笔记' }).waitFor();
  };

  await goTo(page, '学习书房');
  await page.locator('.scholar-start-button').click();
  const journal = page.locator('#course-journal');
  await journal.locator('summary').click();
  const reflection = '看见人把书送回原处。';
  await journal.locator('textarea').first().fill(reflection);
  const course = { kind: 'course', id: (await progress(page)).articleId, questionId: '0' };
  await page.getByRole('button', { name: /我读完了，去练一练/ }).click();
  const courseBody = '短课原题：代回句中，核对主语。';
  const courseEditor = editor(course);
  await courseEditor.getByRole('button', { name: '记学习笔记' }).click();
  await courseEditor.getByRole('textbox').fill('离开原题查证时的临时草稿。');
  await openBook();
  assert.equal(await byBody('临时草稿').count(), 0);
  await byBody(reflection).getByRole('button', { name: '回到原文' }).click();
  await page.getByRole('button', { name: /我读完了，去练一练/ }).click();
  await courseEditor.getByRole('button').first().click();
  assert.equal(await courseEditor.getByRole('textbox').inputValue(), '离开原题查证时的临时草稿。');
  await courseEditor.getByRole('button', { name: '放弃本次修改' }).click();
  await write(course, courseBody);

  await goTo(page, '五级训练');
  await page.locator('.training-book').filter({ hasText: 'V01 /' }).click();
  const group = { kind: 'training', id: 'V01' };
  const question = { ...group, questionId: 'V01Q4' };
  const trainingBody = '第四题：我漏写了依据。';
  const groupBody = '先通读借灯与还衣的经过。';
  const gradedNote = editor({ ...group, questionId: 'V01Q5' });
  await gradedNote.getByRole('button', { name: '查看学习笔记' }).click();
  assert.equal(await gradedNote.getByRole('textbox').inputValue(), '核评第五题时记下：漏了原句。');
  await write(group, groupBody);
  await write(question, trainingBody);
  await goTo(page, '真题研读');
  await page.locator('.resource-card').first().click();
  const examMemo = '这组材料的人物称谓还要辨清。';
  await page.locator('#resource-note').fill(examMemo);
  const firstExam = page.locator('.exam-question').first();
  const exam = { kind: 'exam', id: (await progress(page)).resources.selectedExamId,
    questionId: (await firstExam.getAttribute('id')).slice('question-'.length) };
  const examBody = '这道自编配套题要区分两句的说话人。';
  await write(exam, examBody);

  await openBook();
  const freeBody = '复习随笔\n<em>原文证据</em>';
  await notebook.getByRole('button', { name: '写随笔' }).click();
  await notebook.getByRole('textbox', { name: '笔记内容' }).fill(freeBody);
  await goTo(page, '学习书房');
  await openBook();
  assert.equal(await byBody('复习随笔').count(), 0, 'an unfinished free-form draft is not a notebook entry');
  await notebook.getByRole('button', { name: '继续写随笔' }).click();
  assert.equal(await notebook.getByRole('textbox', { name: '笔记内容' }).inputValue(), freeBody);
  await notebook.getByRole('button', { name: '保存笔记' }).click();
  await byBody('复习随笔').waitFor();
  assert.equal(await byBody('复习随笔').locator('em').count(), 0, 'personal markup is displayed as text');
  await page.reload();
  await openBook();
  for (const body of [reflection, courseBody, groupBody, trainingBody, examMemo, examBody, '复习随笔']) {
    assert.equal(await byBody(body).count(), 1, 'saved item should be shown once after refresh: ' + body);
  }
  await page.getByRole('button', { name: /返回学习记录/ }).click();
  await page.locator('.backup-text summary').click();
  await page.getByRole('button', { name: '生成备份文本' }).click();
  const exported = await page.getByRole('textbox', { name: '备份文本', exact: true }).inputValue();
  const envelope = JSON.parse(exported);
  assert.equal(envelope.version, 7);
  assert.equal(envelope.data.learningNotes[noteKey(question)], trainingBody);
  assert.ok(Object.values(envelope.data.learningNotes).includes(freeBody));
  await openBook();
  await notebook.getByLabel('笔记来源').selectOption('training');
  await notebook.getByLabel('搜索笔记').fill('漏写');
  assert.equal(await notebook.getByRole('article').count(), 1);
  await openQuestion(question, trainingBody);
  assert.equal(await page.locator('#grading-question-heading').count(), 0, 'return to the source without restarting grading');
  await openBook();
  await byBody(groupBody).getByRole('button', { name: '回到本组训练' }).click();
  await atSource(group, groupBody);
  await openQuestion(course, courseBody);
  await openQuestion(exam, examBody);
  await openBook();
  await byBody(examMemo).getByRole('button', { name: '回到原文' }).click();
  await focused(page, 'resource-note');
  assert.equal(await page.locator('#resource-note').inputValue(), examMemo);
  await openBook();
  await byBody(reflection).getByRole('button', { name: '回到原文' }).click();
  await page.waitForFunction(() => !!document.activeElement?.closest('#course-journal[open]'));
  assert.equal(await journal.locator('textarea').first().inputValue(), reflection);
  await openBook();

  await byBody('复习随笔').getByRole('button', { name: '编辑随笔' }).click();
  const field = notebook.getByRole('textbox', { name: '笔记内容' });
  await field.fill('尚未决定要保存的改写。');
  await notebook.getByRole('button', { name: '放弃本次修改' }).click();
  await byBody('复习随笔').getByRole('button', { name: '编辑随笔' }).click();
  assert.equal(await field.inputValue(), freeBody);
  await notebook.getByRole('button', { name: '删除笔记' }).click();
  await notebook.getByRole('button', { name: '保留笔记' }).click();
  assert.equal(await field.inputValue(), freeBody);
  await notebook.getByRole('button', { name: '删除笔记' }).click();
  await notebook.getByRole('button', { name: '确认删除' }).click();
  await page.reload();
  await openBook();
  assert.equal(await byBody('复习随笔').count(), 0);
  assert.equal(await byBody(trainingBody).count(), 1);
  assert.deepEqual(await scores(), beforeScores, 'writing, opening and deleting notes cannot change prior attempts, rubric or scores');
  await page.getByRole('button', { name: /返回学习记录/ }).click();
  const file = { name: 'notes-v7.json', mimeType: 'application/json', buffer: Buffer.from(exported) };
  const upload = page.getByLabel('选择学习备份');
  await upload.setInputFiles(file);
  await page.getByRole('button', { name: '取消恢复' }).click();
  assert.ok(!Object.values((await progress(page)).learningNotes).includes(freeBody), 'preview and cancel must not import');
  await upload.setInputFiles(file);
  await page.getByRole('button', { name: '确认替换学习记录' }).click();
  await page.reload();
  await openBook();
  await byBody('复习随笔').waitFor();
  assert.deepEqual((await progress(page)).learningNotes, envelope.data.learningNotes);
  assert.deepEqual(await scores(), beforeScores, 'restoring the v7 file retains all previous marks');
}

async function run() {
  await fs.access(path.join(out, 'index.html'));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_EXECUTABLE_PATH });
  try {
    const loading = await browser.newContext({ javaScriptEnabled: false });
    try {
      await loadOffline(loading);
      const page = await loading.newPage();
      await page.goto(origin);
      assert.ok(await page.getByRole('button', { name: '菜单', exact: true }).isDisabled(), 'the menu must wait for the saved workspace');
    } finally { await loading.close(); }
    for (const width of [320, 390, 1280]) {
      const ctx = await browser.newContext({
        viewport: { width, height: 844 }, isMobile: width < 800, hasTouch: width < 800,
        serviceWorkers: 'block', reducedMotion: width === 320 ? 'reduce' : 'no-preference',
      });
      try {
        await loadOffline(ctx);
        const page = await ctx.newPage();
        page.setDefaultTimeout(6500);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(origin);
        const checkLevels = page => checkFiveLevelResults(page, { goTo, progress, trainingData });
        for (const check of [checkMenu, checkCourse, checkGrading, checkCard, checkPuzzle, checkNotebook, checkLevels]) {
          await check(page);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), check.name + ' overflow');
        }
        assert.deepEqual(errors, []);
        console.log('PASS ' + width + 'px: navigation, transfer, notebook, reading puzzle, card retry and L1–L5 submission, self-assessment and original evidence');
      } finally { await ctx.close(); }
    }
  } finally { await browser.close(); }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
