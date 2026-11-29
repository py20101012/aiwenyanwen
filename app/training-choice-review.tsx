'use client';

import { useState } from 'react';
import type { TrainingAttempt } from '@/lib/training-progress';
import type { TrainingQuestion } from '@/lib/training-types';
import { TrainingEvidenceLinks } from './training-evidence';
import { trainingOptionFeedback } from '@/lib/training-option-feedback';
import './training-recap.css';

export function TrainingChoiceReview({ attempt, questions, compact = false }: {
  attempt: TrainingAttempt; questions: TrainingQuestion[]; compact?: boolean;
}) {
  const choices = questions.flatMap((question, i) => question.kind === 'choice' && question.answerIndex !== null
    ? [{ question, number: i + 1, matched: attempt.answers[question.id] === String(question.answerIndex) }] : []);
  const correct = choices.filter(item => item.matched);
  const [picked, setPicked] = useState('');
  const current = choices.find(item => item.question.id === picked) ?? correct[0] ?? choices[0];
  if (!current) return null;
  const { question, matched } = current;
  const selected = Number(attempt.answers[question.id]);
  const reference = question.options[question.answerIndex!];
  const summary = correct.length ? '答对了第 ' + correct.map(item => item.number).join('、') + ' 题' : '从第 ' + current.number + ' 题开始订正';
  return <details className="choice-recap" open={!compact} key={String(compact)}>
    <summary><span>选择题回看</span><strong>{summary}</strong><span className="choice-recap-action">查看依据</span></summary>
    <div className="choice-recap-body">
      <div className="choice-recap-tabs" role="group" aria-label="选择要核对的题目">{choices.map(item =>
        <button type="button" key={item.question.id} aria-pressed={item.question.id === question.id} onClick={() => setPicked(item.question.id)}>
          第 {item.number} 题 · {item.matched ? '答对' : '待订正'}</button>)}</div>
      <h4>{question.prompt}</h4>
      <p className="choice-recap-answer"><b>{matched ? '你选对了' : '你当时选了'}</b> {question.options[selected]}</p>
      {!matched && <p><b>参考选择</b> {reference}</p>}
      <p>{matched ? question.explanation : trainingOptionFeedback(question)[selected] || question.explanation}</p>
      <TrainingEvidenceLinks question={question} />
    </div>
  </details>;
}
