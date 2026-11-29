"use client";

import { createContext, useContext, useEffect, useId, useReducer, useRef, useState } from 'react';
import type { NoteSource } from '@/lib/learning-notes';
import { NOTE_LENGTH, noteKey, readLearningNote } from '@/lib/learning-notes';
import type { Progress } from '@/lib/progress';
import './learning-note-editor.css';

export type NotebookDrafts = Map<string, { base: string; text: string }>;

type Notebook = {
  progress: Progress; target: NoteSource | null; consumeTarget: () => void;
  write: (source: NoteSource, body: string) => boolean; temporary: boolean; drafts: NotebookDrafts;
};
export const LearningNoteContext = createContext<Notebook | null>(null);

export function LearningNoteEditor({ source, initiallyOpen = false, onDone }: {
  source: NoteSource; initiallyOpen?: boolean; onDone?: () => void;
}) {
  const book = useContext(LearningNoteContext);
  const key = noteKey(source);
  const saved = book ? readLearningNote(book.progress, source) : '';
  const [editing, setEditing] = useState(false);
  const [, refreshDraft] = useReducer((n: number) => n + 1, 0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [message, setMessage] = useState('');
  const opened = initiallyOpen || editing;
  const label = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const targeted = Boolean(book?.target && noteKey(book.target) === key);
  const consume = book?.consumeTarget;
  useEffect(() => {
    if (targeted) setEditing(true);
  }, [targeted]);
  useEffect(() => {
    if (opened) input.current?.focus({ preventScroll: !initiallyOpen });
  }, [opened, initiallyOpen]);
  useEffect(() => {
    const el = input.current;
    if (!targeted || !opened || !el) return;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'center' });
    consume?.();
  }, [targeted, opened, consume]);
  if (!book) return null;
  const draft = book.drafts.get(key);
  const current = draft?.text ?? saved;
  const dirty = current !== saved;
  const stale = !!draft && dirty && draft.base !== saved;
  function updateDraft(value: string, base: string) {
    if (!book) return;
    if (value === saved) book.drafts.delete(key);
    else book.drafts.set(key, { base, text: value });
    refreshDraft(); setMessage(''); setConfirmDelete(false);
  }
  function close() {
    setEditing(false); setConfirmDelete(false);
    if (onDone) onDone();
    else requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
  }
  function commit(body: string) {
    if (!book?.write(source, body)) {
      setMessage('当前记录已达到备份大小上限，请缩短笔记或先导出并整理旧记录。');
      return;
    }
    book.drafts.delete(key);
    setMessage(body ? '笔记已记入本次学习记录。' : '已删除这条笔记。');
    close();
  }
  return <div className="learning-note-editor" id={'learning-note-' + key}>
    {!opened && <button className="note-door" type="button" ref={trigger} onClick={() => {
      setEditing(true); setMessage('');
    }}>{dirty ? '继续写笔记' : saved ? '查看学习笔记' : '记学习笔记'}</button>}
    {opened && <div className="note-paper">
      <label htmlFor={label}>笔记内容</label>
      <textarea id={label} ref={input} rows={4} maxLength={NOTE_LENGTH} value={current} readOnly={stale}
        placeholder="哪句原文支持你的判断？也可以记下一个还没想通的问题。"
        onChange={e => updateDraft(e.target.value, draft?.base ?? saved)} />
      {stale && <div className="note-delete"><p>草稿写下后，已保存的正文发生了变化。请先对照两份内容。</p>
        <details><summary>查看当前已保存的正文</summary><p>{saved || '当前没有已保存的正文。'}</p></details>
        <button type="button" onClick={() => updateDraft(current, saved)}>保留这份草稿，继续编辑</button>
      </div>}
      <div className="note-status"><span>{dirty ? '有未保存的修改 · 在本页切换可续写，刷新后清除' : saved ? '可在「我的学习 → 学习笔记」回看' : '保存后可在「我的学习 → 学习笔记」回看'}</span><span>{current.length} / {NOTE_LENGTH}</span></div>
      <div className="note-controls">
        <button type="button" className="note-save" disabled={!current.trim() || !dirty || stale} onClick={() => commit(current)}>保存笔记</button>
        <button type="button" onClick={() => { setMessage(''); close(); }}>{dirty ? '稍后继续' : '关闭'}</button>
        {dirty && <button type="button" onClick={() => { book.drafts.delete(key); setMessage(''); close(); }}>放弃本次修改</button>}
        {saved && !stale && !confirmDelete && <button type="button" onClick={() => setConfirmDelete(true)}>删除笔记</button>}
      </div>
      {confirmDelete && !stale && <div className="note-delete"><p>删除这条笔记？</p><button type="button" onClick={() => setConfirmDelete(false)}>保留笔记</button><button type="button" onClick={() => commit('')}>确认删除</button></div>}
    </div>}
    {(message || (book.temporary && (opened || saved))) && <p className="note-status" role="status">{message} {book.temporary && '浏览器自动保存暂不可用，请到「我的学习」导出备份。'}</p>}
  </div>;
}
