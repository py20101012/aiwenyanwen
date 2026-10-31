import source from "./curriculum-source.json";
import { annotations } from "./curriculum-notes";
import type { Article, Segment, WordNote } from "./content";

export const levels = [
  { id: 1, name: "启蒙", caption: "看见画面", description: "短句入门，积累常见词，读出景物与动作。", seal: "芽" },
  { id: 2, name: "进阶", caption: "读通关系", description: "联系前后句，分清条件、转折与行动。", seal: "叶" },
  { id: 3, name: "提升", caption: "循事明理", description: "追踪人物的变化，用事实支持你的理解。", seal: "林" },
  { id: 4, name: "拔高", caption: "审辨有据", description: "比较观点与依据，识别过度推断与结论边界。", seal: "山" },
] as const;

function segmentText(text: string, notes: WordNote[]): Segment[][] {
  // Longer phrases take precedence. The word tray also exposes overlapping notes.
  const terms = [...notes].sort((a, b) => b.term.length - a.term.length);
  const segments: Segment[] = [];
  let plain = "";
  for (let i = 0; i < text.length;) {
    const note = terms.find((item) => text.startsWith(item.term, i));
    if (note) {
      if (plain) segments.push({ text: plain });
      plain = ""; segments.push({ text: note.term, noteId: note.id }); i += note.term.length;
    } else { plain += text[i++]; }
  }
  if (plain) segments.push({ text: plain });
  return [segments];
}

export const curriculum: Article[] = source.map((lesson, index) => {
  const annotation = annotations[index];
  if (!annotation || !lesson.text.includes(annotation.term) || !lesson.text.includes(annotation.focus) || !lesson.text.includes(annotation.evidence)) throw new Error(`Invalid annotation for lesson ${lesson.number}: ${lesson.title}`);
  const { term, meaning, focus, interpretation, evidence, counterfactual } = annotation;
  const level = (Math.floor(index / 25) + 1) as 1 | 2 | 3 | 4;
  const descriptor = levels[level - 1];
  const id = `course-${String(lesson.number).padStart(3, "0")}`;
  const firstSentence = lesson.text.match(/^.*?[。！？]/)?.[0] ?? lesson.text;
  const wrongMeanings = [...new Set(annotations.map((item) => item.meaning))].filter((item) => item !== meaning);
  const vocabularyOptions = [meaning, wrongMeanings[(index * 3 + 5) % wrongMeanings.length], wrongMeanings[(index * 3 + 17) % wrongMeanings.length]];
  const contextOptions = [interpretation, counterfactual, "仅凭这几句就能确定作者的生平经历"];
  const evidenceOptions = [evidence, `改写情境：${counterfactual}`, "因为标题好听，所以无需查看原文"];
  const notes: WordNote[] = [
    { id: "word", term, category: "积累", finalMeaning: meaning,
      prompts: [`找到“${term}”在句中的位置，试试用一个现代词代入。`, `把代入后的话连起来读，是否与“${firstSentence}”构成的画面或事情一致？`, `整篇围绕《${lesson.title}》展开。常见义可以积累，但最终要让全句通顺，不能只看单字。`],
      evidencePrompt: "核对词义时，哪种做法有文本依据？",
      evidenceOptions: [`回到《${lesson.title}》中“${term}”所在的句子，核对动作与关系`, "只看字形，不读句子", "只凭自己喜欢哪种意思"], evidenceAnswer: [0],
      transfer: { text: `词义复核卡：“${term}”在本篇作“${meaning}”理解。`, question: "另一篇出现这个字词，该怎样使用这次积累？", options: ["把常见义作为候选，再用新句子的结构与语境验证", "不读新句子，永远套用本篇意思", "既然可能有变化，就完全不需要积累"], answer: 0, reason: "积累提供候选词义，语境决定这一次是否适用。此卡是复核方法，不是新增古文引文。" } },
    { id: "context", term: focus, category: "推理", finalMeaning: interpretation,
      prompts: [`看“${focus}”在句中连接了哪些词，或描写了什么状态。`, `对照原文：“${evidence}”。哪些内容能支持你的判断？`, `放回《${lesson.title}》，区分文字写出的内容、你的解释和文章没有交代的事情。试想若改成“${counterfactual}”，理解会不会变化？`],
      evidencePrompt: `理解“${focus}”时，哪一项来自原文？`, evidenceOptions, evidenceAnswer: [0],
      transfer: { text: `反事实练习（自拟，非原文）：${counterfactual}。`, question: `换成这个情境后，还能直接沿用“${interpretation}”的判断吗？`, options: ["不能，支撑原判断的情境已经改变", "能，字词和结论在任何情况下都不变", "只要记住标题就可以不看新情境"], answer: 0, reason: `原判断依赖“${evidence}”；改写改变了这一依据，必须重新判断。` } },
  ];
  const questions: Article["questions"] = [
    { question: `“${term}”在本篇中最合适的解释是？`, options: vocabularyOptions, correctIndex: 0, explanation: `本篇可将“${term}”解释为“${meaning}”，再代入完整句子核对。` },
    { question: `结合前后文，怎样理解“${focus}”？`, options: contextOptions, correctIndex: 0, explanation: `原文“${evidence}”支持这样的理解：${interpretation}。` },
    { question: `哪一项能作为上述理解的原文证据？`, options: evidenceOptions, correctIndex: 0, explanation: `“${evidence}”是原文字句；改写情境不是原文，标题偏好也不是证据。` },
  ];
  if (level >= 3) questions.push({ question: "下面哪一项是在引用原文，而不是读者作出的解释？", options: [`原文写：“${evidence}”`, `据此理解：${interpretation}`, "作者必定亲眼见过这里写的每件事"], correctIndex: 0, explanation: "引用需要在原文中找到对应字句；解释需用字句支持，而作者经历不能凭文章内容就断定。" });
  if (level === 4) questions.push({ question: "读完这则材料，怎样对待它表达的观点最稳妥？", options: ["先看本篇怎样论述，再辨别适用条件，不能推出所有人必然如此", "文字表达得肯定，就证明现实中绝无例外", "没有注明作者，所以每一句内容都必定错误"], correctIndex: 0, explanation: "短篇的叙述和劝勉不是对现实的普遍证明。理解作者表达的意思与认可一切绝对化判断，是两件不同的事。" });
  return {
    id, title: lesson.title, author: `用户提供《100篇梯度小古文全集》第 ${lesson.number} 篇 · 练习材料，未标古籍出处`,
    level, levelLabel: `L${level} ${descriptor.name}`, sourceNumber: lesson.number, minutes: 4 + level * 2,
    theme: descriptor.caption, themeCategory: index < 20 || [39, 40, 66, 67, 75].includes(lesson.number) ? "我与自然宇宙" : "我与自我 / 他人",
    summary: interpretation, mission: `读懂“${focus}”，用原文说明你的判断。`, reward: `留下「${descriptor.seal}」墨印`,
    compass: { stable: [`“${term}”的本篇常见义：${meaning}`], variable: [`“${focus}”的理解要结合“${evidence}”`], yang: [evidence], yin: [interpretation], yinDecoys: [counterfactual, "仅凭这几句就能确定作者的生平经历"] },
    paragraphs: segmentText(lesson.text, notes), notes, questions,
  };
});
