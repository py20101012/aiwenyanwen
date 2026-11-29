"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Article } from "@/lib/content";
import { levels } from "@/lib/curriculum";
import { buildMistakeNotebook, type ReviewTarget } from "@/lib/mistake-notebook";
import { MistakeNotebook } from "./mistake-notebook";
import { SemesterReport } from "./semester-report";
import { MAX_BACKUP_LENGTH, restoreProgressWithReport, serializeProgress, type Progress } from "@/lib/progress";
import { libraryTexts, examSets } from "@/lib/resources";
import { examPractice } from "@/lib/exam-practice";
import { teachingTasks } from '@/lib/teaching';
import { knowledgeCards } from '@/lib/learning-play';
import { emptyTraining } from '@/lib/training-progress';
import { collectLearningNotes, type NoteSource } from "@/lib/learning-notes";
import { StudyNotebook } from "./study-notebook";

export type StudySection = "report" | "mistakes" | "backup";

export function Study({ initialSection, initialGroup, articles, progress, onSelect, onChange, onRestore, onFavorite, onResource, onPlay, onTraining, onReviewQuestion, onOpenNote }: {
  initialSection?: StudySection | null;
  initialGroup?: string;
  articles: Article[]; progress: Progress; onSelect: (article: Article, stage?: "reading" | "practice") => void;
  onChange: (progress: Progress) => void; onRestore: (progress: Progress) => void; onFavorite: (id: string) => void;
  onResource: (mode: "texts" | "exams", id?: string | null) => void;
  onPlay: () => void;
  onTraining: () => void;
  onReviewQuestion: (target: ReviewTarget) => void;
  onOpenNote?: (source: NoteSource) => void;
}) {
  const [tab, setTab] = useState(initialSection === "mistakes" ? "wrong" : "words");
  const [reviewGroup, setReviewGroup] = useState(initialGroup);
  const [notesOpen, setNotesOpen] = useState(false);
  const [category, setCategory] = useState("all");
  const [message, setMessage] = useState("");
  const [limit, setLimit] = useState(20);
  const [backupText, setBackupText] = useState("");
  const [pendingRestore, setPendingRestore] = useState<Progress | null>(null);
  const pendingNoteCount = useMemo(() => pendingRestore ? collectLearningNotes(pendingRestore, articles).length : 0, [pendingRestore, articles]);
  const importRef = useRef<HTMLInputElement>(null);
  const importRequest = useRef(0);
  useEffect(() => () => { importRequest.current += 1; }, []);
  const training = progress.training ?? emptyTraining();
  const trainingRuns = Object.values(training.groups);

  const completed = articles.filter((article) => progress.entries[article.id]?.completed);
  const active = articles.filter((article) => progress.entries[article.id] && !progress.entries[article.id].completed);
  const words = articles.flatMap((article) => article.notes.filter((note) => progress.entries[article.id]?.completed || progress.entries[article.id]?.words[note.id]?.revealed).map((note) => ({ article, note, key: `${article.id}:${note.id}` })));
  const visibleWords = words.filter(({ note, key }) => category === "all" || (category === "pending" ? !progress.reviewed.includes(key) : note.category === category));
  const notebook = useMemo(() => buildMistakeNotebook(progress, articles, true), [progress, articles]);
  const courseWrong = notebook.filter(item => item.source === 'course' && !item.corrected).length;
  const openNotebook = () => {
    setReviewGroup(undefined); setTab('wrong');
    requestAnimationFrame(() => { const heading = document.getElementById('mistake-book-title'); heading?.focus(); });
  };
  const prepareBackup = () => {
    const raw = serializeProgress(progress, articles);
    ++importRequest.current; setPendingRestore(null); setBackupText(raw);
    return raw;
  };
  const oversizedMessage = "当前记录超过网站可恢复的容量。这份原始记录可另存查阅；请缩短或删除不需要的笔记，再导出可恢复的备份。";
  const exportData = () => {
    const raw = prepareBackup();
    const oversized = raw.length > MAX_BACKUP_LENGTH;
    try {
      const url = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = `文言小径-${oversized ? "超限记录-仅供留存" : "学习备份"}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage(oversized ? oversizedMessage : "已请求浏览器下载，请确认文件确实保存。若没找到文件，下方“文本备份”也已备好，可展开复制另存。");
    } catch { setMessage((oversized ? oversizedMessage + " " : "") + "浏览器未能开始下载，下方“文本备份”已备好，请展开复制另存。"); }
  };
  const importText = (raw: string) => {
    setPendingRestore(null);
    try {
      const restored = restoreProgressWithReport(raw, articles);
      if (!restored.canRestore) throw new Error(`${restored.message} 当前记录未改变。`);
      const next: Progress = { ...restored.progress, view: "study" };
      if (serializeProgress(next, articles).length > MAX_BACKUP_LENGTH) throw new Error("这份备份转换为当前格式后超过可保存容量。请保留原文件，当前记录未改变。");
      setPendingRestore(next);
      setMessage(`备份已校验，尚未写入；请在下方确认是否替换现有记录。${restored.status === "migrated" ? ` 兼容处理预览（确认后才生效）：${restored.message}` : ""}`);
    } catch (error) { setPendingRestore(null); setMessage(error instanceof SyntaxError ? "备份不是有效的 JSON，原记录未改变。请完整复制备份内容。" : error instanceof Error ? error.message : "无法读取备份，原记录未改变。"); }
  };
  const importData = async (file: File | undefined) => {
    const request = ++importRequest.current;
    setPendingRestore(null);
    if (!file) return;
    try {
      // UTF-8 Chinese text may take three bytes per UTF-16 code unit; the parsed text is still checked above.
      if (file.size > MAX_BACKUP_LENGTH * 3) throw new Error("文件超过可导入的大小限制。请保留原文件，当前记录未改变。");
      const raw = await file.text();
      if (request === importRequest.current) importText(raw);
    } catch (error) { if (request === importRequest.current) { setPendingRestore(null); setMessage(error instanceof Error ? error.message : "无法读取备份，原记录未改变。"); } }
    if (importRef.current) importRef.current.value = "";
  };
  const showNotes = (open: boolean) => {
    setNotesOpen(open);
    requestAnimationFrame(() => document.getElementById(open ? "study-notebook-title" : "study-notebook-launch")?.focus());
  };
  const visitNote = (source: NoteSource) => {
    if (onOpenNote) { onOpenNote(source); return; }
    if (source.questionId && (source.kind === "course" || source.kind === "exam" || source.kind === "training")) {
      onReviewQuestion({ source: source.kind, groupId: source.id, questionId: source.questionId }); return;
    }
    if (source.kind === "course") {
      const article = articles.find(item => item.id === source.id);
      if (article) onSelect(article, "reading");
    } else if (source.kind === "text" || source.kind === "exam") {
      onResource(source.kind === "text" ? "texts" : "exams", source.id);
    } else if (source.kind === "training") onTraining();
  };
  if (notesOpen) return <section className="study-page content-wrap">
    <button type="button" className="back" onClick={() => showNotes(false)}>← 返回学习记录</button>
    <StudyNotebook articles={articles} progress={progress} onOpen={visitNote} />
  </section>;
  return <section className="study-page content-wrap">
    <div className="section-heading"><div><p className="eyebrow">我的学习 · 每一步都留下痕迹</p><h1 tabIndex={-1}>把读过的，慢慢变成自己的。</h1></div>
      <button type="button" className="outline-button study-notebook-launch" id="study-notebook-launch" onClick={() => showNotes(true)}>学习笔记</button></div>
    <div className="study-stats"><div><strong>{completed.length}<small> / 108</small></strong><span>完成篇后练习</span></div><div><strong>{active.length}</strong><span>正在学习</span></div><div><strong>{words.length}</strong><span>可复习词句</span></div><div><strong>{courseWrong}</strong><span>课程待订正题</span></div></div>
    <SemesterReport progress={progress} onReview={openNotebook} />
    <div className="stage-summary">{levels.map((level) => <div key={level.id}><span>L{level.id} {level.name}</span><progress max={25} value={completed.filter((article) => article.level === level.id).length} /><small>{completed.filter((article) => article.level === level.id).length} / 25</small></div>)}</div>
    <p className="source-notice">上方统计为四级入门短课与经典短篇，不与五级训练混合定级。墨印表示完成练习，不代表已经掌握；复习标记由你自评。</p>
    <section className="play-study-summary"><div><h2>我的五级训练册</h2><p>{trainingRuns.filter(run => run.attempts.length).length} / 70 组已提交 · {trainingRuns.filter(run => run.editing).length} 组草稿 · {notebook.filter(item => item.source === 'training' && !item.corrected).length} 题待核评或订正。</p><small>首次、复练、提示和简答自评分分别保留，并包含在下方同一份备份中。</small></div><button className="outline-button" onClick={onTraining}>继续五级训练 →</button></section>
    <section className="play-study-summary"><div><h2>我的互动足迹</h2><p>{Object.keys(progress.resources.play?.cards ?? {}).length} / {knowledgeCards.length} 张积累卡有自评 · {Object.values(progress.resources.play?.cards ?? {}).filter(card => card.status === 'again').length} 张还需温习 · {Object.values(progress.resources.play?.puzzles ?? {}).filter(puzzle => puzzle.checked).length} / 84 幅篇章拼图已核对。</p><small>自评与拼图核对不代表掌握；迁移题沿用原篇导学记录，不重复计分。</small></div><button className="outline-button" onClick={onPlay}>回到互动练习 →</button></section>
    <div className="filter-tabs study-tabs" aria-label="学习记录类别">{[["resources", "名篇与真题"], ["words", "词句复习"], ["wrong", "自动错题本"], ["active", "继续课程"], ["saved", "收藏课程"], ["completed", "课程完成"]].map(([value, label]) => <button key={value} className={tab === value ? "active" : ""} aria-pressed={tab === value} onClick={() => { setReviewGroup(undefined); setTab(value); setLimit(20); }}>{label}</button>)}</div>
    {tab === "resources" && (() => {
      const resources = progress.resources;
      const list = [...libraryTexts.map((item) => ({ ...item, mode: "texts" as const })), ...examSets.map((item) => ({ ...item, mode: "exams" as const }))].filter((item) => resources.bookmarks.includes(item.id) || resources.readIds.includes(item.id) || resources.notes[item.id]?.trim() || Object.keys(resources.examAnswers[item.id] ?? {}).length || Object.keys(resources.teaching?.[item.id]?.answers ?? {}).length || resources.play?.puzzles[item.id] || knowledgeCards.some(card => card.sourceId === item.id && resources.play?.cards[card.id]) || resources.selectedTextId === item.id || resources.selectedExamId === item.id);
      return <><p className="source-notice">名篇和真题区：{resources.bookmarks.length} 项收藏 · {resources.readIds.length} 项标记已读 · {Object.values(resources.notes).filter((value) => value.trim()).length} 则手记。已读为自评；以下配套题均为自编，非原卷成绩。</p><div className="resource-actions"><button className="outline-button" onClick={() => onResource("texts")}>去名篇书架 →</button><button className="outline-button" onClick={() => onResource("exams")}>去真题书架 →</button></div>{!list.length && <div className="empty-state"><h2>让读过的文字留下回声</h2><p>在名篇或真题区收藏、写手记、完成配套训练后，可以在这里接着学。</p></div>}<div className="review-grid">{list.slice(0, limit).map((item) => {
        const questions = examPractice[item.id] ?? [];
        const answers = resources.examAnswers[item.id] ?? {};
        const answered = questions.filter((question) => answers[question.id] !== undefined).length;
        const wrong = questions.filter((question) => answers[question.id] !== undefined && answers[question.id] !== question.correctIndex).length;
        const guided = resources.teaching?.[item.id]?.answers ?? {};
        const tasks = Object.entries(teachingTasks(item.id));
        const guidedCount = tasks.filter(([key]) => guided[key] !== undefined).length;
        const guidedWrong = tasks.filter(([key, task]) => guided[key] !== undefined && guided[key] !== task.correctIndex).length;
        return <article className="review-card" key={item.id}><small>{item.mode === "texts" ? "名篇阅读" : "真题研读"} · {item.stage}{resources.bookmarks.includes(item.id) ? " · ★ 收藏" : ""}{resources.readIds.includes(item.id) ? " · 已读" : ""}</small><h2>{item.title}</h2>{item.mode === "exams" && <p>自编主问题已答 {answered} / {questions.length} · {wrong} 题待订正</p>}<p>方法导学已尝试 {guidedCount} / {tasks.length} 项 · {guidedWrong} 项待核对</p>{resources.notes[item.id] && <p className="saved-reflection">{resources.notes[item.id]}</p>}<button className="outline-button" onClick={() => onResource(item.mode, item.id)}>继续讲读与订正 →</button></article>;
      })}</div>{list.length > limit && <button className="outline-button load-more" onClick={() => setLimit(limit + 20)}>查看更多研读记录</button>}</>;
    })()}
    {tab === "words" && <>
      <label className="review-filter">复习范围 <select value={category} onChange={(event) => { setCategory(event.target.value); setLimit(20); }}><option value="all">全部词句</option><option value="pending">尚未标记复习</option><option value="积累">需要积累</option><option value="推理">需要推理</option></select></label>
      {!visibleWords.length && <div className="empty-state"><h2>{words.length ? "当前范围已清空" : "你的词句匣还在等第一束光"}</h2><p>{words.length ? "可切换其他范围，再次温习。" : "阅读时核对字词释义，或完成篇后练习，相关词句就会收进这里。"}</p></div>}
      <div className="review-grid">{visibleWords.slice(0, limit).map(({ article, note, key }) => <article className="review-card" key={key}><small>{note.category} · {article.levelLabel ?? "经典短篇"} · {article.title}</small><h2>{note.term}</h2><p className="review-prompt">先在心里说一说：它在这篇文章里表达什么？</p><details><summary>翻开释义与线索</summary><p>{note.finalMeaning}</p><blockquote>{note.prompts[1]}</blockquote></details><div className="review-actions"><button onClick={() => onSelect(article, "reading")}>回原文</button><button aria-pressed={progress.reviewed.includes(key)} onClick={() => onChange({ ...progress, reviewed: progress.reviewed.includes(key) ? progress.reviewed.filter((item) => item !== key) : [...progress.reviewed, key] })}>{progress.reviewed.includes(key) ? "✓ 已复习 · 撤销" : "标记已复习"}</button></div></article>)}</div>
      {visibleWords.length > limit && <button className="outline-button load-more" onClick={() => setLimit(limit + 20)}>继续查看（还有 {visibleWords.length - limit} 条）</button>}
    </>}
    {tab === "wrong" && <MistakeNotebook key={reviewGroup ?? "all"} initialGroup={reviewGroup} items={notebook} onOpen={onReviewQuestion} />}
    {["active", "saved", "completed"].includes(tab) && (() => {
      const list = tab === "active" ? active : tab === "completed" ? completed : articles.filter((article) => progress.favorites.includes(article.id));
      return <>{!list.length && <div className="empty-state"><h2>这里还没有篇目</h2><p>回到学习书房，挑一篇喜欢的开始吧。</p></div>}<div className="review-grid">{list.slice(0, limit).map((article) => <article className="review-card" key={article.id}><small>{article.levelLabel ?? "经典短篇"}</small><h2>{article.title}</h2><p>{article.mission}</p><div className="review-actions"><button onClick={() => onSelect(article, tab === "completed" ? "reading" : undefined)}>{tab === "completed" ? "再读一遍" : "打开篇目"} →</button>{tab === "saved" && <button onClick={() => onFavorite(article.id)}>取消收藏</button>}</div></article>)}</div>{list.length > limit && <button className="outline-button load-more" onClick={() => setLimit(limit + 20)}>查看更多篇目</button>}</>;
    })()}
    <section className="backup-panel"><div><h2 id="study-backup-title" tabIndex={-1}>给学习记录留一份底稿</h2><p>只保存在当前浏览器。清理缓存或换设备前，请先导出；不需要账号，也不会上传。</p></div><div className="backup-actions"><button onClick={exportData}>导出备份</button><button onClick={() => { ++importRequest.current; setPendingRestore(null); importRef.current?.click(); }}>导入备份</button><input ref={importRef} hidden type="file" accept="application/json,.json" aria-label="选择学习备份" onChange={(event) => void importData(event.target.files?.[0])} /></div><details className="backup-text"><summary>下载不方便？使用文本备份</summary><p>点击“生成备份文本”后全选复制保存。恢复时粘贴完整备份，再点击恢复；不要分享含私人手记的备份。</p><div className="backup-actions"><button onClick={() => { const raw = prepareBackup(); setMessage(raw.length > MAX_BACKUP_LENGTH ? oversizedMessage : "已生成备份文本，请全选复制后自行保存。"); }}>生成备份文本</button><button disabled={!backupText.trim()} onClick={() => { ++importRequest.current; importText(backupText); }}>从文本恢复</button></div><label>备份文本<textarea rows={5} value={backupText} onChange={(event) => { ++importRequest.current; setBackupText(event.target.value); setPendingRestore(null); }} spellCheck={false} onFocus={(event) => event.target.select()} /></label></details><p role="status">{message}</p>{pendingRestore && <div className="confirm-panel" role="alert"><p>准备导入 {Object.keys(pendingRestore.entries).length} 篇课程记录，以及名篇／真题区的 {pendingRestore.resources.bookmarks.length} 项收藏、{Object.values(pendingRestore.resources.notes).filter((value) => value.trim()).length} 则手记与 {Object.keys(pendingRestore.resources.examAnswers).length} 组配套题记录，以及 {Object.keys(pendingRestore.resources.teaching ?? {}).length} 份导学记录、{Object.keys(pendingRestore.resources.play?.cards ?? {}).length} 张积累卡自评与 {Object.keys(pendingRestore.resources.play?.puzzles ?? {}).length} 幅拼图记录（含未排完的），互动位置也一并恢复；另有 {Object.keys(pendingRestore.training?.groups ?? {}).length} 组五级训练记录、{Object.values(pendingRestore.training?.groups ?? {}).reduce((sum, run) => sum + run.attempts.length, 0)} 次整组提交及其提示、自评分。</p><p>恢复后，「学习笔记」中共有 <strong>{pendingNoteCount} 条笔记</strong>，包含已有的解读和研读手记。</p><p>确认后将替换本机现有记录，请先备份；取消则保持原样。</p><div className="backup-actions"><button onClick={() => { ++importRequest.current; setPendingRestore(null); setMessage("已取消导入，原记录保持不变。"); }}>取消恢复</button><button onClick={() => { onRestore(pendingRestore); setPendingRestore(null); setMessage("备份已导入。"); }}>确认替换学习记录</button></div></div>}</section>
  </section>;
}
