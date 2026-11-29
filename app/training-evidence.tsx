"use client";

import { createContext, Fragment, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { locateTrainingEvidence, trainingParagraphs, type EvidenceGroup, type EvidenceLocation } from "@/lib/training-evidence";
import type { TrainingPassage, TrainingQuestion } from "@/lib/training-types";
import "./training-evidence.css";

type Selection = { location: EvidenceLocation; trigger: HTMLButtonElement };
type EvidenceBook = {
  group: EvidenceGroup;
  enabled: boolean;
  selected: Selection | null;
  show: (location: EvidenceLocation, trigger: HTMLButtonElement) => void;
  back: () => void;
};
const EvidenceContext = createContext<EvidenceBook | null>(null);

function focusAt(element: HTMLElement | null) {
  if (!element) return;
  element.focus({ preventScroll: true });
  element.scrollIntoView({ block: "center", behavior: "instant" });
}

export function TrainingEvidenceProvider({ group, enabled, children }: { group: EvidenceGroup; enabled: boolean; children: ReactNode }) {
  const [selection, setSelection] = useState<Selection | null>(null);
  const selected = enabled && selection && group.questionIds.includes(selection.location.questionId) ? selection : null;
  const back = () => {
    if (!selected) return;
    setSelection(null);
    const target = selected.trigger.isConnected ? selected.trigger : document.getElementById("training-q-" + selected.location.questionId);
    for (let el: HTMLElement | null = target; el; el = el.parentElement) {
      if (el instanceof HTMLDetailsElement) el.open = true;
    }
    focusAt(target);
  };
  return <EvidenceContext.Provider value={{ group, enabled, selected, back, show: (location, trigger) => setSelection({ location, trigger }) }}>
    {children}
  </EvidenceContext.Provider>;
}

export function TrainingEvidenceLinks({ question, evidence = question.evidence }: { question: TrainingQuestion; evidence?: string }) {
  const book = useContext(EvidenceContext);
  const id = useId();
  const group = book?.group;
  const enabled = book?.enabled;
  const fragments = useMemo(() => group && enabled ? locateTrainingEvidence(group, question, evidence) : [], [group, enabled, question, evidence]);
  if (!book || !enabled || !group) return null;
  const fallback = <p className="training-evidence-unmatched">暂时无法逐字定位这处依据。
    <button type="button" onClick={() => focusAt(document.getElementById("passages" in group ? "training-original" : "training-q-" + question.id))}>
      {"passages" in group ? "查看本组原文" : "查看本题题面"}
    </button>
  </p>;
  return <div className="training-evidence-links" data-question-id={question.id}>
    {!fragments.length && fallback}
    {fragments.map(({ quote, locations }, i) => <div key={i} className="training-evidence-fragment">
      <blockquote id={id + i}>{quote}</blockquote>
      <div className="training-evidence-targets">{locations.map((location, index) =>
        <button key={index} type="button" aria-describedby={id + i}
          data-passage-index={location.passageIndex} data-paragraph-index={location.paragraphIndex} data-start={location.start}
          onClick={event => book.show(location, event.currentTarget)}>
          定位原句 · {location.label}{locations.length > 1 && ` · 第 ${index + 1} 处`}
        </button>
      )}</div>
      {!locations.length && fallback}
    </div>)}
  </div>;
}

function Highlight({ text, selected }: { text: string; selected: Selection }) {
  const mark = useRef<HTMLElement>(null);
  const { start, end } = selected.location;
  useEffect(() => { focusAt(mark.current); }, [selected]);
  return <>{text.slice(0, start)}<mark className="training-evidence-hit" ref={mark} tabIndex={-1}
    data-start={start}>{text.slice(start, end)}</mark>{text.slice(end)}</>;
}

function ReturnToEvidence() {
  const book = useContext(EvidenceContext);
  return <button className="training-evidence-return" type="button" onClick={book?.back}>回到刚才的依据</button>;
}

export function TrainingEvidencePassages({ passages }: { passages: TrainingPassage[] }) {
  const selected = useContext(EvidenceContext)?.selected;
  return <>{passages.map((passage, passageIndex) => <section key={passageIndex}>
    <small>{passage.label} · {passage.title}</small>
    {trainingParagraphs(passage.text).map((text, paragraphIndex) => {
      const hit = selected?.location.passageIndex === passageIndex && selected.location.paragraphIndex === paragraphIndex;
      return <Fragment key={paragraphIndex}><p data-training-passage={passageIndex} data-training-paragraph={paragraphIndex}>
        {hit ? <Highlight text={text} selected={selected} /> : text}
      </p>{hit && <ReturnToEvidence />}</Fragment>;
    })}
  </section>)}</>;
}

/** Used inside the question's existing blockquote. The card's rule and worked examples are separate sources. */
export function TrainingEvidenceQuestionText({ question }: { question: TrainingQuestion }) {
  const selected = useContext(EvidenceContext)?.selected;
  const hit = selected?.location.questionId === question.id && selected.location.passageIndex === -1;
  return <>{trainingParagraphs(question.text).map((text, index) => <Fragment key={index}>
    {index > 0 && <br />}
    {hit && selected.location.paragraphIndex === index ? <Highlight text={text} selected={selected} /> : text}
  </Fragment>)}{hit && <><br /><ReturnToEvidence /></>}</>;
}
