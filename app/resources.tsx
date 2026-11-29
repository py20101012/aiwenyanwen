"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { libraryTexts, examSets, type LibraryText, type ExamSet } from "@/lib/resources";
import { examPractice } from "@/lib/exam-practice";
import { orderOptions } from "@/lib/option-order";
import { answerTeaching, orderPuzzle, checkPuzzle, resetPuzzle, type ResourceProgress } from "@/lib/resource-progress";
import { readingLessons, examCoaching, teachingNotice } from "@/lib/teaching";
import { GuidedReading, HintLayers, MethodReminder, ExamEvidenceStep, TransferTask, YinYangReading, jumpToTeaching, type AnswerTeaching } from './teaching';
import { LearningNoteEditor } from './learning-note-editor';
import { AttemptChoice } from './attempt-choice';
import { ThinkingPrompt } from './course-method';

type Mode = "texts" | "exams";
type Props = { mode: Mode; progress: ResourceProgress; onChange: (change: (current: ResourceProgress) => ResourceProgress) => void; onMode: (mode: Mode) => void };
const isText = (item: LibraryText | ExamSet): item is LibraryText => "wordCount" in item;

export function ResourceLibrary({ mode, progress, onChange, onMode }: Props) {
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState("all");
  const [group, setGroup] = useState("all");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("catalog");
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(24);
  const [teachingReset, setTeachingReset] = useState(0);
  const [highlight, setHighlight] = useState<{ passageIndex: number; quote: string; questionId: string } | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const passageRefs = useRef<(HTMLElement | null)[]>([]);
  const selected = mode === "texts" ? libraryTexts.find((item) => item.id === progress.selectedTextId) : examSets.find((item) => item.id === progress.selectedExamId);
  const selectedId = selected?.id;

  useEffect(() => { setQuery(""); setStage("all"); setGroup("all"); setStatus("all"); setSort("catalog"); setPage(0); }, [mode]);
  useEffect(() => {
    setHighlight(null);
    window.scrollTo({ top: 0, behavior: "instant" });
    headingRef.current?.focus({ preventScroll: true });
  }, [selectedId, mode]);
  useEffect(() => {
    if (!highlight) return;
    const passage = passageRefs.current[highlight.passageIndex];
    const target = passage?.querySelector<HTMLElement>("mark") ?? passage;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [highlight]);

  const stages = [...new Set((mode === "texts" ? libraryTexts : examSets).map((item) => item.stage))];
  const groups = [...new Set(libraryTexts.filter((item) => stage === "all" || item.stage === stage).map((item) => item.group))];
  const items = useMemo(() => {
    const source: (LibraryText | ExamSet)[] = mode === "texts" ? libraryTexts : examSets;
    const filtered = source.filter((item) => {
      const searchable = isText(item) ? `${item.id} ${item.title} ${item.author} ${item.group} ${item.text}` : `${item.id} ${item.title} ${item.year} ${item.region} ${item.skills} ${item.passages.map((passage) => `${passage.title} ${passage.text}`).join(" ")}`;
      return searchable.includes(query.trim()) && (stage === "all" || item.stage === stage) && (mode !== "texts" || group === "all" || isText(item) && item.group === group) &&
        (status === "all" || status === "saved" && progress.bookmarks.includes(item.id) || status === "read" && progress.readIds.includes(item.id) || status === "unread" && !progress.readIds.includes(item.id));
    });
    if (sort === "short") filtered.sort((a, b) => (isText(a) ? a.wordCount : a.passages.reduce((n, p) => n + p.text.length, 0)) - (isText(b) ? b.wordCount : b.passages.reduce((n, p) => n + p.text.length, 0)));
    return filtered;
  }, [mode, query, stage, group, status, sort, progress.bookmarks, progress.readIds]);
  const pages = Math.ceil(items.length / 12);
  const currentPage = Math.min(page, Math.max(0, pages - 1));
  const open = (id: string | null) => onChange((current) => ({ ...current, [mode === "texts" ? "selectedTextId" : "selectedExamId"]: id }));
  const toggle = (key: "bookmarks" | "readIds", id: string) => onChange((current) => ({ ...current, [key]: current[key].includes(id) ? current[key].filter((value) => value !== id) : [...current[key], id] }));
  const reset = () => { setQuery(""); setStage("all"); setGroup("all"); setStatus("all"); setSort("catalog"); setPage(0); };
  const teach = (task: string, answer: number) => { if (selectedId) onChange(current => answerTeaching(current, selectedId, task, answer)); };
  const resetTeaching = () => { if (selectedId) { setTeachingReset(value => value + 1); onChange(current => { const teaching = { ...current.teaching }; delete teaching[selectedId]; const next = { ...current }; if (Object.keys(teaching).length) next.teaching = teaching; else delete next.teaching; return next; }); } };
  const locate = (evidence: { passageIndex: number; quote: string }, questionId: string) => {
    setHighlight({ ...evidence, questionId });
  };
  const returnToQuestion = () => {
    if (!highlight) return;
    const target = document.getElementById(`question-${highlight.questionId}`);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  };
  const controls = <div className="reader-size-controls"><span>原文阅读 · 字号 {size}</span><div><button aria-label="减小名篇与真题正文字号" disabled={size <= 18} onClick={() => setSize(size - 2)}>字 −</button><button aria-label="增大名篇与真题正文字号" disabled={size >= 32} onClick={() => setSize(size + 2)}>字 ＋</button></div></div>;

  return <section className="resource-page content-wrap">
    {selected ? <>
      <div className="resource-detail-top"><button className="back" onClick={() => open(null)}>← {mode === "texts" ? "名篇书架" : "真题书架"}</button><span>{isText(selected) ? `${selected.stage} · ${selected.group}` : `${selected.id} · ${selected.stage}`}</span></div>
      <header className="resource-heading"><p className="eyebrow">{isText(selected) ? "READING ROOM / 名篇阅读" : "READ & REASON / 真题研读"}</p><h1 ref={headingRef} tabIndex={-1}>{selected.title}</h1><p>{isText(selected) ? `${selected.author} · ${selected.wordCount} 字 · ${selected.kind}` : `${selected.passages.length} 则选文 · 原卷 ${selected.questionRange} · ${selected.questionCount} 道原题的来源入口`}</p></header>
      <div className="resource-actions"><button className="outline-button" aria-pressed={progress.bookmarks.includes(selected.id)} onClick={() => toggle("bookmarks", selected.id)}>{progress.bookmarks.includes(selected.id) ? "★ 已收藏" : "☆ 收藏这篇"}</button><button className="outline-button" aria-pressed={progress.readIds.includes(selected.id)} onClick={() => toggle("readIds", selected.id)}>{progress.readIds.includes(selected.id) ? "✓ 已读 · 点击撤销" : "标记已读"}</button>{!isText(selected) && <button className="outline-button" onClick={() => { const target = document.getElementById("exam-training"); target?.focus({ preventScroll: true }); target?.scrollIntoView({ block: "start" }); }}>去做配套练习 ↓</button>}<span>已读是个人标记，不代表通过测评。</span></div>
      <div className="teaching-invitation"><div><strong>{isText(selected) ? '原文 → 整体 → 猜读 → 证据 → 迁移' : '通读选文 → 找证据 → 比较解释 → 换境再试'}</strong><p>先完整读一遍，陌生字可暂时留空。再跟着问题，把每一步判断说清楚。</p></div><button className="primary-button" onClick={() => jumpToTeaching(isText(selected) ? `teaching-${selected.id}` : 'exam-training')}>开始{isText(selected) ? '本篇导学' : '题目讲读'} ↓</button></div>
      {isText(selected) ? <><article className="resource-detail" ref={element => { passageRefs.current[0] = element; }} tabIndex={-1}>
        <div className="resource-source"><span>收录范围</span><p>{selected.scope}</p><a href={selected.sourceUrl} target="_blank" rel="noreferrer">查看原文来源 ↗</a>{selected.scopeSourceUrl && <> · <a href={selected.scopeSourceUrl} target="_blank" rel="noreferrer">核对教材范围 ↗</a></>}</div>
        {controls}
        <TextBody text={selected.text} size={size} quote={highlight?.quote} onReturn={returnToQuestion} focusQuote={readingLessons[selected.id]?.focus.quote} onFocus={() => jumpToTeaching(`question-lesson-${selected.id}-focus`)} />
        <p className="teaching-muted">下划线句子是本篇精读入口，点击即可看语境线索。不要求把每个字都点一遍。</p>
      </article><GuidedReading key={`${selected.id}-${teachingReset}`} id={selected.id} title={selected.title} entry={progress.teaching?.[selected.id]} onAnswer={teach} onLocate={locate} onReset={resetTeaching} puzzle={progress.play?.puzzles[selected.id]} onPuzzleOrder={order => onChange(current => orderPuzzle(current, selected.id, order))} onPuzzleCheck={() => onChange(current => checkPuzzle(current, selected.id))} onPuzzleReset={() => onChange(current => resetPuzzle(current, selected.id))} /></> : <>
        <div className={selected.sourceStatus === "pending" ? "source-warning" : "resource-source"}><strong>{selected.sourceStatus === "pending" ? "来源待核 · 不作原卷标准答案依据" : "原题与答案：外部来源入口"}</strong><p>{selected.sourceNote}</p><p>本站保留选文，未离线收录完整原题和标准答案。右侧／下方练习由本项目另编，不是原卷试题，也不计为原卷成绩。外部页面可能需登录或有访问限制。</p><a href={selected.sourceUrl} target="_blank" rel="noreferrer">打开原题来源 ↗</a>{selected.backupUrl && <> · <a href={selected.backupUrl} target="_blank" rel="noreferrer">备用入口 ↗</a></>}</div>
        <div className="exam-layout">
          <div className="exam-passages">{controls}{selected.passages.map((passage, index) => <article className="exam-passage" key={`${selected.id}-${index}`} ref={(element) => { passageRefs.current[index] = element; }} tabIndex={-1}><div className="resource-meta"><span>选文 {index + 1}</span><span>{passage.label}</span></div><h2>{passage.title}</h2><p className="resource-meta">{passage.scope}</p><TextBody text={passage.text} size={size} quote={highlight?.passageIndex === index ? highlight.quote : undefined} onReturn={returnToQuestion} /></article>)}{highlight && <p className="resource-source" role="status">着色部分是所选解析的原文依据，请连同上下文核对。</p>}</div>
          <ExamTraining key={`${selected.id}-${teachingReset}`} set={selected} answers={progress.examAnswers[selected.id] ?? {}} guidedAnswers={progress.teaching?.[selected.id]?.answers ?? {}} onTeach={teach} onAnswer={(id, answer) => onChange((current) => ({ ...current, examAnswers: { ...current.examAnswers, [selected.id]: { ...current.examAnswers[selected.id], [id]: answer } } }))} onReset={() => { setTeachingReset(value => value + 1); onChange((current) => { const teaching = { ...current.teaching }; delete teaching[selected.id]; const next = { ...current, examAnswers: { ...current.examAnswers, [selected.id]: {} } }; if (Object.keys(teaching).length) next.teaching = teaching; else delete next.teaching; return next; }); }} onLocate={locate} />
        </div>
      </>}
      <section className="resource-note"><h2><label htmlFor="resource-note">学习笔记 · 我的研读手记</label></h2><p id="resource-note-help">先看外在情境与行动（阳），再理解内在感受、道理与人物（阴），两者都要依原文核对；“阴”也可能被直接写出。另记需要积累的用法与尚不能确定的推断。手记不自动评分。</p><textarea id="resource-note" aria-describedby="resource-note-help" rows={5} maxLength={2000} placeholder="原文写了……我理解为……依据是……还不能确定的是……" value={progress.notes[selected.id] ?? ""} onChange={(event) => { const value = event.target.value; onChange((current) => ({ ...current, notes: { ...current.notes, [selected.id]: value } })); }} /><small>{(progress.notes[selected.id] ?? "").length} / 2000 · 随学习记录备份，保存在当前浏览器</small></section>
      <div className="resource-actions"><button className="outline-button" onClick={() => open(null)}>回到{mode === "texts" ? "名篇" : "真题"}书架</button><button className="outline-button" onClick={() => { const source = mode === "texts" ? libraryTexts : examSets; const index = source.findIndex((item) => item.id === selected.id); open(source[(index + 1) % source.length].id); }}>读下一{mode === "texts" ? "篇" : "组"} →</button></div>
    </> : <>
      <header className="resource-heading"><p className="eyebrow">{mode === "texts" ? "THE CLASSICS / 用方法读懂名篇" : "READ & REASON / 把读法用起来"}</p><h1 ref={headingRef} tabIndex={-1}>{mode === "texts" ? "不只读过，还要想明白。" : "带着依据，走进真题。"}</h1><p>{mode === "texts" ? "84 篇逐篇导学：先见整体，再猜读词句、寻找证据、换境迁移。每篇都把积累与推理分开复盘。" : "15 份试卷，17 组阅读，34 则选文。51 道自编题逐题讲方法：找证据、辨误读、验迁移，再对照原题来源。"}</p></header>
      <div className="resource-mode-tabs"><button aria-pressed={mode === "texts"} onClick={() => onMode("texts")}>名篇阅读 · 84</button><button aria-pressed={mode === "exams"} onClick={() => onMode("exams")}>真题研读 · 17 组</button></div>
      <details className="resource-source resource-catalog-note"><summary>收录范围与教学说明 · {mode === "texts" ? "逐篇关键处精读 · 待老师审定" : "逐题方法讲读 · 原卷题仍是来源入口"}</summary><p>{mode === "texts" ? "按收集资料的学段与册别整理，包含旧教材补充篇目，不声称是统一版本的全部必背目录。正文按资料核对的教学选段收录；与现有经典短篇可能重叠。导学围绕关键处，不是全文逐字注释。" : "已定位 16 组、70 道原题的题答来源；GZ07 的 5 道仍待核。51 道自编配套训练现有逐题证据辨析与迁移讲练，未把外链原卷题冒充已在本站讲完。"}</p><p>{teachingNotice}</p></details>
      <div className="resource-toolbar"><label>搜索标题、作者或原文<input type="search" placeholder={mode === "texts" ? "如：岳阳楼、苏轼、不亦" : "如：广东、2024、断句"} value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} /></label><label>学段<select value={stage} onChange={(event) => { setStage(event.target.value); setGroup("all"); setPage(0); }}><option value="all">全部学段</option>{stages.map((value) => <option key={value}>{value}</option>)}</select></label>{mode === "texts" && <label>册别 / 分组<select value={group} onChange={(event) => { setGroup(event.target.value); setPage(0); }}><option value="all">全部分组</option>{groups.map((value) => <option key={value}>{value}</option>)}</select></label>}<label>我的书签<select value={status} onChange={(event) => { setStatus(event.target.value); setPage(0); }}><option value="all">全部</option><option value="saved">已收藏</option><option value="read">标记已读</option><option value="unread">尚未标记已读</option></select></label><label>排序<select value={sort} onChange={(event) => { setSort(event.target.value); setPage(0); }}><option value="catalog">收录顺序</option><option value="short">短篇在前</option></select></label></div>
      <div className="section-heading" ref={listRef}><h2>{mode === "texts" ? "一卷一世界" : "把文字读成证据"}</h2><span role="status">找到 {items.length} {mode === "texts" ? "篇" : "组"}</span></div>
      <div className="resource-grid">{items.slice(currentPage * 12, currentPage * 12 + 12).map((item) => <button className="resource-card" key={item.id} onClick={() => open(item.id)}><small>{isText(item) ? `${item.stage} / ${item.group}` : `${item.id} / ${item.stage} · ${item.year}`}</small><h3>{item.title}</h3><p>{isText(item) ? item.text.slice(0, 72) : item.passages.map((passage) => passage.title).join(" · ")}{isText(item) && item.text.length > 72 ? "…" : ""}</p><footer><span>{isText(item) ? `${item.author} · ${item.wordCount} 字` : `${item.passages.length} 则选文 · ${item.sourceStatus === "pending" ? "原题待核" : "3 道自编训练"}`}</span><span>{progress.bookmarks.includes(item.id) ? "★ " : ""}{progress.readIds.includes(item.id) ? "已读 " : ""}↗</span></footer></button>)}</div>
      {!items.length && <div className="resource-empty"><h2>还没有找到这一卷</h2><p>试试其他关键词，或到全部篇目中挑选。</p><button className="outline-button" onClick={reset}>清除筛选</button></div>}
      {pages > 1 && <div className="resource-pagination pagination"><button disabled={currentPage === 0} onClick={() => { setPage(currentPage - 1); listRef.current?.scrollIntoView({ block: "start" }); }}>← 上一页</button><span>第 {currentPage + 1} / {pages} 页</span><button disabled={currentPage + 1 >= pages} onClick={() => { setPage(currentPage + 1); listRef.current?.scrollIntoView({ block: "start" }); }}>下一页 →</button></div>}
    </>}
  </section>;
}

function TextBody({ text, size, quote, onReturn, focusQuote, onFocus }: { text: string; size: number; quote?: string; onReturn?: () => void; focusQuote?: string; onFocus?: () => void }) {
  return <div className="resource-reader" style={{ fontSize: size }}>{text.split(/\n+/).filter((part) => part.trim()).map((paragraph, index) => {
    const start = quote ? paragraph.indexOf(quote) : -1;
    const focusStart = focusQuote ? paragraph.indexOf(focusQuote) : -1;
    return <div key={index}><p>{start >= 0 && quote ? <>{paragraph.slice(0, start)}<mark tabIndex={-1}>{quote}</mark>{paragraph.slice(start + quote.length)}</> : focusStart >= 0 && focusQuote && onFocus ? <>{paragraph.slice(0, focusStart)}<button className="reading-focus-link" title="点击进入这句话的分层语境讲读" onClick={onFocus}>{focusQuote}</button>{paragraph.slice(focusStart + focusQuote.length)}</> : paragraph}</p>{start >= 0 && onReturn && <button className="back" onClick={onReturn}>↓ 回到讲解 / 题目</button>}</div>;
  })}</div>;
}

function ExamTraining({ set, answers, guidedAnswers, onTeach, onAnswer, onReset, onLocate }: { set: ExamSet; answers: Record<string, number>; guidedAnswers: Record<string, number>; onTeach: AnswerTeaching; onAnswer: (id: string, answer: number) => void; onReset: () => void; onLocate: (evidence: { passageIndex: number; quote: string }, questionId: string) => void }) {
  const questions = examPractice[set.id] ?? [];
  const answered = questions.filter((question) => answers[question.id] !== undefined).length;
  const correct = questions.filter((question) => answers[question.id] === question.correctIndex).length;
  const [resetRequested, setResetRequested] = useState(false);
  useEffect(() => setResetRequested(false), [set.id]);
  return <aside className="exam-practice coached-exam" id="exam-training" tabIndex={-1} aria-label="自编配套训练与方法讲读"><p className="eyebrow">读懂条件 · 找到依据 · 讲清推理</p><h2>这道题，怎样想出来？</h2><p>以下是围绕试卷选文另编的训练，不是原卷题。先找证据，再作判断；也允许先尝试、再回读。选择只是草稿，点击核对后才更新记录。{teachingNotice}</p><MethodReminder /><div className="exam-progress" role="status"><span>主问题已核对 {answered} / {questions.length}</span><span>当前答对 {correct} / {questions.length}</span></div>{questions.map((question, index) => {
    const answer = answers[question.id];
    const ordered = orderOptions(question.options, question.correctIndex, question.id);
    const guide = examCoaching[question.id];
    return <section className="exam-question" key={question.id} id={`question-${question.id}`} tabIndex={-1}>
      <p className="resource-meta">0{index + 1} / {question.skill}</p><h3>{question.prompt}</h3>
      {guide && <>
        <div className="teaching-known"><b>不变量 · 先调动什么</b><p>先想一想：这道题可以调用哪些词义、句法或读法？</p><details className="method-clue"><summary>回忆之后，翻开可调用的知识</summary><p>{guide.known}</p></details><b>变量 · 本题要判断什么</b><p>{guide.variable}</p></div>
        <HintLayers hints={guide.hints} />
        <ExamEvidenceStep id={question.id} guide={guide} answer={guidedAnswers[`${question.id}:evidence`]} onAnswer={value => onTeach(`${question.id}:evidence`, value)} onLocate={onLocate} />
        <h4 className="teaching-answer-title">再下判断：带着依据选一项</h4>
      </>}
      <ThinkingPrompt label="选之前，先说说我怎样判断" />
      <AttemptChoice
        id={`exam-main-${question.id}`} label={question.prompt}
        options={ordered.options.map(label => ({ label, value: question.options.indexOf(label) }))}
        correctValue={question.correctIndex} answer={answer}
        onConfirm={value => onAnswer(question.id, value)}
        onLocate={() => onLocate(question.evidence, question.id)} locateLabel={`↑ 到选文 ${question.evidence.passageIndex + 1} 找依据`}
        explanation={<>
          <ol className="answer-points"><li><b>参考判断</b>{question.options[question.correctIndex]}</li>
            <li><b>回到选文 {question.evidence.passageIndex + 1}</b><blockquote>{question.evidence.quote}</blockquote></li>
            <li><b>为什么这样判断</b>{question.explanation}</li>
            {guide && answer !== undefined && answer !== question.correctIndex && <li><b>我的选项错在哪里</b>{guide.optionNotes[answer]}</li>}
          </ol>
          <button className="outline-button" onClick={() => onLocate(question.evidence, question.id)}>↑ 放回选文 {question.evidence.passageIndex + 1} 核对上下文</button>
          {guide && <>
            <details className="teaching-option-notes"><summary>逐项拆解：错在何处，怎样修正？</summary>{ordered.options.map((option, position) => <p key={option}><b>{String.fromCharCode(65 + position)}. {option}</b><br />{guide.optionNotes[question.options.indexOf(option)]}</p>)}</details>
            <YinYangReading {...guide} />
          </>}
        </>}
      />
      <LearningNoteEditor key={question.id} source={{ kind: "exam", id: set.id, questionId: question.id }} />
      {guide && <details className="exam-transfer-disclosure"><summary>换一个语境再试 · {guidedAnswers[`${question.id}:transfer`] === undefined ? '未尝试' : guidedAnswers[`${question.id}:transfer`] === guide.transfer.correctIndex ? '当前判断吻合' : '再核对'}</summary><p className="teaching-muted">可以直接尝试新语境，也可以先回读本题；不必把前面各步全部答对。</p><TransferTask id={`${question.id}:transfer`} transfer={guide.transfer} answer={guidedAnswers[`${question.id}:transfer`]} onAnswer={value => onTeach(`${question.id}:transfer`, value)} /></details>}
    </section>;
  })}<section className="exam-teaching-review"><h3>把本组的积累与推理分开</h3><p>主问题、证据选择、迁移分开记录。答对一题不代表已掌握整篇；原卷题目仍须到来源入口核对。</p><div className="teaching-review-grid"><div><h4>需要积累</h4><p>先回忆本组用到哪些已知知识，再翻开核对。</p><details className="method-clue"><summary>查看本组积累清单</summary>{questions.map(q => <p key={q.id}>{examCoaching[q.id]?.known}</p>)}</details></div><div><h4>需要推理</h4>{questions.map(q => { const guide = examCoaching[q.id]; return <div key={q.id}><p>{guide?.variable}</p><small>主问题：{answers[q.id] === undefined ? '未核对' : answers[q.id] === q.correctIndex ? '吻合' : '待订正'} · 证据：{guidedAnswers[`${q.id}:evidence`] === undefined ? '未尝试' : guidedAnswers[`${q.id}:evidence`] === guide?.evidenceCorrectIndex ? '吻合' : '待核对'} · 迁移：{guidedAnswers[`${q.id}:transfer`] === undefined ? '未尝试' : guidedAnswers[`${q.id}:transfer`] === guide?.transfer.correctIndex ? '吻合' : '待核对'}</small></div>; })}</div></div></section>{(answered > 0 || Object.keys(guidedAnswers).length > 0) && <div className="resource-actions">{!resetRequested ? <button className="back" onClick={() => setResetRequested(true)}>重新做这组自编题</button> : <><p>只清除本组主问题、证据与迁移答案，收藏与手记保留。</p><button className="outline-button" onClick={() => { onReset(); setResetRequested(false); }}>确认重新练习</button><button className="back" onClick={() => setResetRequested(false)}>取消</button></>}</div>}</aside>;
}
