"use client";

import { useState } from "react";
import { conceptPairs, readingMethods } from "@/lib/reading-methods";
import { orderOptions } from "@/lib/option-order";
import { AttemptChoice } from './attempt-choice';
import { ThinkingPrompt, visitLearningSection } from './course-method';

export function MethodLab() {
  const [selected, setSelected] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const method = readingMethods[selected];
  const main = orderOptions([...method.options], method.answer, `${method.id}-method`);
  const transfer = orderOptions([...method.transfer.options], method.transfer.answer, `${method.id}-new-context`);
  const picked = answers[method.id];
  const nextPicked = answers[`${method.id}-transfer`];
  return <details className="method-lab" id="method-lab">
    <summary><span>读法工坊</span><strong>把“怎么读”也学明白</strong><small>两组概念 · 三种方法 · 六道即时练习</small></summary>
    <div className="method-content">
      <p className="source-notice">根据提供的会议材料、全息语文图谱和参考 HTML 整理，练习待教师审定。下列是可选择的读法，不是必须依次过的三关，也不对应 L1–L4 四个材料等级。</p>
      <div className="concept-pairs">{conceptPairs.map((pair) => <section key={pair.title}><h3>{pair.title}</h3><strong>{pair.question}</strong><p>{pair.text}</p><blockquote>{pair.example}</blockquote></section>)}</div>
      <p className="method-connection">例如“童子取书，读之；遇疑则问，师解之”：读、问、解的常见用法可以积累；两个“之”分别承接书和疑问，需要判断。读书、发问、解答是行动；“主动求学”是由行动支持的理解。两组概念在同一次阅读中一起使用。</p>
      <div className="filter-tabs" aria-label="猜读方法">{readingMethods.map((item, index) => <button key={item.id} aria-pressed={selected === index} className={selected === index ? "active" : ""} onClick={() => setSelected(index)}>{item.title}</button>)}</div>
      <section className="method-lesson" key={method.id}>
        <p className="eyebrow">{method.subtitle}</p><blockquote className="method-quote" id={`method-original-${method.id}`} tabIndex={-1}>{method.text}</blockquote><h3>{method.prompt}</h3>
        <details className="method-clue"><summary>先看一条线索</summary><p>{method.cue}</p></details>
        <ThinkingPrompt label="先说一说：这个解释为什么读得通？" />
        <AttemptChoice id={`method-main-${method.id}`} label={method.prompt} options={main.options.map((label, value) => ({ label, value }))} correctValue={main.correctIndex} answer={picked} onConfirm={value => setAnswers(current => ({ ...current, [method.id]: value }))} onLocate={() => visitLearningSection(`method-original-${method.id}`)} locateLabel="回到这段语境" explanation={<p>{method.reason}</p>} incorrectExplanation={<><p>把这个解释代回完整句子，检查对象和前后关系是否读得通。</p><p>{method.reason}</p></>} />
        <details className="method-transfer method-clue"><summary>换个语境，再判断一次 · {nextPicked === undefined ? '未核对' : nextPicked === transfer.correctIndex ? '当前判断吻合' : '待订正'}</summary><p>可以直接挑战新语境，也可以先回头读线索；不要求先答对上一题。</p><blockquote id={`method-transfer-original-${method.id}`} tabIndex={-1}>{method.transfer.text}</blockquote><h3>{method.transfer.prompt}</h3><AttemptChoice id={`method-transfer-${method.id}`} label={method.transfer.prompt} options={transfer.options.map((label, value) => ({ label, value }))} correctValue={transfer.correctIndex} answer={nextPicked} onConfirm={value => setAnswers(current => ({ ...current, [`${method.id}-transfer`]: value }))} onLocate={() => visitLearningSection(`method-transfer-original-${method.id}`)} locateLabel="回到新语境" explanation={<p>{method.transfer.reason}</p>} incorrectExplanation={<><p>这一次的对象和条件变了吗？请回到新语境检查。</p><p>{method.transfer.reason}</p></>} /></details>
        <p className="source-notice">依据：{method.source}。工坊是即时练习，刷新会重新开始，不计入篇目墨印或能力评级。</p>
      </section>
    </div>
  </details>;
}
