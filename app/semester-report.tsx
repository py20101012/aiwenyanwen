"use client";

import { useMemo, useState } from 'react';
import type { Progress } from '../lib/progress';
import { chinaDate, termKeyForDay } from '../lib/term-activity';
import { buildSemesterReport, listSemesterKeys, semesterDetails, type SemesterReportData } from '../lib/semester-report';
import './semester-report.css';

function practiceSuggestion(report: SemesterReportData) {
  const repeated = report.repeatedChoices.find(item => !item.lastCorrect);
  if (repeated) return `再读《${repeated.title}》第 ${repeated.number} 题的原句。你有 ${repeated.firstWrong + repeated.retryWrong} 次选错这道题。先用自己的话解释“${repeated.skill}”的判断依据，再核对选项。`;
  const missed = report.skills.find(skill => skill.correct < skill.answered);
  if (missed) {
    return `“${missed.skill}”首答共 ${missed.answered} 题，答错 ${missed.answered - missed.correct} 题。挑一道错题，圈出支持答案的原句，再说明原先的选项为什么与它不合。`;
  }
  if (report.short.pending) {
    return `本学期提交的简答还有 ${report.short.pending} 题次待自评。先选一题，用原文逐条对照评分点，标出答案已经写到的依据。`;
  }
  const courseErrors = report.courseResults.checked - report.courseResults.correct;
  const examErrors = report.examResults.checked - report.examResults.correct;
  if (courseErrors || examErrors) {
    const scope = examErrors >= courseErrors ? '真题选文配套题' : '篇后练习';
    return `本学期最后一次核对时，${scope}还有 ${Math.max(courseErrors, examErrors)} 题需要订正。打开当前错题本，按来源选择「${scope}」，先对照原句，再解释自己的选项漏看了什么。`;
  }
  if (report.accumulationWords) {
    return '从本学期核对过的积累词里选一个，遮住释义读原句，再找一个不同语境，比较它的用法。';
  }
  if (report.inferenceWords) {
    return '选一个做过证据核对的词，从词所在的句子读到上下文，说清哪条线索支持你的解释。';
  }
  return '选一篇短文，读完后写下你的理解，再引用一句原文说明判断依据。';
}

function attemptLine(label: string, row: SemesterReportData['first']) {
  return <tr key={label}><th scope="row">{label}</th><td>{row.submissions}</td>
    <td>{row.answered ? `${row.correct} / ${row.answered}` : '—'}</td><td>{row.withHints}</td></tr>;
}

export function SemesterReport({ progress, onReview }: { progress: Progress; onReview?: () => void }) {
  const [selected, setSelected] = useState(() => termKeyForDay(chinaDate(new Date())));
  const terms = useMemo(() => listSemesterKeys(progress), [progress]);
  const key = terms.includes(selected) ? selected : terms[0] ?? '';
  const report = useMemo(() => buildSemesterReport(progress, key), [progress, key]);
  if (!key) return <section className="semester-report"><h2>学期报告</h2><p>请核对设备日期，以便按学期查看记录。</p></section>;
  const term = semesterDetails(key);
  const metrics = [
    ['有记录的学习日', report.learningDays, '天'],
    ['完成篇后练习', report.completedCourses, '篇'],
    ['五级训练已提交', report.trainingGroups, '组'],
  ] as const;
  return <section className="semester-report" aria-labelledby="semester-report-title">
    <header className="semester-heading">
      <div><h2 id="semester-report-title" tabIndex={-1}>学期报告</h2>
        <p>{term.start} 至 {term.end} · 北京时间</p></div>
      <label>查看学期<select value={key} onChange={event => setSelected(event.target.value)}>
        {terms.map(value => <option value={value} key={value}>{semesterDetails(value).label}</option>)}
      </select></label>
    </header>
    {report.learningDays === 0 ? <div className="semester-empty">
      <h3>这个学期还没有带日期的学习记录</h3>
      <p>确认一次篇后作答、核对词句证据，或提交一组五级训练，就能在这里看到记录。</p>
    </div> : <>
      <dl className="semester-metrics">{metrics.map(([label, value, unit]) => <div key={label}>
        <dt>{label}</dt><dd>{value}<small>{unit}</small></dd>
      </div>)}</dl>
      <div className="semester-reading"><h3>阅读与推理</h3>
        <p>核对了 <b>{report.accumulationWords}</b> 个积累词的释义，为 <b>{report.inferenceWords}</b> 个推理词核对了原文证据。</p>
        <p>确认篇后作答 {report.courseAnswers} 题，标记读过的材料 {report.readResources} 项，完成真题区配套作答 {report.examAnswers} 题。同一项在学期内计一次。</p>
        {(report.courseResults.checked > 0 || report.examResults.checked > 0) && <dl className="semester-outcomes">
          {([['篇后练习', report.courseResults], ['真题选文配套题', report.examResults]] as const).filter(([, row]) => row.checked).map(([label, row]) =>
            <div key={label}><dt>{label} · 学期内最后一次核对</dt><dd>答对 <b>{row.correct} / {row.checked}</b> 题{row.checked > row.correct && <>，其中 {row.checked-row.correct} 题仍需订正</>}。</dd></div>)}
        </dl>}
      </div>
      {report.trainingGroups > 0 && <div className="semester-training">
        <h3>五级训练学情</h3>
        <table><caption>按每次整组提交统计</caption><thead><tr>
          <th scope="col">作答</th><th scope="col">提交次数</th><th scope="col">选择题<br/>答对 / 已答</th><th scope="col">用提示的<br/>提交次数</th>
        </tr></thead><tbody>{attemptLine('首答', report.first)}{attemptLine('复练', report.retry)}</tbody></table>
        {report.short.assessed + report.short.pending > 0 && <p>简答共 {report.short.assessed + report.short.pending} 题次，已自评 {report.short.assessed}，待自评 {report.short.pending}。
          {report.short.assessed > 0 && <> 已自评部分得 {report.short.earned} / {report.short.maximumAssessed} 分。</>}</p>}
        {report.skills.length > 0 && <details className="semester-skills"><summary>查看首答选择题各考点表现</summary>
          <dl>{report.skills.map(item => <div key={item.skill}><dt>{item.skill}</dt><dd>答对 {item.correct} / {item.answered} 题</dd></div>)}</dl>
        </details>}
        {report.repeatedChoices.length > 0 && <details className="semester-skills"><summary>本学期反复答错的选择题（{report.repeatedChoices.length} 道）</summary>
          <ul className="semester-missed">{report.repeatedChoices.map(item => <li key={item.id}>
            <strong>《{item.title}》第 {item.number} 题 · {item.skill}</strong>
            <p>作答 {item.attempts} 次，首答错 {item.firstWrong} 次，复练错 {item.retryWrong} 次。本学期最后一次{item.lastCorrect ? '已答对' : '仍待订正'}。</p>
          </li>)}</ul>
        </details>}
        {report.mistakeTags.length > 0 && <p>你标记的错因包括{report.mistakeTags.map(item => `${item.label}（${item.count} 题次）`).join('、')}。</p>}
      </div>}
      <aside className="semester-next"><h3>下次怎么练</h3><p>{practiceSuggestion(report)}</p>
        {onReview && <button type="button" className="outline-button" onClick={onReview}>打开当前错题本</button>}
      </aside>
    </>}
    <p className="semester-scope">五级训练按提交日期归入学期。课程、词句及材料从启用学期记录后开始统计，早期无日期记录仍可在下方学习汇总查看。</p>
  </section>;
}
