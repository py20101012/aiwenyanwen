"use client";

import { useMemo, useState } from "react";
import { articles, type Article, type WordNote } from "@/lib/content";

type View = "library" | "reading" | "practice" | "result";

export default function Home() {
  const [view, setView] = useState<View>("library");
  const [article, setArticle] = useState<Article>(articles[0]);
  const [selectedNote, setSelectedNote] = useState<WordNote | null>(null);
  const [hintLevel, setHintLevel] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});

  const chooseArticle = (next: Article) => {
    setArticle(next);
    setSelectedNote(null);
    setHintLevel(0);
    setAnswers({});
    setView("reading");
  };

  const correct = useMemo(
    () => article.questions.filter((question, index) => answers[index] === question.correctIndex).length,
    [answers, article.questions],
  );

  return (
    <main>
      <header className="site-header">
        <button className="brand" onClick={() => setView("library")} aria-label="回到文章列表">
          <span className="brand-mark">文</span><span>文言小径</span>
        </button>
        <div className="level-pill"><span /> L1 初级 · 语境阅读</div>
      </header>

      {view === "library" && <Library onSelect={chooseArticle} />}
      {view === "reading" && (
        <Reading
          article={article}
          selectedNote={selectedNote}
          hintLevel={hintLevel}
          onSelect={(note) => { setSelectedNote(note); setHintLevel(0); }}
          onHint={() => setHintLevel((level) => Math.min(level + 1, 3))}
          onPractice={() => { setSelectedNote(null); setView("practice"); }}
          onBack={() => setView("library")}
        />
      )}
      {view === "practice" && (
        <Practice
          article={article}
          answers={answers}
          onAnswer={(questionIndex, answerIndex) => setAnswers((current) => ({ ...current, [questionIndex]: answerIndex }))}
          onFinish={() => setView("result")}
          onBack={() => setView("reading")}
        />
      )}
      {view === "result" && <Result article={article} correct={correct} onAgain={() => chooseArticle(article)} onLibrary={() => setView("library")} />}
    </main>
  );
}

function Library({ onSelect }: { onSelect: (article: Article) => void }) {
  return <>
    <section className="hero">
      <p className="eyebrow">从语境开始，而不是从答案开始</p>
      <h1>读懂一篇文言文，<br /><em>从一个字开始。</em></h1>
      <p className="hero-copy">选择一篇短文。遇到生字词时，先获得线索，再用上下文自己推断意思。</p>
      <div className="rule"><span>今日学习路径</span><b>读全文</b><i>→</i><b>点字词</b><i>→</i><b>做小练习</b></div>
    </section>
    <section className="content-wrap library">
      <div className="section-heading"><div><p className="eyebrow">L1 初级文章</p><h2>今天读哪一篇？</h2></div><span>3 篇 · 每篇 6–10 分钟</span></div>
      <div className="article-grid">
        {articles.map((article, index) => <button className="article-card" key={article.id} onClick={() => onSelect(article)}>
          <span className="article-no">0{index + 1}</span><span className="card-arrow">↗</span>
          <p>{article.theme}</p><h3>{article.title}</h3><small>{article.author}</small>
          <div><span>{article.minutes} 分钟</span><span>2 个重点字词</span></div>
        </button>)}
      </div>
    </section>
  </>;
}

function Reading({ article, selectedNote, hintLevel, onSelect, onHint, onPractice, onBack }: {
  article: Article; selectedNote: WordNote | null; hintLevel: number; onSelect: (note: WordNote) => void; onHint: () => void; onPractice: () => void; onBack: () => void;
}) {
  const promptNames = ["", "提示一 · 先看这句话", "提示二 · 再看上下句", "提示三 · 放回整篇文章"];
  return <section className="reading-page content-wrap">
    <div className="reader-top"><button className="back" onClick={onBack}>← 文章列表</button><span>阅读中 · 点击金色字词获取线索</span></div>
    <div className="progress"><span /><span /><span className="off" /></div>
    <div className="reader-layout">
      <article className="text-card">
        <div className="article-meta"><span>L1 · {article.minutes}分钟</span><span>{article.theme}</span></div>
        <h1>{article.title}</h1><p className="source">{article.author}</p>
        <div className="classical-text">{article.paragraphs.map((paragraph, paragraphIndex) => <p key={paragraphIndex}>{paragraph.map((segment, segmentIndex) => {
          const note = segment.noteId ? article.notes.find((item) => item.id === segment.noteId) : undefined;
          return note ? <button key={segmentIndex} className="term" onClick={() => onSelect(note)}>{segment.text}</button> : <span key={segmentIndex}>{segment.text}</span>;
        })}</p>)}</div>
        <div className="reading-tip"><span>✦</span><p><b>试着先读完整篇。</b> 金色字词并不马上显示答案，它们会带你一步一步找线索。</p></div>
        <button className="primary-button" onClick={onPractice}>我读完了，去练一练 <span>→</span></button>
      </article>
      <aside className="hint-card" aria-live="polite">
        {selectedNote ? <>
          <div className="hint-head"><div><span>正在推理</span><h2>“{selectedNote.term}”</h2></div><span className={`tag ${selectedNote.category === "积累" ? "memory" : "reason"}`}>{selectedNote.category}</span></div>
          {hintLevel === 0 ? <div className="hint-empty"><span>？</span><h3>先不要急着看答案</h3><p>点击下面的按钮，从这句话里找一个线索。</p></div> : <div className="clue"><p>{promptNames[hintLevel]}</p><h3>{selectedNote.prompts[hintLevel - 1]}</h3></div>}
          {hintLevel < 3 ? <button className="outline-button" onClick={onHint}>{hintLevel === 0 ? "给我第一个提示" : "我还想再看看"} <span>→</span></button> : <div className="answer"><p>这时，它的意思是</p><strong>{selectedNote.finalMeaning}</strong><small>你是借助语境推出来的。</small></div>}
        </> : <div className="hint-empty idle"><span>◌</span><h3>点击文中的金色字词</h3><p>我们会从句子、上下文和全文，陪你一起找到意思。</p></div>}
      </aside>
    </div>
  </section>;
}

function Practice({ article, answers, onAnswer, onFinish, onBack }: { article: Article; answers: Record<number, number>; onAnswer: (q: number, answer: number) => void; onFinish: () => void; onBack: () => void }) {
  const complete = Object.keys(answers).length === article.questions.length;
  return <section className="practice-page content-wrap">
    <div className="reader-top"><button className="back" onClick={onBack}>← 回到阅读</button><span>小练习 · {Object.keys(answers).length}/{article.questions.length}</span></div>
    <div className="progress"><span /><span /><span /></div>
    <div className="practice-heading"><p className="eyebrow">读完再练，记得更牢</p><h1>用线索回答这 3 道题</h1><p>答错也没关系，提交后会看到理由。</p></div>
    <div className="question-list">{article.questions.map((question, questionIndex) => <section className="question" key={question.question}>
      <span className="question-no">0{questionIndex + 1}</span><h2>{question.question}</h2>
      <div className="options">{question.options.map((option, optionIndex) => <button key={option} onClick={() => onAnswer(questionIndex, optionIndex)} className={answers[questionIndex] === optionIndex ? "selected" : ""}><i>{String.fromCharCode(65 + optionIndex)}</i>{option}</button>)}</div>
      {answers[questionIndex] !== undefined && <p className={`feedback ${answers[questionIndex] === question.correctIndex ? "correct" : "wrong"}`}>{answers[questionIndex] === question.correctIndex ? "答对了。" : "再想想。"} {question.explanation}</p>}
    </section>)}</div>
    <button className="primary-button finish" disabled={!complete} onClick={onFinish}>查看今天的收获 <span>→</span></button>
  </section>;
}

function Result({ article, correct, onAgain, onLibrary }: { article: Article; correct: number; onAgain: () => void; onLibrary: () => void }) {
  const memory = article.notes.filter((note) => note.category === "积累");
  const reason = article.notes.filter((note) => note.category === "推理");
  return <section className="result-page content-wrap">
    <div className="celebrate">✦</div><p className="eyebrow">完成 {article.title}</p><h1>你已经走完一篇<br /><em>文言小径。</em></h1>
    <div className="score"><strong>{correct}<small> / {article.questions.length}</small></strong><span>练习正确</span></div>
    <div className="learning-grid">
      <section className="learning-card"><span className="icon memory-icon">积</span><p>今天需要积累的</p><h2>这些词值得记住</h2>{memory.map((note) => <div className="word-row" key={note.id}><b>{note.term}</b><span>{note.finalMeaning}</span></div>)}</section>
      <section className="learning-card"><span className="icon reason-icon">悟</span><p>今天学会推理的</p><h2>这些词要放进语境</h2>{reason.map((note) => <div className="word-row" key={note.id}><b>{note.term}</b><span>{note.finalMeaning}</span></div>)}<small>下次遇到它，先看前后句，再判断意思。</small></section>
    </div>
    <div className="result-actions"><button className="outline-button" onClick={onAgain}>再读一遍</button><button className="primary-button" onClick={onLibrary}>选择下一篇 <span>→</span></button></div>
  </section>;
}

