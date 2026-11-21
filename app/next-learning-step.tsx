"use client";

import "./next-learning-step.css";

type Props = {
  id?: string;
  instruction: string;
  action: string;
  onAction: () => void;
};

export function NextLearningStep({ id, instruction, action, onAction }: Props) {
  return <div className="next-learning-step" id={id}>
    <div><span>下一步</span><p>{instruction}</p></div>
    <button type="button" onClick={onAction}>{action} <span aria-hidden="true">→</span></button>
  </div>;
}
