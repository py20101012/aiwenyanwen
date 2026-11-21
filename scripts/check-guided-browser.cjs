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
const focused = (page, id) => page.waitForFunction(expected => document.activeElement?.id === expected, id);
const progress = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)).data, STORAGE_KEY);
const rubric = async page => (await progress(page)).training.groups.V01.attempts.at(-1).rubric;
const confirmChoice = (section, n) => section.locator('label').filter({ has: section.page().locator('input[type="radio"][value="' + n + '"]') }).click();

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
    await confirmChoice(choices, answer);
    assert.equal(await choices.locator('.attempt-explanation').count(), 0);
    await choices.getByRole('button', { name: '想好了，核对判断' }).click();
    await choices.locator('.attempt-explanation').waitFor();
    await section.locator('.course-followup').click();
    if (index + 1 < lesson.questions.length) await focused(page, 'course-question-' + (index + 1));
  }
  await page.locator('#course-result-next').getByRole('button', { name: /订正第 1 题/ }).click();
  await focused(page, 'course-question-0');
  const first = lesson.questions[0];
  const section = page.locator('#course-question-0');
  await section.getByRole('button', { name: /收起解释，再试一次/ }).click();
  const correct = orderOptions(first.options, first.correctIndex, lesson.id + '-q0').correctIndex;
  await confirmChoice(section.locator('.attempt-choice'), correct);
  await section.getByRole('button', { name: '想好了，核对判断' }).click();
  await section.locator('.course-followup').click();
  await page.locator('#course-result-next').getByRole('button', { name: /学习《/ }).click();
  await page.locator('#course-after-reading').waitFor();
  assert.notEqual((await progress(page)).articleId, lesson.id);
}

async function checkGrading(page) {
  await nav(page).getByRole('button', { name: '五级训练' }).click();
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
  assert.match(await heading.innerText(), /第\s*4\s*题/);
  assert.match(await panel.innerText(), /我的原答 4/);
  await panel.getByRole('checkbox').first().check();
  assert.deepEqual(await rubric(page), {}, 'a checked draft must not mark the answer as assessed');
  await panel.getByRole('button', { name: /确认.*1.*分/ }).click();
  await focused(page, 'grading-question-heading');
  assert.match(await heading.innerText(), /第\s*5\s*题/);
  assert.deepEqual(await rubric(page), { V01Q4: [0] });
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
  await panel.getByRole('checkbox').first().check();
  await panel.getByRole('button', { name: /确认.*1.*分/ }).click();
  assert.deepEqual(await rubric(page), { V01Q4: [0], V01Q5: [], V01Q6: [0] });
  assert.equal(await panel.getByRole('progressbar').getAttribute('value'), '3');
  await page.getByRole('button', { name: /修改第 4 题核评/ }).click();
  await heading.waitFor();
  assert.match(await heading.innerText(), /第\s*4\s*题/);
  assert.equal(await panel.getByRole('checkbox').first().isChecked(), true);
}

async function checkCard(page) {
  await page.getByRole('navigation', { name: '五级训练栏目' }).getByRole('button', { name: '积累与运用' }).click();
  await page.locator('.training-book').filter({ hasText: 'K001 /' }).click();
  await page.locator('.training-question').nth(1).waitFor();
  assert.equal(await page.locator('.training-question').count(), 2);
  for (const q of await page.locator('.training-question').all()) {
    const choice = q.locator('.training-options label').first();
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
}

async function run() {
  await fs.access(path.join(out, 'index.html'));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_EXECUTABLE_PATH });
  try {
    for (const width of [320, 390, 1280]) {
      const ctx = await browser.newContext({
        viewport: { width, height: 844 }, isMobile: width < 800, hasTouch: width < 800,
        serviceWorkers: 'block', reducedMotion: 'reduce',
      });
      try {
        await loadOffline(ctx);
        const page = await ctx.newPage();
        page.setDefaultTimeout(6500);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(origin);
        for (const check of [checkCourse, checkGrading, checkCard]) {
          await check(page);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), check.name + ' overflow');
        }
        assert.deepEqual(errors, []);
        console.log('PASS ' + width + 'px: guided course, submitted draft, incremental grading, resume and objective-only card');
      } finally { await ctx.close(); }
    }
  } finally { await browser.close(); }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
