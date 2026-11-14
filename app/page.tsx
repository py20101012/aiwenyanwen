"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { articles, type Article, type WordNote } from "@/lib/content";
import { orderOptions } from "@/lib/option-order";
import { levels } from "@/lib/curriculum";
import { Study } from "@/app/study";
import { MethodLab } from "@/app/method-lab";
import { ResourceLibrary } from "@/app/resources";
import { LearningPlay } from "@/app/learning-play";
import { STORAGE_KEY, emptyArticle, emptyProgress, emptyWord, restoreProgressWithReport, serializeProgress, type ArticleProgress, type Progress, type View, type WordProgress } from "@/lib/progress";

export default function Home() {
  const [progress, setProgress] = useState<Progress>(() => emptyProgress(articles));
  const [ready, setReady] = useState(false);
  const [storageFailed, setStorageFailed] = useState(false);
  const [storageReadBlocked, setStorageReadBlocked] = useState(false);
  const [clearRequested, setClearRequested] = useState(false);
  const [recoveryMessage, setRecoveryMessage] = useState("");
  const [unreadableBackup, setUnreadableBackup] = useState<string | null>(null);
  const [upgradeBackup, setUpgradeBackup] = useState<string | null>(null);
  const [externalUpdate, setExternalUpdate] = useState(false);
  const lastStored = useRef<string | null>(null);
  const { view } = progress;
  const article = articles.find((item) => item.id === progress.articleId) ?? articles[0];
  const entry = progress.entries[article.id] ?? emptyArticle();
  const selectedNote = article.notes.find((note) => note.id === entry.selectedNoteId) ?? null;
  const word = selectedNote ? entry.words[selectedNote.id] ?? emptyWord() : emptyWord();
  const answers = entry.answers;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      lastStored.current = raw;
      const restored = restoreProgressWithReport(raw, articles);
      setProgress(restored.progress);
      if (restored.status !== "restored" && restored.status !== "empty") setRecoveryMessage(restored.message);
      // 不把损坏或未来版本的原串覆盖成空进度，先让用户留存底稿。
      if (raw !== null && !restored.canRestore) setUnreadableBackup(raw);
      if (raw !== null && restored.canRestore && restored.status === "migrated") {
        setUpgradeBackup(raw);
        try {
          const key = `${STORAGE_KEY}-recovery-${Date.now()}`;
          localStorage.setItem(key, raw);
          localStorage.setItem(`${STORAGE_KEY}-recovery-latest`, key);
        } catch {
          setUnreadableBackup(raw);
          setRecoveryMessage("课程已更新，但浏览器未能保存升级前备份。自动保存已暂停，请先复制旧记录另存。");
        }
      } else {
        const key = localStorage.getItem(`${STORAGE_KEY}-recovery-latest`);
        if (key?.startsWith(`${STORAGE_KEY}-recovery-`)) setUpgradeBackup(localStorage.getItem(key));
      }
    }
    catch { setStorageFailed(true); setStorageReadBlocked(true); }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready || unreadableBackup !== null || externalUpdate || storageReadBlocked) return;
    try {
      if (localStorage.getItem(STORAGE_KEY) !== lastStored.current) { setExternalUpdate(true); return; }
      const serialized = serializeProgress(progress, articles);
      localStorage.setItem(STORAGE_KEY, serialized); lastStored.current = serialized; setStorageFailed(false);
    }
    catch { setStorageFailed(true); }
  }, [progress, ready, unreadableBackup, externalUpdate, storageReadBlocked]);

  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if ((event.key === STORAGE_KEY || event.key === null) && event.storageArea === localStorage && event.newValue !== lastStored.current) setExternalUpdate(true);
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);

  const restoreConfirmed = (next: Progress) => {
    let canSave = true;
    try { lastStored.current = localStorage.getItem(STORAGE_KEY); setStorageReadBlocked(false); } catch { canSave = false; setStorageFailed(true); setStorageReadBlocked(true); }
    setProgress(next); setUnreadableBackup(null); setExternalUpdate(false);
    setRecoveryMessage(canSave ? "学习备份已恢复，自动保存已启用。" : "备份已读入当前页面，但无法访问浏览器存储；请另存备份，刷新可能丢失本次操作。");
  };

  const updateEntry = (change: (current: ArticleProgress) => ArticleProgress) => setProgress((current) => ({
    ...current, entries: { ...current.entries, [article.id]: change(current.entries[article.id] ?? emptyArticle()) },
  }));
  const updateWord = (change: (current: WordProgress) => WordProgress) => {
    if (!selectedNote) return;
    updateEntry((current) => ({ ...current, words: { ...current.words, [selectedNote.id]: change(current.words[selectedNote.id] ?? emptyWord()) } }));
  };
  const setView = (next: View) => setProgress((current) => ({
    ...current, view: next,
    entries: next === "reading" || next === "practice" || next === "result" ? { ...current.entries, [article.id]: { ...(current.entries[article.id] ?? emptyArticle()), stage: next } } : current.entries,
  }));
  const openResources = (mode: "texts" | "exams", id: string | null = null) => setProgress((current) => ({ ...current, view: mode, resources: { ...current.resources, [mode === "texts" ? "selectedTextId" : "selectedExamId"]: id } }));

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    if (ready) document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true });
  }, [view, progress.articleId, ready]);

  const chooseArticle = (next: Article, stage?: "reading" | "practice") => {
    setProgress((current) => ({ ...current, articleId: next.id, view: stage ?? current.entries[next.id]?.stage ?? "reading", entries: { ...current.entries, [next.id]: { ...(current.entries[next.id] ?? emptyArticle()), ...(stage ? { stage } : {}) } } }));
  };
  const toggleFavorite = (id: string) => setProgress((current) => ({ ...current, favorites: current.favorites.includes(id) ? current.favorites.filter((item) => item !== id) : [...current.favorites, id] }));

  const orderedQuestions = useMemo(
    () => article.questions.map((question, index) => orderOptions(question.options, question.correctIndex, `${article.id}-q${index}`)),
    [article],
  );

  const correct = useMemo(
    () => orderedQuestions.filter((question, index) => answers[index] === question.correctIndex).length,
    [answers, orderedQuestions],
  );

  return (
    <main>
      <header className="site-header">
        <button className="brand" onClick={() => setView("library")} aria-label="回到文章列表">
          <span className="brand-mark">文</span><span>文言小径</span>
        </button>
        <nav className="main-nav" aria-label="主导航"><button aria-current={view === "library" ? "page" : undefined} onClick={() => setView("library")}>学习书房</button><button aria-current={view === "texts" ? "page" : undefined} onClick={() => openResources("texts")}>名篇阅读</button><button aria-current={view === "exams" ? "page" : undefined} onClick={() => openResources("exams")}>真题研读</button><button aria-current={view === "play" ? "page" : undefined} onClick={() => setView("play")}>互动练习</button><button aria-current={view === "study" ? "page" : undefined} onClick={() => setView("study")}>我的学习</button></nav>
        <div className="level-pill"><span /> 四级成长 · 语境阅读</div>
      </header>

      {!ready ? <p className="content-wrap loading-progress" role="status">正在打开书签…</p> : <>
      <div className="save-status content-wrap" role="status">{unreadableBackup !== null || externalUpdate || storageReadBlocked ? "自动保存已暂停；请先处理下方记录提示。这次操作暂不保存。" : storageFailed ? "当前浏览器无法保存进度，离开或刷新后可能丢失；仍可继续学习。" : "书签自动保存在此浏览器，下次打开可以接着学。"}</div>
      {storageReadBlocked && <section className="recovery-notice content-wrap" role="alert"><h2>暂时读不到浏览器中的原记录</h2><p>为避免覆盖可能存在的旧记录，已暂停保存。仍可学习，但离开前请到“我的学习”导出本次记录；恢复浏览器存储权限后刷新，或导入备份。</p><button onClick={() => setView("study")}>去备份本次记录</button></section>}
      {externalUpdate && <section className="recovery-notice content-wrap" role="alert"><h2>另一个页面更新了学习记录</h2><p>为避免互相覆盖，这一页已暂停保存。请先去“我的学习”导出本页记录，再刷新读取最新记录；也可导入你要保留的备份。</p><button onClick={() => setView("study")}>去备份本页记录</button></section>}
      {recoveryMessage && <div className="recovery-notice content-wrap" role="status"><p>{recoveryMessage}</p>{unreadableBackup === null && <button onClick={() => setRecoveryMessage("")}>知道了</button>}</div>}
      {unreadableBackup !== null && <section className="recovery-notice content-wrap"><h2>先保留旧记录</h2><p>原始数据未被覆盖。请复制下面的内容另存，或去“我的学习”导入可用备份。只有你确认后，才会用当前进度开始保存。</p><details><summary>展开原始记录以便另存</summary><textarea aria-label="无法恢复的原始学习记录" readOnly value={unreadableBackup} rows={5} onFocus={(event) => event.target.select()} /></details><button onClick={() => { setUnreadableBackup(null); setRecoveryMessage("已按你的确认启用当前学习记录保存。"); }}>已另存旧记录，启用当前记录</button></section>}
      {upgradeBackup !== null && view === "study" && <details className="recovery-notice content-wrap"><summary>保留的升级前备份 · 可复制另存</summary><p>课程变更前的原始记录另存于此浏览器，不会随本次学习改写。它不是跨设备云备份；清理浏览器或“清除全部记录”会一并移除。</p><textarea aria-label="升级前学习备份" readOnly value={upgradeBackup} rows={4} onFocus={(event) => event.target.select()} /></details>}
      {view === "library" && <Library onSelect={chooseArticle} progress={progress} onFavorite={toggleFavorite} onWarmup={(warmup) => setProgress((current) => ({ ...current, warmup }))} onResource={openResources} onPlay={() => setView("play")} />}
      {view === "play" && <LearningPlay progress={progress.resources} onOpen={openResources} onChange={change => setProgress(current => ({ ...current, resources: change(current.resources) }))} />}
      {view === "study" && <Study articles={articles} progress={progress} onSelect={chooseArticle} onChange={setProgress} onRestore={restoreConfirmed} onFavorite={toggleFavorite} onResource={openResources} onPlay={() => setView("play")} />}
      {(view === "texts" || view === "exams") && <ResourceLibrary mode={view} progress={progress.resources} onMode={openResources} onChange={(change) => setProgress((current) => ({ ...current, resources: change(current.resources) }))} />}
      {view === "reading" && (
        <Reading
          article={article}
          selectedNote={selectedNote}
          hintLevel={word.focus}
          revealed={word.revealed}
          onSelect={(note) => updateEntry((current) => ({ ...current, selectedNoteId: note.id }))}
          onReveal={() => updateWord((current) => ({ ...current, revealed: true }))}
          onPickLevel={(focus) => updateWord((current) => ({ ...current, focus }))}
          evidenceSelected={word.evidence}
          evidenceChecked={word.checked}
          transferAnswer={word.transfer}
          onToggleEvidence={(index) => updateWord((current) => ({ ...current, checked: false, transfer: null, evidence: current.evidence.includes(index) ? current.evidence.filter((item) => item !== index) : [...current.evidence, index] }))}
          onCheckEvidence={() => updateWord((current) => ({ ...current, checked: true }))}
          onTransferAnswer={(transfer) => updateWord((current) => ({ ...current, transfer }))}
          trail={entry}
          onTrail={(change) => updateEntry((current) => ({ ...current, ...change }))}
          onPractice={() => setView("practice")}
          onBack={() => setView("library")}
        />
      )}
      {view === "practice" && (
        <Practice
          article={article}
          answers={answers}
          onAnswer={(questionIndex, answerIndex) => updateEntry((current) => ({ ...current, completed: false, answers: { ...current.answers, [questionIndex]: answerIndex } }))}
          onFinish={() => { updateEntry((current) => ({ ...current, completed: true })); setView("result"); }}
          onBack={() => setView("reading")}
        />
      )}
      {view === "result" && <Result article={article} correct={correct} entry={entry} onAgain={() => setView("reading")} onLibrary={() => setView("library")} />}
      </>}

      <footer className="site-footer">
        <p>文言小径 · 从语境出发，与古人相遇。四级课程、名篇阅读、真题研读；部分篇目重叠，不合计为独立篇目总数。</p>
        <p>课程分级沿用提供的材料；配套提示与自编题待教师审定，不作为能力考试。原卷题答通过来源入口查阅。</p>
        <p>当前使用预设提示，不调用真实 AI，也没有账号服务。</p>
        <p>进度仅存于当前浏览器，不上传、不跨设备同步；清除浏览器数据会删除书签。</p>
        {ready && <button className="clear-progress" onClick={() => setClearRequested(true)}>清除本机学习记录</button>}
        {clearRequested && <div className="confirm-panel" role="alert"><p>将清除本机全部阅读、练习、手记、收藏和复习记录（包括旧记录及升级前备份）。未导出备份则无法恢复。</p><div className="backup-actions"><button onClick={() => setClearRequested(false)}>取消清除</button><button onClick={() => {
          try { for (const key of Object.keys(localStorage)) if (key.startsWith(`${STORAGE_KEY}-recovery-`)) localStorage.removeItem(key); lastStored.current = localStorage.getItem(STORAGE_KEY); } catch { setStorageFailed(true); }
          setProgress(emptyProgress(articles)); setUpgradeBackup(null); setUnreadableBackup(null); setExternalUpdate(false); setRecoveryMessage(""); setClearRequested(false);
        }}>确认清除全部记录</button></div></div>}
      </footer>
    </main>
  );
}

function Library({ onSelect, progress, onWarmup, onFavorite, onResource, onPlay }: { onSelect: (article: Article) => void; progress: Progress; onWarmup: (warmup: Progress["warmup"]) => void; onFavorite: (id: string) => void; onResource: (mode: "texts" | "exams") => void; onPlay: () => void }) {
  const [level, setLevel] = useState("all");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const filtered = articles.filter((article) => (level === "all" || (level === "classics" ? !article.level : article.level === Number(level))) &&
    `${article.title}${article.summary}${article.notes.map((note) => note.term).join("")}`.includes(query.trim()) &&
    (status === "all" || (status === "saved" ? progress.favorites.includes(article.id) : status === "complete" ? progress.entries[article.id]?.completed : status === "active" ? progress.entries[article.id] && !progress.entries[article.id].completed : !progress.entries[article.id])));
  const pageCount = Math.ceil(filtered.length / 12);
  const currentPage = Math.min(page, Math.max(pageCount - 1, 0));
  const recommended = articles.find((item) => item.id === progress.articleId && progress.entries[item.id] && !progress.entries[item.id].completed) ?? articles.find((item) => !progress.entries[item.id]?.completed) ?? articles[0];
  const selectLevel = (value: string) => { setLevel(value); setPage(0); setQuery(""); setStatus("all"); };
  return <>
    <section className="hero">
      <div className="hero-content"><p className="eyebrow">一间书房，一条通往古人的小径</p>
      <h1 tabIndex={-1}>读古文，<br /><em>见天地。</em></h1>
      <p className="hero-copy">不急着背答案。读见字词里的画面，找到理解的依据，让千年前的文字，与今天的你相遇。</p>
      <button className="hero-action" onClick={() => onSelect(recommended)}>{progress.entries[recommended.id] ? "继续学习" : "开始这一程"} · {recommended.title} <span>→</span></button>
      <div className="hero-stats"><div><strong>04</strong><span>梯度境界</span></div><div><strong>84</strong><span>名篇选读</span></div><div><strong>17</strong><span>真题阅读组</span></div></div></div>
      <div className="hero-art"><img src="/study-landscape.svg" alt="打开的书卷化作青绿山水，一条小径通向山间书院" width={620} height={440} /></div>
    </section>
    <section className="content-wrap library">
      <div className="resource-doors"><button className="resource-door" onClick={() => onResource("texts")}><span className="door-no">阅</span><div className="door-copy"><p>THE CLASSICS / 名篇讲读</p><h3>不只读原文，一起想明白。</h3><p>84 篇逐篇导学 · 猜读、找证据、换境迁移</p></div><span className="door-link">进入讲读 ↗</span></button><button className="resource-door" onClick={() => onResource("exams")}><span className="door-no">证</span><div className="door-copy"><p>READ & REASON / 真题研读</p><h3>把判断的每一步，说清楚。</h3><p>34 则选文 · 51 道自编题的证据链与迁移讲练</p></div><span className="door-link">循文找证 ↗</span></button></div>
      <button className="play-door" onClick={onPlay}><span className="play-door-seal" aria-hidden="true">拾</span><span><small>新开一席 · 互动练习</small><strong>拾起一个知识，换个语境试试。</strong><span>回忆翻卡 → 核对积累 → 换境迁移；不计时，可以慢慢想。</span></span><span aria-hidden="true">↗</span></button>
      <div className="bookmark-summary"><span>我的墨印</span><strong>{Object.values(progress.entries).filter((entry) => entry.completed).length} / {articles.length}</strong><p>完成篇后练习，留下这一程的足迹。</p></div>
      <div className="section-heading"><div><p className="eyebrow">四境之旅 · 全部开放</p><h2>一条小径，四季生长。</h2></div><span>按兴趣选，也可以循序学</span></div>
      <div className="level-path">{levels.map((item) => {
        const done = articles.filter((article) => article.level === item.id && progress.entries[article.id]?.completed).length;
        return <button key={item.id} className={level === String(item.id) ? "path-card active" : "path-card"} onClick={() => { selectLevel(String(item.id)); listRef.current?.scrollIntoView({ block: "start" }); }}><span className="path-seal">{item.seal}</span><small>LEVEL 0{item.id}</small><h3>{item.name}<em>{item.caption}</em></h3><p>{item.description}</p><progress max={25} value={done} aria-label={`${item.name}已完成 ${done} 篇`} /><span className="path-count">{done} / 25 篇 · 进入此境 →</span></button>;
      })}</div>
      <p className="source-notice">四级沿用《100篇梯度小古文全集》的原始分组，属于练习材料，未注明古籍出处。经典专区另收原「初级」文件夹中的 8 篇短文，不与四级直接等同。</p>
      <details className="warmup-fold"><summary>第一次来？先用三道热身题，认识语境读法 <span>展开 ↓</span></summary><MicroGate warmup={progress.warmup} onChange={onWarmup} /></details>
      <MethodLab />
      <div ref={listRef} className="section-heading" id="bookshelf"><div><p className="eyebrow">篇目书房</p><h2>今天点亮哪一段故事？</h2></div><span role="status">找到 {filtered.length} 篇</span></div>
      <div className="library-tools"><div className="filter-tabs" aria-label="材料分组">{[["all", "全部"], ...levels.map((item) => [String(item.id), `L${item.id} ${item.name}`]), ["classics", "经典短篇"]].map(([value, label]) => <button key={value} aria-pressed={level === value} className={level === value ? "active" : ""} onClick={() => selectLevel(value)}>{label}</button>)}</div><div className="search-row"><label><span>搜索篇目或字词</span><input type="search" placeholder="试试「诚信」「春」或「遂」" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} /></label><label><span>学习状态</span><select value={status} onChange={(event) => { setStatus(event.target.value); setPage(0); }}><option value="all">全部状态</option><option value="new">尚未开始</option><option value="active">正在学习</option><option value="complete">已完成练习</option><option value="saved">我的收藏</option></select></label></div></div>
      {!filtered.length && <div className="empty-state"><h3>这次没有找到篇目</h3><p>可以换个关键词，或清除分组与状态限制。</p><button className="outline-button" onClick={() => selectLevel("all")}>重置筛选</button></div>}
      <div className="article-grid">
        {filtered.slice(currentPage * 12, currentPage * 12 + 12).map((article) => <article className="book-card" key={article.id}>
          <button className="article-card" onClick={() => onSelect(article)}><span className="article-no">{article.sourceNumber ? String(article.sourceNumber).padStart(3, "0") : "典"} · {article.levelLabel ?? "经典短篇"}</span><span className="card-arrow">↗</span>
            {progress.entries[article.id] && <span className="reading-badge">{progress.entries[article.id].completed ? "已完成 · 再温习" : "已有书签 · 继续学习"}</span>}
            <p className="article-theme">{article.theme}</p><h3>{article.title}</h3><small>{article.level ? "梯度练习材料 · 教学草案" : article.author}</small><p className="card-mission">{article.mission}</p><div><span>约 {article.minutes} 分钟</span><span>{article.questions.length} 道练习</span></div>
          </button><button className="favorite-button" aria-label={`${progress.favorites.includes(article.id) ? "取消收藏" : "收藏"}${article.title}`} aria-pressed={progress.favorites.includes(article.id)} onClick={() => onFavorite(article.id)}>{progress.favorites.includes(article.id) ? "★ 已收藏" : "☆ 收藏"}</button>
        </article>)}
      </div>
      {pageCount > 1 && <div className="pagination"><button disabled={currentPage === 0} onClick={() => { setPage(currentPage - 1); listRef.current?.scrollIntoView({ block: "start" }); }}>← 上一页</button><span>第 {currentPage + 1} / {pageCount} 页</span><button disabled={currentPage + 1 === pageCount} onClick={() => { setPage(currentPage + 1); listRef.current?.scrollIntoView({ block: "start" }); }}>下一页 →</button></div>}
    </section>
  </>;
}

function MicroGate({ warmup, onChange }: { warmup: Progress["warmup"]; onChange: (value: Progress["warmup"]) => void }) {
  const { step, picked } = warmup;
  const gates = [
    { label: "看画面", title: "看见画面", text: "汝前行，我后行。", question: "“行”最接近什么？", options: ["走", "说", "看"], answer: 0, cue: "“前”“后”把两个人走路的画面排出来了。" },
    { label: "找对应", title: "发现对应", text: "日则有日，夜则有月。", question: "白天与夜晚分别对应什么？", options: ["日与月", "月与星", "风与雨"], answer: 0, cue: "句子左右位置相对，结构本身就是线索。" },
    { label: "放语境", title: "放回语境", text: "兔走触株，折颈而死。", question: "“走”在这里更可能表示？", options: ["跑", "离开", "行走"], answer: 0, cue: "古文中“走”常表示跑；撞上树桩的结果也能帮助核对这个意思。语境提供支持，不是只凭结果就能证明唯一词义。" },
  ];
  const gate = gates[step];
  const right = picked === gate.answer;
  const advance = () => onChange({ picked: null, step: Math.min(step + 1, gates.length - 1) });

  return <section className="micro-gate">
    <div className="micro-copy"><p className="eyebrow">先热热身 · 三关读法</p><h2>先用一句话，<em>练出找线索的眼睛。</em></h2><p>初级不急着读长篇。每一关只多一点信息，学会用已知推未知。</p></div>
    <div className="micro-play" key={step}>
      <div className="micro-steps">{gates.map((item, index) => <span key={item.label} className={index === step ? "active" : index < step ? "done" : ""}><b>{index < step ? "✓" : `0${index + 1}`}</b>{item.label}</span>)}</div>
      <p className="micro-label">第{step + 1}关 · {gate.title}</p><blockquote>{gate.text}</blockquote><h3>{gate.question}</h3>
      <div className="micro-options">{orderOptions(gate.options, gate.answer, `warmup-${step}`).options.map((option, position) => { const index = gate.options.indexOf(option); return <button key={option} aria-pressed={picked === index} onClick={() => onChange({ step, picked: index })} className={picked === index ? "selected" : ""}>{String.fromCharCode(65 + position)}. {option}</button>; })}</div>
      {picked !== null && <div className={right ? "micro-feedback pass" : "micro-feedback retry"}><b>{right ? "找对了" : "再看一眼"}</b><span>{right ? gate.cue : "先别查答案，想一想这句话描写的画面。"}</span>{right && step < gates.length - 1 && <button onClick={advance}>下一关 →</button>}{right && step === gates.length - 1 && <em>三关完成，去读完整故事吧。</em>}</div>}
    </div>
  </section>;
}

function Reading({ article, selectedNote, hintLevel, revealed, onSelect, onReveal, onPickLevel, evidenceSelected, evidenceChecked, transferAnswer, onToggleEvidence, onCheckEvidence, onTransferAnswer, trail, onTrail, onPractice, onBack }: {
  article: Article; selectedNote: WordNote | null; hintLevel: number; revealed: boolean; onSelect: (note: WordNote) => void; onReveal: () => void; onPickLevel: (level: number) => void; evidenceSelected: number[]; evidenceChecked: boolean; transferAnswer: number | null; onToggleEvidence: (index: number) => void; onCheckEvidence: () => void; onTransferAnswer: (index: number) => void; trail: ArticleProgress; onTrail: (change: Partial<ArticleProgress>) => void; onPractice: () => void; onBack: () => void;
}) {
  const hintRef = useRef<HTMLElement>(null);
  const [textSize, setTextSize] = useState(24);
  const textRef = useRef<HTMLElement>(null);
  const lastTermRef = useRef<HTMLButtonElement | null>(null);
  const focusReadingTarget = (target: HTMLElement | null) => {
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      block: "start",
    });
  };
  const selectTerm = (note: WordNote, target: HTMLButtonElement) => {
    lastTermRef.current = target;
    onSelect(note);
    // 狭窄屏幕的提示位于文章下方，点词后直接定位，避免找不到线索。
    if (window.matchMedia("(max-width: 960px)").matches) {
      requestAnimationFrame(() => focusReadingTarget(hintRef.current));
    }
  };
  const promptNames = ["", "句中线索 · 看搭配和位置", "上下文线索 · 看照应与先后", "全文线索 · 核对整体理解"];
  const stuckOptions = ["这个词和前后怎么对应？", "这句话读不通", "不知道整篇在说什么"];
  const evidencePass = selectedNote ? evidenceSelected.length === selectedNote.evidenceAnswer.length && selectedNote.evidenceAnswer.every((index) => evidenceSelected.includes(index)) : false;
  const evidenceQuotes = selectedNote ? evidenceSelected.map((index) => selectedNote.evidenceOptions[index]).filter(Boolean) : [];
  const localContext = selectedNote ? article.paragraphs.map((paragraph) => paragraph.map((segment) => segment.text).join("")).filter((text) => text.includes(selectedNote.term)) : [];
  return <section className="reading-page content-wrap">
    <div className="reader-top"><button className="back" onClick={onBack}>← 文章列表</button><span>阅读中 · 点击金色字词获取线索</span></div>
    <div className="progress"><span /><span /><span className="off" /></div>
    <div className="reader-layout">
      <article className="text-card" ref={textRef} tabIndex={-1}>
        <div className="article-meta"><span>{article.levelLabel ?? "经典短篇"} · {article.minutes}分钟</span><span>{article.theme}</span><span className="theme-cat">{article.themeCategory}</span></div>
        <h1 tabIndex={-1}>{article.title}</h1><p className="source">{article.author}</p>
        {article.readingNotice && <p className="reading-safety">{article.readingNotice}</p>}
        <div className="reading-controls"><span>原文 · 先通读，再点词</span><div><button aria-label="减小正文字号" disabled={textSize <= 20} onClick={() => setTextSize(textSize - 2)}>字 −</button><button aria-label="增大正文字号" disabled={textSize >= 32} onClick={() => setTextSize(textSize + 2)}>字 ＋</button></div></div>
        <div className="classical-text" style={{ fontSize: textSize }}>{article.paragraphs.map((paragraph, paragraphIndex) => <p key={paragraphIndex} className={evidenceQuotes.some((quote) => paragraph.map((segment) => segment.text).join("").includes(quote)) ? "evidence-lit" : undefined}>{paragraph.map((segment, segmentIndex) => {
          const note = segment.noteId ? article.notes.find((item) => item.id === segment.noteId) : undefined;
          return note ? <button key={segmentIndex} className="term" aria-controls="word-hints" aria-pressed={selectedNote?.id === note.id} onClick={(event) => selectTerm(note, event.currentTarget)}>{segment.text}</button> : <span key={segmentIndex}>{segment.text}</span>;
        })}</p>)}</div>
        <div className="word-tray" aria-label="本篇全部词句">{article.notes.map((note) => <button key={note.id} className="term" aria-pressed={selectedNote?.id === note.id} onClick={(event) => selectTerm(note, event.currentTarget)}>{note.term}<small> · {note.category}</small></button>)}</div>
        <div className="reading-tip"><span>✦</span><p><b>本篇任务：{article.mission}</b> 有不认识的字可以先跳过，先把整句读通；金色字词不会马上告诉你答案，先找线索，再收进证据匣。<em className="ladder">字不离词，词不离句，句不离段，段不离文。</em></p></div>
        <ReadingCompass article={article} />
        <YinYangTrail article={article} trail={trail} onChange={onTrail} key={article.id} />
        <details className="reflection-panel"><summary>我的解读手记 · 把画面、依据和整体连起来</summary><p>自选书写练习，不自动判分。每格最多 1000 字，随本篇进度保存在此浏览器。</p>{([
          ["scene", "① 感受画面", "只用原文给出的内容，写一写你看到的景物、动作或人物处境。不要添入原文未写的细节。"],
          ["reasoning", "② 说清依据", `我把“${article.notes.find((note) => note.category === "推理")?.term}”理解为……，因为原文写……`],
          ["whole", "③ 联系整体", "把本篇的事实（阳）和理解（阴）连起来。这个解释能照应全篇吗？有没有原文不足以证明的地方？"],
        ] as const).map(([key, title, hint]) => <label key={key}><strong>{title}</strong><span>{hint}</span><textarea value={trail.reflection[key]} maxLength={1000} rows={3} onChange={(event) => onTrail({ reflection: { ...trail.reflection, [key]: event.target.value } })} /><small>{trail.reflection[key].length} / 1000</small></label>)}<p>写完后可展开“读后罗盘”对照。上面的三步是本版的练习组织方式，不代表已完整实现老师图谱中的全部层次。</p></details>
        <button className="primary-button" onClick={onPractice}>我读完了，去练一练 <span>→</span></button>
      </article>
      <aside id="word-hints" ref={hintRef} tabIndex={-1} className="hint-card" aria-label="字词语境提示" aria-live="polite">
        {selectedNote && <button className="return-to-text" onClick={() => focusReadingTarget(lastTermRef.current ?? textRef.current?.querySelector<HTMLButtonElement>('.term[aria-pressed="true"]') ?? null)}>↑ 回到原文字词</button>}
        {selectedNote ? <>
          <div className="hint-head"><div><span>正在理解</span><h2>“{selectedNote.term}”</h2></div><span className={`tag ${selectedNote.category === "积累" ? "memory" : "reason"}`}>{selectedNote.category}</span></div>
          <details className="local-context"><summary>随时对照：这个词所在的原文</summary>{localContext.map((text) => <blockquote key={text}>{text}</blockquote>)}</details>
          <div className="context-rail" aria-label="线索所在范围"><span className={hintLevel === 1 ? "lit" : ""}>句中</span><i /><span className={hintLevel === 2 ? "lit" : ""}>上下文</span><i /><span className={hintLevel === 3 ? "lit" : ""}>全文</span></div>
          <div className="stuck-picker"><p>我卡在哪里？</p><div>{stuckOptions.map((item, index) => <button key={item} type="button" className={hintLevel === index + 1 ? "stuck-chip active" : "stuck-chip"} onClick={() => onPickLevel(index + 1)}>{item}</button>)}</div></div>
          <p className="clue-intro">三个尺度一起看，线索够用就可以作判断，不必机械逐层升级。“积累 / 推理”是本次任务的侧重点，不是字词的永久分类；语境任务包括定位、关系核对和推断，并非都要猜隐藏含义。</p>
          <div className="parallel-clues">{selectedNote.prompts.map((prompt, index) => <div className={hintLevel === index + 1 ? "clue focused" : "clue"} key={prompt}><p>{promptNames[index + 1]}</p><h3>{prompt}</h3></div>)}</div>
          {!revealed ? <button className="outline-button" onClick={onReveal}>我已尝试，核对释义 <span>→</span></button> : <>
            <div className="answer"><p>释义核对</p><strong>{selectedNote.finalMeaning}</strong><small>接下来，区分词义积累、原文定位与需要推断的关系。</small></div>
            <div className="evidence-box"><p className="mission-label">证据匣 · 小任务</p><h3>{selectedNote.evidencePrompt}</h3>
              {orderOptions(selectedNote.evidenceOptions, 0, `${article.id}-${selectedNote.id}-evidence`).options.map((option) => { const index = selectedNote.evidenceOptions.indexOf(option); return <button key={option} aria-pressed={evidenceSelected.includes(index)} onClick={() => onToggleEvidence(index)} className={evidenceSelected.includes(index) ? "evidence-choice chosen" : "evidence-choice"}><i>{evidenceSelected.includes(index) ? "✓" : "＋"}</i>{option}</button>; })}
              <button className="evidence-check" disabled={!evidenceSelected.length} onClick={onCheckEvidence}>核对我的证据</button>
              {evidenceSelected.length > 0 && <button className="evidence-locate" onClick={() => focusReadingTarget(textRef.current)}>↑ 回原文对照所选证据</button>}
              <small className="evidence-help">原文中能直接匹配的所选文字所在段落会加底色。底色只表示你选了它，不代表答案正确。</small>
              {evidenceChecked && <p role="status" className={evidencePass ? "evidence-feedback pass" : "evidence-feedback retry"}>{evidencePass ? "核对正确。请继续结合常见用法和上下文检查解释；定位到原句，不等于已经证明词义。" : "再核对题目要求：是在定位原句，还是判断两处内容的关系？回原文检查后再试。"}</p>}
            </div>
            {evidenceChecked && evidencePass && <div className="transfer-box"><p className="mission-label">举一反三 · 迁移关</p><blockquote>{selectedNote.transfer.text}</blockquote><small className="transfer-source">{selectedNote.transfer.source ?? "自拟练习语境，非古籍引文"}</small><h3>{selectedNote.transfer.question}</h3>{orderOptions(selectedNote.transfer.options, selectedNote.transfer.answer, `${article.id}-${selectedNote.id}-transfer`).options.map((option, position) => { const index = selectedNote.transfer.options.indexOf(option); return <button aria-pressed={transferAnswer === index} className={transferAnswer === index ? "transfer-choice selected" : "transfer-choice"} key={option} onClick={() => onTransferAnswer(index)}><span>{String.fromCharCode(65 + position)}</span>{option}</button>; })}{transferAnswer !== null && <p className={transferAnswer === selectedNote.transfer.answer ? "evidence-feedback pass" : "evidence-feedback retry"}>{transferAnswer === selectedNote.transfer.answer ? `答对了：${selectedNote.transfer.reason}` : "先回到这句话的前后线索，再试一次。"}</p>}</div>}
          </>}
        </> : <div className="hint-empty idle"><span>◌</span><h3>点击文中的金色字词</h3><p>我们会从句子、上下文和全文，陪你一起找到意思。</p></div>}
      </aside>
    </div>
  </section>;
}

function YinYangTrail({ article, trail, onChange }: { article: Article; trail: ArticleProgress; onChange: (change: Partial<ArticleProgress>) => void }) {
  const { facts, factsChecked: checked, conclusion } = trail;
  const factReady = facts.length === article.compass.yang.length;
  const setChecked = (factsChecked: boolean) => onChange({ factsChecked });
  const setConclusion = (conclusion: number) => onChange({ conclusion });
  // 按稳定篇目 ID 排列；新增/重排课程不会改变已经保存的选项含义。
  const insight = useMemo(() => orderOptions([article.compass.yin[0], ...article.compass.yinDecoys], 0, `${article.id}-insight`), [article]);
  const chosenFacts = [...facts].sort((left, right) => left - right).map((index) => article.compass.yang[index]);
  const toggle = (index: number) => onChange({ factsChecked: false, conclusion: null, facts: facts.includes(index) ? facts.filter((item) => item !== index) : [...facts, index] });
  return <section className="yin-yang-trail">
    <div className="trail-heading"><div><p className="eyebrow">证据推理 · 阴阳一线</p><h2>先看见“阳”，再说出“阴”</h2></div><span>事实 ≠ 结论</span></div>
    <p className="trail-intro">这一步先核对景物、行动和处境，再判断它们支持怎样的感受、道理或人物理解。“阴”也可能由原文直接写明，并不等于没写出来的内容；不要强找隐藏情绪。下列是事实摘记，请逐条与原文核对。</p>
    <div className="trail-grid">
      <div className="trail-side yang-side"><p><b>阳</b> 内容与处境</p><h3>逐条核对这些事实摘记</h3>{article.compass.yang.map((fact, index) => <button key={fact} aria-pressed={facts.includes(index)} onClick={() => toggle(index)} className={facts.includes(index) ? "fact-choice chosen" : "fact-choice"}><i>{facts.includes(index) ? "✓" : "＋"}</i>{fact}</button>)}<button className="fact-check" disabled={!factReady} onClick={() => setChecked(true)}>已核对，尝试作解释</button></div>
      <div className="trail-arrow" aria-hidden="true"><span>证据</span>→<span>推理</span></div>
      <div className="trail-side yin-side"><p><b>阴</b> 深层理解</p><h3>这些事实更支持哪一种理解？</h3>{checked ? <>{insight.options.map((item, index) => <button key={item} onClick={() => setConclusion(index)} className={conclusion === index ? "insight-choice selected" : "insight-choice"}><i>{String.fromCharCode(65 + index)}</i>{item}</button>)}{conclusion !== null && <div className={conclusion === insight.correctIndex ? "insight-feedback pass" : "insight-feedback retry"}>{conclusion === insight.correctIndex ? `推理有据：你选了“${chosenFacts.join("”“")}”，这些内容支持这样的理解：${article.compass.yin[0]}。` : "这个判断没有被原文事实充分支持。再回到左侧，核对原文写了什么。"}</div>}</> : <div className="yin-empty">先把左侧每条证据都与原文核对，收齐后再作判断。</div>}</div>
    </div>
  </section>;
}

function ReadingCompass({ article }: { article: Article }) {
  const items = [
    { title: "不变量", subtitle: "本篇可积累的常见知识与方法", className: "stable", entries: article.compass.stable },
    { title: "变量", subtitle: "这一次要放回语境判断", className: "variable", entries: article.compass.variable },
    { title: "阳", subtitle: "原文中能够看见的事实", className: "yang", entries: article.compass.yang },
    { title: "阴", subtitle: "有依据的感受、道理或人物理解", className: "yin", entries: article.compass.yin },
  ];
  return <details className="reading-compass">
    <summary><span>读后罗盘</span><b>先尝试，再展开核对理解</b><i>⌄</i></summary>
    <p className="compass-intro">不变量与变量关注“什么可迁移、什么需当下判断”；阳与阴关注“具体内容与其表达的理解”，是两个维度。“不变量”还包括可复用的结构和方法，不是永久固定词义。“阴”可能直接写出，也可能需要推断，都要有文本支持。</p>
    <div className="compass-grid">{items.map((item) => <section className={`compass-card ${item.className}`} key={item.title}><h3>{item.title}</h3><small>{item.subtitle}</small><ul>{item.entries.map((entry) => <li key={entry}>{entry}</li>)}</ul></section>)}</div>
  </details>;
}

function Practice({ article, answers, onAnswer, onFinish, onBack }: { article: Article; answers: Record<number, number>; onAnswer: (q: number, answer: number) => void; onFinish: () => void; onBack: () => void }) {
  const complete = Object.keys(answers).length === article.questions.length;
  const orderedQuestions = useMemo(
    () => article.questions.map((question, index) => orderOptions(question.options, question.correctIndex, `${article.id}-q${index}`)),
    [article],
  );
  return <section className="practice-page content-wrap">
    <div className="reader-top"><button className="back" onClick={onBack}>← 回到阅读</button><span>小练习 · {Object.keys(answers).length}/{article.questions.length}</span></div>
    <div className="progress"><span /><span /><span /></div>
    <div className="practice-heading"><p className="eyebrow">读完再练，记得更牢</p><h1 tabIndex={-1}>用线索回答这 {article.questions.length} 道题</h1><p>选完即可查看理由，也可以回到原文修正判断。这是练习，不是等级考试。</p></div>
    <details className="practice-source"><summary>带着原文做题 · 展开《{article.title}》</summary>{article.paragraphs.map((paragraph, index) => <p key={index}>{paragraph.map((segment) => segment.text).join("")}</p>)}</details>
    <div className="question-list">{article.questions.map((question, questionIndex) => <section className="question" key={question.question}>
      <span className="question-no">0{questionIndex + 1}</span><h2>{question.question}</h2>
      <div className="options">{orderedQuestions[questionIndex].options.map((option, optionIndex) => <button key={option} aria-pressed={answers[questionIndex] === optionIndex} onClick={() => onAnswer(questionIndex, optionIndex)} className={answers[questionIndex] === optionIndex ? "selected" : ""}><i>{String.fromCharCode(65 + optionIndex)}</i>{option}</button>)}</div>
      {answers[questionIndex] !== undefined && <p className={`feedback ${answers[questionIndex] === orderedQuestions[questionIndex].correctIndex ? "correct" : "wrong"}`}>{answers[questionIndex] === orderedQuestions[questionIndex].correctIndex ? "答对了。" : "再想想。"} {question.explanation}</p>}
    </section>)}</div>
    <button className="primary-button finish" disabled={!complete} onClick={onFinish}>查看今天的收获 <span>→</span></button>
  </section>;
}

function Result({ article, correct, entry, onAgain, onLibrary }: { article: Article; correct: number; entry: ArticleProgress; onAgain: () => void; onLibrary: () => void }) {
  const memory = article.notes.filter((note) => note.category === "积累");
  const reason = article.notes.filter((note) => note.category === "推理");
  const evidenceDone = article.notes.filter((note) => { const word = entry.words[note.id]; return word?.checked && word.evidence.length === note.evidenceAnswer.length && note.evidenceAnswer.every((index) => word.evidence.includes(index)); }).length;
  const transferDone = article.notes.filter((note) => entry.words[note.id]?.transfer === note.transfer.answer).length;
  return <section className="result-page content-wrap">
    <div className="celebrate">✦</div><p className="eyebrow">《{article.title}》篇后练习已完成</p><h1 tabIndex={-1}>把这一次尝试，<br /><em>变成下一次的线索。</em></h1>
    <div className="score"><strong>{correct}<small> / {article.questions.length}</small></strong><span>练习正确</span></div>
    <p className="result-checkpoint">本篇证据核对 {evidenceDone} / {article.notes.length} · 迁移答对 {transferDone} / {article.notes.length}。{correct < article.questions.length ? "仍有篇后题待订正，可在“我的学习”查看错题。" : "篇后题已答对，可以继续用新语境检查理解。"} 完成练习、看过释义，不等于已经掌握。</p>
    <div className="learning-grid">
      <section className="learning-card"><span className="icon memory-icon">积</span><p>今天需要积累的</p><h2>这些词值得记住</h2>{memory.map((note) => <div className="word-row" key={note.id}><b>{note.term}</b><span>{note.finalMeaning}</span></div>)}</section>
      <section className="learning-card"><span className="icon reason-icon">悟</span><p>本篇的语境理解与推理</p><h2>这些词要放进语境</h2>{reason.map((note) => <div className="word-row wrap-row" key={note.id}><b>{note.term}</b><span>{note.finalMeaning}</span><small className="other-context">换一个语境：{note.transfer.text}（{note.transfer.source ?? "自拟练习"}）</small></div>)}<small>包含定位、关系核对与推断；并非每句都需要寻找隐藏含义。</small></section>
    </div>
    <div className="result-actions"><button className="outline-button" onClick={onAgain}>再读一遍</button><button className="primary-button" onClick={onLibrary}>选择下一篇 <span>→</span></button></div>
  </section>;
}
