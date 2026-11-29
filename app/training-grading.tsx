'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { LearningMilestone } from './learning-milestone';
import { LearningNoteEditor } from './learning-note-editor';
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
  onPick: (id: string) => void;
  onConfirm: (id: string, points: number[]) => void;
  onLeave: () => void;
  onReport: () => void;
  transfer: ReactNode;
};

export function TrainingGrading({ title, questions, attempt, attemptNumber, currentId, celebrate = false, transfer, onPick, onConfirm, onLeave, onReport }: Props) {
  const short = questions.filter(q => q.kind === 'short');
  const confirmed = short.filter(q => Object.hasOwn(attempt.rubric, q.id));
  const current = short.find(q => q.id === currentId) ?? short.find(q => !Object.hasOwn(attempt.rubric, q.id));
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      document.getElementById('grading-question-heading')?.focus({ preventScroll: true });
      document.getElementById('training-grading')?.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [current?.id, attemptNumber]);
  const original = current ? attempt.answers[current.id] : '';
  const excerpt = original.trim().replace(/\s+/g, ' ');
  const longAnswer = excerpt.length > 30 || original.split(/\r?\n/).length > 4;
  const score = (q: TrainingQuestion) => (attempt.rubric[q.id] ?? []).reduce((n, i) => n + q.rubricPoints[i], 0);
  const earned = confirmed.reduce((sum, q) => sum + score(q), 0);
  const possible = short.reduce((sum, q) => sum + q.maxScore, 0);
  const remaining = short.filter(q => q.id !== current?.id && !Object.hasOwn(attempt.rubric, q.id)).length;
  return <section id="training-grading" className="grading-desk" aria-label="逐题核评">
    <header className="grading-header">
      <div><p>《{title}》 · 第 {attemptNumber} 次提交</p><h2>逐题核评</h2></div>
      <div className="grading-progress"><span>已核评 <strong>{confirmed.length} / {short.length}</strong> 题</span>
        <progress aria-label="简答核评进度" max={short.length} value={confirmed.length} /></div>
    </header>
    {current ? <>
      <div className="grading-body">
        <h3 id="grading-question-heading" tabIndex={-1}>第 {questions.indexOf(current) + 1} 题 · {current.prompt}</h3>
        <p className="grading-instruction">只勾原答已经写到的要点。</p>
        <div className="grading-comparison" key={current.id}>
          <section><h4>我的原答</h4>{longAnswer
            ? <details className="grading-long-answer"><summary>{excerpt.slice(0, 22)}{excerpt.length > 22 ? '…' : ''} <span>展开原答全文</span></summary><p>{original}</p></details>
            : <p>{original}</p>}</section>
          <details className="grading-reference"><summary>对照参考答案与原文依据</summary>
            <h4>参考作答</h4><p>{current.answer}</p><p className="grading-evidence"><b>原文依据</b>{current.evidence}</p>
            <h4>推断过程</h4><p>{current.explanation}</p>
            {current.grading && <p>{current.grading}</p>}
          </details>
        </div>
        <PointChecklist key={current.id} question={current} saved={attempt.rubric[current.id]}
          hasNext={remaining > 0} onConfirm={points => onConfirm(current.id, points)} onLeave={onLeave} />
        <LearningNoteEditor key={'note-' + current.id} source={{ kind: 'training', id: current.groupId, questionId: current.id }} />
      </div>
    </> : <div className="grading-body">
      <div id="grading-question-heading" tabIndex={-1}>
        <LearningMilestone title="本次简答核评完成" celebrate={celebrate}
          detail={`你核对了 ${short.length} 道简答，自评 ${earned} / ${possible} 分。` +
            (earned === possible ? '按这次自评，原答写到了全部评分点。' : '挑一个漏写的要点，用文中的词句把原答补完整。')} />
      </div>
      <ul className="grading-results">{short.map(q => <li key={q.id}><div><b>第 {questions.indexOf(q) + 1} 题</b><span>{score(q)} / {q.maxScore} 分</span></div>
        {q.rubric.some((_, i) => !attempt.rubric[q.id]?.includes(i)) && <p>待补充 · {q.rubric.filter((_, i) => !attempt.rubric[q.id]?.includes(i)).join('、')}</p>}
        <button type="button" aria-label={'修改第 ' + (questions.indexOf(q) + 1) + ' 题核评'} onClick={() => onPick(q.id)}>修改核评</button></li>)}</ul>
      {transfer}
      <div className="grading-actions"><button type="button" className="training-primary" onClick={onReport}>查看学期报告</button><button type="button" className="training-secondary" onClick={onLeave}>回到本组训练</button></div>
    </div>}
  </section>;
}

function PointChecklist({ question, saved, hasNext, onConfirm, onLeave }: {
  question: TrainingQuestion; saved?: number[]; hasNext: boolean;
  onConfirm: (points: number[]) => void; onLeave: () => void;
}) {
  const [points, setPoints] = useState<number[]>(() => [...(saved ?? [])]);
  const [zero, setZero] = useState(saved?.length === 0);
  const total = points.reduce((n, i) => n + question.rubricPoints[i], 0);
  const dirty = saved === undefined ? points.length > 0 || zero : saved.length !== points.length || saved.some(i => !points.includes(i));
  return <>
    <fieldset className="grading-criteria"><legend>我的原答写到了哪些得分点？</legend>
      {question.rubric.map((criterion, i) => <label key={i}>
        <input type="checkbox" checked={points.includes(i)} onChange={e => { setZero(false); setPoints(e.target.checked ? [...points, i] : points.filter(p => p !== i)); }} />
        <span>{criterion}</span>
      </label>)}
      <label className="grading-zero"><input type="checkbox" checked={zero} onChange={e => { setPoints([]); setZero(e.target.checked); }} /><span>原答没有覆盖以上要点，本题评 0 分</span></label>
    </fieldset>
    <p className="grading-draft" aria-live="polite">本题自评 <b>{total} / {question.maxScore}</b> 分{dirty ? ' · 等待确认' : saved === undefined ? ' · 尚未核评' : ' · 已记录'}</p>
    <div className="grading-actions">
      <button type="button" className="training-primary" disabled={!points.length && !zero} onClick={() => onConfirm(points)}>确认 {total} 分，{hasNext ? '下一题' : '完成核评'}</button>
      <button type="button" className="training-secondary" onClick={onLeave}>稍后核评</button>
    </div>
    <p className="grading-footnote">确认后保存本题。点「稍后核评」保留已经确认的得分，本题未确认的勾选会放下。</p>
  </>;
}
