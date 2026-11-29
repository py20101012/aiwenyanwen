"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { articles, type Article, type WordNote } from "@/lib/content";
import { orderOptions } from "@/lib/option-order";
import { levels } from "@/lib/curriculum";
import { LearningNoteContext, LearningNoteEditor, type NotebookDrafts } from "@/app/learning-note-editor";
import { saveLearningNote, type NoteSource } from "@/lib/learning-notes";
import { Study, type StudySection } from "@/app/study";
import { SiteNavigation } from "@/app/site-navigation";
import { courseClues, type ReviewTarget } from "@/lib/mistake-notebook";
import { recordTermActivity } from "@/lib/term-activity";
import { MethodLab } from "@/app/method-lab";
import { ResourceLibrary } from "@/app/resources";
import { LearningPlay } from "@/app/learning-play";
import { AttemptChoice } from "@/app/attempt-choice";
import { NextLearningStep } from "@/app/next-learning-step";
import { CourseTransfer, WordTransferExercise } from "@/app/course-transfer";
import { LearningMilestone } from "@/app/learning-milestone";
import { CourseRoadmap, CourseRecall, ThinkingPrompt, visitLearningSection } from "@/app/course-method";
import { MAX_BACKUP_LENGTH, STORAGE_KEY, emptyArticle, emptyProgress, emptyWord, restoreProgressWithReport, serializeProgress, type ArticleProgress, type Progress, type View, type WordProgress } from "@/lib/progress";
import { emptyTraining } from "@/lib/training-progress";
import EmailAccount from "@/app/email-account";
import { emailAuthConfigured } from "@/lib/email-auth";

const GradedTraining = dynamic(() => import('./training').then(module => module.GradedTraining), {
  loading: () => <p className="content-wrap loading-progress" role="status">正在铺开分级训练册…</p>,
});

type CourseFinish = { firstCompletion: boolean; correctedQuestions: number[] };

export default function Home() {
  const [progress, replaceProgress] = useState<Progress>(() => emptyProgress(articles));
  const [courseFinish, setCourseFinish] = useState<CourseFinish | null>(null);
  const reviewTarget = useRef<ReviewTarget | null>(null);
  const studySection = useRef<{ section: StudySection; groupId?: string } | null>(null);
  const [noteTarget, setNoteTarget] = useState<NoteSource | null>(null);
  const notebookDrafts = useRef<NotebookDrafts>(new Map());
  const consumeNoteTarget = useCallback(() => setNoteTarget(null), []);
  const setProgress = (edit: Progress | ((current: Progress) => Progress)) => {
    const when = new Date();
    replaceProgress(current => recordTermActivity(current, typeof edit === "function" ? edit(current) : edit, articles, when));
  };
  const [ready, setReady] = useState(false);
  const [backupTooLarge, setBackupTooLarge] = useState(false);
  const [storageFailed, setStorageFailed] = useState(false);
  const [storageReadBlocked, setStorageReadBlocked] = useState(false);
  const [clearRequested, setClearRequested] = useState(false);
  const [recoveryMessage, setRecoveryMessage] = useState("");
  const [unreadableBackup, setUnreadableBackup] = useState<string | null>(null);
  const [upgradeBackup, setUpgradeBackup] = useState<string | null>(null);
  const [externalUpdate, setExternalUpdate] = useState(false);
  const lastStored = useRef<string | null>(null);
  const { view } = progress;
  useEffect(() => {
    if (view !== "result") setCourseFinish(null);
  }, [view]);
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
      replaceProgress(restored.progress);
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
      setBackupTooLarge(serialized.length > MAX_BACKUP_LENGTH);
      if (serialized.length > MAX_BACKUP_LENGTH) return;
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
    notebookDrafts.current.clear();
    replaceProgress(next); setUnreadableBackup(null); setExternalUpdate(false);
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
    if (noteTarget) return;
    if (view === "study" && studySection.current) {
      const id = { report: "semester-report-title", mistakes: "mistake-book-title", backup: "study-backup-title" }[studySection.current.section];
      const frame = requestAnimationFrame(() => { visitLearningSection(id); studySection.current = null; });
      return () => cancelAnimationFrame(frame);
    }
    const target = reviewTarget.current;
    if (target && ((view === 'practice' && target.source === 'course') || (view === 'exams' && target.source === 'exam'))) {
      const id = (target.source === 'course' ? 'course-question-' : 'question-') + target.questionId;
      const frame = requestAnimationFrame(() => { visitLearningSection(id); reviewTarget.current = null; });
      return () => cancelAnimationFrame(frame);
    }
    if (target?.source === 'training' && view === 'training') return;
    reviewTarget.current = null;
    window.scrollTo({ top: 0, behavior: "instant" });
    if (ready) document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true });
  }, [view, progress.articleId, ready]);

  const chooseArticle = (next: Article, stage?: "reading" | "practice") => {
    setProgress((current) => ({ ...current, articleId: next.id, view: stage ?? current.entries[next.id]?.stage ?? "reading", entries: { ...current.entries, [next.id]: { ...(current.entries[next.id] ?? emptyArticle()), ...(stage ? { stage } : {}) } } }));
  };
  const openReviewQuestion = (target: ReviewTarget) => {
    reviewTarget.current = target;
    if (target.source === 'training') setView('training');
    if (target.source === 'exam') openResources('exams', target.groupId);
    if (target.source === 'course') {
      const sourceArticle = articles.find(item => item.id === target.groupId);
      if (sourceArticle) chooseArticle(sourceArticle, 'practice');
    }
  };
  const openStudy = (section: StudySection, groupId?: string) => {
    reviewTarget.current = null;
    studySection.current = { section, groupId };
    setView("study");
  };
  const openNote = (source: NoteSource) => {
    if (source.kind === "free") return;
    reviewTarget.current = null;
    setNoteTarget(source);
    if (source.kind === "training") setView("training");
    else if (source.kind === "course") {
      const lesson = articles.find(a => a.id === source.id);
      if (lesson) chooseArticle(lesson, source.questionId === undefined ? "reading" : "practice");
    } else openResources(source.kind === "text" ? "texts" : "exams", source.id);
  };
  useEffect(() => {
    if (!noteTarget || noteTarget.questionId !== undefined || noteTarget.kind === "training") return;
    const frame = requestAnimationFrame(() => {
      if (noteTarget.kind === "course") {
        const panel = document.querySelector<HTMLDetailsElement>("#course-journal");
        if (panel) { panel.open = true; panel.querySelector("textarea")?.focus(); }
      } else document.getElementById("resource-note")?.focus();
      consumeNoteTarget();
    });
    return () => cancelAnimationFrame(frame);
  }, [noteTarget, consumeNoteTarget]);
  function writeNote(source: NoteSource, body: string) {
    const next = saveLearningNote(progress, source, body);
    if (body) {
      const size = serializeProgress(next, articles).length;
      if (size > MAX_BACKUP_LENGTH && (!backupTooLarge || size >= serializeProgress(progress, articles).length)) return false;
    }
    setProgress(current => saveLearningNote(current, source, body));
    return true;
  }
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
    <LearningNoteContext.Provider value={{ progress, drafts: notebookDrafts.current, target: noteTarget, consumeTarget: consumeNoteTarget, write: writeNote,
      temporary: storageFailed || storageReadBlocked || externalUpdate || unreadableBackup !== null }}><main>
      <header className="site-header has-column-menu">
        <button className="brand" disabled={!ready} onClick={() => setView("library")} aria-label="回到文章列表">
          <span className="brand-mark">文</span><span>文言小径</span>
        </button>
        {ready ? <SiteNavigation view={view} onNavigate={target => {
          if (target === "texts" || target === "exams") openResources(target);
          else setView(target);
        }} /> : <button type="button" className="site-navigation-toggle" disabled>菜单</button>}
        {emailAuthConfigured && <EmailAccount />}
      </header>

      {!ready ? <p className="content-wrap loading-progress" role="status">正在打开书签…</p> : <>
      <div className="save-status content-wrap" role="status">{backupTooLarge ? "当前记录超过备份容量，已保留上次成功保存的版本。请在本页缩短笔记或移除不需要的记录，恢复保存后再离开。" : unreadableBackup !== null || externalUpdate || storageReadBlocked ? "自动保存已暂停；请先处理下方记录提示。这次操作暂不保存。" : storageFailed ? "当前浏览器无法保存进度，离开或刷新后可能丢失；仍可继续学习。" : "书签自动保存在此浏览器，下次打开可以接着学。"}</div>
      {storageReadBlocked && <section className="recovery-notice content-wrap" role="alert"><h2>暂时读不到浏览器中的原记录</h2><p>为避免覆盖可能存在的旧记录，已暂停保存。仍可学习，但离开前请到“我的学习”导出本次记录；恢复浏览器存储权限后刷新，或导入备份。</p><button onClick={() => setView("study")}>去备份本次记录</button></section>}
      {externalUpdate && <section className="recovery-notice content-wrap" role="alert"><h2>另一个页面更新了学习记录</h2><p>为避免互相覆盖，这一页已暂停保存。请先去“我的学习”导出本页记录，再刷新读取最新记录；也可导入你要保留的备份。</p><button onClick={() => setView("study")}>去备份本页记录</button></section>}
      {recoveryMessage && <div className="recovery-notice content-wrap" role="status"><p>{recoveryMessage}</p>{unreadableBackup === null && <button onClick={() => setRecoveryMessage("")}>知道了</button>}</div>}
      {unreadableBackup !== null && <section className="recovery-notice content-wrap"><h2>先保留旧记录</h2><p>原始数据未被覆盖。请复制下面的内容另存，或去“我的学习”导入可用备份。只有你确认后，才会用当前进度开始保存。</p><details><summary>展开原始记录以便另存</summary><textarea aria-label="无法恢复的原始学习记录" readOnly value={unreadableBackup} rows={5} onFocus={(event) => event.target.select()} /></details><button onClick={() => { setUnreadableBackup(null); setRecoveryMessage("已按你的确认启用当前学习记录保存。"); }}>已另存旧记录，启用当前记录</button></section>}
      {upgradeBackup !== null && view === "study" && <details className="recovery-notice content-wrap"><summary>保留的升级前备份 · 可复制另存</summary><p>课程变更前的原始记录另存于此浏览器，不会随本次学习改写。它不是跨设备云备份；清理浏览器或“清除全部记录”会一并移除。</p><textarea aria-label="升级前学习备份" readOnly value={upgradeBackup} rows={4} onFocus={(event) => event.target.select()} /></details>}
      {view === "library" && <Library onSelect={chooseArticle} progress={progress} onFavorite={toggleFavorite} onWarmup={(warmup) => setProgress((current) => ({ ...current, warmup }))} onTraining={() => setView("training")} />}
      {view === "training" && <GradedTraining initialNote={noteTarget?.kind === "training" ? noteTarget : undefined} initialTarget={reviewTarget.current?.source === "training" ? reviewTarget.current : undefined} progress={progress.training ?? emptyTraining()} onChange={change => setProgress(current => ({ ...current, training: change(current.training ?? emptyTraining()) }))} onStudy={openStudy} />}
      {view === "play" && <LearningPlay progress={progress.resources} onOpen={openResources} onChange={change => setProgress(current => ({ ...current, resources: change(current.resources) }))} />}
      {view === "study" && <Study initialSection={studySection.current?.section} initialGroup={studySection.current?.groupId} onOpenNote={openNote} onReviewQuestion={openReviewQuestion} articles={articles} progress={progress} onSelect={chooseArticle} onChange={setProgress} onRestore={restoreConfirmed} onFavorite={toggleFavorite} onResource={openResources} onPlay={() => setView("play")} onTraining={() => setView("training")} />}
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
          onToggleEvidence={(index) => updateWord((current) => ({ ...current, checked: false, transfer: current.transferFromResult ? current.transfer : null, evidence: current.evidence.includes(index) ? current.evidence.filter((item) => item !== index) : [...current.evidence, index] }))}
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
          key={article.id}
          article={article}
          answers={answers}
          previouslyCompleted={entry.completed || Object.values(progress.termActivity ?? {}).some(term => term.completedCourses.includes(article.id))}
          onAnswer={(questionIndex, answerIndex) => updateEntry((current) => ({ ...current, completed: false, answers: { ...current.answers, [questionIndex]: answerIndex } }))}
          onFinish={finish => { setCourseFinish(finish); updateEntry((current) => ({ ...current, completed: true })); setView("result"); }}
          onBack={() => setView("reading")}
        />
      )}
      {view === "result" && <Result key={article.id} article={article} correct={correct} entry={entry} finish={courseFinish}
        onTransfer={(id, answer) => updateEntry(current => ({ ...current, words: { ...current.words, [id]: { ...(current.words[id] ?? emptyWord()), transfer: answer, transferFromResult: true } } }))}
        nextArticle={suggestedCourse(progress)} onNext={chooseArticle} onStudy={() => openStudy("report")}
        onCorrect={index => openReviewQuestion({ source: "course", groupId: article.id, questionId: String(index) })}
        onAgain={() => setView("reading")} onLibrary={() => setView("library")} />}
      </>}

      <footer className="site-footer">
        <p>文言小径 · 从语境出发，与古人相遇。入门短课、五级训练、名篇阅读、真题研读；篇目有重叠，不合计为独立篇目总数。</p>
        <p>课程分级沿用提供的材料；配套提示与自编题待教师审定，不作为能力考试。原卷题答通过来源入口查阅。</p>
        <p>当前使用预设提示，不调用真实 AI。{emailAuthConfigured && "邮箱登录由腾讯云认证服务提供；不登录也可学习。"}</p>
        <p>进度仅存于当前浏览器，不上传、不跨设备同步；清除浏览器数据会删除书签。</p>
        {ready && <button className="clear-progress" onClick={() => setClearRequested(true)}>清除本机学习记录</button>}
        {clearRequested && <div className="confirm-panel" role="alert"><p>将清除本机全部阅读、练习、手记、收藏和复习记录（包括旧记录及升级前备份）。未导出备份则无法恢复。</p><div className="backup-actions"><button onClick={() => setClearRequested(false)}>取消清除</button><button onClick={() => {
          try { for (const key of Object.keys(localStorage)) if (key.startsWith(`${STORAGE_KEY}-recovery-`)) localStorage.removeItem(key); lastStored.current = localStorage.getItem(STORAGE_KEY); } catch { setStorageFailed(true); }
          notebookDrafts.current.clear(); replaceProgress(emptyProgress(articles)); setUpgradeBackup(null); setUnreadableBackup(null); setExternalUpdate(false); setRecoveryMessage(""); setClearRequested(false);
        }}>确认清除全部记录</button></div></div>}
      </footer>
    </main></LearningNoteContext.Provider>
  );
}

function suggestedCourse(progress: Progress) {
  const active = (item: Article) => progress.entries[item.id] && !progress.entries[item.id].completed;
  return articles.find(item => item.id === progress.articleId && active(item))
    ?? articles.find(active)
    ?? articles.find(item => !progress.entries[item.id]?.completed);
}

function Library({ onSelect, progress, onWarmup, onFavorite, onTraining }: { onSelect: (article: Article, stage?: "reading" | "practice") => void; progress: Progress; onWarmup: (warmup: Progress["warmup"]) => void; onFavorite: (id: string) => void; onTraining: () => void }) {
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
  const suggested = suggestedCourse(progress);
  const recommended = suggested ?? articles.find(item => item.id === progress.articleId) ?? articles[0];
  const book = progress.entries[recommended.id];
  const continuePractice = Boolean(suggested && book?.stage === "practice");
  const action = !suggested ? "温习" : continuePractice ? "继续练习" : book ? "继续阅读" : "开始阅读";
  const selectLevel = (value: string) => { setLevel(value); setPage(0); setQuery(""); setStatus("all"); };
  return <>
    <section className="scholar-home-hero">
      <div className="scholar-hero-copy"><p className="scholar-hero-kicker">文言小径 · 山水之间，一卷相逢</p>
      <h1 tabIndex={-1}>读古文，<br /><em>也读懂天地。</em></h1>
      <p>{!suggested ? "你已经完成了所有篇后练习，可以任选一篇温习。" : continuePractice ? `上次已核对 ${Object.keys(book.answers).length} / ${recommended.questions.length} 题，接着做这篇的练习。` : book ? "接着读上次的短文，再用一句原文说明自己的理解。" : `先读一篇约 ${recommended.minutes} 分钟的短文，再从原句里找一条线索。`}</p>
      <button className="scholar-start-button" onClick={() => onSelect(recommended, continuePractice ? "practice" : "reading")}>{action}<span>《{recommended.title}》 →</span></button>
      <div className="scholar-hero-quote"><span>全文先行</span><i>·</i><span>循文找据</span><i>·</i><span>知新温故</span></div></div>
      <div className="scholar-hero-art"><img src="/scholar-landscape-v2.webp" alt="青绿群山与溪流之间，松下书亭中展开一卷书" width={1536} height={1024} fetchPriority="high" /><span aria-hidden="true">山水有路<br />文字有光</span></div>
    </section>
    <section className="content-wrap library">
      <button type="button" className="library-training-entry" onClick={onTraining}><span><strong>五级训练册</strong><small>选一个阅读单元，完成作答后逐题核评。</small></span><span aria-hidden="true">→</span></button>
      <div className="bookmark-summary"><span>我的墨印</span><strong>{Object.values(progress.entries).filter((entry) => entry.completed).length} / {articles.length}</strong><p>完成篇后练习，留下这一程的足迹。</p></div>
      <div className="section-heading"><div><p className="eyebrow">入门短课 · 四境之旅 · 全部开放</p><h2>一条小径，四季生长。</h2></div><span>按兴趣选，也可以循序学</span></div>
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
  const [drafting, setDrafting] = useState(false);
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
      <AttemptChoice id={`warmup-${step}`} label={gate.question} options={orderOptions(gate.options, gate.answer, `warmup-${step}`).options.map(label => ({ label, value: gate.options.indexOf(label) }))} correctValue={gate.answer} answer={picked} onConfirm={value => onChange({ step, picked: value })} onDraftChange={setDrafting} explanation={<p>{gate.cue}</p>} />
      {right && !drafting && step < gates.length - 1 && <button className="outline-button" onClick={advance}>下一关 →</button>}{right && !drafting && step === gates.length - 1 && <p>三关完成，去读完整故事吧。练习通过不等于掌握。</p>}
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
  const openWord = (note: WordNote) => { lastTermRef.current = null; onSelect(note); requestAnimationFrame(() => focusReadingTarget(hintRef.current)); };
  const hasMeaning = article.notes.some(note => trail.words[note.id]?.revealed);
  const nextWord = selectedNote ?? article.notes[0];
  return <section className="reading-page content-wrap">
    <div className="reader-top"><button className="back" onClick={onBack}>← 文章列表</button><span>阅读中 · 点击金色字词获取线索</span></div>
    <details className="course-route-menu"><summary>自由选择本篇学习环节</summary>
      <CourseRoadmap onWord={() => { if (nextWord) openWord(nextWord); }} onPractice={onPractice} />
    </details>
    <div className="reader-layout">
      <article className="text-card" id="course-original" ref={textRef} tabIndex={-1}>
        <div className="article-meta"><span>{article.levelLabel ?? "经典短篇"} · {article.minutes}分钟</span><span>{article.theme}</span><span className="theme-cat">{article.themeCategory}</span></div>
        <h1 tabIndex={-1}>{article.title}</h1><p className="source">{article.author}</p>
        {article.readingNotice && <p className="reading-safety">{article.readingNotice}</p>}
        <div className="reading-controls"><span>原文 · 先通读，再点词</span><div><button aria-label="减小正文字号" disabled={textSize <= 20} onClick={() => setTextSize(textSize - 2)}>字 −</button><button aria-label="增大正文字号" disabled={textSize >= 32} onClick={() => setTextSize(textSize + 2)}>字 ＋</button></div></div>
        <div className="classical-text" style={{ fontSize: textSize }}>{article.paragraphs.map((paragraph, paragraphIndex) => <p key={paragraphIndex} className={evidenceQuotes.some((quote) => paragraph.map((segment) => segment.text).join("").includes(quote)) ? "evidence-lit" : undefined}>{paragraph.map((segment, segmentIndex) => {
          const note = segment.noteId ? article.notes.find((item) => item.id === segment.noteId) : undefined;
          return note ? <button key={segmentIndex} className="term" aria-controls="word-hints" aria-pressed={selectedNote?.id === note.id} onClick={(event) => selectTerm(note, event.currentTarget)}>{segment.text}</button> : <span key={segmentIndex}>{segment.text}</span>;
        })}</p>)}</div>
        <NextLearningStep id="course-after-reading"
          instruction={hasMeaning || !nextWord ? "带上刚才的理解，试着回答篇后问题。" : `读完全文，猜一猜“${nextWord.term}”在这里是什么意思。`}
          action={hasMeaning || !nextWord ? "做篇后练习" : `找「${nextWord.term}」的线索`}
          onAction={hasMeaning || !nextWord ? onPractice : () => openWord(nextWord)} />
        <div className="word-tray" aria-label="本篇全部词句">{article.notes.map((note) => <button key={note.id} className="term" aria-pressed={selectedNote?.id === note.id} onClick={(event) => selectTerm(note, event.currentTarget)}>{note.term}<small> · {note.category}</small></button>)}</div>
        <div className="reading-tip"><span>✦</span><p><b>本篇任务：{article.mission}</b> 有不认识的字可以先跳过，先把整句读通；金色字词不会马上告诉你答案，先找线索，再收进证据匣。<em className="ladder">字不离词，词不离句，句不离段，段不离文。</em></p></div>
        <CourseRecall article={article} onWord={openWord} />
        <ReadingCompass article={article} />
        <details className="course-deep-reading"><summary>从情境到理解 · 核对“阳”，尝试解释“阴”</summary><YinYangTrail article={article} trail={trail} onChange={onTrail} key={article.id} /></details>
        <details className="reflection-panel" id="course-journal"><summary>学习笔记 · 我的解读手记</summary><p>自选书写练习，不自动判分。每格最多 1000 字，随本篇进度保存在此浏览器。</p>{([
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
          {!evidenceChecked && !revealed && <NextLearningStep instruction="先想一个解释，再选出能支持它的原文。拿不准时，可以读下方的句中、上下文和全文线索。" action="去选原文依据" onAction={() => visitLearningSection('course-evidence')} />}
          <details className="local-context"><summary>随时对照：这个词所在的原文</summary>{localContext.map((text) => <blockquote key={text}>{text}</blockquote>)}</details>
          <div className="context-rail" aria-label="线索所在范围"><span className={hintLevel === 1 ? "lit" : ""}>句中</span><i /><span className={hintLevel === 2 ? "lit" : ""}>上下文</span><i /><span className={hintLevel === 3 ? "lit" : ""}>全文</span></div>
          <div className="stuck-picker"><p>我卡在哪里？</p><div>{stuckOptions.map((item, index) => <button key={item} type="button" className={hintLevel === index + 1 ? "stuck-chip active" : "stuck-chip"} onClick={() => onPickLevel(index + 1)}>{item}</button>)}</div></div>
          <p className="clue-intro">三个尺度一起看，线索够用就可以作判断，不必机械逐层升级。“积累 / 推理”是本次任务的侧重点，不是字词的永久分类；语境任务包括定位、关系核对和推断，并非都要猜隐藏含义。</p>
          <div className="parallel-clues">{selectedNote.prompts.map((prompt, index) => <div className={hintLevel === index + 1 ? "clue focused" : "clue"} key={prompt}><p>{promptNames[index + 1]}</p><h3>{prompt}</h3></div>)}</div>
          <ThinkingPrompt label="先说一个猜想：我这样理解，因为……" />
            <div className="evidence-box" id="course-evidence" tabIndex={-1}><p className="mission-label">证据匣 · 小任务</p><h3>{selectedNote.evidencePrompt}</h3>
              {orderOptions(selectedNote.evidenceOptions, 0, `${article.id}-${selectedNote.id}-evidence`).options.map((option) => { const index = selectedNote.evidenceOptions.indexOf(option); return <button key={option} aria-pressed={evidenceSelected.includes(index)} onClick={() => onToggleEvidence(index)} className={evidenceSelected.includes(index) ? "evidence-choice chosen" : "evidence-choice"}><i>{evidenceSelected.includes(index) ? "✓" : "＋"}</i>{option}</button>; })}
              <button className="evidence-check" disabled={!evidenceSelected.length} onClick={onCheckEvidence}>核对我的证据</button>
              {evidenceSelected.length > 0 && <button className="evidence-locate" onClick={() => focusReadingTarget(textRef.current)}>↑ 回原文对照所选证据</button>}
              <small className="evidence-help">原文中能直接匹配的所选文字所在段落会加底色。底色只表示你选了它，不代表答案正确。</small>
              {evidenceChecked && <p role="status" className={evidencePass ? "evidence-feedback pass" : "evidence-feedback retry"}>{evidencePass ? "核对正确。请继续结合常见用法和上下文检查解释；定位到原句，不等于已经证明词义。" : "再核对题目要求：是在定位原句，还是判断两处内容的关系？回原文检查后再试。"}</p>}
            </div>
          {!revealed ? <button className={evidenceChecked ? "primary-button" : "outline-button"} onClick={onReveal}>我已尝试，核对释义 <span>→</span></button> : <>
            <div className="answer"><p>释义核对</p><strong>{selectedNote.finalMeaning}</strong><small>检验刚才的猜想：哪些来自已有积累，哪些由本篇语境支持？</small></div>
            <NextLearningStep instruction="已经核对了这个词。把你的理解用到本篇练习里。" action="做篇后练习" onAction={onPractice} />
          </>}
          {evidenceChecked && evidencePass && <div className="transfer-box"><p className="mission-label">举一反三 · 换境迁移</p><WordTransferExercise key={selectedNote.id} article={article} note={selectedNote} answer={transferAnswer} onConfirm={onTransferAnswer} /></div>}
        </> : <div className="hint-empty idle"><span>◌</span><h3>点击文中的金色字词</h3><p>我们会从句子、上下文和全文，陪你一起找到意思。</p></div>}
      </aside>
    </div>
  </section>;
}

function YinYangTrail({ article, trail, onChange }: { article: Article; trail: ArticleProgress; onChange: (change: Partial<ArticleProgress>) => void }) {
  const { facts, factsChecked: checked, conclusion } = trail;
  const factReady = facts.length > 0;
  const setChecked = (factsChecked: boolean) => onChange({ factsChecked });
  const setConclusion = (conclusion: number) => onChange({ conclusion });
  // 按稳定篇目 ID 排列；新增/重排课程不会改变已经保存的选项含义。
  const insight = useMemo(() => orderOptions([article.compass.yin[0], ...article.compass.yinDecoys], 0, `${article.id}-insight`), [article]);
  const chosenFacts = [...facts].sort((left, right) => left - right).map((index) => article.compass.yang[index]);
  const toggle = (index: number) => onChange({ factsChecked: false, conclusion: null, facts: facts.includes(index) ? facts.filter((item) => item !== index) : [...facts, index] });
  return <section className="yin-yang-trail">
    <div className="trail-heading"><div><p className="eyebrow">证据推理 · 阴阳一线</p><h2>先看见“阳”，再说出“阴”</h2></div><span>事实 ≠ 结论</span></div>
    <p className="trail-intro">选出你认为与判断有关的事实摘记，再回原文核对，不要求为了继续而全部勾选。“阴”也可能由原文直接写明，并不等于没写出来的内容；不要强找隐藏情绪。这一步记录你的自查，勾选不等于完成核对，核对过也不表示它已足以支持结论。</p>
    <div className="trail-grid">
      <div className="trail-side yang-side"><p><b>阳</b> 内容与处境</p><h3>哪些事实与判断有关？</h3>{article.compass.yang.map((fact, index) => <button key={fact} aria-pressed={facts.includes(index)} onClick={() => toggle(index)} className={facts.includes(index) ? "fact-choice chosen" : "fact-choice"}><i>{facts.includes(index) ? "✓" : "＋"}</i>{fact}</button>)}<button className="fact-check" disabled={!factReady || checked} onClick={() => setChecked(true)}>{checked ? '本轮所选已核对' : '核对所选，尝试作解释'}</button></div>
      <div className="trail-arrow" aria-hidden="true"><span>证据</span>→<span>推理</span></div>
      <div className="trail-side yin-side"><p><b>阴</b> 有依据的理解</p><h3>联系全文，哪一种理解更有依据？</h3>{checked ? <AttemptChoice id={`${article.id}-insight`} label="联系全文判断理解" options={insight.options.map((label, value) => ({ label, value }))} correctValue={insight.correctIndex} answer={conclusion} onConfirm={setConclusion} explanation={<><p>本篇导学的参考理解：{article.compass.yin[0]}</p><p>你核对了“{chosenFacts.join('”“')}”。请再回全文检查其他相关内容；选中或核对某条事实，并不自动证明结论。</p></>} /> : <div className="yin-empty">先选出相关事实并与原文核对。可以留疑，不需要全部勾选；结论仍要接受全文检验。</div>}</div>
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

function Practice({ article, answers, previouslyCompleted, onAnswer, onFinish, onBack }: { article: Article; answers: Record<number, number>; previouslyCompleted: boolean; onAnswer: (q: number, answer: number) => void; onFinish: (finish: CourseFinish) => void; onBack: () => void }) {
  const [drafts, setDrafts] = useState<Record<number, boolean>>({});
  // A fully answered old backup can predate completion history. Only claim a first finish if this visit included unfinished work.
  const canClaimFirst = useRef(!previouslyCompleted && article.questions.some((_, index) => answers[index] === undefined));
  const [correctedQuestions, setCorrectedQuestions] = useState<number[]>([]);
  const [returnQuestion, setReturnQuestion] = useState<number | null>(null);
  const [sourceParagraph, setSourceParagraph] = useState<number | null>(null);
  const paragraphs = article.paragraphs.map(parts => parts.map(part => part.text).join(""));
  const showPassage = returnQuestion !== null && answers[returnQuestion] !== undefined && !drafts[returnQuestion];
  const complete = Object.keys(answers).length === article.questions.length;
  const hasDraft = Object.values(drafts).some(Boolean);
  const draftIndex = article.questions.findIndex((_, index) => drafts[index]);
  const nextIndex = draftIndex >= 0 ? draftIndex : article.questions.findIndex((_, index) => answers[index] === undefined);
  const finish = () => {
    if (complete && !hasDraft) onFinish({ firstCompletion: canClaimFirst.current, correctedQuestions });
  };
  const goNext = () => {
    if (nextIndex >= 0) visitLearningSection(`course-question-${nextIndex}`);
    else finish();
  };
  const nextAction = nextIndex < 0 ? "查看篇后收获" : `${Object.keys(answers).length || hasDraft ? "继续" : "开始"}第 ${nextIndex + 1} 题`;
  const orderedQuestions = useMemo(
    () => article.questions.map((question, index) => orderOptions(question.options, question.correctIndex, `${article.id}-q${index}`)),
    [article],
  );
  const confirmAnswer = (index: number, answer: number) => {
    const previous = answers[index];
    if (answer !== previous) {
      const corrected = answer === orderedQuestions[index].correctIndex && previous !== undefined;
      setCorrectedQuestions(current => {
        if (corrected && !current.includes(index)) return [...current, index].sort((a, b) => a - b);
        if (!corrected && current.includes(index)) return current.filter(item => item !== index);
        return current;
      });
    }
    onAnswer(index, answer);
  };
  return <section className="practice-page content-wrap">
    <div className="reader-top"><button className="back" onClick={onBack}>← 回到阅读</button><span>小练习 · {Object.keys(answers).length}/{article.questions.length}</span></div>
    <div className="practice-heading"><p className="eyebrow">让答案带着依据</p><h1 tabIndex={-1}>用线索回答这 {article.questions.length} 道题</h1><p>先想题目在问什么，再回文找依据；选项只是草稿，主动核对后才会保存。这是练习，不是等级考试。</p></div>
    <NextLearningStep id="course-practice-next" instruction={hasDraft ? "这一题还有待核对的尝试，先把自己的判断核对好。" : complete ? "本篇每一题都已核对，现在看看哪些词要记、哪些题值得再想一遍。" : "先选出自己的判断，再核对原句和理由。"} action={nextAction} onAction={goNext} />
    <details className="course-question-menu"><summary>自由选题（已核对 {Object.keys(answers).length} / {article.questions.length}）</summary>
      <nav className="practice-question-index" aria-label="本篇练习导航">{article.questions.map((_, index) => <button key={index} data-answered={answers[index] !== undefined} onClick={() => visitLearningSection(`course-question-${index}`)}>第 {index + 1} 题 · {drafts[index] ? '待核对' : answers[index] === undefined ? '待尝试' : '已核对'}</button>)}</nav>
    </details>
    <div className="practice-reading-layout">
      <aside className="practice-source" id="practice-source" tabIndex={-1}>{returnQuestion !== null && <button className="practice-question-return" onClick={() => visitLearningSection(`course-question-${returnQuestion}`)}>回到第 {returnQuestion + 1} 题 ↓</button>}<p className="eyebrow">带着全文做题</p><h2>《{article.title}》</h2><p className="source">{article.author}</p>{article.readingNotice && <p className="reading-safety">{article.readingNotice}</p>}{paragraphs.map((paragraph, index) => <p id={'practice-paragraph-' + index} tabIndex={-1} className="practice-original-paragraph" key={index}>
        {showPassage && sourceParagraph === index ? <mark aria-label="本题相关原文段落">{paragraph}</mark> : paragraph}</p>)}</aside>
      <div className="question-list">{article.questions.map((question, questionIndex) => {
        const ordered = orderedQuestions[questionIndex];
        const related = article.notes.filter(note => question.question.includes(`“${note.term}”`) || question.question.includes(`“${note.term}`));
        const { evidence } = courseClues(article, question);
        const locate = () => {
          const paragraph = evidence && answers[questionIndex] !== undefined && !drafts[questionIndex] ? paragraphs.indexOf(evidence) : -1;
          setReturnQuestion(questionIndex);
          setSourceParagraph(paragraph >= 0 ? paragraph : null);
          visitLearningSection(paragraph >= 0 ? 'practice-paragraph-' + paragraph : 'practice-source');
        };
        const selected = answers[questionIndex] === undefined ? null : ordered.options[answers[questionIndex]];
        return <section className="question" id={`course-question-${questionIndex}`} tabIndex={-1} key={question.question}>
          <span className="question-no">0{questionIndex + 1}</span><h2>{question.question}</h2>
          <ThinkingPrompt />
          {related.length > 0 && <details className="course-question-clues"><summary>想借一点线索？调用本篇词句提示</summary>{related.map(note => <div key={note.id}><strong>“{note.term}” · 本次侧重{note.category}</strong>{note.prompts.map((prompt, i) => <p key={prompt}>{['句中', '上下文', '全文'][i]}：{prompt}</p>)}</div>)}</details>}
          <AttemptChoice id={`${article.id}-q${questionIndex}`} label={question.question} options={ordered.options.map((label, value) => ({ label, value }))} correctValue={ordered.correctIndex} answer={answers[questionIndex]} onConfirm={index => confirmAnswer(questionIndex, index)} onLocate={locate}
            onDraftChange={dirty => setDrafts(previous => previous[questionIndex] === dirty ? previous : { ...previous, [questionIndex]: dirty })}
            explanation={<ol className="answer-points"><li><b>参考判断</b>{ordered.options[ordered.correctIndex]}</li>{evidence && <li><b>回读原句</b><blockquote>{evidence}</blockquote></li>}<li><b>推断过程</b>{question.explanation}</li></ol>}
            incorrectExplanation={<ol className="answer-points"><li><b>比较两种判断</b><p>这次选的是“{selected}”，参考判断是“{ordered.options[ordered.correctIndex]}”。</p></li>{evidence && <li><b>回读原句</b><blockquote>{evidence}</blockquote></li>}<li><b>判断理由</b><p>{question.explanation}</p></li><li><b>订正</b>重读全文，用原文中的一个词或一句话说明你改选的理由。找不到时先保留疑问，不补造理由。</li></ol>} />
          <LearningNoteEditor source={{ kind: "course", id: article.id, questionId: String(questionIndex) }} />
          {correctedQuestions.includes(questionIndex) && !drafts[questionIndex] && <div className="course-correction-receipt">
            <LearningMilestone title={`第 ${questionIndex + 1} 题已订正`} detail="你重新核对了选项，这次答对了。" />
          </div>}
          {answers[questionIndex] !== undefined && !drafts[questionIndex] && <button type="button" className="course-followup" onClick={goNext}>{nextAction} <span aria-hidden="true">→</span></button>}
        </section>;
      })}</div>
    </div>
    <p className="practice-finish-status" role="status">{hasDraft ? '还有未核对的尝试。请核对或取消草稿后，再收下本轮学习记录。' : complete ? '本轮各题均已核对，可以分类复盘。' : '可以自由回读；各题核对后，再看看哪些需要积累、哪些还要推理。'}</p>
    <button className="primary-button finish" disabled={!complete || hasDraft} onClick={finish}>查看今天的收获 <span>→</span></button>
  </section>;
}

function Result({ article, correct, entry, finish, nextArticle, onNext, onStudy, onCorrect, onAgain, onLibrary, onTransfer }: {
  onTransfer: (id: string, answer: number) => void;
  article: Article; correct: number; entry: ArticleProgress; finish: CourseFinish | null; nextArticle?: Article;
  onNext: (article: Article) => void; onStudy: () => void; onCorrect: (index: number) => void; onAgain: () => void; onLibrary: () => void;
}) {
  const firstWrong = article.questions.findIndex((question, index) => entry.answers[index] !== undefined && entry.answers[index] !== orderOptions(question.options, question.correctIndex, `${article.id}-q${index}`).correctIndex);
  const memory = article.notes.filter((note) => note.category === "积累");
  const reason = article.notes.filter((note) => note.category === "推理");
  const evidenceDone = article.notes.filter((note) => { const word = entry.words[note.id]; return word?.checked && word.evidence.length === note.evidenceAnswer.length && note.evidenceAnswer.every((index) => word.evidence.includes(index)); }).length;
  const transferDone = article.notes.filter((note) => entry.words[note.id]?.transfer === note.transfer.answer).length;
  const total = article.questions.length;
  const scoreText = correct === total ? `${total} 道题全部答对。` : `共核对 ${total} 道题，答对 ${correct} 道。`;
  const fixed = finish?.correctedQuestions ?? [];
  const title = finish?.firstCompletion ? `首次完成《${article.title}》`
    : fixed.length ? `本轮订正 ${fixed.length} 题` : `《${article.title}》的篇后记录`;
  const fixedText = fixed.length ? `这次改对了第 ${fixed.map(index => index + 1).join("、")} 题。` : "";
  return <section className="result-page content-wrap">
    <p className="eyebrow">篇后复盘</p><h1 tabIndex={-1}>{article.title}</h1>
    <div id="course-result-milestone"><LearningMilestone title={title} detail={fixedText + scoreText} celebrate={Boolean(finish?.firstCompletion || fixed.length)} /></div>
    {firstWrong >= 0 ? <NextLearningStep id="course-result-next" instruction={`本次还有 ${article.questions.length - correct} 题可以订正。先回第 ${firstWrong + 1} 题，对照你的选择和原文。`} action={`订正第 ${firstWrong + 1} 题`} onAction={() => onCorrect(firstWrong)} />
      : <NextLearningStep id="course-result-next" instruction={nextArticle ? "本篇练习已全部答对。换一篇短文，用同样的方法找依据。" : "所有短课的篇后练习都已完成。打开学期报告，看看哪些考点还值得练。"} action={nextArticle ? `学习《${nextArticle.title}》` : "查看学期报告"} onAction={nextArticle ? () => onNext(nextArticle) : onStudy} />}
    <CourseTransfer article={article} entry={entry} onConfirm={onTransfer} />
    <p className="result-checkpoint">本篇证据核对 {evidenceDone} / {article.notes.length} · 迁移答对 {transferDone} / {article.notes.length}。</p>
    <div className="learning-grid">
      <section className="learning-card"><span className="icon memory-icon">积</span><p>今天需要积累的</p><h2>这些词值得记住</h2>{memory.map((note) => <div className="word-row" key={note.id}><b>{note.term}</b><span>{note.finalMeaning}</span></div>)}</section>
      <section className="learning-card"><span className="icon reason-icon">悟</span><p>本篇的语境理解与推理</p><h2>这些词要放进语境</h2>{reason.map((note) => <div className="word-row wrap-row" key={note.id}><b>{note.term}</b><span>{note.finalMeaning}</span></div>)}<small>包含定位、关系核对与推断；并非每句都需要寻找隐藏含义。</small></section>
    </div>
    <div className="result-actions"><button className="outline-button" onClick={onAgain}>再读一遍</button><button className="course-secondary-action" onClick={onLibrary}>回书房选篇</button></div>
  </section>;
}
