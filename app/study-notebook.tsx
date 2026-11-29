"use client";

import { useContext, useMemo, useState } from "react";
import type { Article } from "@/lib/content";
import type { Progress } from "@/lib/progress";
import { collectLearningNotes, noteKey, type NoteSource } from "@/lib/learning-notes";
import { LearningNoteContext, LearningNoteEditor } from "./learning-note-editor";
import "./study-notebook.css";

const sourceNames = {
  course: "短课",
  text: "名篇",
  exam: "真题",
  training: "五级训练",
  free: "随笔",
} as const;

function newFreeNoteId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // getRandomValues also works when a phone opens the site via HTTP on the local network.
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, "0")).join("-");
}

export function StudyNotebook({ articles, progress, onOpen }: {
  articles: Article[];
  progress: Progress;
  onOpen: (source: NoteSource) => void;
}) {
  const book = useContext(LearningNoteContext);
  const notes = useMemo(() => collectLearningNotes(progress, articles), [progress, articles]);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState("all");
  const [limit, setLimit] = useState(12);
  const [editing, setEditing] = useState<NoteSource | null>(null);
  const needle = query.trim().toLocaleLowerCase();
  const visible = notes.filter(note => (scope === "all" || scope === note.source.kind) &&
    [note.title, note.context, note.body].some(value => value.toLocaleLowerCase().includes(needle)));
  const editingKey = editing ? noteKey(editing) : null;
  const editedNote = editingKey ? notes.find(note => noteKey(note.source) === editingKey) : undefined;
  const pendingFreeKey = book && Array.from(book.drafts.keys()).find(key =>
    key.startsWith("free:") && !progress.learningNotes?.[key]);
  const finishEditing = () => {
    setEditing(null);
    requestAnimationFrame(() => {
      const next = editingKey ? document.getElementById("study-edit-" + editingKey) : null;
      (next ?? document.getElementById("study-write-note"))?.focus();
    });
  };

  return <section className="study-notebook" aria-labelledby="study-notebook-title">
    <header className="study-notebook-heading">
      <div><p className="eyebrow">我的学习</p><h1 id="study-notebook-title" tabIndex={-1}>学习笔记</h1></div>
      {!editing && <button id="study-write-note" className="primary-button" type="button"
        onClick={() => { setQuery(""); setScope("all"); setLimit(12); setEditing({ kind: "free", id: pendingFreeKey ? pendingFreeKey.slice(5) : newFreeNoteId() }); }}>
        {pendingFreeKey ? "继续写随笔" : "写随笔"}</button>}
    </header>
    {editing && <div className="study-notebook-editor" key={editingKey}>
      <h2>{editedNote ? editedNote.title : "写随笔"}</h2>
      {editedNote && <p className="study-notebook-context">{editedNote.context}</p>}
      <LearningNoteEditor source={editing} initiallyOpen onDone={finishEditing} />
    </div>}
    {notes.length > 0 && <div className="study-notebook-tools">
      <label>搜索笔记<input type="search" value={query} placeholder="搜索篇名、题目或笔记正文"
        onChange={event => { setQuery(event.target.value); setLimit(12); }} /></label>
      <label>笔记来源<select value={scope} onChange={event => { setScope(event.target.value); setLimit(12); }}>
        <option value="all">全部来源</option>{Object.entries(sourceNames).map(([kind, name]) =>
          <option key={kind} value={kind}>{name}</option>)}
      </select></label>
    </div>}
    <p className="study-notebook-count" role="status">{notes.length === 0 ? "还没有笔记。读到想记的地方，可以在原文或题旁写下，也可以在这里写随笔。" :
      scope !== "all" || needle ? `找到 ${visible.length} 条笔记，共 ${notes.length} 条。` : `共 ${notes.length} 条笔记`}</p>
    {visible.length === 0 && notes.length > 0 && <button type="button" className="outline-button"
      onClick={() => { setQuery(""); setScope("all"); setLimit(12); }}>查看全部笔记</button>}
    <div className="study-notebook-list">{visible.slice(0, limit).map(note => {
      const { source } = note;
      const key = noteKey(source);
      if (key === editingKey) return null;
      const canEdit = source.kind === "free" || source.kind === "training" || Boolean(source.questionId);
      const lines = note.body.trim().split(/\r?\n/);
      const body = source.kind === "free" && lines[0] === note.title ? lines.slice(1).join("\n") : note.body;
      return <article className="study-notebook-entry" key={key}>
        <span className="study-notebook-source">{sourceNames[source.kind]}</span>
        <div className="study-notebook-content">
          <h2>{note.title}</h2>
          {note.context && note.context !== note.title && <p className="study-notebook-context">{note.context}</p>}
          {body && <p className="study-notebook-body">{body}</p>}
          <div className="study-notebook-actions">
            {source.kind !== "free" && <button type="button" onClick={() => onOpen(source)}>{source.questionId ? "回到原题" : source.kind === "training" ? "回到本组训练" : "回到原文"}</button>}
            {canEdit && !editing && <button type="button" id={"study-edit-" + key} onClick={() => setEditing(source)}>{source.kind === "free" ? "编辑随笔" : "编辑笔记"}</button>}
          </div>
        </div>
      </article>;
    })}</div>
    {visible.length > limit && <button type="button" className="outline-button load-more" onClick={() => setLimit(limit + 12)}>
      继续查看（还有 {visible.length - limit} 条）</button>}
  </section>;
}
