"use client";

import { useEffect, useId, useRef, useState } from 'react';
import { orderOptions } from '@/lib/option-order';
import { trainingTransfers } from '@/lib/training-transfer';
import type { TrainingQuestion } from '@/lib/training-types';
import './training-transfer.css';

export function TrainingTransferPractice({ groupId, questions, answer, onConfirm }: {
  groupId: string; questions: TrainingQuestion[]; answer?: number; onConfirm: (value: number) => void;
}) {
  const inputId = useId();
  const [draft, setDraft] = useState<{ picked: number | null } | null>(null);
  const feedbackRef = useRef<HTMLElement>(null);
  const firstOptionRef = useRef<HTMLInputElement>(null);
  const focusAfterAction = useRef(false);
  const checked = answer !== undefined && draft === null;
  useEffect(() => {
    if (!focusAfterAction.current) return;
    const target = checked ? feedbackRef.current : firstOptionRef.current;
    if (target) {
      target.focus();
      focusAfterAction.current = false;
    }
  }, [checked]);
  const exercise = trainingTransfers[groupId];
  const index = questions.findIndex(q => q.id === exercise?.anchorId);
  if (!exercise || index < 0) return null;
  const anchor = questions[index];
  const ordered = orderOptions(exercise.options, 0, 'transfer-' + groupId);
  return <details className="training-transfer">
    <summary>举一反三 · 换段文字试试{answer !== undefined && <small>已练</small>}</summary>
    <div className="training-transfer-content">
      <p className="training-transfer-source">本站自编短文 · 单独保存，不计入测评分</p>
      <blockquote>{exercise.passage}</blockquote>
      <fieldset disabled={checked} className="training-options"><legend>{exercise.prompt}</legend>
        {ordered.options.map((label, i) => {
          const value = exercise.options.indexOf(label);
          return <label key={value} className={(checked ? answer : draft?.picked) === value ? 'selected' : ''}>
            <input ref={i === 0 ? firstOptionRef : undefined} type="radio" name={inputId} value={value} checked={(checked ? answer : draft?.picked) === value} onChange={() => setDraft({ picked: value })} />
            <span>{String.fromCharCode(65 + i)}</span><span>{label}</span>
          </label>;
        })}
      </fieldset>
      {!checked && <button type="button" className="training-primary" disabled={draft?.picked == null} onClick={() => {
        if (draft?.picked == null) return;
        focusAfterAction.current = true;
        onConfirm(draft.picked); setDraft(null);
      }}>核对迁移判断</button>}
      {checked && <section className="transfer-comparison" ref={feedbackRef} tabIndex={-1} aria-label="两段文字怎样对照">
        <h3>{answer === 0 ? '这次判断成立' : '再对照两处线索'}</h3>
        <p><b>参考判断</b> {exercise.options[0]}</p>
        <div className="transfer-evidence"><div><h4>这一段的依据</h4><blockquote>{exercise.evidence}</blockquote></div>
          <div><h4>本组第 {index + 1} 题的依据</h4><blockquote>{anchor.evidence}</blockquote></div></div>
        <p>{exercise.explanation}</p><p>{exercise.comparison}</p>
        <button type="button" className="training-secondary" onClick={() => { focusAfterAction.current = true; setDraft({ picked: null }); }}>再试一次</button>
      </section>}
    </div>
  </details>;
}
