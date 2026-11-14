"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import './attempt-choice.css';

export type AttemptOption = { value: number; label: string };
export type AttemptChoiceProps = {
  id: string;
  label: string;
  /** Display order is caller-owned. Values retain the existing saved-index convention. */
  options: readonly AttemptOption[];
  correctValue: number;
  answer?: number | null;
  explanation: ReactNode;
  incorrectExplanation?: ReactNode;
  onConfirm: (value: number) => void;
  onLocate?: () => void;
  locateLabel?: string;
  onDraftChange?: (dirty: boolean) => void;
};

type AttemptState = { draft: number | undefined; editing: boolean };
type AttemptAction = { type: 'select'; value: number } | { type: 'retry' } | { type: 'confirm' };
type AttemptSnapshot = { scope: string; saved: number | undefined; attempt: AttemptState };

function initialAttempt(saved: number | undefined): AttemptState {
  return { draft: saved, editing: saved === undefined };
}

function updateAttempt(current: AttemptState, action: AttemptAction, values: readonly number[]): AttemptState {
  if (action.type === 'retry') return { draft: undefined, editing: true };
  if (action.type === 'select') return values.includes(action.value) ? { draft: action.value, editing: true } : current;
  return current.draft !== undefined && values.includes(current.draft) ? { ...current, editing: false } : current;
}

function showsFeedback(attempt: AttemptState, saved: number | undefined): boolean {
  return saved !== undefined && attempt.draft === saved && !attempt.editing;
}

function hasDraft(attempt: AttemptState, saved: number | undefined): boolean {
  // Retrying an existing answer also counts as unfinished until confirmed or cancelled.
  return attempt.editing && (attempt.draft !== undefined || saved !== undefined);
}

export function AttemptChoice({ id, label, options, correctValue, answer, explanation, incorrectExplanation, onConfirm, onLocate, locateLabel = '回到原文找依据', onDraftChange }: AttemptChoiceProps) {
  const values = options.map(option => option.value);
  const valid = options.length > 0 && new Set(values).size === options.length
    && options.every(option => Number.isInteger(option.value) && option.value >= 0 && typeof option.label === 'string' && option.label.trim().length > 0)
    && values.includes(correctValue);
  const saved = valid && typeof answer === 'number' && values.includes(answer) ? answer : undefined;
  const scope = JSON.stringify([id, options, correctValue]);
  const [snapshot, setSnapshot] = useState<AttemptSnapshot>(() => ({ scope, saved, attempt: initialAttempt(saved) }));
  const [announcement, setAnnouncement] = useState('');
  const inputId = useId();
  const firstOptionRef = useRef<HTMLInputElement>(null);
  const focusAfterRetry = useRef(false);
  const draftCallback = useRef(onDraftChange);
  // A changed question or externally restored/reset answer must never display stale feedback.
  const attempt = snapshot.scope === scope && snapshot.saved === saved ? snapshot.attempt : initialAttempt(saved);
  const feedbackVisible = showsFeedback(attempt, saved);
  const dirty = valid && hasDraft(attempt, saved);

  useEffect(() => {
    setSnapshot({ scope, saved, attempt: initialAttempt(saved) });
    setAnnouncement('');
  }, [scope, saved]);
  useEffect(() => { draftCallback.current = onDraftChange; }, [onDraftChange]);
  useEffect(() => {
    const report = draftCallback.current;
    report?.(dirty);
    return () => report?.(false);
  }, [scope, dirty]);
  useEffect(() => {
    if (focusAfterRetry.current) {
      // Collapsing a long explanation changes document height. Bring the first
      // choice back into view so mobile and keyboard readers do not land below it.
      firstOptionRef.current?.focus();
      focusAfterRetry.current = false;
    }
  }, [snapshot]);

  const change = (action: AttemptAction) => {
    setSnapshot({ scope, saved, attempt: updateAttempt(attempt, action, values) });
  };
  const confirm = () => {
    if (!valid || attempt.draft === undefined || !values.includes(attempt.draft) || feedbackVisible) return;
    onConfirm(attempt.draft);
    change({ type: 'confirm' });
    setAnnouncement('已核对本次判断。解释已展开，记录以这次核对为准。');
  };

  if (!valid) return <p className="attempt-choice-unavailable" role="status">这题的选项暂时无法核对，请先回原文阅读。</p>;

  return <div className="attempt-choice">
    <fieldset className="attempt-options" aria-describedby={`${inputId}-help`}>
      <legend className="attempt-sr-only">{label}</legend>
      {options.map((option, position) => <label key={option.value} className={`attempt-option${attempt.draft === option.value ? ' is-selected' : ''}`}>
        <input ref={position === 0 ? firstOptionRef : undefined} type="radio" name={inputId} value={option.value} checked={attempt.draft === option.value} onChange={() => { change({ type: 'select', value: option.value }); setAnnouncement(''); }} />
        <span className="attempt-letter" aria-hidden="true">{String.fromCharCode(65 + position)}</span><span className="attempt-option-text">{option.label}</span>
      </label>)}
    </fieldset>
    <div className="attempt-actions"><button type="button" className="attempt-confirm" disabled={attempt.draft === undefined || feedbackVisible} onClick={confirm}>{feedbackVisible ? '已核对这次判断' : '想好了，核对判断'}</button>{onLocate && <button type="button" className="attempt-locate" onClick={onLocate}>{locateLabel}</button>}</div>
    <p id={`${inputId}-help`} className="attempt-help">{saved === undefined ? '先选一项，再核对。未核对的选择只是草稿，离开后不会保存。' : dirty ? '正在尝试新判断；旧记录仍保留，核对后才会更新。' : '已保存的是核对后的判断，可以回原文、再试或订正。'}{dirty && <span> 当前有未核对的尝试。</span>}</p>
    {dirty && saved !== undefined && <button type="button" className="attempt-cancel" onClick={() => { focusAfterRetry.current = true; setSnapshot({ scope, saved, attempt: initialAttempt(saved) }); setAnnouncement('已取消草稿，显示上次核对。原有记录未改变。'); }}>取消草稿，查看上次核对</button>}
    {feedbackVisible && <div className={`attempt-feedback ${saved === correctValue ? 'is-correct' : 'needs-review'}`} role="status">
      <strong>{saved === correctValue ? '这次判断吻合，试着讲出依据。' : '再核对一下，哪处线索还没有接上？'}</strong>
      <div className="attempt-explanation">{saved !== correctValue && incorrectExplanation !== undefined ? incorrectExplanation : explanation}</div>
      <p className="attempt-boundary">这是本次练习的反馈，不代表已经掌握。把解释放回句子、上下文和全文，检查是否成立。</p>
      <button type="button" className="attempt-retry" onClick={() => { focusAfterRetry.current = true; change({ type: 'retry' }); setAnnouncement('已收起解释。请重新选择并核对；原有记录暂不改变。'); }}>收起解释，再试一次</button>
    </div>}
    <p className="attempt-sr-only" aria-live="polite" aria-atomic="true">{announcement}</p>
  </div>;
}
