"use client";

import { useState } from 'react';
import type { NotebookItem, ReviewTarget } from '@/lib/mistake-notebook';
import './mistake-notebook.css';

const sources = { course: '篇后练习', exam: '真题选文配套题', training: '五级训练' };

export function MistakeNotebook({ items, initialGroup, onOpen }: { items: NotebookItem[]; initialGroup?: string; onOpen: (target: ReviewTarget) => void }) {
  const [group, setGroup] = useState(initialGroup);
  const entries = group ? items.filter(item => item.source === 'training' && item.groupId === group) : items;
  const [status, setStatus] = useState<'wrong' | 'pending' | 'corrected'>(() => {
    if (!group || entries.some(item => !item.corrected && !item.pending)) return 'wrong';
    return entries.some(item => item.pending) ? 'pending' : 'corrected';
  });
  const pending = status === 'pending';
  const [source, setSource] = useState('all');
  const [skill, setSkill] = useState('');
  const [limit, setLimit] = useState(12);
  const scoped = entries.filter(item => (item.corrected ? status === 'corrected' : item.pending ? pending : status === 'wrong') && (source === 'all' || source === item.source));
  const skills = new Map<string, number>();
  for (const item of scoped) skills.set(item.skill, (skills.get(item.skill) ?? 0) + 1);
  const selectedSkill = skills.has(skill) ? skill : '';
  const visible = scoped.filter(item => !selectedSkill || item.skill === selectedSkill);
  const awaiting = entries.filter(item => item.pending).length;
  const corrected = entries.filter(item => item.corrected).length;
  const tabs = [['wrong', '待订正', entries.length - awaiting - corrected], ['pending', '待核评', awaiting], ['corrected', '已订正', corrected]] as const;
  return <section className="mistake-book" aria-labelledby="mistake-book-title">
    <header><p className="eyebrow">我的学习 / 复习</p><h2 id="mistake-book-title" tabIndex={-1}>自动错题本</h2>
      <p>核对篇后练习、真题选文配套主问题或提交五级训练后，错题会自动收进来。订正后，有旧错答的题会移到「已订正」，可以随时回来温习。</p>
    </header>
    <div className="book-tools"><div className="filter-tabs" aria-label="复习状态">{tabs.map(([value, label, count]) =>
      <button type="button" key={value} aria-pressed={status === value} className={status === value ? 'active' : ''} onClick={() => { setStatus(value); setSkill(''); setLimit(12); }}>
        {label} · {count}
      </button>)}</div>
      {group ? <div><strong>本组 · {entries[0]?.title || group}</strong> <button type="button" className="outline-button" onClick={() => { setGroup(undefined); setLimit(12); setSkill(''); }}>查看全部篇目</button></div>
        : <label>题目来源 <select value={source} onChange={e => { setSource(e.target.value); setSkill(''); setLimit(12); }}>
        <option value="all">全部来源</option>{Object.entries(sources).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select></label>}
    </div>
    {scoped.length > 0 && <label className="book-skill">按考点复习 <select value={selectedSkill} onChange={e => { setSkill(e.target.value); setLimit(12); }}>
      <option value="">全部考点（{scoped.length} 题）</option>{[...skills].sort((a,b) => b[1]-a[1]).map(([name,count]) => <option key={name} value={name}>{name}（{count} 题）</option>)}
    </select></label>}
    {visible.length === 0 && <p className="book-empty" role="status">{status === 'corrected' ? '还没有可回看的订正记录。先到待订正里选一道题，回原文再答一次。' : pending ? '当前范围没有待核评的简答题。提交后，可在这里按评分点回看自己的答案。' : '当前范围没有待订正的题目。已核对的错答会自动出现在这里。'}</p>}
    <div className="review-grid">{visible.slice(0, limit).map(item => <article className="review-card" key={[item.source,item.groupId,item.questionId].join(':')}>
      <small>{sources[item.source]} · {item.title} · 第 {item.number} 题</small><h3>{item.prompt}</h3>
      <p className="book-meta">{item.skill}{item.mistake && ' · 自记错因「' + item.mistake + '」'}</p>
      <p className="book-answer"><b>{item.corrected ? '订正前的作答' : '我的作答'}</b> {item.answer}</p>
      <details><summary>{pending ? '核对参考答案' : '查看答案与依据'}</summary>
        <ol className="answer-points"><li><b>参考答案</b><p>{item.reference}</p></li>
          {item.evidence && <li><b>原文依据</b><blockquote>{item.evidence}</blockquote></li>}
          <li><b>判断理由</b><p>{item.explanation}</p></li></ol>
        {!!item.missedPoints?.length && <div><b>上次自评尚缺的得分点</b><ul>{item.missedPoints.map(point => <li key={point}>{point}</li>)}</ul></div>}
      </details>
      <button type="button" className="outline-button" onClick={() => onOpen(item)}>{item.corrected ? '回原题温习' : pending ? '回原题逐项核评' : '回原题订正'} →</button>
    </article>)}</div>
    {visible.length > limit && <button className="outline-button load-more" onClick={() => setLimit(limit + 12)}>再看 {Math.min(12, visible.length-limit)} 题</button>}
  </section>;
}
