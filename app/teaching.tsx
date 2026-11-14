"use client";

import { useState } from 'react';
import { orderOptions } from '@/lib/option-order';
import { readingLessons, teachingNotice } from '@/lib/teaching';
import type { TeachingEntry } from '@/lib/resource-progress';
import type { ExamCoaching, ReadingLesson } from '@/lib/teaching-types';
import { ReadingPuzzle } from './reading-puzzle';
import { AttemptChoice } from './attempt-choice';
import { ThinkingPrompt } from './course-method';

export type LocateEvidence = (evidence: { passageIndex: number; quote: string }, target: string) => void;
export type AnswerTeaching = (task: string, index: number) => void;

export function jumpToTeaching(id: string) {
  const node = document.getElementById(id);
  node?.focus({ preventScroll: true });
  node?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}

export function MethodReminder() {
  return <details className="teaching-method"><summary>先弄懂读法：变量 / 不变量，阳 / 阴</summary><div className="teaching-pairs"><p><b>不变量 → 变量</b>积累常见词义、句法与方法，再判断这个语境究竟用哪一种。“不变”不是永远一个意思，“变化”也不代表必须换义。</p><p><b>阳 → 阴 → 回查阳</b>从场景、行动、处境，理解情感、人物与道理，再回原文检验。“阴”可能已被直接写明；证据不足，就不补造心理。</p></div><p>句中、上下文、全文互相约束。先看能解决问题的那一层，不用为了通关点完所有提示；陌生词也可以先留空，通读后回填。</p></details>;
}

export function HintLayers({ hints }: { hints: [string, string, string] }) {
  return <div className="teaching-hints" aria-label="三个尺度的语境线索">{hints.map((hint, index) => <details key={index}><summary><small>线索 {index + 1}</small>{['句中 · 看搭配与位置', '上下文 · 找照应与关系', '全篇 · 检查整体是否成立'][index]}</summary><p>{hint}</p></details>)}</div>;
}

export function TeachingChoice({ id, prompt, options, correctIndex, answer, onAnswer, explanation, optionNotes, onLocate, label, onDraftChange }: {
  id: string; prompt: string; options: string[]; correctIndex: number; answer?: number;
  onAnswer: (index: number) => void; explanation: string; optionNotes?: string[];
  onLocate?: (index: number) => void; label?: string; onDraftChange?: (dirty: boolean) => void;
}) {
  const ordered = orderOptions(options, correctIndex, id);
  // Only the display order changes: saved answers and source links keep their original indices.
  const attemptOptions = ordered.options.map(option => ({ value: options.indexOf(option), label: option }));
  const feedback = <>{answer !== undefined && optionNotes?.[answer] && <p>{optionNotes[answer]}</p>}<p>{explanation}</p>{optionNotes && <details><summary>逐项比较：为什么选 / 不选？</summary>{attemptOptions.map((option, position) => <p key={option.value}><b>{String.fromCharCode(65 + position)}. {option.label}</b><br />{optionNotes[option.value]}</p>)}</details>}</>;
  return <div className="teaching-choice">
    <h3>{prompt}</h3>{label && <p className="teaching-muted">{label}</p>}
    <ThinkingPrompt label="需要思路？先想清题目在问什么" />
    {onLocate && <div className="resource-actions" role="group" aria-label="逐项回到原文找依据">{attemptOptions.map((option, position) => <button type="button" key={option.value} aria-label={`${String.fromCharCode(65 + position)} 选项，回到原文查看：${option.label}`} onClick={() => onLocate(option.value)}>{String.fromCharCode(65 + position)} 选项 · 看原文 ↗</button>)}</div>}
    <AttemptChoice id={id} label={prompt} options={attemptOptions} correctValue={correctIndex} answer={answer} onConfirm={onAnswer} onDraftChange={onDraftChange} explanation={feedback} />
  </div>;
}

export function TransferTask({ id, transfer, answer, onAnswer }: { id: string; transfer: ReadingLesson['transfer']; answer?: number; onAnswer: (index: number) => void }) {
  return <div className="teaching-transfer"><p className="eyebrow">换个语境 · 再验一次</p><blockquote>{transfer.text}</blockquote><TeachingChoice id={id} {...transfer} answer={answer} onAnswer={onAnswer} /></div>;
}

export function YinYangReading({ yang, yin, boundary }: { yang: string; yin: string; boundary: string }) {
  return <div className="teaching-meaning"><div><small>阳 / 看见的情境与行动</small><p>{yang}</p></div><div><small>阴 / 有依据的理解</small><p>{yin}</p></div><p className="teaching-boundary"><b>到这里为止：</b>{boundary}</p></div>;
}

export function GuidedReading({ id, title, entry, onAnswer, onLocate, onReset, puzzle, onPuzzleOrder, onPuzzleCheck, onPuzzleReset }: { id: string; title: string; entry?: TeachingEntry; onAnswer: AnswerTeaching; onLocate: LocateEvidence; onReset: () => void; puzzle?: { order: number[]; checked: boolean }; onPuzzleOrder: (order: number[]) => void; onPuzzleCheck: () => void; onPuzzleReset: () => void }) {
  const lesson = readingLessons[id];
  const [confirmReset, setConfirmReset] = useState(false);
  const [evidenceDraft, setEvidenceDraft] = useState({ id, dirty: false });
  if (!lesson) return null;
  const answers = entry?.answers ?? {};
  const evidenceDirty = evidenceDraft.id === id && evidenceDraft.dirty;
  const steps = ['overview', 'focus', 'evidence', 'transfer', 'review'];
  const labels = ['看整体', '词句猜读', '找证据', '换境再试', '分类复盘'];
  const targets = Object.fromEntries(steps.map(step => [step, `question-lesson-${id}-${step}`]));
  const attempted = ['focus', 'evidence', 'transfer'].filter(key => answers[key] !== undefined).length;
  const correct = Number(answers.focus === lesson.focus.correctIndex) + Number(answers.evidence === lesson.inquiry.correctIndex) + Number(answers.transfer === lesson.transfer.correctIndex);
  return <section className="guided-reading" id={`teaching-${id}`} tabIndex={-1} aria-label={`${title}方法导学`}>
    <header className="teaching-header"><p className="eyebrow">不是记住一个答案，是学会怎样读</p><h2>一起读懂《{title}》</h2><p>{teachingNotice}</p><MethodReminder /><nav aria-label="本篇导学步骤">{steps.map((step, index) => <button key={step} onClick={() => jumpToTeaching(targets[step])}><span>0{index + 1}</span>{labels[index]}</button>)}</nav></header>
    <section className="teaching-section" id={targets.overview} tabIndex={-1}><p className="eyebrow">01 / 先把整篇放在心里</p><h2>它是怎样一步步展开的？</h2><p className="teaching-orientation">{lesson.orientation}</p><ReadingPuzzle id={id} title={title} route={lesson.route} order={puzzle?.order ?? []} checked={puzzle?.checked ?? false} onOrder={onPuzzleOrder} onCheck={onPuzzleCheck} onReset={onPuzzleReset} onLocate={quote => onLocate({ passageIndex: 0, quote }, `lesson-${id}-overview`)} /><details className="teaching-route-disclosure"><summary>需要帮助？展开本篇结构讲解</summary><ol className="teaching-route">{lesson.route.map((part, index) => <li key={index}><span>{index + 1}</span><div><button className="teaching-quote" onClick={() => onLocate({ passageIndex: 0, quote: part.quote }, `lesson-${id}-overview`)}>「{part.quote}」 ↗</button><p>{part.gist}</p></div></li>)}</ol><p className="teaching-muted">这些是结构锚点，不代替全文。点击引文，可回到上面的完整所收文本核对。</p></details></section>
    <section className="teaching-section" id={targets.focus} tabIndex={-1}><p className="eyebrow">02 / 调动积累，提出一个猜想</p><h2>这一次，怎样读“{lesson.focus.term}”？</h2><button className="teaching-quote" onClick={() => onLocate({ passageIndex: 0, quote: lesson.focus.quote }, `lesson-${id}-focus`)}>「{lesson.focus.quote}」 ↗</button><div className="teaching-known"><b>先回忆，再核对</b><p>先想一想：我知道“{lesson.focus.term}”的哪些用法？把它放回这句话，哪种解释还需要证据？</p><details key={`${id}-knowledge`} className="course-recall-knowledge"><summary>需要时，翻开本篇可调用的知识</summary><p>{lesson.focus.knowledge}</p><p className="teaching-muted">这些知识帮助你提出猜想，还要联系本篇语境核对；不必展开提示才能作答。</p></details></div><HintLayers hints={lesson.focus.hints} /><TeachingChoice id={`${id}-focus`} {...lesson.focus} explanation={lesson.focus.reason} answer={answers.focus} onAnswer={index => onAnswer('focus', index)} /></section>
    <section className="teaching-section" id={targets.evidence} tabIndex={-1}><p className="eyebrow">03 / 不是觉得像，而是找得到</p><TeachingChoice id={`${id}-evidence`} {...lesson.inquiry} prompt={lesson.inquiry.question} answer={answers.evidence} onAnswer={index => onAnswer('evidence', index)} onDraftChange={dirty => setEvidenceDraft({ id, dirty })} label="下面都是真实原文。选最直接支持这个判断的一处，再看它如何通向理解。" onLocate={index => onLocate({ passageIndex: 0, quote: lesson.inquiry.options[index] }, `lesson-${id}-evidence`)} />{answers.evidence !== undefined && !evidenceDirty && <YinYangReading {...lesson.inquiry} />}</section>
    <section className="teaching-section" id={targets.transfer} tabIndex={-1}><p className="eyebrow">04 / 改变条件，重新判断</p><TransferTask id={`${id}-transfer`} transfer={lesson.transfer} answer={answers.transfer} onAnswer={index => onAnswer('transfer', index)} /></section>
    <section className="teaching-section teaching-review" id={targets.review} tabIndex={-1}><p className="eyebrow">05 / 把知识与推理分别带走</p><h2>这一篇，留下什么？</h2><p role="status">已尝试 {attempted} / 3 项 · 当前判断吻合 {correct} / 3 项。{attempted === 3 ? '已完成本轮练习，不等于已经掌握。' : '尚未作答的部分也可以先留疑。'}</p><div className="teaching-review-grid"><div><h3>需要积累</h3><ul>{lesson.accumulation.map(item => <li key={item}>{item}</li>)}</ul></div><div><h3>需要推理</h3><p>“{lesson.focus.term}”：{answers.focus === undefined ? '还未尝试词句判断。' : answers.focus === lesson.focus.correctIndex ? '当前判断吻合；试着用自己的话说出线索。' : '还需回到句中、上下文和全文核对。'}</p><p>原文证据：{answers.evidence === undefined ? '未选择。' : answers.evidence === lesson.inquiry.correctIndex ? '已选中本题最直接的依据。' : '当前证据不够直接，回读比较。'}</p><p>换境迁移：{answers.transfer === undefined ? '未尝试。' : answers.transfer === lesson.transfer.correctIndex ? '本次判断吻合，留意变了什么、保留了什么。' : '还有疑问，重看新句中的条件。'}</p></div></div><p>在下方手记中用自己的话写：“我原先以为……依据……我改为……；下次遇到……我要检查……”</p>{attempted > 0 && <div className="resource-actions">{confirmReset ? <><p>只重置本篇导学三项答案，收藏、已读与手记保留。</p><button className="outline-button" onClick={() => { onReset(); setConfirmReset(false); }}>确认重新导学</button><button className="back" onClick={() => setConfirmReset(false)}>取消</button></> : <button className="back" onClick={() => setConfirmReset(true)}>重新走一遍本篇导学</button>}</div>}</section>
  </section>;
}

export function ExamEvidenceStep({ id, guide, answer, onAnswer, onLocate }: { id: string; guide: ExamCoaching; answer?: number; onAnswer: (index: number) => void; onLocate: LocateEvidence }) {
  return <div className="exam-evidence-step"><TeachingChoice id={`${id}:evidence`} prompt="先找依据：哪处最直接支持本题判断？" options={guide.evidenceOptions.map(item => `【选文 ${item.passageIndex + 1}】${item.quote}`)} correctIndex={guide.evidenceCorrectIndex} explanation={guide.evidenceReason} answer={answer} onAnswer={onAnswer} onLocate={index => onLocate(guide.evidenceOptions[index], id)} /><p className="teaching-muted">每处引文都标明所属选文。可回读，也可先带疑问往下试。</p></div>;
}
