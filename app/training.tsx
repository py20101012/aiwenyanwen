"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import { trainingData } from '@/lib/training-data';
import type { TrainingCard, TrainingQuestion, TrainingTable, TrainingUnit } from '@/lib/training-types';
import { cancelTrainingRetry, getLevelAdvice, getTrainingReview, revealTrainingHint, retryTraining, saveTrainingDraft, saveTrainingSummary, saveTrainingTransfer, scoreTrainingRubric, setTrainingMistake, submitTraining, type TrainingAttempt, type TrainingMistakeTag, type TrainingProgress } from '@/lib/training-progress';
import { trainingOptionFeedback } from '@/lib/training-option-feedback';
import { TrainingGrading, TrainingRubricFeedback } from './training-grading';
import { TrainingChoiceReview } from './training-choice-review';
import { TrainingEvidenceProvider, TrainingEvidenceLinks, TrainingEvidencePassages, TrainingEvidenceQuestionText } from './training-evidence';
import { TrainingTransferPractice } from './training-transfer';
import { LearningMilestone } from './learning-milestone';
import { LearningNoteEditor } from './learning-note-editor';
import './training.css';

type Props = {
  initialTarget?: { groupId: string; questionId: string };
  initialNote?: { id: string; questionId?: string };
  progress: TrainingProgress;
  onChange: (change: (current: TrainingProgress) => TrainingProgress) => void;
  onStudy: (section: 'report' | 'mistakes' | 'backup', groupId?: string) => void;
};
type GradingSession = { groupId: string; attemptIndex: number; questionId: string | null; paused?: boolean; celebrate?: boolean };
type Tab = 'units' | 'cards' | 'review' | 'guide';
const questionsById = Object.fromEntries(trainingData.questions.map(q => [q.id, q]));
const mistakeLabels: Record<TrainingMistakeTag, string> = { knowledge: '知识缺口', structure: '结构错误', context: '语境误判', evidence: '证据不足', scope: '范围过大', expression: '表达遗漏' };
const firstUnscored = (attempt: TrainingAttempt, items: TrainingQuestion[]) => items.find(q => !Object.hasOwn(attempt.rubric, q.id));
const isUnit = (group: TrainingUnit | TrainingCard): group is TrainingUnit => 'passages' in group;
const focusElement = (id: string) => { const el = document.getElementById(id); el?.scrollIntoView({ block: 'start', behavior: 'instant' }); el?.focus({ preventScroll: true }); };

export function GradedTraining({ progress, onChange, onStudy, initialTarget, initialNote }: Props) {
  const startingId = initialNote?.id ?? initialTarget?.groupId;
  const startingGroup = trainingData.units.find(u => u.id === startingId) ?? trainingData.cards.find(c => c.id === startingId);
  const [tab, setTab] = useState<Tab>(startingGroup && !isUnit(startingGroup) ? 'cards' : 'units');
  const [level, setLevel] = useState(startingGroup?.level ?? 1);
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState<string | null>(startingGroup?.id ?? null);
  const [grading, setGrading] = useState<GradingSession | null>(() => {
    if (initialNote || !initialTarget || questionsById[initialTarget.questionId]?.kind !== 'short') return null;
    const attempts = progress.groups[initialTarget.groupId]?.attempts;
    const prior = attempts?.at(-1);
    return prior && attempts && !Object.hasOwn(prior.rubric, initialTarget.questionId)
      ? { ...initialTarget, attemptIndex: attempts.length - 1 } : null;
  });
  const jumpTo = useRef(initialNote ? 'note' : grading ? 'grading' : initialTarget?.questionId ?? '');
  const [answeringPart, setAnsweringPart] = useState('');
  const [fontSize, setFontSize] = useState(22);
  const [showKnowledge, setShowKnowledge] = useState(false);
  const [message, setMessage] = useState('');
  const [cardSubmission, setCardSubmission] = useState<{ groupId: string; number: number } | null>(null);
  const [cancelRetry, setCancelRetry] = useState(false);
  const [previewSaved, setPreviewSaved] = useState(Boolean(initialTarget));
  const headingRef = useRef<HTMLHeadingElement>(null);
  const group = trainingData.units.find(u => u.id === activeId) ?? trainingData.cards.find(c => c.id === activeId);
  const review = useMemo(() => getTrainingReview(progress), [progress]);
  const advice = useMemo(() => getLevelAdvice(progress, level), [progress, level]);
  const run = group ? progress.groups[group.id] : undefined;
  const reviewingWithDraft = Boolean(run?.editing && run.attempts.length && previewSaved);
  const latest = run && (!run.editing || reviewingWithDraft) ? run.attempts.at(-1) : undefined;
  const freshCard = !!latest && cardSubmission?.groupId === activeId && cardSubmission?.number === run?.attempts.length;
  const groupQuestions = group?.questionIds.map(id => questionsById[id]) ?? [];
  const gradingSession = grading && grading.groupId === activeId && run?.attempts[grading.attemptIndex] ? grading : null;
  const activeGrading = gradingSession?.paused ? null : gradingSession;
  const recapIndex = gradingSession?.attemptIndex ?? (latest && run ? run.attempts.length - 1 : -1);
  const recapAttempt = run?.attempts[recapIndex];
  const transfer = group && run && <TrainingTransferPractice key={group.id} groupId={group.id} questions={groupQuestions} answer={run.transfer?.answer}
    onConfirm={answer => onChange(current => saveTrainingTransfer(current, group.id, answer))} />;
  const shortQuestions = groupQuestions.filter(q => q.kind === 'short');

  const pendingSessions = useMemo(() => {
    const pending: (GradingSession & { title: string; date: string; count: number })[] = [];
    if (activeId) return pending;
    for (const unit of trainingData.units) {
      progress.groups[unit.id]?.attempts.forEach((attempt, attemptIndex) => {
        const remaining = unit.questionIds.filter(id => questionsById[id].kind === 'short' && !Object.hasOwn(attempt.rubric, id));
        if (remaining.length) pending.push({ groupId: unit.id, attemptIndex, questionId: remaining[0], title: unit.title, date: attempt.submittedAt, count: remaining.length });
      });
    }
    return pending.sort((a,b) => b.date.localeCompare(a.date) || b.attemptIndex - a.attemptIndex);
  }, [progress, activeId]);
  const drafts = latest?.answers ?? run?.drafts ?? {};
  const summary = latest?.summary ?? run?.summary ?? '';
  const missingSummary = group && isUnit(group) && !summary.trim();
  const nextQuestionIndex = groupQuestions.findIndex(question => !drafts[question.id]?.trim());
  const nextDraftId = missingSummary ? 'training-summary-input'
    : nextQuestionIndex >= 0 ? 'training-q-' + groupQuestions[nextQuestionIndex].id : 'training-submit';
  const nextDraftLabel = missingSummary ? '写一句整体理解'
    : nextQuestionIndex >= 0 ? `去做第 ${nextQuestionIndex + 1} 题` : '去交卷';
  const draftNext = <button type="button" className="training-draft-next" onClick={() => focusElement(nextDraftId)}>
    {nextDraftLabel} <span aria-hidden="true">→</span>
  </button>;
  const completed = trainingData.units.filter(u => progress.groups[u.id]?.attempts.length).length;
  const answeredCards = trainingData.cards.filter(c => progress.groups[c.id]?.attempts.length).length;
  const currentLevel = trainingData.levels.find(l => l.id === level)!;
  const directoryGroups = tab === 'cards' ? trainingData.cards : trainingData.units;
  const visibleGroups = directoryGroups.filter(item => item.level === level);
  const suggestedGroup = visibleGroups.find(item => progress.groups[item.id]?.editing)
    ?? visibleGroups.find(item => !progress.groups[item.id]?.attempts.length);

  useEffect(() => {
    setShowKnowledge(false); setMessage(''); setCancelRetry(false);
    if (!activeId) return;
    const frame = requestAnimationFrame(() => {
      if (jumpTo.current === 'grading' || jumpTo.current === 'note') {
        jumpTo.current = '';
        return;
      }
      if (jumpTo.current) {
        focusElement(`training-q-${jumpTo.current}`);
        jumpTo.current = '';
      } else {
        headingRef.current?.focus({ preventScroll: true });
        headingRef.current?.scrollIntoView({ block: 'start' });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [activeId]);

  useEffect(() => {
    if (!freshCard) return;
    const frame = requestAnimationFrame(() => focusElement('training-submit'));
    return () => cancelAnimationFrame(frame);
  }, [freshCard]);

  const open = (id: string, questionId = '') => {
    const found = trainingData.units.find(u => u.id === id) ?? trainingData.cards.find(c => c.id === id);
    if (!found) return;
    setGrading(null);
    setCardSubmission(null);
    jumpTo.current = questionId;
    setPreviewSaved(Boolean(questionId));
    setLevel(found.level); setTab(isUnit(found) ? 'units' : 'cards'); setActiveId(id);
  };
  const openGrading = (groupId: string, attemptIndex: number, questionId: string | null, celebrate = false) => {
    if (activeGrading?.groupId === groupId && activeGrading.attemptIndex === attemptIndex && activeGrading.questionId === questionId) {
      document.getElementById('grading-question-heading')?.focus({ preventScroll: true });
      document.getElementById('training-grading')?.scrollIntoView({ block: 'start', behavior: 'instant' });
      return;
    }
    if (activeId !== groupId) {
      open(groupId);
      jumpTo.current = 'grading';
    }
    setGrading({ groupId, attemptIndex, questionId, celebrate });
  };
  const resumeAttempt = (attemptIndex: number, questionId?: string) => {
    const attempt = run?.attempts[attemptIndex];
    if (group && attempt) openGrading(group.id, attemptIndex, questionId ?? firstUnscored(attempt, shortQuestions)?.id ?? null);
  };
  const navigate = (next: Tab) => { setGrading(null); setTab(next); setActiveId(null); setQuery(''); setMessage(''); };
  const saveAnswer = (questionId: string, value: string) => {
    if (!group) return;
    // Moving the follow-up button on focus can shift a tapped radio before its click is delivered.
    setAnsweringPart(questionId);
    onChange(current => saveTrainingDraft(current, group.id, questionId, value));
  };
  const submit = () => {
    if (!group) return;
    onChange(current => submitTraining(current, group.id));
    if (shortQuestions.length > 0) openGrading(group.id, run?.attempts.length ?? 0, shortQuestions[0].id);
    else setCardSubmission({ groupId: group.id, number: (run?.attempts.length ?? 0) + 1 });
    setMessage(shortQuestions.length ? '本组已提交，请逐题确认简答得分。' : '');
  };
  const resumeDraft = () => {
    setGrading(null); setCardSubmission(null); setPreviewSaved(false); setCancelRetry(false);
    requestAnimationFrame(() => focusElement('training-session'));
  };
  const nextUnit = group && isUnit(group) ? trainingData.units.find(u => u.level === group.level && u.id !== group.id && !progress.groups[u.id]?.attempts.length)
    ?? trainingData.units.find(u => u.level === group.level && u.id !== group.id) : undefined;

  return <section className="training content-wrap">
    {!group && <header className="training-hero">
      <div><p className="training-kicker">循文进阶 · 五级训练册</p><h1 tabIndex={-1}>让每一个判断，<br /><em>都有原文作答。</em></h1><p>从读准一句，到跨篇互证。先积累，再推断；写下自己的理解，再与证据相遇。</p><div className="training-counts"><span><strong>40</strong> 张知识卡</span><span><strong>30</strong> 个阅读单元</span><span><strong>260</strong> 道自编练习</span></div>
        {(tab === 'units' || tab === 'cards') && !pendingSessions.length && !query.trim() && suggestedGroup && <button type="button" className="training-primary training-start" onClick={() => open(suggestedGroup.id)}>
          {progress.groups[suggestedGroup.id]?.editing ? '继续草稿' : '开始本级训练'} · 《{suggestedGroup.title}》 <span aria-hidden="true">→</span>
        </button>}
      </div>
      <div className="training-hero-note"><span aria-hidden="true">习</span><p>规则可以积累<br />解释回到语境</p><small>据所供训练表整理<br />教学试用，非官方分级</small></div>
    </header>}

    {!group && pendingSessions.length > 0 && <section className="grading-invitation" aria-label="继续上次的简答核评">
      <div><h2>还有 {pendingSessions.reduce((n, s) => n + s.count, 0)} 道简答待核评</h2>
        <p>继续《{pendingSessions[0].title}》第 {pendingSessions[0].attemptIndex + 1} 次提交，这次还剩 {pendingSessions[0].count} 题。</p></div>
      <button type="button" className="training-primary" onClick={() => { const s = pendingSessions[0]; openGrading(s.groupId, s.attemptIndex, s.questionId); }}>继续核评</button>
    </section>}
    <nav className="training-tabs" aria-label="五级训练栏目">{([['units', '分级阅读'], ['cards', '积累与运用'], ['review', `回查与复练${review.length ? ` · ${review.length}` : ''}`], ['guide', '方法与来源']] as const).map(([key, label]) => <button key={key} aria-pressed={tab === key} className={tab === key ? 'active' : ''} onClick={() => navigate(key)}>{label}</button>)}</nav>

    {!group && (tab === 'units' || tab === 'cards') && <>
      <div className="training-levels" aria-label="选择训练等级">{trainingData.levels.map(item => <button key={item.id} aria-pressed={level === item.id} className={level === item.id ? 'active' : ''} onClick={() => { setLevel(item.id); setQuery(''); }}><span>L{item.id}</span><strong>{item.name}</strong><small>{item.evidenceSpan}</small></button>)}</div>
      <section className="training-level-note"><div><p className="training-kicker">L{level} / 本级练什么</p><h2>{currentLevel.tasks}</h2><p>{currentLevel.goal}</p></div><details><summary>难度与辅助说明</summary><p>字数参考：{currentLevel.wordRange}。字数不是唯一难度依据。</p><p>词汇：{currentLevel.vocabulary}</p><p>句法：{currentLevel.syntax}</p><p>辅助：{currentLevel.support}</p></details></section>
      <label className="training-search">在本级{tab === 'units' ? '阅读单元' : '知识卡'}中查找<input type="search" placeholder={tab === 'units' ? '篇名、训练目标或关键词' : '试试「之」「省略」或「范围」'} value={query} onChange={e => setQuery(e.target.value)} /></label>
      {tab === 'units' && <div className="training-grid">{trainingData.units.filter(unit => unit.level === level && `${unit.title}${unit.goals}`.includes(query.trim())).map(unit => {
        const entry = progress.groups[unit.id];
        return <button className="training-book" key={unit.id} onClick={() => open(unit.id)}><span className="training-book-meta">{unit.id} / {unit.materialKind === 'AI原创虚构短文' ? '原创虚构' : '古文选读'}</span><h2>{unit.title}</h2><p>{unit.goals.replace(/\n/g, ' · ')}</p><div><span>{unit.passages.length > 1 ? `${unit.passages.length} 则材料 · ` : ''}{unit.wordCount} 字</span><span>约 {unit.minutes} 分钟</span></div><strong>{entry?.editing ? '续写草稿' : entry?.attempts.length ? `已练 ${entry.attempts.length} 次 · 回看与复练` : '读全文，开始六题训练'} <span aria-hidden="true">↗</span></strong></button>;
      })}</div>}
      {tab === 'cards' && <><p className="training-notice">先尝试回忆，再翻开规则。每张卡配两道运用题，积累的是候选义项与判断方法，不是“一个字永远只有一个意思”。</p><div className="training-grid">{trainingData.cards.filter(card => card.level === level && `${card.title}${card.module}${card.rule}`.includes(query.trim())).map(card => <button key={card.id} className="training-book training-knowledge-book" onClick={() => open(card.id)}><span className="training-book-meta">{card.id} / {card.module}</span><h2>{card.title}</h2><p>{card.boundary}</p><strong>{progress.groups[card.id]?.attempts.length ? '回看与再练' : '回忆知识，再试两题'} <span aria-hidden="true">↗</span></strong></button>)}</div></>}
      {!(tab === 'units' ? trainingData.units.filter(u => u.level === level && `${u.title}${u.goals}`.includes(query.trim())) : trainingData.cards.filter(c => c.level === level && `${c.title}${c.module}${c.rule}`.includes(query.trim()))).length && <div className="training-empty"><h2>这个范围还没有找到内容</h2><p>可以换个关键词，或选另一等级。知识卡并非每一级都有相同数量。</p><button onClick={() => setQuery('')}>清除关键词</button></div>}
      <section className="training-advice"><div><small>学习建议 · 非能力认证</small><h2>{advice.eligible ? '可以换个台阶，试一篇新材料。' : advice.status === 'review' ? '先补一处基础，再出发。' : advice.status === 'terminal' ? '继续跨篇比较，检验解释的边界。' : '读得稳，再向前一步。'}</h2><p>{advice.message}</p><p>只参考本级最近三个不同阅读单元的首次记录：未看提示，客观题合计 ≥80%，每单元简答核评 ≥75%。自评不是系统批改；全部等级始终开放。</p></div>{advice.eligible && advice.nextLevel !== null && <button onClick={() => { setLevel(advice.nextLevel!); setQuery(''); }}>试试 L{advice.nextLevel} →</button>}</section>
    </>}

    {group && <TrainingEvidenceProvider key={group.id + ':' + String(!!latest || !!activeGrading)} group={group} enabled={!!latest || !!activeGrading}>
      <div className="training-activity-heading"><button className="training-back" onClick={() => { setActiveId(null); setMessage(''); }}>← 返回{isUnit(group) ? '阅读目录' : '知识卡'}</button><span>{group.id} · L{group.level} · {run?.attempts.length ? '首次记录已保留' : '首次训练'}</span><h1 ref={headingRef} tabIndex={-1}>{group.title}</h1><p>{isUnit(group) ? group.goals.replace(/\n/g, ' · ') : group.module}</p></div>
      {activeGrading && run ? <TrainingGrading key={group.id + ':' + activeGrading.attemptIndex} title={group.title}
        attemptNumber={activeGrading.attemptIndex + 1} attempt={run.attempts[activeGrading.attemptIndex]} questions={groupQuestions}
        celebrate={activeGrading.celebrate} currentId={activeGrading.questionId} onPick={id => openGrading(group.id, activeGrading.attemptIndex, id)}
        onConfirm={(id, points) => {
          const target = activeGrading.attemptIndex;
          onChange(current => scoreTrainingRubric(current, group.id, id, points, target));
          const next = firstUnscored(run.attempts[target], shortQuestions.filter(q => q.id !== id));
          const newlyFinished = !next && !Object.hasOwn(run.attempts[target].rubric, id);
          openGrading(group.id, target, next?.id ?? null, newlyFinished);
        }}
        onLeave={() => { setGrading({ ...activeGrading, paused: true }); requestAnimationFrame(() => focusElement('grading-resume')); }}
        transfer={transfer} onReport={() => onStudy('report')} onMistakes={() => onStudy('mistakes', group.id)} />
        : recapAttempt && shortQuestions.length > 0 && <section className="grading-invitation" id="grading-resume" tabIndex={-1}>
          <div><h2>{firstUnscored(recapAttempt, shortQuestions) ? '这次简答还待核评' : '本次简答已核评'}</h2>
            <p>第 {recapIndex + 1} 次提交 · 已核评 {shortQuestions.filter(q => Object.hasOwn(recapAttempt.rubric, q.id)).length} / {shortQuestions.length} 题。可以在这里逐题对照自己的原答。</p></div>
          <button type="button" className="training-primary" onClick={() => resumeAttempt(recapIndex)}>{firstUnscored(recapAttempt, shortQuestions) ? '继续核评' : '查看核评结果'}</button>
        </section>}
      <div className="training-workbench">
        <aside className="training-reading" aria-label={isUnit(group) ? '本单元完整原文' : '本组积累知识'}>
          <div className="training-paper-heading"><span>{isUnit(group) ? '原文常在，随时回看' : '先回忆，再翻开'}</span><label>字号<select aria-label="训练原文字号" value={fontSize} onChange={e => setFontSize(Number(e.target.value))}>{[20, 22, 26, 30, 32].map(size => <option key={size} value={size}>{size}</option>)}</select></label></div>
          <div id="training-original" tabIndex={-1} className="training-paper" style={{ '--training-reader-size': `${fontSize}px` } as React.CSSProperties}>
            {isUnit(group) ? <><TrainingEvidencePassages passages={group.passages} />{group.notes && <details className="training-word-notes" open><summary>必要词注</summary><p>{group.notes}</p><small>词注和全文随时可看，不计入“使用提示”。</small></details>}<details className="training-source-detail"><summary>选段范围与来源说明</summary><p>{group.source}</p><p>{group.boundary}</p></details></> : <><p className="training-recall">这项知识有哪些候选用法？要看什么条件，才能选出本句的解释？先在心里说一说。</p><button className="training-primary" aria-expanded={showKnowledge} onClick={() => setShowKnowledge(!showKnowledge)}>{showKnowledge ? '收起知识，再回忆' : '翻开规则与例句'}</button>{showKnowledge && <div className="training-knowledge"><h2>可积累的规则</h2><p>{group.rule}</p><h3>使用边界</h3><p>{group.boundary}</p><h3>例句与释义</h3><p>{group.examples}</p><small>{group.exampleSource}</small></div>}<p className="training-notice">知识卡用于先学后练，不计入阅读单元的升阶参考。</p></>}
            {!latest && <div className="training-reading-next"><span>{isUnit(group) ? '读完原文，接着做' : '回忆之后，试着用'}</span>{draftNext}</div>}
            <LearningNoteEditor key={group.id} source={{ kind: 'training', id: group.id }} />
          </div>
        </aside>
        <div className="training-answerbook">
          <div className="training-session-note" id="training-session" tabIndex={-1}><strong>{latest ? `第 ${run!.attempts.length} 次训练 · 已提交` : run?.attempts.length ? '复练草稿 · 不覆盖首次作答' : '首次作答 · 先写自己的判断'}</strong><p>{latest ? '参考答案是核对起点。请继续比较证据、解释错因，并按评分点核评简答。' : '所有题一起提交后才展开解析；草稿自动保存。提示可以按需展开，使用情况单独记录。'}</p>{reviewingWithDraft && <button type="button" className="training-primary" onClick={resumeDraft}>回到我的复练草稿</button>}
            {run?.editing && !!run.attempts.length && !reviewingWithDraft && <><button className="training-secondary" onClick={() => { setPreviewSaved(true); setCancelRetry(false); }}>保留草稿，回看上次提交</button>
            <button className="training-back" onClick={() => setCancelRetry(true)}>放弃本次复练</button>{cancelRetry && <div role="alert"><p>返回将放弃这次尚未提交的复练草稿，已提交的记录全部保留。</p><button onClick={() => setCancelRetry(false)}>继续写本次草稿</button><button onClick={() => { onChange(current => cancelTrainingRetry(current, group.id)); setCancelRetry(false); }}>放弃本次草稿，回看上次解析</button></div>}</>}</div>
          {isUnit(group) && <label className="training-summary">读完全文，我的整体理解<textarea id="training-summary-input" rows={3} maxLength={2000} placeholder="谁做了什么？文章在讨论什么？先用一两句话写下理解。" value={summary} disabled={!!latest} onChange={e => { const value = e.target.value; setAnsweringPart(group.id + ':summary'); onChange(current => saveTrainingSummary(current, group.id, value)); }} /></label>}
          {!latest && isUnit(group) && summary.trim() && answeringPart === group.id + ':summary' && <div className="training-inline-next">{draftNext}</div>}
          <nav className="training-question-nav" aria-label="跳到训练题">{groupQuestions.map((q, index) => <button key={q.id} onClick={() => focusElement(`training-q-${q.id}`)} aria-label={`第 ${index + 1} 题${drafts[q.id]?.trim() ? '，已有作答' : ''}`} className={drafts[q.id]?.trim() ? 'filled' : ''}>{index + 1}</button>)}<button onClick={() => focusElement('training-original')}>回原文 ↑</button></nav>
          {groupQuestions.map((q, index) => <article id={`training-q-${q.id}`} tabIndex={-1} key={q.id} className="training-question">
            <div className="training-question-meta"><span>0{index + 1} / {q.kind === 'short' ? '简答 · 逐点评分' : '选择 · 语境判断'}</span><span>{q.maxScore} 分</span></div><h2>{q.prompt}</h2><small className="training-skill">{q.skill}</small>{q.text && <blockquote><TrainingEvidenceQuestionText question={q} /></blockquote>}
            {q.kind === 'choice' ? <fieldset className="training-options" disabled={!!latest}><legend className="training-sr-only">{q.prompt}</legend>{q.options.map((option, i) => <label key={i} className={drafts[q.id] === String(i) ? 'selected' : ''}><input type="radio" name={`training-${q.id}`} value={i} checked={drafts[q.id] === String(i)} onChange={() => saveAnswer(q.id, String(i))} /><span>{String.fromCharCode(65 + i)}</span><span>{option}</span></label>)}</fieldset> : <label className="training-written">我的解释<textarea rows={4} maxLength={2000} disabled={!!latest} value={drafts[q.id] ?? ''} placeholder="写下结论、所据原句和理由。保留原文的条件与范围。" onChange={e => saveAnswer(q.id, e.target.value)} /></label>}
            {!latest && q.kind === 'short' && <details className="training-writing-help"><summary>有想法，怎么写成答案？</summary>
              <p>{/翻译|译成|译为/.test(q.prompt) ? '先写谁做了什么，再把条件、语气和动作的先后放回译句。读一遍，检查有没有漏掉原文里的一个字。'
                : /比较|异同|对比/.test(q.prompt) ? '先定一个比较角度。写“第一处……，依据是……”，再用同一角度写第二处，最后说它们相同或不同在哪里。'
                : '先用自己的话回答题目，再接上“我从『……』看出来，因为……”。引号里只放原文，最后半句说清这条依据怎样支持你的判断。'}</p>
            </details>}
            {!latest && q.hints.length > 0 && <div className="training-hints">{q.hints.slice(0, run?.hints[q.id] ?? 0).map((hint, i) => <p key={i}>{hint}</p>)}{(run?.hints[q.id] ?? 0) < q.hints.length && <button onClick={() => onChange(current => revealTrainingHint(current, group.id, q.id))}>{run?.hints[q.id] ? '再看一层提示' : '需要一点线索'}</button>}<small>{run?.hints[q.id] ? '已记录使用提示，本组不计为首次独立作答。' : '按需使用，不影响继续学习；不会显示完整解析。'}</small></div>}
            {!latest && answeringPart === q.id && drafts[q.id]?.trim() && <div className="training-inline-next">{draftNext}</div>}
            {latest && <QuestionFeedback question={q} attempt={latest} readOnlyMistake={reviewingWithDraft} onReview={() => resumeAttempt(run!.attempts.length - 1, q.id)} onMistake={tag => onChange(current => setTrainingMistake(current, group.id, q.id, tag))} />}
            {q.id !== activeGrading?.questionId && <LearningNoteEditor source={{ kind: 'training', id: group.id, questionId: q.id }} />}
          </article>)}
          <div className="training-submit" id="training-submit" tabIndex={-1}>{!latest ? <><p>已作答 {groupQuestions.filter(q => drafts[q.id]?.trim()).length} / {groupQuestions.length} 题{isUnit(group) && !summary.trim() ? ' · 还需填写整体理解' : ''}</p><button className="training-primary" disabled={groupQuestions.some(q => !drafts[q.id]?.trim()) || (isUnit(group) && !summary.trim())} onClick={submit}>提交整组，核对证据</button><small>提交后保留本次答案。复练会另起一份，不改首次记录。</small></> : <>{isUnit(group) && <AttemptSummary attempt={latest} questions={groupQuestions} />}<SubmissionReview attempt={latest} questions={groupQuestions} onReport={() => onStudy('report')} onMistakes={() => onStudy('mistakes', group.id)} cardStatus={isUnit(group) ? undefined : freshCard ? 'new' : 'review'} previous={run?.attempts.at(-2)} />{!isUnit(group) && transfer}{reviewingWithDraft ? <button type="button" className="training-primary" onClick={resumeDraft}>继续这次复练</button> : <button className="training-primary" onClick={() => { setGrading(null); setCardSubmission(null); setPreviewSaved(false); onChange(current => retryTraining(current, group.id)); setMessage('已开始新的复练，首次作答仍保留。'); headingRef.current?.focus(); headingRef.current?.scrollIntoView({ block: 'start' }); }}>收起答案，另起一次复练</button>}{nextUnit && <button className="training-secondary" onClick={() => open(nextUnit.id)}>换一篇同级材料：{nextUnit.title} →</button>}<button className="training-secondary" onClick={() => navigate('review')}>查看需要回练的地方</button></>}<p role="status">{message}</p></div>
          {!!run?.attempts.length && <details className="training-history"><summary>保留的作答记录 · {run.attempts.length} 次</summary>{run.attempts.map((attempt, index) => <section key={`${attempt.submittedAt}-${index}`}><h3>第 {index + 1} 次 · {attempt.kind === 'first' ? '首次' : '复练'}{Object.values(attempt.hints).some(n => n > 0) ? ' · 使用过提示' : ' · 未使用提示'}</h3><p>{new Date(attempt.submittedAt).toLocaleString('zh-CN')}</p><AttemptSummary attempt={attempt} questions={groupQuestions} />{shortQuestions.length > 0 && <button type="button" className="training-secondary" onClick={() => resumeAttempt(index)}>核对第 {index + 1} 次提交的简答</button>}<details><summary>查看当时写下的内容</summary>{attempt.summary && <p>整体理解：{attempt.summary}</p>}{groupQuestions.map(q => <p key={q.id}><strong>{q.id}</strong> {q.kind === 'choice' ? q.options[Number(attempt.answers[q.id])] : attempt.answers[q.id]}</p>)}</details></section>)}</details>}
        </div>
      </div>
    </TrainingEvidenceProvider>}

    {tab === 'review' && !group && <section className="training-review"><div className="training-section-heading"><div><p className="training-kicker">知其所失，再读一篇</p><h1 tabIndex={-1}>把错处，变成下一步。</h1></div><button onClick={() => onStudy('backup')}>备份这些记录</button></div><div className="training-review-stats"><p><strong>{completed}</strong> / 30 阅读单元已提交</p><p><strong>{answeredCards}</strong> / 40 知识卡已练</p><p><strong>{review.length}</strong> 题待核评或订正</p></div><p className="training-notice">按各组最新一次提交收集。简答未核评也会出现；复练草稿不会提前清除旧错题。先查错因，再换同级另一篇验证，不用反复记住同一答案。</p><div className="training-grid">{review.map(item => { const q = questionsById[item.questionId]; const source = trainingData.units.find(u => u.id === item.groupId) ?? trainingData.cards.find(c => c.id === item.groupId)!; return <article key={q.id} className="training-review-card"><small>L{item.level} / {source.title}</small><h2>{q.prompt}</h2><span className="training-review-reason">{item.reason === 'unscored' ? '简答尚未核评' : item.reason === 'partial' ? '评分点还未全部覆盖' : '客观题需要订正'}{item.mistake ? ` · ${mistakeLabels[item.mistake]}` : ''}</span><button onClick={() => item.reason === 'unscored' ? openGrading(item.groupId, progress.groups[item.groupId].attempts.length - 1, item.questionId) : open(item.groupId, item.questionId)}>{item.reason === 'unscored' ? '核评这道题' : '回到这道题'} →</button></article>; })}</div>{!review.length && <div className="training-empty"><h2>暂时没有待回查的题</h2><p>这不表示已经掌握全部内容。可以选择一篇未练过的材料，让方法再走一步。</p><button onClick={() => navigate('units')}>选择阅读单元</button></div>}</section>}

    {tab === 'guide' && !group && <section className="training-guide"><p className="training-kicker">方法、分级与材料出处</p><h1 tabIndex={-1}>知道练什么，也知道依据什么。</h1><div className="training-method-cards"><article><span>01</span><h2>积累候选</h2><p>记住常见义项、句法和检查程序；不把不变量误解为“每字永远只有一义”。</p></article><article><span>02</span><h2>语境取证</h2><p>先读整体，提出候选，找结构和上下文；背景有可靠依据时才使用。</p></article><article><span>03</span><h2>代回检验</h2><p>把解释放回句段篇，保留限制；用新语境检查，允许有依据的不同解释。</p></article></div><p className="training-notice">{trainingData.source.notice} 旧四级入门短课与本训练表的五级是两套材料编排，不能直接换算能力。这里没有真实 AI 自动出题、自动语义批改或高考分数预测。</p><details className="training-reference"><summary>三处网页校订 · 原表未改</summary>{trainingData.corrections.map(item => <article key={`${item.questionId}-${item.field}`}><h2>{item.questionId} · {item.reason}</h2><p>表格原文：{item.original}</p><p>网页采用：{item.revised}</p><small>「{item.sourceRow.sheet}」第 {item.sourceRow.row} 行</small></article>)}</details><SourceTable table={trainingData.overview} /><SourceTable table={trainingData.levelNotes} /><SourceTable table={trainingData.skills} /><SourceTable table={trainingData.examTypes} /><details className="training-reference"><summary>11 则真题古文样本 · 资料阅读，不作自动评分</summary>{trainingData.examSamples.map(sample => <article key={sample.id}><h2>{sample.year} {sample.examType} · {sample.title}</h2><p className="training-preline">{sample.text}</p><p>{sample.boundary}</p><small>来源记录：{sample.sourceIds.join('、')}。题目与原卷的区别见下方来源说明。</small></article>)}</details><SourceTable table={trainingData.passageSources} /><SourceTable table={trainingData.sourceRecords} /><SourceTable table={trainingData.generationTemplate} /><p className="training-notice">模板仅供备课参考，不会调用模型；新题需核对来源、证据、选项和评分点再发布。网页导入保留工作表与行号，不读取表格中的“我的答案”。</p></section>}
  </section>;
}

function AttemptSummary({ attempt, questions }: { attempt: TrainingAttempt; questions: TrainingQuestion[] }) {
  const choices = questions.filter(q => q.kind === 'choice');
  const shorts = questions.filter(q => q.kind === 'short');
  const correct = choices.filter(q => Number(attempt.answers[q.id]) === q.answerIndex).length;
  const scored = shorts.filter(q => Object.hasOwn(attempt.rubric, q.id));
  const shortScore = scored.reduce((sum, q) => sum + attempt.rubric[q.id].reduce((s, index) => s + q.rubricPoints[index], 0), 0);
  return <div className="training-attempt-summary"><p>客观题 <strong>{correct} / {choices.length}</strong>{shorts.length > 0 && <> · 简答已核评 <strong>{scored.length} / {shorts.length}</strong>{scored.length === shorts.length && <> · 自评分 <strong>{shortScore} / {shorts.reduce((sum, q) => sum + q.maxScore, 0)}</strong></>}</>}</p><small>{attempt.kind === 'retry' ? '复练记录，不替代首次独立作答。' : Object.values(attempt.hints).some(n => n > 0) ? '使用过提示，仅作辅助练习记录。' : '首次作答未使用页面提示。'} 简答为本人按评分点核评，不是系统语义判分。</small></div>;
}

function SubmissionReview({ attempt, questions, onReport, onMistakes, cardStatus, previous }: {
  attempt: TrainingAttempt; questions: TrainingQuestion[]; onReport: () => void; onMistakes: () => void;
  cardStatus?: 'new' | 'review'; previous?: TrainingAttempt;
}) {
  const toReview = questions.flatMap((q, index) => {
    let reason: string;
    if (q.kind === 'choice') {
      if (Number(attempt.answers[q.id]) === q.answerIndex) return [];
      reason = '再辨选项';
    } else if (!Object.hasOwn(attempt.rubric, q.id)) {
      reason = '待逐项核评';
    } else {
      const missing = q.rubric.length - attempt.rubric[q.id].length;
      if (!missing) return [];
      reason = '自评待补 ' + missing + ' 个得分点';
    }
    return [{ id: q.id, skill: q.skill, number: index + 1, reason }];
  });
  const improved = cardStatus && previous ? questions.flatMap((q, index) =>
    q.kind === 'choice' && previous.answers[q.id] !== String(q.answerIndex) && attempt.answers[q.id] === String(q.answerIndex) ? [index + 1] : []
  ) : [];
  const progressNote = improved.length ? `上次答错的第 ${improved.join('、')} 题，这次答对了。` : '';
  return <section className="submission-review">
    {cardStatus ? <LearningMilestone title="知识卡完成" celebrate={cardStatus === 'new'}
      detail={toReview.length
        ? `本卡答对 ${questions.length - toReview.length} 题，还有 ${toReview.length} 题可以订正。${progressNote}点题号，回读原句。`
        : `本卡 ${questions.length} 题全部答对。${progressNote || '合上解析，试着用自己的话讲清其中一个判断。'}`} />
      : <h3>本次学情诊断</h3>}
    {cardStatus && <TrainingChoiceReview attempt={attempt} questions={questions} />}
    {toReview.length ? <>{!cardStatus && <p>点一道题，回看原答和原文依据。</p>}<ul>{toReview.map(item =>
      <li key={item.id}><button type="button" onClick={() => focusElement('training-q-' + item.id)}>第 {item.number} 题 · {item.skill} · {item.reason} ↑</button></li>)}</ul></>
      : !cardStatus && <p>本组选择均已答对，已提交的简答也已逐点核齐。换一篇同级材料，再试一次独立判断。</p>}
    {toReview.length > 0 && <button type="button" className="training-secondary" onClick={onMistakes}>打开自动错题本</button>}
    <button type="button" className="training-secondary" onClick={onReport}>查看我的学期报告 →</button>
  </section>;
}

function QuestionFeedback({ question: q, attempt, readOnlyMistake, onReview, onMistake }: { question: TrainingQuestion; attempt: TrainingAttempt; readOnlyMistake: boolean; onReview: () => void; onMistake: (tag: TrainingMistakeTag | '') => void }) {
  const assessed = Object.hasOwn(attempt.rubric, q.id);
  const points = attempt.rubric[q.id] ?? [];
  const optionNotes = trainingOptionFeedback(q);
  const chosen = Number(attempt.answers[q.id]);
  const short = q.kind === 'short';
  const matched = !short && chosen === q.answerIndex;
  return <section className="training-feedback">
    <h3>{short ? '对照评分点，核查自己的解释' : matched ? '选项吻合，再讲清依据' : '这次选择需要再核对'}</h3>
    <ol className="answer-points">
      <li><b>{short ? '参考作答' : '参考选项'}</b><p>{!short && q.answerIndex !== null ? q.answer + ' · ' + q.options[q.answerIndex] : q.answer}</p></li>
      {(!short || !assessed) && <li><b>原文依据</b><TrainingEvidenceLinks question={q} /></li>}
      <li><b>怎样从原文得出判断</b><p>{q.explanation}</p></li>
      {!short && !matched && optionNotes[chosen] && <li><b>核对我的选项</b><p>{optionNotes[chosen]}</p></li>}
    </ol>
    {optionNotes.length > 0 && <details><summary>逐项辨析{q.optionNotes.length ? '' : ' · 本站补充辨析'}</summary>{optionNotes.map((note, i) => <p key={i}>{note}</p>)}</details>}
    {short && <div className="training-rubric"><TrainingRubricFeedback question={q} saved={attempt.rubric[q.id]} /><strong>{assessed ? `已记录自评 ${points.reduce((sum, i) => sum + q.rubricPoints[i], 0)} / ${q.maxScore} 分` : '这道简答还待核评'}</strong>
      <button type="button" className="training-secondary" onClick={onReview}>{assessed ? '修改这道题的核评' : '去核评这道题'}</button>
    </div>}
    {readOnlyMistake ? attempt.mistakes[q.id] && <p>上次记录的错因 · {mistakeLabels[attempt.mistakes[q.id]]}</p> : <label className="training-mistake">这次主要需要回查什么？<select value={attempt.mistakes[q.id] ?? ''} onChange={e => onMistake(e.target.value as TrainingMistakeTag | '')}><option value="">暂不分类</option>{Object.entries(mistakeLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>}
    <small className="training-source-row">题目来自「{q.sourceRow.sheet}」第 {q.sourceRow.row} 行，参考答案见解析第 {q.answerSourceRow.row} 行。</small>
  </section>;
}


function SourceTable({ table }: { table: TrainingTable }) {
  return <details className="training-reference"><summary>{table.title}</summary><p>{table.notice}</p><div className="training-reference-rows">{table.rows.map((row, index) => <div key={index}>{row.map((cell, column) => cell ? <p key={column}><small>{table.headers[column] || `栏 ${column + 1}`}</small><span>{cell}</span></p> : null)}<small>工作表「{table.sourceRows[index]?.sheet}」第 {table.sourceRows[index]?.row} 行</small></div>)}</div></details>;
}
