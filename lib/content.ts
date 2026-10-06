export type Segment = { text: string; noteId?: string };

export type WordNote = {
  id: string;
  term: string;
  category: "积累" | "推理";
  finalMeaning: string;
  prompts: [string, string, string];
};

export type Question = {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
};

export type Article = {
  id: string;
  title: string;
  author: string;
  minutes: number;
  theme: string;
  summary: string;
  paragraphs: Segment[][];
  notes: WordNote[];
  questions: Question[];
};

export const articles: Article[] = [
  {
    id: "ouyang",
    title: "欧阳苦读",
    author: "《欧阳修苦读》节选",
    minutes: 8,
    theme: "勤学与坚持",
    summary: "在困顿中仍坚持读书的少年欧阳修。",
    paragraphs: [
      [{ text: "欧阳公四岁而孤，家贫无资。太夫人以荻画地，教以书字。" }],
      [{ text: "多诵古人篇章，" }, { text: "及", noteId: "ji" }, { text: "其稍长，而家无书读，就闾里士人家借而读之。" }],
      [{ text: "或因而抄录，日以继夜，" }, { text: "惟", noteId: "wei" }, { text: "恐不及。" }],
    ],
    notes: [
      { id: "ji", term: "及", category: "积累", finalMeaning: "到、等到", prompts: ["先看本句：“及其稍长”后面说的是他长大后的事。", "再看前后：前文写四岁，后文写长大，时间正在往后推进。", "全文按成长顺序写欧阳修读书，因此“及”连接的是前后两个时间阶段。"] },
      { id: "wei", term: "惟", category: "推理", finalMeaning: "只、只是", prompts: ["看本句：“惟恐不及”中的“恐”是担心。", "联系上句：他日夜抄录，担心的是什么？是时间不够。", "全文突出他家贫却勤学；“惟”在这里加强了“只担心来不及”的专注。"] },
    ],
    questions: [
      { question: "“及其稍长”中的“及”最合适的意思是？", options: ["和", "到、等到", "来得及"], correctIndex: 1, explanation: "句子从“四岁”写到“稍长”，这里是时间推进，意思是“等到”。" },
      { question: "欧阳修为什么要到邻里读书人家借书？", options: ["自己家没有书", "想认识更多朋友", "书被母亲收起来了"], correctIndex: 0, explanation: "文中直接写“家无书读，就闾里士人家借而读之”。" },
      { question: "“日以继夜”最能表现欧阳修怎样的特点？", options: ["贪玩", "勤奋好学", "害怕黑夜"], correctIndex: 1, explanation: "他白天接着夜晚抄书，表现了学习的勤奋和坚持。" },
    ],
  },
  {
    id: "xinghuan",
    title: "性缓",
    author: "《世说新语》故事改写",
    minutes: 6,
    theme: "做事从容",
    summary: "一个性情舒缓的人，面对匆忙也不失自己的节奏。",
    paragraphs: [
      [{ text: "刘宽性缓。有一次，夫人欲试其性，遣婢捧羹汁，" }, { text: "污", noteId: "wu" }, { text: "其朝服。" }],
      [{ text: "婢" }, { text: "惧", noteId: "ju" }, { text: "，不敢言。宽曰：“羹烂汝手？”其性度如此。" }],
    ],
    notes: [
      { id: "wu", term: "污", category: "积累", finalMeaning: "弄脏", prompts: ["看搭配：“羹汁”是汤汁，“朝服”是上朝穿的衣服。", "再看后句：婢女害怕，不敢说话，说明发生了不好的事。", "全文写夫人故意试探；汤汁落在衣服上，因此“污”是“弄脏”。"] },
      { id: "ju", term: "惧", category: "推理", finalMeaning: "害怕", prompts: ["看本句：“不敢言”说明婢女不敢开口。", "联系上句：她把汤汁弄脏了主人衣服，可能担心被责备。", "结合全文，刘宽没有责怪她；这反过来说明婢女先前的“惧”就是害怕。"] },
    ],
    questions: [
      { question: "“污其朝服”中“污”的意思是？", options: ["清洗", "弄脏", "赞美"], correctIndex: 1, explanation: "羹汁落到朝服上，使衣服变脏。" },
      { question: "婢女为什么“不敢言”？", options: ["不会说话", "害怕因弄脏衣服被责备", "正在背书"], correctIndex: 1, explanation: "要结合汤汁弄脏朝服这一前因，推断她害怕主人责怪。" },
      { question: "刘宽的性格最接近哪一项？", options: ["急躁严厉", "宽厚从容", "马虎懒惰"], correctIndex: 1, explanation: "他不责怪婢女，反而关心她的手，表现出宽厚从容。" },
    ],
  },
  {
    id: "songlian",
    title: "宋濂嗜学",
    author: "宋濂《送东阳马生序》节选",
    minutes: 10,
    theme: "主动求学",
    summary: "宋濂年少家贫，仍千方百计借书、抄书学习。",
    paragraphs: [
      [{ text: "余幼时即" }, { text: "嗜", noteId: "shi" }, { text: "学。家贫，无从致书以观，每假借于藏书之家，手自笔录，计日以还。" }],
      [{ text: "天大寒，砚冰坚，手指不可屈伸，弗之" }, { text: "怠", noteId: "dai" }, { text: "。录毕，走送之，不敢稍逾约。" }],
    ],
    notes: [
      { id: "shi", term: "嗜", category: "积累", finalMeaning: "特别爱好", prompts: ["看“嗜”后面紧跟“学”，它描述的是作者对学习的态度。", "联系下句：家贫仍借书、亲手抄书，说明这种态度很强烈。", "全文在讲求学经历，这些行动共同证明“嗜学”是“特别爱好学习”。"] },
      { id: "dai", term: "怠", category: "推理", finalMeaning: "懈怠、放松", prompts: ["看否定词：“弗”有“不”的意思。", "联系前文：天寒手指冻僵，他仍在抄书。", "全文强调克服困难读书，所以“弗之怠”就是不因此懈怠。"] },
    ],
    questions: [
      { question: "“余幼时即嗜学”中的“嗜”是？", options: ["讨厌", "特别爱好", "尝试"], correctIndex: 1, explanation: "后文的借书、抄书说明宋濂特别爱好学习。" },
      { question: "“弗之怠”中的“弗”表示？", options: ["不", "已经", "非常"], correctIndex: 0, explanation: "“弗”是“不”，句子说他没有因为寒冷而懈怠。" },
      { question: "宋濂借书后为什么“计日以还”？", options: ["害怕迟到", "遵守约定、珍惜借来的书", "书太重"], correctIndex: 1, explanation: "“计日以还”和“不敢稍逾约”都表现他信守约定。" },
    ],
  },
];

