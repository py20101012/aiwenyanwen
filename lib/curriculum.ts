import source from "./curriculum-source.json";
import { annotations } from "./curriculum-notes";
import { evidenceTasks, extensionTasks, readingTasks, transferTasks, wordTasks } from "./curriculum-teaching";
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
  const { term, meaning, focus, interpretation, evidence } = annotation;
  const level = (Math.floor(index / 25) + 1) as 1 | 2 | 3 | 4;
  const descriptor = levels[level - 1];
  const id = `course-${String(lesson.number).padStart(3, "0")}`;
  const wordTask = wordTasks[index];
  const readingTask = readingTasks[index];
  const evidenceTask = evidenceTasks[index];
  const transferTask = transferTasks[index];
  const vocabularyOptions = [meaning, wordTask[0], wordTask[1]];
  const contextOptions = [interpretation, readingTask[0], readingTask[1]];
  const evidenceOptions = evidenceTask.slice(1);
  if (evidenceOptions.some((quote) => !lesson.text.includes(quote))) throw new Error(`Evidence is not verbatim in lesson ${lesson.number}`);
  // 词义积累不能被伪装成“单靠一句必能猜出”。这里先定位用法，再用常见义代入核对。
  const clauses = lesson.text.match(/[^，。；！？：]+[，。；！？：]?/g) ?? [lesson.text];
  const wordClause = clauses.find((clause) => clause.includes(term))!;
  const wordLocations = [wordClause, ...clauses.filter((clause) => !clause.includes(term)).slice(0, 2)];
  if (wordLocations.length !== 3 || !wordTask[2].includes(term)) throw new Error(`Invalid word task for lesson ${lesson.number}`);
  const notes: WordNote[] = [
    { id: "word", term, category: "积累", finalMeaning: meaning,
      prompts: [`先读这一小句：“${wordClause}”。“${term}”修饰谁，或与哪个词搭配？`, `将你知道的常见义代入，再读完整前后句。注意排除“${wordTask[0]}”与“${wordTask[1]}”这些在本篇不合适的读法。`, `常见义要靠积累，文本用来核对这次用法；有些词不能只凭字形或一小句猜定。读通《${lesson.title}》后再检验候选解释。`],
      evidencePrompt: `先定位用法：哪一小句含有“${term}”？（定位不等于已证明词义）`,
      evidenceOptions: wordLocations, evidenceAnswer: [0],
      transfer: { text: wordTask[2], question: `这则自拟短句中，“${term}”最合适的解释是？`, options: vocabularyOptions, answer: 0, reason: `本句使用“${term}”的“${meaning}”义。将这个意思代入新句核对搭配；本次可用不代表其他语境永远不变。` } },
    { id: "context", term: focus, category: "推理", finalMeaning: interpretation,
      prompts: [readingTask[2], `带着问题找上下文：${evidenceTask[0]}先自己圈出相关字句，再核对前后的动作、状态或关系。`, readingTask[3]],
      evidencePrompt: `${evidenceTask[0]}（各项均为本篇原文，需比较它们的作用。）`, evidenceOptions, evidenceAnswer: [0],
      transfer: { text: transferTask[0], question: "根据这则自拟新情境，哪项判断有依据？", options: transferTask.slice(1, 4), answer: 0, reason: transferTask[4] } },
  ];
  const questions: Article["questions"] = [
    { question: `“${term}”在本篇中最合适的解释是？`, options: vocabularyOptions, correctIndex: 0, explanation: `本篇可将“${term}”解释为“${meaning}”，再代入完整句子核对。` },
    { question: `结合前后文，怎样理解“${focus}”？`, options: contextOptions, correctIndex: 0, explanation: `原文“${evidence}”支持这样的理解：${interpretation}。` },
    { question: evidenceTask[0], options: evidenceOptions, correctIndex: 0, explanation: `本题要求准确定位：应选“${evidenceTask[1]}”。另外两项也出自原文，但不是题目所问的具体内容；不能仅凭“是原句”就当作同样有效的依据。` },
  ];
  for (const task of extensionTasks.filter((task) => Number(task[0]) === lesson.number)) {
    questions.push({ question: task[1], options: task.slice(2, 5), correctIndex: 0, explanation: task[5] });
  }
  if (questions.length !== (level <= 2 ? 3 : level + 1)) throw new Error(`Invalid exercise count for lesson ${lesson.number}`);
  return {
    id, title: lesson.title, author: `用户提供《100篇梯度小古文全集》第 ${lesson.number} 篇 · 练习材料，未标古籍出处`,
    level, levelLabel: `L${level} ${descriptor.name}`, sourceNumber: lesson.number, minutes: 4 + level * 2,
    theme: descriptor.caption, themeCategory: index < 20 || [39, 40, 66, 67, 75].includes(lesson.number) ? "我与自然宇宙" : "我与自我 / 他人",
    summary: `${lesson.text.match(/^.*?[。！？]/)?.[0] ?? lesson.text} 从具体字句读起，练习${descriptor.caption}。`, mission: `围绕“${focus}”核对字句与关系，区分直接写出、上下文支持和暂不能确定的内容。`, reward: `留下「${descriptor.seal}」墨印`,
    compass: { stable: [`“${term}”可积累的候选义：${meaning}（本篇适用，不是任何语境唯一词义）`], variable: [`核对“${focus}”与前后文的关系；不要只凭标题或单字定解。`], yang: [evidence], yin: [interpretation], yinDecoys: [readingTask[0], readingTask[1]] },
    paragraphs: segmentText(lesson.text, notes), notes, questions,
  };
});
