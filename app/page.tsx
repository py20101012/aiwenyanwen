"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { articles, type Article, type WordNote } from "@/lib/content";
import { orderOptions } from "@/lib/option-order";

type View = "library" | "reading" | "practice" | "result";

export default function Home() {
  const [view, setView] = useState<View>("library");
  const [article, setArticle] = useState<Article>(articles[0]);
  const [selectedNote, setSelectedNote] = useState<WordNote | null>(null);
  const [hintLevel, setHintLevel] = useState(0);
  const [evidenceSelected, setEvidenceSelected] = useState<number[]>([]);
  const [evidenceChecked, setEvidenceChecked] = useState(false);
  const [transferAnswer, setTransferAnswer] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [view]);

  const chooseArticle = (next: Article) => {
    setArticle(next);
    setSelectedNote(null);
    setHintLevel(0);
    setEvidenceSelected([]);
    setEvidenceChecked(false);
    setTransferAnswer(null);
    setAnswers({});
    setView("reading");
  };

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
        <div className="level-pill"><span /> L1 初级 · 语境阅读</div>
      </header>

      {view === "library" && <Library onSelect={chooseArticle} />}
      {view === "reading" && (
        <Reading
          article={article}
          selectedNote={selectedNote}
          hintLevel={hintLevel}
          onSelect={(note) => { setSelectedNote(note); setHintLevel(0); setEvidenceSelected([]); setEvidenceChecked(false); setTransferAnswer(null); }}
          onHint={() => setHintLevel((level) => Math.min(level + 1, 3))}
          onPickLevel={(level) => setHintLevel(level)}
          evidenceSelected={evidenceSelected}
          evidenceChecked={evidenceChecked}
          transferAnswer={transferAnswer}
          onToggleEvidence={(index) => { setEvidenceChecked(false); setEvidenceSelected((current) => current.includes(index) ? current.filter((item) => item !== index) : [...current, index]); }}
          onCheckEvidence={() => setEvidenceChecked(true)}
          onTransferAnswer={setTransferAnswer}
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

      <footer className="site-footer">
        <p>演示版 · 8 篇内容、字词提示与题目仍在教学审定中，不作为能力测评或正式题库使用。</p>
        <p>学习进度只保存在当前页面，刷新后会重置；不收集账号与学习记录。</p>
      </footer>
    </main>
  );
}

function Library({ onSelect }: { onSelect: (article: Article) => void }) {
  return <>
    <section className="hero">
      <p className="eyebrow">初级 · 墨境寻光</p>
      <h1>跟着原文的线索，<br /><em>把古文读成一个故事。</em></h1>
      <p className="hero-copy">每一篇都是一段小小旅程：先读故事，再点亮词句，最后用证据完成一枚墨印。</p>
      <div className="rule"><span>今日寻光路径</span><b>读原文</b><i>→</i><b>找线索</b><i>→</i><b>收证据</b><i>→</i><b>过迁移关</b></div>
    </section>
    <section className="content-wrap library">
      <MicroGate />
      <div className="section-heading"><div><p className="eyebrow">初级 · 第一卷</p><h2>今天点亮哪一段故事？</h2></div><span>{articles.length} 篇 · 选自「初级」材料</span></div>
      <div className="article-grid">
        {articles.map((article, index) => <button className="article-card" key={article.id} onClick={() => onSelect(article)}>
          <span className="article-no">0{index + 1}</span><span className="card-arrow">↗</span>
          <p className="article-theme">{article.theme}</p><h3>{article.title}</h3><small>{article.author}</small><p className="card-mission">{article.mission}</p>
          <div><span>{article.minutes} 分钟</span><span>{article.reward}</span></div>
        </button>)}
      </div>
    </section>
  </>;
}

function MicroGate() {
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const gates = [
    { label: "看画面", title: "看见画面", text: "汝前行，我后行。", question: "“行”最接近什么？", options: ["走", "说", "看"], answer: 0, cue: "“前”“后”把两个人走路的画面排出来了。" },
    { label: "找对应", title: "发现对应", text: "日则有日，夜则有月。", question: "白天与夜晚分别对应什么？", options: ["日与月", "月与星", "风与雨"], answer: 0, cue: "句子左右位置相对，结构本身就是线索。" },
    { label: "放语境", title: "放回语境", text: "兔走触株，折颈而死。", question: "“走”在这里更可能表示？", options: ["跑", "离开", "行走"], answer: 0, cue: "兔子撞到树桩才会折断脖子，动作必须是快速奔跑。" },
  ];
  const gate = gates[step];
  const right = picked === gate.answer;
  const advance = () => { setPicked(null); setStep((value) => Math.min(value + 1, gates.length - 1)); };

  return <section className="micro-gate">
    <div className="micro-copy"><p className="eyebrow">先热热身 · 三关读法</p><h2>先用一句话，<em>练出找线索的眼睛。</em></h2><p>初级不急着读长篇。每一关只多一点信息，学会用已知推未知。</p></div>
    <div className="micro-play" key={step}>
      <div className="micro-steps">{gates.map((item, index) => <span key={item.label} className={index === step ? "active" : index < step ? "done" : ""}><b>{index < step ? "✓" : `0${index + 1}`}</b>{item.label}</span>)}</div>
      <p className="micro-label">第{step + 1}关 · {gate.title}</p><blockquote>{gate.text}</blockquote><h3>{gate.question}</h3>
      <div className="micro-options">{gate.options.map((option, index) => <button key={option} onClick={() => setPicked(index)} className={picked === index ? "selected" : ""}>{String.fromCharCode(65 + index)}. {option}</button>)}</div>
      {picked !== null && <div className={right ? "micro-feedback pass" : "micro-feedback retry"}><b>{right ? "找对了" : "再看一眼"}</b><span>{right ? gate.cue : "先别查答案，想一想这句话描写的画面。"}</span>{right && step < gates.length - 1 && <button onClick={advance}>下一关 →</button>}{right && step === gates.length - 1 && <em>三关完成，去读完整故事吧。</em>}</div>}
    </div>
  </section>;
}

function Reading({ article, selectedNote, hintLevel, onSelect, onHint, onPickLevel, evidenceSelected, evidenceChecked, transferAnswer, onToggleEvidence, onCheckEvidence, onTransferAnswer, onPractice, onBack }: {
  article: Article; selectedNote: WordNote | null; hintLevel: number; onSelect: (note: WordNote) => void; onHint: () => void; onPickLevel: (level: number) => void; evidenceSelected: number[]; evidenceChecked: boolean; transferAnswer: number | null; onToggleEvidence: (index: number) => void; onCheckEvidence: () => void; onTransferAnswer: (index: number) => void; onPractice: () => void; onBack: () => void;
}) {
  const hintRef = useRef<HTMLElement>(null);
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
  const promptNames = ["", "第一层 · 结构推断 · 看结构和位置", "第二层 · 语境推断 · 看前后句", "第三层 · 语境推断 · 放回全篇"];
  const stuckOptions = ["这个词和前后怎么对应？", "这句话读不通", "不知道整篇在说什么"];
  const evidencePass = selectedNote ? evidenceSelected.length === selectedNote.evidenceAnswer.length && selectedNote.evidenceAnswer.every((index) => evidenceSelected.includes(index)) : false;
  return <section className="reading-page content-wrap">
    <div className="reader-top"><button className="back" onClick={onBack}>← 文章列表</button><span>阅读中 · 点击金色字词获取线索</span></div>
    <div className="progress"><span /><span /><span className="off" /></div>
    <div className="reader-layout">
      <article className="text-card">
        <div className="article-meta"><span>初级卷 · {article.minutes}分钟</span><span>{article.theme}</span><span className="theme-cat">{article.themeCategory}</span></div>
        <h1>{article.title}</h1><p className="source">{article.author}</p>
        <div className="classical-text">{article.paragraphs.map((paragraph, paragraphIndex) => <p key={paragraphIndex}>{paragraph.map((segment, segmentIndex) => {
          const note = segment.noteId ? article.notes.find((item) => item.id === segment.noteId) : undefined;
          return note ? <button key={segmentIndex} className="term" aria-controls="word-hints" aria-pressed={selectedNote?.id === note.id} onClick={(event) => selectTerm(note, event.currentTarget)}>{segment.text}</button> : <span key={segmentIndex}>{segment.text}</span>;
        })}</p>)}</div>
        <div className="reading-tip"><span>✦</span><p><b>本篇任务：{article.mission}</b> 有不认识的字可以先跳过，先把整句读通；金色字词不会马上告诉你答案，先找线索，再收进证据匣。<em className="ladder">字不离词，词不离句，句不离段，段不离文。</em></p></div>
        <ReadingCompass article={article} />
        <YinYangTrail article={article} key={article.id} />
        <button className="primary-button" onClick={onPractice}>我读完了，去练一练 <span>→</span></button>
      </article>
      <aside id="word-hints" ref={hintRef} tabIndex={-1} className="hint-card" aria-label="字词语境提示" aria-live="polite">
        {selectedNote && <button className="return-to-text" onClick={() => focusReadingTarget(lastTermRef.current)}>↑ 回到原文字词</button>}
        {selectedNote ? <>
          <div className="hint-head"><div><span>正在推理</span><h2>“{selectedNote.term}”</h2></div><span className={`tag ${selectedNote.category === "积累" ? "memory" : "reason"}`}>{selectedNote.category}</span></div>
          <div className="context-rail" aria-label="语境推理进度"><span className={hintLevel >= 1 ? "lit" : ""}>结构</span><i /><span className={hintLevel >= 2 ? "lit" : ""}>句间</span><i /><span className={hintLevel >= 3 ? "lit" : ""}>篇章</span></div>
          <div className="stuck-picker"><p>我卡在哪里？</p><div>{stuckOptions.map((item, index) => <button key={item} type="button" className={hintLevel === index + 1 ? "stuck-chip active" : "stuck-chip"} onClick={() => onPickLevel(index + 1)}>{item}</button>)}</div></div>
          {hintLevel === 0 ? <div className="hint-empty"><span>？</span><h3>先不要急着看答案</h3><p>先从结构开始：字词的位置、对应和动作，常常会告诉你方向。</p></div> : <div className="clue"><p>{promptNames[hintLevel]}</p><h3>{selectedNote.prompts[hintLevel - 1]}</h3></div>}
          {hintLevel < 3 ? <button className="outline-button" onClick={onHint}>{hintLevel === 0 ? "领取第一个线索" : "继续寻找线索"} <span>→</span></button> : <>
            <div className="answer"><p>你已找到释义</p><strong>{selectedNote.finalMeaning}</strong><small>接下来，用原文替你的判断作证。</small></div>
            <div className="evidence-box"><p className="mission-label">证据匣 · 小任务</p><h3>{selectedNote.evidencePrompt}</h3>
              {selectedNote.evidenceOptions.map((option, index) => <button key={option} onClick={() => onToggleEvidence(index)} className={evidenceSelected.includes(index) ? "evidence-choice chosen" : "evidence-choice"}><i>{evidenceSelected.includes(index) ? "✓" : "＋"}</i>{option}</button>)}
              <button className="evidence-check" disabled={!evidenceSelected.length} onClick={onCheckEvidence}>核对我的证据</button>
              {evidenceChecked && <p className={evidencePass ? "evidence-feedback pass" : "evidence-feedback retry"}>{evidencePass ? "证据成立！你的判断有原文支持。" : "再看看：你要找的是直接支持这个词义的原文线索。"}</p>}
            </div>
            {evidenceChecked && evidencePass && <div className="transfer-box"><p className="mission-label">举一反三 · 迁移关</p><blockquote>{selectedNote.transfer.text}</blockquote><h3>{selectedNote.transfer.question}</h3>{selectedNote.transfer.options.map((option, index) => <button className={transferAnswer === index ? "transfer-choice selected" : "transfer-choice"} key={option} onClick={() => onTransferAnswer(index)}><span>{String.fromCharCode(65 + index)}</span>{option}</button>)}{transferAnswer !== null && <p className={transferAnswer === selectedNote.transfer.answer ? "evidence-feedback pass" : "evidence-feedback retry"}>{transferAnswer === selectedNote.transfer.answer ? `答对了：${selectedNote.transfer.reason}` : "先回到这句话的前后线索，再试一次。"}</p>}</div>}
          </>}
        </> : <div className="hint-empty idle"><span>◌</span><h3>点击文中的金色字词</h3><p>我们会从句子、上下文和全文，陪你一起找到意思。</p></div>}
      </aside>
    </div>
  </section>;
}

function YinYangTrail({ article }: { article: Article }) {
  const [facts, setFacts] = useState<number[]>([]);
  const [checked, setChecked] = useState(false);
  const [conclusion, setConclusion] = useState<number | null>(null);
  const factReady = facts.length > 0;
  // 正确答案按篇目轮换位置，避免“阴”的正确项永远在第一项；干扰项按篇目定制。
  const insight = useMemo(() => {
    const decoys = [...article.compass.yinDecoys];
    const rotation = Math.max(0, articles.findIndex((item) => item.id === article.id)) % 3;
    const options = [...decoys];
    options.splice(rotation, 0, article.compass.yin[0]);
    return { options, correctIndex: rotation };
  }, [article]);
  const chosenFacts = [...facts].sort((left, right) => left - right).map((index) => article.compass.yang[index]);
  const toggle = (index: number) => { setChecked(false); setFacts((current) => current.includes(index) ? current.filter((item) => item !== index) : [...current, index]); };
  return <section className="yin-yang-trail">
    <div className="trail-heading"><div><p className="eyebrow">证据推理 · 阴阳一线</p><h2>先看见“阳”，再说出“阴”</h2></div><span>事实 ≠ 结论</span></div>
    <p className="trail-intro">“阳”是原文里看得见的事；“阴”是你根据这些事推出来的人物、情感或道理。两者不能混在一起。</p>
    <div className="trail-grid">
      <div className="trail-side yang-side"><p><b>阳</b> 原文事实</p><h3>哪些事在文中真的发生了？</h3>{article.compass.yang.map((fact, index) => <button key={fact} onClick={() => toggle(index)} className={facts.includes(index) ? "fact-choice chosen" : "fact-choice"}><i>{facts.includes(index) ? "✓" : "＋"}</i>{fact}</button>)}<button className="fact-check" disabled={!factReady} onClick={() => setChecked(true)}>我选好了</button></div>
      <div className="trail-arrow" aria-hidden="true"><span>证据</span>→<span>推理</span></div>
      <div className="trail-side yin-side"><p><b>阴</b> 深层理解</p><h3>这些事实更支持哪一种理解？</h3>{checked ? <>{insight.options.map((item, index) => <button key={item} onClick={() => setConclusion(index)} className={conclusion === index ? "insight-choice selected" : "insight-choice"}><i>{String.fromCharCode(65 + index)}</i>{item}</button>)}{conclusion !== null && <div className={conclusion === insight.correctIndex ? "insight-feedback pass" : "insight-feedback retry"}>{conclusion === insight.correctIndex ? `推理成立：你选了“${chosenFacts.join("”“")}”，所以${article.compass.yin[0]}。` : "这个判断没有被原文事实充分支持。再回到左侧，看看人物做了什么。"}</div>}</> : <div className="yin-empty">先从左侧收集至少一条原文事实，再来作判断。</div>}</div>
    </div>
  </section>;
}

function ReadingCompass({ article }: { article: Article }) {
  const items = [
    { title: "不变量", subtitle: "多数篇目都这样用，可以先积累", className: "stable", entries: article.compass.stable },
    { title: "变量", subtitle: "这一次要放回语境判断", className: "variable", entries: article.compass.variable },
    { title: "阳", subtitle: "原文中能够看见的事实", className: "yang", entries: article.compass.yang },
    { title: "阴", subtitle: "由证据支持的理解", className: "yin", entries: article.compass.yin },
  ];
  return <details className="reading-compass" open>
    <summary><span>读法罗盘</span><b>用“四个方向”读这一篇</b><i>⌄</i></summary>
    <p className="compass-intro">先把能积累的与这次要判断的分开；再把原文事实与自己的理解分开。“不变量”指多数篇目里的常见用法，并非永远不变，遇到例外仍要回到语境。三层提示对应猜读法：结构推断（初级）→ 语境推断（进阶）；「文章时代背景结合法」属高阶，本 Demo 不涉及。</p>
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
    <div className="practice-heading"><p className="eyebrow">读完再练，记得更牢</p><h1>用线索回答这 3 道题</h1><p>答错也没关系，提交后会看到理由。</p></div>
    <div className="question-list">{article.questions.map((question, questionIndex) => <section className="question" key={question.question}>
      <span className="question-no">0{questionIndex + 1}</span><h2>{question.question}</h2>
      <div className="options">{orderedQuestions[questionIndex].options.map((option, optionIndex) => <button key={option} onClick={() => onAnswer(questionIndex, optionIndex)} className={answers[questionIndex] === optionIndex ? "selected" : ""}><i>{String.fromCharCode(65 + optionIndex)}</i>{option}</button>)}</div>
      {answers[questionIndex] !== undefined && <p className={`feedback ${answers[questionIndex] === orderedQuestions[questionIndex].correctIndex ? "correct" : "wrong"}`}>{answers[questionIndex] === orderedQuestions[questionIndex].correctIndex ? "答对了。" : "再想想。"} {question.explanation}</p>}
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
      <section className="learning-card"><span className="icon reason-icon">悟</span><p>今天学会推理的</p><h2>这些词要放进语境</h2>{reason.map((note) => <div className="word-row wrap-row" key={note.id}><b>{note.term}</b><span>{note.finalMeaning}</span><small className="other-context">换一个语境：{note.transfer.text}</small></div>)}<small>下次遇到它，先看前后句，再判断意思。</small></section>
    </div>
    <div className="result-actions"><button className="outline-button" onClick={onAgain}>再读一遍</button><button className="primary-button" onClick={onLibrary}>选择下一篇 <span>→</span></button></div>
  </section>;
}
