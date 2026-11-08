"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { libraryTexts, examSets, type LibraryText, type ExamSet } from "@/lib/resources";
import { examPractice } from "@/lib/exam-practice";
import { orderOptions } from "@/lib/option-order";
import type { ResourceProgress } from "@/lib/resource-progress";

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
      {isText(selected) ? <article className="resource-detail">
        <div className="resource-source"><span>收录范围</span><p>{selected.scope}</p><a href={selected.sourceUrl} target="_blank" rel="noreferrer">查看原文来源 ↗</a>{selected.scopeSourceUrl && <> · <a href={selected.scopeSourceUrl} target="_blank" rel="noreferrer">核对教材范围 ↗</a></>}</div>
        {controls}
        <TextBody text={selected.text} size={size} />
        <section className="resource-source"><h2>读完，留下自己的理解</h2><p>先记原文写明的事实，再写你能用它支持的理解。把需要积累的字词与需要上下文核对的用法分开；没有依据的地方可以暂时存疑。</p><p>此区提供原文与自主研读，不把学段直接当作 L1–L4 难度，也不为尚未逐篇审定的长文生成虚构释义。</p></section>
      </article> : <>
        <div className={selected.sourceStatus === "pending" ? "source-warning" : "resource-source"}><strong>{selected.sourceStatus === "pending" ? "来源待核 · 不作原卷标准答案依据" : "原题与答案：外部来源入口"}</strong><p>{selected.sourceNote}</p><p>本站保留选文，未离线收录完整原题和标准答案。右侧／下方练习由本项目另编，不是原卷试题，也不计为原卷成绩。外部页面可能需登录或有访问限制。</p><a href={selected.sourceUrl} target="_blank" rel="noreferrer">打开原题来源 ↗</a>{selected.backupUrl && <> · <a href={selected.backupUrl} target="_blank" rel="noreferrer">备用入口 ↗</a></>}</div>
        <div className="exam-layout">
          <div className="exam-passages">{controls}{selected.passages.map((passage, index) => <article className="exam-passage" key={`${selected.id}-${index}`} ref={(element) => { passageRefs.current[index] = element; }} tabIndex={-1}><div className="resource-meta"><span>选文 {index + 1}</span><span>{passage.label}</span></div><h2>{passage.title}</h2><p className="resource-meta">{passage.scope}</p><TextBody text={passage.text} size={size} quote={highlight?.passageIndex === index ? highlight.quote : undefined} onReturn={returnToQuestion} /></article>)}{highlight && <p className="resource-source" role="status">着色部分是所选解析的原文依据，请连同上下文核对。</p>}</div>
          <ExamTraining set={selected} answers={progress.examAnswers[selected.id] ?? {}} onAnswer={(id, answer) => onChange((current) => ({ ...current, examAnswers: { ...current.examAnswers, [selected.id]: { ...current.examAnswers[selected.id], [id]: answer } } }))} onReset={() => onChange((current) => ({ ...current, examAnswers: { ...current.examAnswers, [selected.id]: {} } }))} onLocate={locate} />
        </div>
      </>}
      <section className="resource-note"><h2><label htmlFor="resource-note">我的研读手记</label></h2><p id="resource-note-help">先看外在情境与行动（阳），再理解内在感受、道理与人物（阴），两者都要依原文核对；“阴”也可能被直接写出。另记需要积累的用法与尚不能确定的推断。手记不自动评分。</p><textarea id="resource-note" aria-describedby="resource-note-help" rows={5} maxLength={2000} placeholder="原文写了……我理解为……依据是……还不能确定的是……" value={progress.notes[selected.id] ?? ""} onChange={(event) => { const value = event.target.value; onChange((current) => ({ ...current, notes: { ...current.notes, [selected.id]: value } })); }} /><small>{(progress.notes[selected.id] ?? "").length} / 2000 · 随学习记录备份，保存在当前浏览器</small></section>
      <div className="resource-actions"><button className="outline-button" onClick={() => open(null)}>回到{mode === "texts" ? "名篇" : "真题"}书架</button><button className="outline-button" onClick={() => { const source = mode === "texts" ? libraryTexts : examSets; const index = source.findIndex((item) => item.id === selected.id); open(source[(index + 1) % source.length].id); }}>读下一{mode === "texts" ? "篇" : "组"} →</button></div>
    </> : <>
      <header className="resource-heading"><p className="eyebrow">{mode === "texts" ? "THE CLASSICS / 与古人相遇" : "READ & REASON / 把读法用起来"}</p><h1 ref={headingRef} tabIndex={-1}>{mode === "texts" ? "把名篇，读进心里。" : "带着依据，走进真题。"}</h1><p>{mode === "texts" ? "84 篇初高中阅读选篇。从熟悉的一句出发，在完整语境中重读。" : "15 份试卷，17 组阅读，34 则选文。读原文、练推理，再对照原题来源。"}</p></header>
      <div className="resource-mode-tabs"><button aria-pressed={mode === "texts"} onClick={() => onMode("texts")}>名篇阅读 · 84</button><button aria-pressed={mode === "exams"} onClick={() => onMode("exams")}>真题研读 · 17 组</button></div>
      <details className="resource-source resource-catalog-note"><summary>收录范围与来源说明 · {mode === "texts" ? "含旧教材补充篇目" : "配套训练为自编 · 1 组原题待核"}</summary><p>{mode === "texts" ? "按收集资料的学段与册别整理，包含旧教材补充篇目，不声称是统一版本的全部必背目录。正文按资料核对的教学选段收录；与现有经典短篇可能重叠。" : "已定位 16 组、70 道原题的题答来源；GZ07 的 5 道仍待核。另提供 51 道自编配套训练，含原文依据与解析，待教师审定。原题入口与自编训练分开呈现。"}</p></details>
      <div className="resource-toolbar"><label>搜索标题、作者或原文<input type="search" placeholder={mode === "texts" ? "如：岳阳楼、苏轼、不亦" : "如：广东、2024、断句"} value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} /></label><label>学段<select value={stage} onChange={(event) => { setStage(event.target.value); setGroup("all"); setPage(0); }}><option value="all">全部学段</option>{stages.map((value) => <option key={value}>{value}</option>)}</select></label>{mode === "texts" && <label>册别 / 分组<select value={group} onChange={(event) => { setGroup(event.target.value); setPage(0); }}><option value="all">全部分组</option>{groups.map((value) => <option key={value}>{value}</option>)}</select></label>}<label>我的书签<select value={status} onChange={(event) => { setStatus(event.target.value); setPage(0); }}><option value="all">全部</option><option value="saved">已收藏</option><option value="read">标记已读</option><option value="unread">尚未标记已读</option></select></label><label>排序<select value={sort} onChange={(event) => { setSort(event.target.value); setPage(0); }}><option value="catalog">收录顺序</option><option value="short">短篇在前</option></select></label></div>
      <div className="section-heading" ref={listRef}><h2>{mode === "texts" ? "一卷一世界" : "把文字读成证据"}</h2><span role="status">找到 {items.length} {mode === "texts" ? "篇" : "组"}</span></div>
      <div className="resource-grid">{items.slice(currentPage * 12, currentPage * 12 + 12).map((item) => <button className="resource-card" key={item.id} onClick={() => open(item.id)}><small>{isText(item) ? `${item.stage} / ${item.group}` : `${item.id} / ${item.stage} · ${item.year}`}</small><h3>{item.title}</h3><p>{isText(item) ? item.text.slice(0, 72) : item.passages.map((passage) => passage.title).join(" · ")}{isText(item) && item.text.length > 72 ? "…" : ""}</p><footer><span>{isText(item) ? `${item.author} · ${item.wordCount} 字` : `${item.passages.length} 则选文 · ${item.sourceStatus === "pending" ? "原题待核" : "3 道自编训练"}`}</span><span>{progress.bookmarks.includes(item.id) ? "★ " : ""}{progress.readIds.includes(item.id) ? "已读 " : ""}↗</span></footer></button>)}</div>
      {!items.length && <div className="resource-empty"><h2>还没有找到这一卷</h2><p>试试其他关键词，或到全部篇目中挑选。</p><button className="outline-button" onClick={reset}>清除筛选</button></div>}
      {pages > 1 && <div className="resource-pagination pagination"><button disabled={currentPage === 0} onClick={() => { setPage(currentPage - 1); listRef.current?.scrollIntoView({ block: "start" }); }}>← 上一页</button><span>第 {currentPage + 1} / {pages} 页</span><button disabled={currentPage + 1 >= pages} onClick={() => { setPage(currentPage + 1); listRef.current?.scrollIntoView({ block: "start" }); }}>下一页 →</button></div>}
    </>}
  </section>;
}

function TextBody({ text, size, quote, onReturn }: { text: string; size: number; quote?: string; onReturn?: () => void }) {
  return <div className="resource-reader" style={{ fontSize: size }}>{text.split(/\n+/).filter((part) => part.trim()).map((paragraph, index) => {
    const start = quote ? paragraph.indexOf(quote) : -1;
    return <div key={index}><p>{start >= 0 && quote ? <>{paragraph.slice(0, start)}<mark tabIndex={-1}>{quote}</mark>{paragraph.slice(start + quote.length)}</> : paragraph}</p>{start >= 0 && onReturn && <button className="back" onClick={onReturn}>↓ 回到这道题</button>}</div>;
  })}</div>;
}

function ExamTraining({ set, answers, onAnswer, onReset, onLocate }: { set: ExamSet; answers: Record<string, number>; onAnswer: (id: string, answer: number) => void; onReset: () => void; onLocate: (evidence: { passageIndex: number; quote: string }, questionId: string) => void }) {
  const questions = examPractice[set.id] ?? [];
  const answered = questions.filter((question) => answers[question.id] !== undefined).length;
  const correct = questions.filter((question) => answers[question.id] === question.correctIndex).length;
  const [resetRequested, setResetRequested] = useState(false);
  useEffect(() => setResetRequested(false), [set.id]);
  return <aside className="exam-practice" id="exam-training" tabIndex={-1} aria-label="自编配套训练"><p className="eyebrow">练读 · 练证 · 练辨</p><h2>读懂这一组</h2><p>本项目自编，非原卷题。每次选择后可核对解释，并回原文寻找依据；允许重试。</p><div className="exam-progress" role="status"><span>已作答 {answered} / {questions.length}</span><span>当前答对 {correct} / {questions.length}</span></div>{questions.map((question, index) => {
    const answer = answers[question.id];
    const ordered = orderOptions(question.options, question.correctIndex, question.id);
    return <section className="exam-question" key={question.id} id={`question-${question.id}`} tabIndex={-1}><p className="resource-meta">0{index + 1} / {question.skill}</p><h3>{question.prompt}</h3><div className="exam-options">{ordered.options.map((option, position) => { const originalIndex = question.options.indexOf(option); return <button key={option} className={answer === originalIndex ? "selected" : ""} aria-pressed={answer === originalIndex} onClick={() => onAnswer(question.id, originalIndex)}><span>{String.fromCharCode(65 + position)}.</span> {option}</button>; })}</div>{answer !== undefined && <div className="exam-feedback" role="status"><strong>{answer === question.correctIndex ? "判断正确" : "再对照一下原文"}</strong><p>{question.explanation}</p><blockquote>{question.evidence.quote}</blockquote><button className="outline-button" onClick={() => onLocate(question.evidence, question.id)}>↑ 到选文 {question.evidence.passageIndex + 1} 查看依据</button></div>}</section>;
  })}{answered > 0 && <div className="resource-actions">{!resetRequested ? <button className="back" onClick={() => setResetRequested(true)}>重新做这组自编题</button> : <><p>只清除本组配套题答案，收藏与手记保留。</p><button className="outline-button" onClick={() => { onReset(); setResetRequested(false); }}>确认重新练习</button><button className="back" onClick={() => setResetRequested(false)}>取消</button></>}</div>}{answered === questions.length && questions.length > 0 && <p className="resource-source">本组练读已完成。试着不看解析，在手记中写出一条“结论 + 原文依据”，再去原题入口检验迁移。这里的答对数不是原卷考试成绩。</p>}</aside>;
}
