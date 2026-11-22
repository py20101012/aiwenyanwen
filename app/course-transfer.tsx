"use client";

import { useRef, useState } from "react";
import type { Article, WordNote } from "@/lib/content";
import type { ArticleProgress } from "@/lib/progress";
import { orderOptions } from "@/lib/option-order";
import { transferClues } from "@/lib/transfer-clues";
import { AttemptChoice } from "./attempt-choice";
import "./course-transfer.css";

function OriginalSentence({ article, note }: { article: Article; note: WordNote }) {
  const marked = article.paragraphs.find(parts => parts.some(part => part.noteId === note.id));
  // Some annotations overlap. The word tray still exposes the shorter word.
  const paragraph = marked ?? article.paragraphs.find(parts => parts.map(part => part.text).join("").includes(note.term));
  if (!paragraph) return null;
  const text = paragraph.map(part => part.text).join("");
  const partIndex = paragraph.findIndex(part => part.noteId === note.id);
  const start = partIndex < 0 ? text.indexOf(note.term) : paragraph.slice(0, partIndex).map(part => part.text).join("").length;
  const before = text.slice(0, start).split(/[。！？][”’」』]?/u).pop();
  const after = text.slice(start + note.term.length).match(/^[^。！？]*[。！？]?[”’」』]?/u)?.[0];
  return <blockquote>{before}<mark>{note.term}</mark>{after}</blockquote>;
}

type ExerciseProps = { article: Article; note: WordNote; answer?: number | null; onConfirm: (answer: number) => void };

export function WordTransferExercise({ article, note, answer, onConfirm }: ExerciseProps) {
  const { transfer } = note;
  const id = article.id + "-" + note.id + "-transfer";
  const evidence = note.evidenceAnswer.map(index => note.evidenceOptions[index]).join("」「");
  const explanation = transferClues[transfer.text] ?? transfer.reason;
  const options = orderOptions(transfer.options, transfer.answer, id).options.map(label => ({ label, value: transfer.options.indexOf(label) }));
  return <div className="course-transfer-exercise">
    <div className="transfer-passages">
      <div><p>原句 ·《{article.title}》</p><OriginalSentence article={article} note={note} /></div>
      <div><p>新语境 · {transfer.source ?? "自拟练习"}</p><blockquote>{transfer.text}</blockquote></div>
    </div>
    <h3>{transfer.question}</h3>
    <AttemptChoice id={id} label={transfer.question} options={options} correctValue={transfer.answer} answer={answer} onConfirm={onConfirm}
      explanation={<div className="transfer-comparison">
        <p><strong>参考判断</strong>{transfer.options[transfer.answer]}</p>
        <p><strong>对照原句</strong>本篇线索「{evidence}」。{note.category === "积累" ? `把「${note.term}」的常见义「${note.finalMeaning}」代回原句核对。` : `结合前后文，对「${note.term}」的理解是「${note.finalMeaning}」。`}</p>
        <p><strong>再看新句</strong>{explanation}</p>
        <p className="transfer-takeaway">{note.category === "积累" ? "试着说一句：我把哪个常见义代进了新句？哪个搭配读得通？" : "试着说一句：两段各靠哪处线索作判断？换过语境后，结论要怎样说？"}</p>
      </div>} />
  </div>;
}

export function CourseTransfer({ article, entry, onConfirm }: {
  article: Article; entry: ArticleProgress; onConfirm: (id: string, answer: number) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const pickerRef = useRef<HTMLSelectElement>(null);
  const active = article.notes.find(note => note.id === openId);
  const attempted = article.notes.filter(note => entry.words[note.id]?.transfer != null).length;
  function begin() {
    const next = article.notes.find(note => note.category === "推理" && entry.words[note.id]?.transfer == null)
      ?? article.notes.find(note => entry.words[note.id]?.transfer == null) ?? article.notes[0];
    if (!next) return;
    setOpenId(next.id);
    requestAnimationFrame(() => pickerRef.current?.focus());
  }
  function close() {
    setOpenId(null);
    requestAnimationFrame(() => startRef.current?.focus());
  }
  if (!article.notes.length) return null;
  return <div className="course-transfer">
    <div className="course-transfer-intro">
      <div><h2>换个语境，还读得通吗？</h2><p>{attempted ? `本篇已核对 ${attempted} / ${article.notes.length} 个新语境。` : "带上本篇的读法，试读一句新材料。"}</p></div>
      <button type="button" ref={startRef} aria-expanded={Boolean(active)} aria-controls="course-transfer-panel" onClick={active ? close : begin}>{active ? "收起练习" : "举一反三"}</button>
    </div>
    <section id="course-transfer-panel" aria-label="短课举一反三" hidden={!active}>
      {active && <>
        <label className="transfer-picker">选一个词句<select ref={pickerRef} value={active.id} onChange={event => setOpenId(event.target.value)}>
          {article.notes.map(note => <option value={note.id} key={note.id}>{note.term} · {note.category}{entry.words[note.id]?.transfer != null ? "（已核对）" : ""}</option>)}
        </select></label>
        <WordTransferExercise key={active.id} article={article} note={active} answer={entry.words[active.id]?.transfer} onConfirm={value => onConfirm(active.id, value)} />
        <button type="button" className="course-secondary-action transfer-back" onClick={close}>返回学习结果</button>
      </>}
    </section>
  </div>;
}
