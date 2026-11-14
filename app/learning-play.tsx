"use client";

import { useEffect, useId, useMemo, useState } from 'react';
import { cardRevision, knowledgeCards, type KnowledgeCard } from '@/lib/learning-play';
import { orderOptions } from '@/lib/option-order';
import { answerTeaching, reviewKnowledge, setLearningFocus, type ResourceProgress } from '@/lib/resource-progress';
import { teachingRevision } from '@/lib/teaching';
import './learning-play.css';

type Props = {
  progress: ResourceProgress;
  onChange: (update: (current: ResourceProgress) => ResourceProgress) => void;
  onOpen: (kind: 'texts' | 'exams', id: string) => void;
};
type ReviewStatus = 'again' | 'recalled';
type Mode = 'knowledge' | 'transfer';
type ReviewFilter = 'all' | 'pending' | 'again' | 'recalled';

function reviewStatus(progress: ResourceProgress, card: KnowledgeCard): ReviewStatus | undefined {
  const review = progress.play?.cards[card.id];
  return review?.revision === cardRevision(card.id) ? review.status : undefined;
}

function statusText(status: ReviewStatus | undefined) {
  return status === 'recalled' ? '自评：这次能说清' : status === 'again' ? '自评：还需温习' : '还未自评';
}

function KnowledgeFace({ card, status, onReview, onOpen }: {
  card: KnowledgeCard;
  status?: ReviewStatus;
  onReview: (status: ReviewStatus) => void;
  onOpen: () => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const panelId = useId();
  return <section className={`play-leaf ${revealed ? 'is-revealed' : ''}`} aria-label={`${card.title}积累卡`}>
    <div className="play-leaf-top"><span className="play-step">{revealed ? '02 / 对照积累' : '01 / 先在心里说一遍'}</span><span className={`play-review-status ${status ?? 'unseen'}`}>{statusText(status)}</span></div>
    <h2>{card.term}</h2>
    <div className="play-context-entry"><p className="play-card-source">取自《{card.title}》</p><button onClick={onOpen}>先读完整所收文本 ↗</button></div>
    <blockquote className="play-original">{card.quote}</blockquote>
    <p className="play-recall-prompt">看到这处原文，你能想起哪些常见词义、句法或阅读方法？先说出自己的理解，再打开卡片核对。</p>
    <button className="play-reveal-button" aria-expanded={revealed} aria-controls={panelId} onClick={() => { setRevealed(value => !value); setAnnouncement(''); }}><span aria-hidden="true">{revealed ? '↶' : '↗'}</span>{revealed ? '合上讲解，再回忆一次' : '想一想，翻开积累卡'}</button>
    <div id={panelId} hidden={!revealed} className="play-card-back">
      <p className="play-step">可以积累的知识与方法</p>
      <p className="play-knowledge">{card.knowledge}</p>
      <p className="play-caution">“不变量”是可调用的积累，不是每个词永远只有一个意思。回到具体句子，仍要检验这个语境用哪一种。</p>
      <div className="play-self-review" aria-label="这张卡的自我回顾">
        <p>这一次，你能用自己的话说清吗？</p>
        <div><button className="play-review-again" aria-pressed={status === 'again'} onClick={() => { onReview('again'); setAnnouncement('已记为「还需温习」。当前卡保留，你可以继续回忆，或自行选择下一张。'); }}><span aria-hidden="true">↻</span>还需温习</button><button className="play-review-recalled" aria-pressed={status === 'recalled'} onClick={() => { onReview('recalled'); setAnnouncement('已记为「这次能说清」。这是本次自评，不代表已经掌握；以后仍可以回来复习。'); }}><span aria-hidden="true">✓</span>这次能说清</button></div>
        <small>这是自评，不是掌握度测验；可以随时调整，不计积分。</small>
      </div>
    </div>
    <p className="play-announcement" role="status" aria-live="polite">{announcement}</p>
    <button className="play-source-link" onClick={onOpen}>回到完整所收文本与导学 <span aria-hidden="true">↗</span></button>
  </section>;
}

function TransferFace({ card, answer, onAnswer, onOpen }: {
  card: KnowledgeCard;
  answer?: number;
  onAnswer: (answer: number) => void;
  onOpen: () => void;
}) {
  const [draft, setDraft] = useState<number | undefined>(answer);
  const [retrying, setRetrying] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  useEffect(() => { setDraft(answer); setRetrying(false); }, [answer]);
  const seed = card.kind === 'texts' ? `${card.sourceId}-transfer` : `${card.id}:transfer`;
  const ordered = orderOptions(card.transfer.options, card.transfer.correctIndex, seed);
  const showFeedback = answer !== undefined && draft === answer && !retrying;
  return <section className="play-leaf play-transfer-leaf" aria-label={`${card.title}换境练习`}>
    <div className="play-leaf-top"><span className="play-step">换了条件，再判断一次</span><span className="play-review-status">{answer === undefined ? '还未核对' : '已有本次记录'}</span></div>
    <div className="play-context-entry"><p className="play-card-source">接着《{card.title}》的方法试一试</p><button onClick={onOpen}>先读完整所收文本 ↗</button></div>
    <blockquote className="play-original play-transfer-text">{card.transfer.text}</blockquote>
    <h2 className="play-transfer-question">{card.transfer.prompt}</h2>
    <p className="play-recall-prompt">先找新语境里的线索，选择一个判断，再核对解释。不要只搬用上一句话的答案。</p>
    <div className="play-options" aria-label="选择你的判断">{ordered.options.map((option, position) => {
      const index = card.transfer.options.indexOf(option);
      return <button key={option} className={draft === index ? 'is-selected' : ''} aria-pressed={draft === index} onClick={() => { setDraft(index); setAnnouncement(''); }}><span>{String.fromCharCode(65 + position)}</span><span>{option}</span></button>;
    })}</div>
    <div className="play-check-row"><button className="play-primary" disabled={draft === undefined || showFeedback} onClick={() => { if (draft !== undefined) { onAnswer(draft); setRetrying(false); setAnnouncement('已核对。解释已展开；记录与这篇原文的导学共用。'); } }}>{showFeedback ? '已核对这次判断' : '想好了，核对判断'}</button><small>未核对的选择不保存。可以先回原文找依据。</small></div>
    {showFeedback && <div className="play-transfer-feedback" role="status"><p className="play-step">{answer === card.transfer.correctIndex ? '这次判断吻合' : '再看一眼，条件变在哪里？'}</p><p>{card.transfer.explanation}</p><p className="play-caution">试着说出：“这里改变了……，仍然可以调用……，所以我判断……”</p><button className="play-source-link" onClick={() => { setDraft(undefined); setRetrying(true); setAnnouncement('已收起解释，可以再试一次；核对新判断后才会更新原有记录。'); }}>收起解释，再试一次 ↶</button></div>}
    <p className="play-announcement" role="status" aria-live="polite">{announcement}</p>
    <div className="play-transfer-footer"><button className="play-source-link" onClick={onOpen}>带着问题，回原文与导学 <span aria-hidden="true">↗</span></button><small>沿用已有导学练习，含自拟语境和同篇对照；不是新增真题。</small></div>
  </section>;
}

export function LearningPlay({ progress, onChange, onOpen }: Props) {
  const [mode, setMode] = useState<Mode>(progress.play?.focus?.mode ?? 'knowledge');
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<'all' | 'texts' | 'exams'>('all');
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(progress.play?.focus?.cardId ?? null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const inputId = useId();
  useEffect(() => {
    const wideScreen = window.matchMedia('(min-width: 721px)');
    const followViewport = () => setFiltersOpen(wideScreen.matches);
    followViewport();
    wideScreen.addEventListener('change', followViewport);
    return () => wideScreen.removeEventListener('change', followViewport);
  }, []);
  const statuses = useMemo(() => new Map(knowledgeCards.map(card => [card.id, reviewStatus(progress, card)])), [progress]);
  const baseCards = knowledgeCards.filter(card => (kind === 'all' || card.kind === kind) && `${card.title} ${card.term} ${card.quote} ${card.knowledge}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const matchingCards = baseCards.filter(card => filter === 'all' || (filter === 'pending' ? statuses.get(card.id) !== 'recalled' : statuses.get(card.id) === filter));
  // Keep a just-reviewed card visible even when its status leaves the filter.
  // Moving on or explicitly changing a filter releases this temporary pin.
  const retainedCard = baseCards.find(card => card.id === selectedId && !matchingCards.some(match => match.id === card.id));
  const pool = retainedCard ? [retainedCard, ...matchingCards] : matchingCards;
  const current = pool.find(card => card.id === selectedId) ?? pool[0];
  const currentId = current?.id;
  const savedCardId = progress.play?.focus?.cardId;
  const savedMode = progress.play?.focus?.mode;
  useEffect(() => {
    // Persist only a valid visible card, not temporary search text or an empty pool.
    // Parent callbacks may change identity each render; this guard prevents a loop.
    if (currentId && (savedCardId !== currentId || savedMode !== mode)) {
      onChange(value => setLearningFocus(value, currentId, mode));
    }
  }, [currentId, mode, savedCardId, savedMode, onChange]);
  const position = current ? pool.indexOf(current) : -1;
  const counts = {
    recalled: knowledgeCards.filter(card => statuses.get(card.id) === 'recalled').length,
    again: knowledgeCards.filter(card => statuses.get(card.id) === 'again').length,
  };
  const teaching = current ? progress.teaching?.[current.sourceId] : undefined;
  const answer = current && teaching?.revision === teachingRevision(current.sourceId) ? teaching.answers[current.task] : undefined;
  const resetFilters = () => { setQuery(''); setKind('all'); setFilter('all'); setSelectedId(null); };

  return <section className="content-wrap learning-play" aria-label="互动练习">
    <header className="play-intro"><div><p className="eyebrow">温故 · 寻据 · 知新</p><h1 tabIndex={-1}>把读过的，<br />慢慢变成会用的。</h1><p>翻开一张积累卡，再把方法带到另一个语境。<br className="play-wide-break" />不赶时间，不刷积分；留下你自己的理解。</p></div><div className="play-intro-art" aria-hidden="true"><span className="play-ring ring-one" /><span className="play-ring ring-two" /><span className="play-art-line" /><span className="play-art-word">温<br />故</span><span className="play-art-seal">知新</span></div></header>
    <div className="play-mode-switch" aria-label="互动练习模式"><button aria-pressed={mode === 'knowledge'} className={mode === 'knowledge' ? 'is-active' : ''} onClick={() => setMode('knowledge')}><span className="play-mode-number">01</span><span><strong>积累卡</strong><small>先回忆，再对照</small></span><span aria-hidden="true">↗</span></button><button aria-pressed={mode === 'transfer'} className={mode === 'transfer' ? 'is-active' : ''} onClick={() => setMode('transfer')}><span className="play-mode-number">02</span><span><strong>换境练习</strong><small>换个条件，重新判断</small></span><span aria-hidden="true">↗</span></button></div>
    <p className="play-whole-first"><strong>先整篇，后局部。</strong>初读建议先打开完整所收文本，再来这里积累与迁移；短回合不代替篇章阅读。</p>
    <div className="play-workspace">
      <aside className="play-shelf" aria-label="选择练习卡片">
        <div className="play-shelf-heading"><div><p className="play-step">你的随身小书匣</p><h2>{knowledgeCards.length} 张知识卡</h2></div><button className="play-filter-toggle" aria-expanded={filtersOpen} aria-controls={`${inputId}-filters`} onClick={() => setFiltersOpen(value => !value)}>{filtersOpen ? '收起筛选' : '筛选卡片'} <span aria-hidden="true">{filtersOpen ? '−' : '+'}</span></button></div>
        <div id={`${inputId}-filters`} className="play-filter-fields" hidden={!filtersOpen}>
        <p className="play-filter-intro">从名篇与真题研读的已有导学中整理，不是考试必背清单。</p>
        <label htmlFor={`${inputId}-search`}>找一篇、一个词或一种读法</label><input id={`${inputId}-search`} type="search" value={query} placeholder="如：岳阳楼、之、找依据" onChange={event => { setQuery(event.target.value); setSelectedId(null); }} />
        <label htmlFor={`${inputId}-source`}>来源</label><select id={`${inputId}-source`} value={kind} onChange={event => { setKind(event.target.value as typeof kind); setSelectedId(null); }}><option value="all">所有来源</option><option value="texts">名篇阅读</option><option value="exams">真题研读的配套导学</option></select>
        <label htmlFor={`${inputId}-review`}>积累卡自评</label><select id={`${inputId}-review`} value={filter} onChange={event => { setFilter(event.target.value as ReviewFilter); setSelectedId(null); }}><option value="all">全部卡片</option><option value="pending">待温习（未评＋还需温习）</option><option value="again">只看「还需温习」</option><option value="recalled">只看「这次能说清」</option></select>
        <div className="play-shelf-stats"><div><strong>{counts.again}</strong><span>还需温习</span></div><div><strong>{counts.recalled}</strong><span>这次能说清</span></div></div>
        <p className="play-shelf-note">自评只描述这一次回忆。换境练习与原文导学共用答案，不重复计算学习成绩。</p>
        <p className="play-shelf-note">内容为待教师审定的导学草案。遇到疑问，请回完整语境核对。</p>
        </div>
      </aside>
      <div className="play-desk">
        {current ? <>
          <div className="play-card-picker"><label htmlFor={`${inputId}-card`}>挑选本次卡片<span>{matchingCards.length} 张符合筛选{retainedCard ? ' · 保留当前卡' : ''}</span></label><select id={`${inputId}-card`} value={current.id} onChange={event => setSelectedId(event.target.value)}>{pool.map(card => <option key={card.id} value={card.id}>{card.title} · {card.term}</option>)}</select></div>
          {mode === 'knowledge' ? <KnowledgeFace key={`knowledge-${current.id}`} card={current} status={statuses.get(current.id)} onReview={status => { setSelectedId(current.id); onChange(value => reviewKnowledge(value, current.id, status)); }} onOpen={() => onOpen(current.kind, current.sourceId)} /> : <TransferFace key={`transfer-${current.id}-${teaching?.revision ?? ''}`} card={current} answer={answer} onAnswer={index => onChange(value => answerTeaching(value, current.sourceId, current.task, index))} onOpen={() => onOpen(current.kind, current.sourceId)} />}
          <nav className="play-card-nav" aria-label="切换卡片"><button disabled={position <= 0} onClick={() => setSelectedId(pool[position - 1].id)}><span aria-hidden="true">←</span> 上一张</button><span aria-live="polite">{position + 1} / {pool.length}</span><button disabled={position >= pool.length - 1} onClick={() => setSelectedId(pool[position + 1].id)}>下一张 <span aria-hidden="true">→</span></button></nav>
          {retainedCard && <p className="play-retained-note" role="status">这张卡的自评已更新，先留在这里供你回看；切换卡片后会按筛选条件收好。</p>}
        </> : <section className="play-empty"><span aria-hidden="true">册</span><h2>这次筛选，还没有找到卡片</h2><p>可以换一个关键词，或调整来源与自评状态。没有待温习卡，也不代表无需复习。</p><button className="play-primary" onClick={resetFilters}>查看全部积累卡</button></section>}
      </div>
    </div>
    <footer className="play-bottom-note"><span aria-hidden="true">读</span><div><p>这不是把文章拆成孤立答案。遇到卡住的地方，点“回原文”，在句中、上下文与全文里找依据；也可以在名篇导学中试试“篇章拼图”。</p>{current?.kind === 'texts' && <button className="play-source-link" onClick={() => onOpen('texts', current.sourceId)}>去本篇导学，试试篇章拼图 ↗</button>}</div></footer>
  </section>;
}
