"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { LearningMilestone } from './learning-milestone';
import './reading-puzzle.css';

export type ReadingPuzzleProps = {
  id: string;
  title: string;
  route: { quote: string; gist: string }[];
  order: number[];
  checked: boolean;
  onOrder: (order: number[]) => void;
  onCheck: () => void;
  onReset: () => void;
  onLocate: (quote: string) => void;
};

// Deterministic on server and client; the same card keeps its original route index.
// Rotate an accidentally sorted shuffle so the activity never starts solved.
function shuffledCards(id: string, route: ReadingPuzzleProps['route']): number[] {
  let seed = 2166136261;
  for (const character of `${id}:${route.map(part => part.quote).join('|')}`) {
    seed = Math.imul(seed ^ character.charCodeAt(0), 16777619);
  }
  const cards = route.map((_, index) => index);
  for (let position = cards.length - 1; position > 0; position--) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    const target = (seed >>> 0) % (position + 1);
    [cards[position], cards[target]] = [cards[target], cards[position]];
  }
  if (cards.length > 1 && cards.every((card, position) => card === position)) {
    cards.push(cards.shift()!);
  }
  return cards;
}

type FocusTarget = { kind: 'selected' | 'available'; card: number };

export function ReadingPuzzle({ id, title, route, order, checked, onOrder, onCheck, onReset, onLocate }: ReadingPuzzleProps) {
  const labelId = useId();
  const [confirmReset, setConfirmReset] = useState(false);
  const [justSolved, setJustSolved] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const availableRefs = useRef(new Map<number, HTMLButtonElement>());
  const selectedRefs = useRef(new Map<number, HTMLHeadingElement>());
  const resultRef = useRef<HTMLDivElement>(null);
  const resetConfirmRef = useRef<HTMLButtonElement>(null);
  const resetRequestRef = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<FocusTarget | null>(null);
  const focusResult = useRef(false);

  // The parent validates persisted data; also avoid unusable UI for an incomplete caller.
  const selected = [...new Set(order.filter(card => Number.isInteger(card) && card >= 0 && card < route.length))];
  const shuffled = shuffledCards(id, route);
  const available = shuffled.filter(card => !selected.includes(card));
  const complete = route.length > 0 && selected.length === route.length;
  const showResult = checked && complete;
  const matching = selected.filter((card, position) => card === position).length;

  useEffect(() => {
    setConfirmReset(false);
    setAnnouncement('');
    setJustSolved(null);
    pendingFocus.current = null;
    focusResult.current = false;
  }, [id]);

  useLayoutEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    const node = target.kind === 'selected' ? selectedRefs.current.get(target.card) : availableRefs.current.get(target.card);
    if (node) {
      node.focus({ preventScroll: true });
      pendingFocus.current = null;
    }
  }, [order]);

  useEffect(() => {
    if (showResult && focusResult.current) {
      resultRef.current?.focus({ preventScroll: true });
      focusResult.current = false;
    }
  }, [showResult]);

  useEffect(() => {
    if (confirmReset) resetConfirmRef.current?.focus({ preventScroll: true });
  }, [confirmReset]);

  if (route.length < 2) return null;

  const addCard = (card: number) => {
    pendingFocus.current = { kind: 'selected', card };
    onOrder([...selected, card]);
    setAnnouncement(`已加入第 ${selected.length + 1} 个位置：${route[card].quote}。还剩 ${available.length - 1} 张。`);
  };
  const moveCard = (position: number, direction: -1 | 1) => {
    const target = position + direction;
    if (target < 0 || target >= selected.length) return;
    const next = [...selected];
    const card = next[position];
    [next[position], next[target]] = [next[target], next[position]];
    pendingFocus.current = { kind: 'selected', card };
    onOrder(next);
    setAnnouncement(`“${route[card].quote}”已移到第 ${target + 1} 个位置。调整后请重新核对。`);
  };
  const removeCard = (card: number) => {
    pendingFocus.current = { kind: 'available', card };
    onOrder(selected.filter(value => value !== card));
    setAnnouncement(`“${route[card].quote}”已退回待排卡片。可以重新选择位置。`);
  };
  const check = () => {
    if (!complete || showResult) return;
    setJustSolved(matching === route.length ? id : null);
    focusResult.current = true;
    onCheck();
    setAnnouncement(matching === route.length
      ? ''
      : `当前有 ${route.length - matching} 张卡的位置需要调整。下方已标出本文中的位置，请回读后再排。`);
  };

  return <section className="reading-puzzle" aria-labelledby={`${labelId}-title`} aria-describedby={`${labelId}-instructions`}>
    <header className="reading-puzzle-heading">
      <span className="reading-puzzle-seal" aria-hidden="true">拼</span>
      <div><p className="reading-puzzle-kicker">把零散线索，接成一篇文章</p><h3 id={`${labelId}-title`}>篇章拼图 · 《{title}》</h3></div>
      <span className="reading-puzzle-count">已排 {selected.length} / {route.length}</span>
    </header>
    <p id={`${labelId}-instructions`} className="reading-puzzle-intro">先完整读原文，再点击卡片排出本文的展开顺序。可上移、下移或退回，不用拖拽，也没有计时。遇到卡点，随时回看原文。</p>

    <div className="reading-puzzle-board">
      <section className="reading-puzzle-bank" aria-labelledby={`${labelId}-bank`}>
        <h4 id={`${labelId}-bank`}>待排卡片 <span>{available.length} 张</span></h4>
        {available.length ? <ul>{available.map(card => <li key={card}>
          <button type="button" className="reading-puzzle-pick" ref={node => { if (node) availableRefs.current.set(card, node); else availableRefs.current.delete(card); }} onClick={() => addCard(card)} aria-label={`把“${route[card].quote}”加入第 ${selected.length + 1} 个位置`}>
            <span>{route[card].quote}</span><small>加入顺序 <span aria-hidden="true">＋</span></small>
          </button>
          <button type="button" className="reading-puzzle-source" onClick={() => onLocate(route[card].quote)} aria-label={`回原文查看：${route[card].quote}`}>回原文 ↗</button>
        </li>)}</ul> : <p className="reading-puzzle-empty">卡片都已放好。检查一下：前后是怎样接上的？</p>}
      </section>

      <section className="reading-puzzle-sequence" aria-labelledby={`${labelId}-sequence`}>
        <h4 id={`${labelId}-sequence`}>我的阅读顺序</h4>
        {selected.length ? <ol>{selected.map((card, position) => <li key={card} className={showResult ? card === position ? 'is-matched' : 'needs-reordering' : undefined}>
          <div className="reading-puzzle-card-title"><span className="reading-puzzle-position" aria-hidden="true">{position + 1}</span><h5 tabIndex={-1} ref={node => { if (node) selectedRefs.current.set(card, node); else selectedRefs.current.delete(card); }}><span className="reading-puzzle-sr-only">第 {position + 1} 个位置：</span>{route[card].quote}</h5></div>
          <div className="reading-puzzle-card-actions">
            <button type="button" disabled={position === 0} onClick={() => moveCard(position, -1)} aria-label={`将第 ${position + 1} 张“${route[card].quote}”上移`}>↑ 上移</button>
            <button type="button" disabled={position === selected.length - 1} onClick={() => moveCard(position, 1)} aria-label={`将第 ${position + 1} 张“${route[card].quote}”下移`}>↓ 下移</button>
            <button type="button" onClick={() => removeCard(card)} aria-label={`将“${route[card].quote}”退回待排卡片`}>退回</button>
            <button type="button" className="reading-puzzle-source" onClick={() => onLocate(route[card].quote)} aria-label={`回原文查看：${route[card].quote}`}>回原文 ↗</button>
          </div>
          {showResult && <div className="reading-puzzle-card-feedback"><strong>{card === position ? `✓ 位置吻合 · 本文第 ${card + 1} 处锚点` : `待调整 · 本文第 ${card + 1} 处锚点`}</strong><p>{route[card].gist}</p></div>}
        </li>)}</ol> : <div className="reading-puzzle-empty reading-puzzle-start"><span aria-hidden="true">一 → 二 → 三</span><p>哪张卡最先出现？<br />从待排卡片中选出第一张。</p></div>}
      </section>
    </div>

    <div className="reading-puzzle-footer">
      <button type="button" className="reading-puzzle-check" disabled={!complete || showResult} onClick={check}>{showResult ? '本轮已核对' : '核对本文顺序'}</button>
      <p>{complete ? '可随时调整卡片，再次核对。' : `再放入 ${route.length - selected.length} 张，就可以核对。`}</p>
      {selected.length > 0 && !confirmReset && <button type="button" ref={resetRequestRef} className="reading-puzzle-reset" onClick={() => setConfirmReset(true)}>重新拼一遍</button>}
    </div>
    {showResult && <div ref={resultRef} tabIndex={-1} className={`reading-puzzle-result${matching === route.length ? ' is-complete' : ''}`}>
      {matching === route.length ? <LearningMilestone
        title={`你拼出了《${title}》的行文顺序`}
        detail={`${route.length} 张线索都回到了原文中的位置。试着沿着它们，把这篇文章讲一遍。`}
        celebrate={justSolved === id}
      /> : <><strong>{matching > 0 ? `已有 ${matching} 张放对，再接上剩下的 ${route.length - matching} 张。` : '先找出文章从哪里起笔。'}</strong>
        <p>逐张查看上方的说明，点「回原文」看看哪两句应该相接。</p></>}
    </div>}
    {confirmReset && <div className="reading-puzzle-reset-confirm" role="group" aria-label="确认重置篇章拼图">
      <p>只清空本篇拼图的顺序与核对状态，原有题目、收藏、手记不会改变。</p>
      <button type="button" ref={resetConfirmRef} onClick={() => { pendingFocus.current = { kind: 'available', card: shuffled[0] }; onReset(); setConfirmReset(false); setAnnouncement('本篇拼图已重新开始，其他学习记录保留。'); }}>确认重新拼图</button>
      <button type="button" onClick={() => { setConfirmReset(false); requestAnimationFrame(() => resetRequestRef.current?.focus({ preventScroll: true })); }}>取消</button>
    </div>}
    <p className="reading-puzzle-live" role="status" aria-live="polite" aria-atomic="true">{announcement}</p>
  </section>;
}
