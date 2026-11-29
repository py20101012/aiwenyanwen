const assert = require('node:assert/strict');

// Infer the expected passage, paragraph and offset from the unmodified workbook
// data. In particular, identical words appearing twice must be independently reachable.
function occurrences(group, question, quote) {
  const passages = group.passages?.map((p, index) => ({ text: p.text, index })) ?? [{ text: question.text, index: -1 }];
  const found = [];
  for (const passage of passages) {
    const paragraphs = passage.text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    for (const [paragraph, text] of paragraphs.entries()) {
      for (let start = text.indexOf(quote); start >= 0; start = text.indexOf(quote, start + quote.length)) {
        found.push({ passage: passage.index, paragraph, start, text });
      }
    }
  }
  return found;
}

async function locateOriginal(page, host, group, question, quote, occurrence = 0) {
  const matches = occurrences(group, question, quote);
  assert.ok(matches[occurrence], question.id + ': workbook does not contain the expected occurrence of ' + quote);
  const links = host.locator('.training-evidence-links[data-question-id="' + question.id + '"]');
  const candidates = links.locator('.training-evidence-fragment').filter({ has: page.getByText(quote, { exact: true }) });
  assert.ok(await candidates.count(), question.id + ' receipt is missing ' + quote);
  const visible = candidates.filter({ visible: true });
  if (!await visible.count()) {
    const disclosure = host.locator('details').filter({ has: page.getByText(quote, { exact: true }) });
    await disclosure.locator('summary').first().click();
  }
  const fragment = visible.first();
  const linksToQuote = fragment.getByRole('button', { name: /定位原句/ });
  assert.equal(await linksToQuote.count(), matches.length, 'offer each literal occurrence of ' + quote);
  const button = linksToQuote.nth(occurrence);
  const expected = matches[occurrence];
  await button.click();
  const marked = page.locator('mark.training-evidence-hit');
  await marked.waitFor();
  assert.equal(await marked.innerText(), quote, 'highlight the matching original words');
  const where = await marked.evaluate((el, questionId) => {
    const paragraph = el.closest('[data-training-passage][data-training-paragraph]');
    const parent = paragraph ?? el.closest('blockquote');
    const prefix = document.createRange();
    prefix.selectNodeContents(parent);
    prefix.setEndBefore(el);
    if (paragraph) return { passage: Number(paragraph.dataset.trainingPassage), paragraph: Number(paragraph.dataset.trainingParagraph),
      start: prefix.toString().length, text: paragraph.textContent };
    if (el.closest('.training-question')?.id !== 'training-q-' + questionId) throw new Error('highlighted outside the knowledge-card question');
    const copy = parent.cloneNode(true);
    copy.querySelector('.training-evidence-return')?.remove();
    return { passage: -1, paragraph: 0, start: prefix.toString().length, text: copy.textContent };
  }, question.id);
  assert.deepEqual(where, expected, 'the actual mark must be in the correct line and occurrence, without changing the original');
  await page.waitForFunction(() => {
    const mark = document.querySelector('mark.training-evidence-hit');
    const box = mark?.getBoundingClientRect();
    return document.activeElement === mark && box.bottom > 0 && box.top < innerHeight;
  });
  await page.getByRole('button', { name: '回到刚才的依据', exact: true }).click();
  await button.evaluate(el => new Promise((resolve, reject) => {
    let frames = 0;
    const check = () => {
      const box = el.getBoundingClientRect();
      if (el === document.activeElement && box.bottom > 0 && box.top < innerHeight) return resolve();
      if (++frames > 100) return reject(new Error('Return link lost focus or scrolled to the wrong source'));
      requestAnimationFrame(check);
    };
    check();
  }));
}

async function checkFiveLevelResults(page, { goTo, progress, trainingData }) {
  const groupIds = ['V02', 'V06', 'V12', 'V16', 'V22'];
  const history = new Map(Object.entries((await progress(page)).training?.groups ?? {}).map(([id, run]) => [id, run.attempts]));
  const grading = page.locator('#training-grading');
  const latest = async id => (await progress(page)).training.groups[id].attempts.at(-1);
  const qBox = q => page.locator('#training-q-' + q.id);
  const directory = page.getByRole('navigation', { name: '五级训练栏目' });
  await goTo(page, '五级训练');
  for (const id of groupIds) {
    const group = trainingData.units.find(g => g.id === id);
    const questions = group.questionIds.map(key => trainingData.questions.find(q => q.id === key));
    await directory.getByRole('button', { name: '分级阅读', exact: true }).click();
    await page.locator('.training-levels').getByRole('button', { name: new RegExp('^L' + group.level) }).click();
    await page.locator('.training-book').filter({ hasText: id + ' /' }).click();
    const beforeReading = page.locator('#training-original');
    await beforeReading.waitFor();
    assert.equal(await page.locator('.training-evidence-links, .training-evidence-hit, .training-feedback, .grading-point-feedback').count(), 0);
    await page.locator('#training-summary-input').fill('我先核对文中人物的言行和先后次序。');
    const essays = questions.filter(q => q.kind === 'short');
    const choices = questions.filter(q => q.kind === 'choice');
    const selected = [[1], [], essays[2].rubric.map((_, i) => i)];
    const wrongChoices = id === 'V16' ? choices : id === 'V06' ? [] : [choices[0]];
    for (const q of questions) {
      if (q.kind === 'choice') {
        const index = wrongChoices.includes(q) ? (q.answerIndex + 1) % q.options.length : q.answerIndex;
        await qBox(q).locator('.training-options label').nth(index).click();
      } else {
        const points = selected[essays.indexOf(q)];
        let original = points.length ? points.map(i => q.rubric[i]).join('；') : '我还要读一遍才能解释。';
        if (id === 'V02' && q === essays[0]) original += '\n我读到最后一句时才明白，行人后来也一起出力了。\n但开头那一段我读得太快，暂时解释不出是什么让他们改变了主意。';
        await qBox(q).locator('.training-written textarea').fill(original);
      }
    }
    assert.equal(await page.locator('.training-evidence-links, .grading-point-feedback, .training-feedback').count(), 0, 'entering drafts cannot reveal the result');
    await page.locator('#training-submit').getByRole('button', { name: /提交整组/ }).click();
    const submitted = await latest(id);
    assert.deepEqual(submitted.rubric, {}, 'pending short answers are not zeros');
    for (const q of essays) {
      const pending = qBox(q).locator('.grading-point-feedback[data-state="pending"]');
      assert.match(await pending.innerText(), /尚未核评/);
      assert.doesNotMatch(await pending.innerText(), /0 分|已写到/);
    }
    if (id === 'V06') {
      await grading.getByRole('button', { name: '稍后核评' }).click();
      await page.locator('#training-submit').getByRole('button', { name: '打开自动错题本' }).click();
      const book = page.locator('.mistake-book');
      await page.waitForFunction(() => document.activeElement?.id === 'mistake-book-title');
      assert.ok((await book.innerText()).includes('本组 · ' + group.title));
      assert.equal(await book.getByRole('button', { name: /^待核评/ }).getAttribute('aria-pressed'), 'true');
      assert.equal(await book.locator('.review-card').count(), essays.length);
      await book.locator('.review-card').filter({ has: page.getByRole('heading', { name: essays[0].prompt, exact: true }) })
        .getByRole('button', { name: /回原题逐项核评/ }).click();
    }
    for (const [index, q] of essays.entries()) {
      assert.ok((await grading.locator('#grading-question-heading').innerText()).includes(q.prompt));
      assert.equal(await grading.locator('.grading-original').count(), 1, 'only the current essay may appear as the original answer');
      assert.equal((await grading.locator('.grading-draft').innerText()).trim(), '尚未核评');
      const points = selected[index];
      const checkboxes = grading.locator('.grading-criteria').getByRole('checkbox');
      if (id === 'V02' && index === 0) {
        const long = grading.locator('.grading-long-answer');
        assert.equal(await long.evaluate(el => el.open), false);
        await page.waitForFunction(() => {
          const box = document.querySelector('.grading-criteria input')?.getBoundingClientRect();
          return box && box.top >= 0 && box.bottom <= innerHeight;
        });
      }
      if (points.length) for (const i of points) await checkboxes.nth(i).check();
      else await grading.getByRole('checkbox', { name: /本题评 0 分/ }).check();
      assert.match(await grading.locator('.grading-draft').innerText(), /等待确认/);
      assert.equal(Object.hasOwn((await latest(id)).rubric, q.id), false, 'a draft checkbox cannot change the saved grade');
      await grading.getByRole('button', { name: /^确认.*分/ }).click();
      assert.deepEqual((await latest(id)).rubric[q.id], points);
    }
    const result = grading.locator('.grading-results');
    assert.equal(await grading.locator('.grading-comparison').count(), 0, 'completed review cannot retain previous essay editors');
    const choicesRecap = grading.locator('.choice-recap');
    for (const [i, q] of choices.entries()) {
      const wrong = wrongChoices.includes(q);
      await choicesRecap.getByRole('button', { name: '第 ' + (i + 1) + ' 题 · ' + (wrong ? '待订正' : '答对') }).click();
      const answer = await choicesRecap.locator('.choice-recap-answer').innerText();
      assert.ok(answer.includes(wrong ? '你当时选了' : '你选对了'));
      assert.ok(answer.includes(q.options[Number(submitted.answers[q.id])]));
      assert.ok((await choicesRecap.innerText()).includes(q.options[q.answerIndex]));
    }
    for (const [i, q] of essays.entries()) {
      const row = result.locator('li[data-question-id="' + q.id + '"]');
      const state = ['partial', 'zero', 'full'][i];
      const receipt = row.locator('.grading-point-feedback[data-state="' + state + '"]');
      await receipt.waitFor();
      const score = selected[i].reduce((sum, index) => sum + q.rubricPoints[index], 0);
      assert.match(await row.innerText(), new RegExp(score + '\\s*[/／]\\s*' + q.maxScore), q.id + ' rubric-weighted self-assessment');
      const criterion = n => q.rubric[n].replace(/^\s*\d+[.、．]\s*/, '').replace(/（\d+分）\s*$/, '');
      const covered = await receipt.locator('p').first().innerText();
      for (const j of selected[i]) assert.ok(covered.includes(criterion(j)), 'show the specific point the student checked');
      const gap = q.rubric.findIndex((_, j) => !selected[i].includes(j));
      if (gap >= 0) {
        const missing = await receipt.locator('.grading-gap').innerText();
        assert.ok(missing.includes(criterion(gap)), 'show the first actual missing point');
        assert.ok(!covered.includes(criterion(gap)), 'do not claim an unselected point');
      } else assert.equal(await receipt.locator('.grading-gap').count(), 0);
    }

    const partial = essays[0];
    const receipt = result.locator('li[data-question-id="' + partial.id + '"]');
    const quotes = partial.evidence.split(/\r?\n/).filter(Boolean);
    if (id === 'V02') {
      // The student checked “后帮助” alone. The question's *first* evidence
      // describes the initial mockery; assigning quotes by their array positions
      // would congratulate the student for a point they did not write.
      const earned = receipt.locator('.grading-earned-evidence');
      assert.ok((await earned.innerText()).includes('后帮助'));
      await locateOriginal(page, earned, group, partial, '众乃相助');
      await locateOriginal(page, receipt.locator('.grading-gap-evidence'), group, partial, '众笑其力弱');
    }
    if (id === 'V16') {
      assert.equal(await receipt.locator('.grading-gap-evidence').count(), 0, 'the comparisons in the workbook are not direct proof of unanimous praise');
      assert.match(await receipt.locator('.grading-question-evidence').innerText(), /本题原文依据.*结合上下文核对/);
    }
    await locateOriginal(page, receipt, group, partial, quotes[0]);
    if (id === 'V22') await locateOriginal(page, receipt, group, partial, quotes[1]); // different source text
    if (id === 'V12' || id === 'V22') {
      const q = essays[1];
      const repeated = q.evidence.split(/\r?\n/).find(line => occurrences(group, q, line).length > 1);
      assert.ok(repeated, id + ' must retain this repeated-quotation fixture');
      await locateOriginal(page, result.locator('li[data-question-id="' + q.id + '"]'), group, q, repeated, 1);
    }
    const after = await latest(id);
    assert.deepEqual(after.answers, submitted.answers, 'evidence review and self-assessment keep original submission text');
    assert.equal(after.submittedAt, submitted.submittedAt);
    history.set(id, [after]);
    if (id === 'V02') {
      await grading.getByRole('button', { name: '补写第 4 题', exact: true }).click();
      const supplement = grading.locator('#grading-supplement');
      await supplement.locator('.grading-long-answer summary').click();
      assert.ok((await supplement.locator('.grading-original').innerText()).includes(after.answers[partial.id]));
      const draft = '现在我能从“' + quotes[0] + '”补出行者最初的判断。';
      await supplement.getByRole('textbox', { name: '笔记内容' }).fill(draft);
      await supplement.getByRole('button', { name: '保存笔记' }).click();
      await result.waitFor();
      assert.deepEqual(await latest(id), after, 'supplementing a note must never rewrite an original answer or rubric');
      assert.equal((await progress(page)).learningNotes['training:' + id + ':' + partial.id], draft);
      await grading.getByRole('button', { name: '打开错题本', exact: true }).click();
      await page.waitForFunction(() => document.activeElement?.id === 'mistake-book-title');
      const mistakeBook = page.locator('.mistake-book');
      assert.ok((await mistakeBook.innerText()).includes('本组 · ' + group.title));
      for (const label of await mistakeBook.locator('.review-card small').allTextContents()) assert.ok(label.includes(group.title));
      await mistakeBook.getByRole('button', { name: '查看全部篇目' }).click();
      assert.equal(await mistakeBook.getByLabel('题目来源').isVisible(), true);
      const wrong = page.locator('.review-card').filter({ has: page.getByRole('heading', { name: choices[0].prompt, exact: true }) });
      await wrong.getByRole('button', { name: /回原题订正/ }).click();
      await page.waitForFunction(id => document.activeElement?.id === 'training-q-' + id, choices[0].id);
      await page.getByRole('button', { name: /另起一次复练/ }).click();
      assert.equal(await page.locator('.training-evidence-hit,.training-evidence-links,.choice-recap,.training-feedback,.grading-point-feedback').count(), 0,
        'a fresh retry must not reveal the previous submission’s answers or highlight');
      await page.locator('#training-summary-input').fill('再次按先后次序梳理搭桥的经过。');
      await qBox(choices[0]).locator('.training-options label').nth(choices[0].answerIndex).click();
      const retryText = '复练的新草稿：写下众人态度转变的原句。';
      await qBox(partial).locator('.training-written textarea').fill(retryText);
      await goTo(page, '我的学习');
      await page.getByRole('button', { name: '自动错题本', exact: true }).click();
      await wrong.getByRole('button', { name: /回原题订正/ }).click();
      const oldAnswer = qBox(choices[0]).locator('.training-options input:checked');
      assert.equal(await oldAnswer.inputValue(), after.answers[choices[0].id], 'reviewing a saved mistake must show the submitted answer, not the ongoing retry');
      assert.ok(await oldAnswer.isDisabled());
      assert.equal(await qBox(partial).locator('.training-written textarea').inputValue(), after.answers[partial.id]);
      await locateOriginal(page, qBox(choices[0]), group, choices[0], choices[0].evidence.split(/\r?\n/)[0]);
      await page.getByRole('button', { name: '回到我的复练草稿', exact: true }).click();
      assert.equal(await oldAnswer.inputValue(), String(choices[0].answerIndex));
      assert.ok(await oldAnswer.isEnabled());
      assert.equal(await qBox(partial).locator('.training-written textarea').inputValue(), retryText);
      assert.deepEqual(await latest(id), after);
      for (const q of choices) await qBox(q).locator('.training-options label').nth(q.answerIndex).click();
      for (const q of essays) await qBox(q).locator('.training-written textarea').fill('复练时我写下新的依据。');
      await page.locator('#training-submit').getByRole('button', { name: /提交整组/ }).click();
      const attempts = (await progress(page)).training.groups[id].attempts;
      assert.equal(attempts.length, 2);
      assert.deepEqual(attempts[0], after);
      assert.deepEqual(attempts[1].rubric, {});
      assert.equal(attempts[1].kind, 'retry');
      history.set(id, attempts);
    }
    if (id === 'V22') {
      await grading.getByRole('button', { name: '查看学期报告', exact: true }).click();
      await page.waitForFunction(() => document.activeElement?.id === 'semester-report-title');
      const report = page.locator('section').filter({ has: page.locator('#semester-report-title') }).last();
      const totals = Array.from(history.values()).flat();
      for (const [kind, name] of [['first', '首答'], ['retry', '复练']]) {
        const row = report.getByRole('row').filter({ has: page.getByRole('rowheader', { name, exact: true }) });
        assert.equal(Number(await row.getByRole('cell').first().innerText()), totals.filter(a => a.kind === kind).length);
      }
    }
  }
  await page.reload();
  const saved = (await progress(page)).training;
  for (const [id, attempts] of history) assert.deepEqual(saved.groups[id].attempts, attempts, id + ' old submission history after reload');
}

module.exports = { checkFiveLevelResults, locateOriginal };
