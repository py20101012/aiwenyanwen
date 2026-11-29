'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { LearningMilestone } from './learning-milestone';
import { LearningNoteEditor } from './learning-note-editor';
import { TrainingChoiceReview } from './training-choice-review';
import { TrainingEvidenceLinks } from './training-evidence';
import { rubricContextNote, rubricExcerpt } from './training-grading-excerpts';
import type { TrainingQuestion } from '@/lib/training-types';
import type { TrainingAttempt } from '@/lib/training-progress';
import './training-grading.css';

type Props = {
  title: string;
  questions: TrainingQuestion[];
  attempt: TrainingAttempt;
  attemptNumber: number;
  currentId: string | null;
  celebrate?: boolean;
  onPick: (id: string | null) => void;
  onConfirm: (id: string, points: number[]) => void;
  onLeave: () => void;
  onReport: () => void;
  onMistakes?: () => void;
  transfer: ReactNode;
};

const criterionText = (point: string) => point.replace(/^\s*\d+[.、．]\s*/, '').replace(/（\d+分）\s*$/, '');
const score = (q: TrainingQuestion, points: number[]) => points.reduce((sum, i) => sum + q.rubricPoints[i], 0);

function OriginalAnswer({ text }: { text: string }) {
  const excerpt = text.trim().replace(/\s+/g, ' ');
  return <section className="grading-original">
    {excerpt.length > 30 || text.split(/\r?\n/).length > 4
      ? <details className="grading-long-answer"><summary aria-label="我的原答，展开或收起全文"><b>我的原答</b><span className="grading-excerpt">{excerpt.slice(0, 22)}{excerpt.length > 22 ? '…' : ''}</span><span className="grading-read-all">全文</span></summary><p>{text}</p></details>
      : <><h4>我的原答</h4><p>{text}</p></>}
  </section>;
}

export function TrainingRubricFeedback({ question, saved }: { question: TrainingQuestion; saved?: number[] }) {
  if (saved === undefined) return <div className="grading-point-feedback" data-state="pending"><p><b>尚未核评</b> 先对照原答，确认后这里会留下你的评分点。</p></div>;
  const gap = question.rubric.findIndex((_, i) => !saved.includes(i));
  const covered = question.rubric.filter((_, i) => saved.includes(i));
  const firstLinkedPoint = question.rubric.findIndex((_, index) => saved.includes(index) && rubricExcerpt(question, index));
  const earnedQuote = rubricExcerpt(question, firstLinkedPoint);
  const gapQuote = rubricExcerpt(question, gap);
  const needsContext = (covered.length > 0 && !earnedQuote) || (gap >= 0 && !gapQuote);
  const displayed = new Set([earnedQuote, gapQuote].flatMap(text => text?.split('\n') ?? []));
  const moreEvidence = question.evidence.split(/\r?\n/).filter(line => line && !displayed.has(line));
  const contextNote = rubricContextNote(question);
  return <div className="grading-point-feedback" data-state={!saved.length ? 'zero' : gap < 0 ? 'full' : 'partial'}>
    <p><b>自评已写到</b>{covered.length ? covered.map(criterionText).join('；') : '本次确认 0 分，原答尚未写到评分点。'}</p>
    {earnedQuote && <div className="grading-point-evidence grading-earned-evidence"><small>回验已勾的要点 · {criterionText(question.rubric[firstLinkedPoint])}</small>
      <TrainingEvidenceLinks question={question} evidence={earnedQuote} /></div>}
    {gap >= 0 && <p className="grading-gap"><b>下一处可补</b>{criterionText(question.rubric[gap])}</p>}
    {contextNote && <p>{contextNote}</p>}
    {gapQuote && (gapQuote === earnedQuote ? <p className="grading-shared-quote">也可用上面的原句检查这一点。</p> :
      <div className="grading-point-evidence grading-gap-evidence"><small>补这一点，可以从这处原文入手</small>
        <TrainingEvidenceLinks question={question} evidence={gapQuote} /></div>)}
    {needsContext ? <div className="grading-question-evidence"><small>本题原文依据 · 结合上下文核对</small><TrainingEvidenceLinks question={question} /></div>
      : moreEvidence.length > 0 && <details className="grading-question-evidence"><summary>回读本题其他原文依据</summary><TrainingEvidenceLinks question={question} evidence={moreEvidence.join('\n')} /></details>}
  </div>;
}

export function TrainingGrading({ title, questions, attempt, attemptNumber, currentId, celebrate = false, transfer, onPick, onConfirm, onLeave, onReport, onMistakes }: Props) {
  const short = questions.filter(q => q.kind === 'short');
  const confirmed = short.filter(q => Object.hasOwn(attempt.rubric, q.id));
  const current = short.find(q => q.id === currentId) ?? short.find(q => !Object.hasOwn(attempt.rubric, q.id));
  const [supplementId, setSupplementId] = useState<string | null>(null);
  const [lastReviewed, setLastReviewed] = useState<string | null>(null);
  const previous = current && current.id !== lastReviewed ? confirmed.find(q => q.id === lastReviewed) : undefined;
  const previousPoint = previous?.rubric[attempt.rubric[previous.id][0]];
  const writing = current !== undefined && current.id === supplementId;
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (writing) {
        const panel = document.getElementById('grading-supplement');
        panel?.querySelector('textarea')?.focus({ preventScroll: true });
        panel?.querySelector('textarea')?.scrollIntoView({ block: 'center', behavior: 'instant' });
      } else {
        document.getElementById('grading-question-heading')?.focus({ preventScroll: true });
        document.getElementById('training-grading')?.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [current?.id, writing, attemptNumber]);
  const earned = confirmed.reduce((sum, q) => sum + score(q, attempt.rubric[q.id]), 0);
  const possible = short.reduce((sum, q) => sum + q.maxScore, 0);
  const remaining = short.some(q => q.id !== current?.id && !Object.hasOwn(attempt.rubric, q.id));
  const firstGap = confirmed.find(q => attempt.rubric[q.id].length < q.rubric.length);
  const hasMistakes = !!firstGap || questions.some(q => q.kind === 'choice' && attempt.answers[q.id] !== String(q.answerIndex));
  const number = (q: TrainingQuestion) => questions.indexOf(q) + 1;
  function finishSupplement() { setSupplementId(null); onPick(null); }
  function startSupplement(q: TrainingQuestion) { setLastReviewed(null); setSupplementId(q.id); onPick(q.id); }

  return <section id="training-grading" className="grading-desk" aria-label="逐题核评">
    <header className="grading-header">
      <div><p className="grading-confirmed-line">{previous && !writing ? `第 ${number(previous)} 题自评 ${score(previous, attempt.rubric[previous.id])} / ${previous.maxScore} 分` +
        (previousPoint ? ` · 已勾「${criterionText(previousPoint)}」` : ' · 已确认原答未覆盖评分点') : `《${title}》 · 第 ${attemptNumber} 次提交`}</p><h2>逐题核评</h2></div>
      <div className="grading-progress"><span>已核评 <strong>{confirmed.length} / {short.length}</strong> 题</span>
        <progress aria-label="简答核评进度" max={short.length} value={confirmed.length} /></div>
    </header>
    {current && !writing && <TrainingChoiceReview attempt={attempt} questions={questions} compact />}
    {current && writing ? <div className="grading-body" id="grading-supplement" key={'supplement-' + current.id}>
      <h3 id="grading-question-heading" tabIndex={-1}>补写第 {number(current)} 题 · {current.prompt}</h3>
      <OriginalAnswer text={attempt.answers[current.id]} />
      <TrainingRubricFeedback question={current} saved={attempt.rubric[current.id]} />
      <p className="grading-supplement-prompt">用一处原文把理由补完整，写进本题学习笔记。交卷时的原答和自评分会保留。</p>
      <LearningNoteEditor source={{ kind: 'training', id: current.groupId, questionId: current.id }} initiallyOpen onDone={finishSupplement} />
      <button type="button" className="training-secondary" onClick={finishSupplement}>返回核评小结</button>
    </div> : current ? <div className="grading-body" key={'assess-' + current.id}>
      <h3 id="grading-question-heading" tabIndex={-1}>第 {number(current)} 题 · {current.prompt}</h3>
      <p className="grading-instruction">只勾原答已经写到的要点。</p>
      <div className="grading-comparison">
        <OriginalAnswer text={attempt.answers[current.id]} />
        <details className="grading-reference"><summary>对照参考答案与原文依据</summary>
          <h4>参考作答</h4><p>{current.answer}</p>
          <h4>本题原文依据</h4><TrainingEvidenceLinks question={current} />
          <h4>推断过程</h4><p>{current.explanation}</p>
          {current.grading && <p>{current.grading}</p>}
        </details>
      </div>
      <PointChecklist question={current} saved={attempt.rubric[current.id]}
        hasNext={remaining} onConfirm={points => { setLastReviewed(current.id); onConfirm(current.id, points); }} onLeave={onLeave} />
      <LearningNoteEditor source={{ kind: 'training', id: current.groupId, questionId: current.id }} />
      {previous && <details className="grading-last-review"><summary>回看刚确认的第 {number(previous)} 题</summary>
        <TrainingRubricFeedback question={previous} saved={attempt.rubric[previous.id]} />
      </details>}
    </div> : <div className="grading-body" key="results">
      <div id="grading-question-heading" tabIndex={-1}>
        <LearningMilestone title="本次简答核评完成" celebrate={celebrate}
          detail={`你核对了 ${short.length} 道简答，自评 ${earned} / ${possible} 分。` +
            (firstGap ? `可以从第 ${number(firstGap)} 题开始，把一个要点补进学习笔记。` : '按这次自评，原答写到了全部评分点。')} />
      </div>
      {firstGap && <button type="button" className="training-primary grading-supplement-entry" onClick={() => startSupplement(firstGap)}>补写第 {number(firstGap)} 题</button>}
      <ul className="grading-results">{short.map(q => <li key={q.id} data-question-id={q.id}>
        <div className="grading-result-heading"><span>第 {number(q)} 题 · {q.skill}</span><b>自评 {score(q, attempt.rubric[q.id])} / {q.maxScore} 分</b></div>
        <TrainingRubricFeedback question={q} saved={attempt.rubric[q.id]} />
        <details className="grading-result-answer"><summary>对照交卷时的原答</summary><p>{attempt.answers[q.id]}</p></details>
        <div className="grading-result-actions">
          {q !== firstGap && attempt.rubric[q.id].length < q.rubric.length && <button type="button" onClick={() => startSupplement(q)}>补写第 {number(q)} 题</button>}
          <button type="button" aria-label={'修改第 ' + number(q) + ' 题核评'} onClick={() => { setLastReviewed(null); onPick(q.id); }}>修改核评</button>
        </div>
      </li>)}</ul>
      <TrainingChoiceReview attempt={attempt} questions={questions} />
      {transfer}
      <div className="grading-actions"><button type="button" className="training-primary" onClick={onReport}>查看学期报告</button>
        {onMistakes && hasMistakes && <button type="button" className="training-secondary" onClick={onMistakes}>打开错题本</button>}
        <button type="button" className="training-secondary" onClick={onLeave}>回到本组训练</button></div>
    </div>}
  </section>;
}

function PointChecklist({ question, saved, hasNext, onConfirm, onLeave }: {
  question: TrainingQuestion; saved?: number[]; hasNext: boolean;
  onConfirm: (points: number[]) => void; onLeave: () => void;
}) {
  const [points, setPoints] = useState<number[]>(() => [...(saved ?? [])]);
  const [zero, setZero] = useState(saved?.length === 0);
  const total = score(question, points);
  const dirty = saved === undefined ? points.length > 0 || zero : saved.length !== points.length || saved.some(i => !points.includes(i));
  const hasDecision = points.length > 0 || zero;
  const firstGap = question.rubric.findIndex((_, i) => !points.includes(i));
  return <>
    <fieldset className="grading-criteria"><legend>我的原答写到了哪些得分点？</legend>
      {question.rubric.map((criterion, i) => <label key={i}>
        <input type="checkbox" checked={points.includes(i)} onChange={e => { setZero(false); setPoints(e.target.checked ? [...points, i] : points.filter(p => p !== i)); }} />
        <span>{criterion}</span>
      </label>)}
      <label className="grading-zero"><input type="checkbox" checked={zero} onChange={e => { setPoints([]); setZero(e.target.checked); }} /><span>原答没有覆盖以上要点，本题评 0 分</span></label>
    </fieldset>
    <p className="grading-draft" aria-live="polite">{hasDecision ? <>本题自评 <b>{total} / {question.maxScore}</b> 分 · {dirty ? '等待确认' : '已记录'}</>
      : saved === undefined ? '尚未核评' : '还未选择新的得分，已确认的记录仍保留。'}</p>
    {hasDecision && firstGap >= 0 && <p className="grading-draft-gap"><b>下一处可补</b> {criterionText(question.rubric[firstGap])}</p>}
    <div className="grading-actions">
      <button type="button" className="training-primary" disabled={!hasDecision} onClick={() => onConfirm(points)}>确认 {total} 分，{hasNext ? '下一题' : '完成核评'}</button>
      <button type="button" className="training-secondary" onClick={onLeave}>稍后核评</button>
    </div>
    {dirty && <p className="grading-footnote">确认后才保存本题得分。「稍后核评」会放下这次未确认的勾选。</p>}
  </>;
}
