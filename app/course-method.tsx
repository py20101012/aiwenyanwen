"use client";

import type { Article, WordNote } from '@/lib/content';
import './course-method.css';

export function visitLearningSection(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  // Open only the disclosure containing the requested destination, not every hint.
  let parent: HTMLElement | null = target;
  while (parent) { if (parent instanceof HTMLDetailsElement) parent.open = true; parent = parent.parentElement; }
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}

export function CourseRoadmap({ onWord, onPractice }: { onWord: () => void; onPractice: () => void }) {
  return <nav className="course-roadmap" aria-label="本篇学习路径">
    <button onClick={() => visitLearningSection('course-original')}><span>01</span><b>先读整篇</b><small>知道发生了什么</small></button>
    <button onClick={() => visitLearningSection('course-recall')}><span>02</span><b>调动积累</b><small>想起已知的用法</small></button>
    <button onClick={onWord}><span>03</span><b>猜读与找据</b><small>把解释放回语境</small></button>
    <button onClick={onPractice}><span>04</span><b>练习与复盘</b><small>说清判断的理由</small></button>
  </nav>;
}

export function CourseRecall({ article, onWord }: { article: Article; onWord: (note: WordNote) => void }) {
  return <section className="course-recall" id="course-recall" tabIndex={-1}>
    <p className="eyebrow">02 / 从已知出发</p><h2>先想起，再放回文章。</h2>
    <p>读完全文，先在心里说一说：我认识哪些词？哪些关系还没读通？不认识的可以暂时留空，不必马上看答案。</p>
    <details className="course-recall-knowledge"><summary>回忆过了？翻开本篇可积累的知识</summary><ul>{article.compass.stable.map(item => <li key={item}>{item}</li>)}</ul><p>“不变量”是可以调用的知识和方法，不是永远不变的词义；还要在这篇文章里核对。</p></details>
    <div className="course-word-doors">{article.notes.map(note => <button key={note.id} onClick={() => onWord(note)}><small>{note.category === '积累' ? '调用已知，再验用法' : '联系前后，核对关系'}</small><strong>{note.term}</strong><span>带着问题找线索 ↗</span></button>)}</div>
    <p className="course-method-note">这不是固定通关顺序。证据够用就可以判断，遇到困难再扩大到句中、上下文和全文。</p>
  </section>;
}

export function ThinkingPrompt({ label = '我怎样得出这个判断？' }: { label?: string }) {
  return <details className="thinking-prompt"><summary>{label}</summary><ol><li>题目要我解释词义、找事实，还是判断关系？</li><li>我调动了什么已知知识？原文哪句话支持这一步？</li><li>把解释代回整篇，有没有矛盾？哪些内容还不能确定？</li></ol><p>先用自己的话说，再核对讲解；需要记录时，可写入本篇手记。</p></details>;
}
