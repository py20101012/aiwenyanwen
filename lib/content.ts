export type Segment = { text: string; noteId?: string };

export type WordNote = {
  id: string;
  term: string;
  category: "积累" | "推理";
  finalMeaning: string;
  prompts: [string, string, string];
  evidencePrompt: string;
  evidenceOptions: string[];
  evidenceAnswer: number[];
  transfer: { text: string; question: string; options: string[]; answer: number; reason: string };
};

export type Question = { question: string; options: string[]; correctIndex: number; explanation: string };

export type Article = {
  id: string; title: string; author: string; minutes: number; theme: string; summary: string;
  mission: string; reward: string; paragraphs: Segment[][]; notes: WordNote[]; questions: Question[];
};

// 原文取自用户提供的“原材料/初级”文件夹；词义、提示、证据与迁移任务为 Demo 标注。
export const articles: Article[] = [
  {
    id: "xuruzi", title: "徐孺子赏月", author: "《世说新语·言语》", minutes: 6, theme: "月下巧思",
    summary: "九岁的徐孺子用人的眼睛说明月亮为什么不能空无一物。", mission: "月亮里少了什么？用文中的比喻把它找回来。", reward: "拾得「观物」墨印",
    paragraphs: [
      [{ text: "徐孺子年九岁，" }, { text: "尝", noteId: "chang" }, { text: "月下戏。" }],
      [{ text: "人语之曰：“" }, { text: "若令", noteId: "ruoling" }, { text: "月中无物，当极明邪？”" }],
      [{ text: "徐曰：“不然。譬如人眼中有瞳子，无此必不明。”" }],
    ],
    notes: [
      { id: "chang", term: "尝", category: "积累", finalMeaning: "曾经", prompts: ["先看“年九岁”：这句话正在交代徐孺子小时候的一件事。", "“月下戏”是他过去做过的事，不是正在发生的命令。", "放回故事：九岁的徐孺子曾在月下玩耍，接着才有人提出问题。"], evidencePrompt: "哪一处最能帮你判断“尝”是在说过去发生的事？", evidenceOptions: ["年九岁", "月中无物", "人眼中有瞳子"], evidenceAnswer: [0], transfer: { text: "童子尝见雁南飞，今复见之。", question: "这里“尝见”最接近哪种意思？", options: ["曾经见过", "正在看见", "试着抓住"], answer: 0, reason: "“今复见之”提示此前已经见过一次。" } },
      { id: "ruoling", term: "若令", category: "推理", finalMeaning: "假使、假如", prompts: ["先看后面的问题：说话的人在设想“月中无物”会怎样。", "“当极明邪”不是在陈述事实，而是在问一种可能。", "整段是提问与回答；“若令”把一个假设摆出来，请徐孺子判断。"], evidencePrompt: "选出最能证明这是一种“假设”的句子。", evidenceOptions: ["当极明邪", "年九岁", "人眼中有瞳子"], evidenceAnswer: [0], transfer: { text: "若令雨止，吾当出门。", question: "这句话表示什么？", options: ["假如雨停，我就出门", "雨已经停了", "我让雨停下来"], answer: 0, reason: "“若令”先提出条件，后面再说可能的行动。" } },
    ],
    questions: [
      { question: "“尝月下戏”中“尝”的意思是？", options: ["品尝", "曾经", "尝试"], correctIndex: 1, explanation: "“尝”在这里表示过去曾发生过的事。" },
      { question: "徐孺子把月亮比作什么？", options: ["人的眼睛", "人的瞳子", "明亮的镜子"], correctIndex: 0, explanation: "他说月亮如同人的眼睛，月中的东西如同瞳子。" },
      { question: "徐孺子是一个怎样的孩子？", options: ["善于观察、聪慧机智", "胆小不敢说话", "只喜欢玩耍"], correctIndex: 0, explanation: "他能用眼睛和瞳子的关系作比，回答得很有道理。" },
    ],
  },
  {
    id: "shouzhudaitu", title: "守株待兔", author: "《韩非子·五蠹》", minutes: 7, theme: "田边的选择",
    summary: "农夫偶然得到一只兔子后，放下农具等待下一次偶然。", mission: "还原田边发生的事：愿望和事实，到底差在哪里？", reward: "拾得「求证」墨印",
    paragraphs: [
      [{ text: "宋人有耕田者。田中有株，兔" }, { text: "走", noteId: "zou" }, { text: "触株，折颈而死。" }],
      [{ text: "因" }, { text: "释", noteId: "shi" }, { text: "其耒而守株，" }, { text: "冀", noteId: "ji" }, { text: "复得兔。" }],
      [{ text: "兔不可复得，而身为宋国笑。" }],
    ],
    notes: [
      { id: "zou", term: "走", category: "积累", finalMeaning: "跑", prompts: ["先看动作的结果：兔子撞到树桩，折断脖子死了。", "能撞到树桩的动作速度应当很快，不能只是慢慢行走。", "故事的偶然正来自兔子跑得快又撞上树桩，所以“走”在古文里是跑。"], evidencePrompt: "哪组文字能支撑“走”是快速奔跑？", evidenceOptions: ["触株，折颈而死", "宋人有耕田者", "而身为宋国笑"], evidenceAnswer: [0], transfer: { text: "敌既至，众人走避，门遂闭。", question: "这里“走避”怎样还原最合适？", options: ["奔逃躲避", "走去欢迎", "慢慢散步"], answer: 0, reason: "敌人来到、关门，组成了逃避的行动链。" } },
      { id: "shi", term: "释", category: "积累", finalMeaning: "放下", prompts: ["看它后面跟着“其耒”：耒是农具。", "农夫接下来不耕田，而是守着树桩等待。", "前后的行动发生改变，因此“释其耒”就是放下他的农具。"], evidencePrompt: "哪一处最能说明农夫不再继续耕作？", evidenceOptions: ["而守株", "田中有株", "兔不可复得"], evidenceAnswer: [0], transfer: { text: "释卷而起，出门迎客。", question: "“释卷”是什么意思？", options: ["放下书卷", "写满书卷", "寻找书卷"], answer: 0, reason: "“而起，出门”说明他先把正在读的书放下。" } },
      { id: "ji", term: "冀", category: "推理", finalMeaning: "希望", prompts: ["先看“复得兔”：农夫想再得到一只兔子。", "再看结局：“兔不可复得”正好否定了他的想法。", "全文把他的期待和结局并列；“冀”表示愿望，并不等于已经实现。"], evidencePrompt: "把“愿望”和“事实”各找一处放进证据匣。", evidenceOptions: ["冀复得兔", "兔不可复得", "宋人有耕田者"], evidenceAnswer: [0, 1], transfer: { text: "童子冀雨止，乃候于门。", question: "童子当时处于什么状态？", options: ["希望雨停，正在等待", "雨一定已经停了", "准备让雨变大"], answer: 0, reason: "“候于门”与“冀”一起说明他在期待，不是事实已经发生。" } },
    ],
    questions: [
      { question: "“兔走触株”中“走”的意思是？", options: ["跑", "行走", "离开"], correctIndex: 0, explanation: "古文中的“走”常表示跑。" },
      { question: "宋人后来为什么被嘲笑？", options: ["他把农具弄坏了", "他把偶然当成必然，荒废耕作", "他没有看见兔子"], correctIndex: 1, explanation: "农夫希望再次捡到兔子，便放下农具守着树桩。" },
      { question: "这个故事提醒我们？", options: ["不能心存侥幸，要脚踏实地", "兔子不能跑", "树桩一定有用"], correctIndex: 0, explanation: "偶然的事不能当成稳定的办法。" },
    ],
  },
  {
    id: "ouyang", title: "欧阳苦读", author: "《欧阳修苦读》", minutes: 8, theme: "荻笔与书灯",
    summary: "欧阳修家贫无书，却借书、抄书，昼夜不忘读书。", mission: "沿着欧阳修的读书脚印，找出他没有停下来的原因。", reward: "拾得「勤学」墨印",
    paragraphs: [
      [{ text: "欧阳公四岁而" }, { text: "孤", noteId: "gu" }, { text: "，家贫无资。太夫人以荻画地，教以书字。" }],
      [{ text: "多诵古人篇章。" }, { text: "及", noteId: "ji" }, { text: "其稍长，而家无书读，就闾里士人家借而读之，或因而抄录。" }],
      [{ text: "以至昼夜忘寝食，" }, { text: "惟", noteId: "wei" }, { text: "读书是务。自幼所作诗赋文字，下笔一如成人。" }],
    ],
    notes: [
      { id: "gu", term: "孤", category: "积累", finalMeaning: "幼年丧父", prompts: ["先看“欧阳公四岁而孤”：这里交代的是他很小的时候的家庭处境。", "后面紧接“家贫无资”，都在说求学开始时面临的困难。", "放回全文，他四岁失去父亲、家境贫寒，却在母亲教导下读书；“孤”指幼年丧父。"], evidencePrompt: "哪处最能说明“孤”说的是童年时期的处境？", evidenceOptions: ["四岁而孤", "昼夜忘寝食", "下笔一如成人"], evidenceAnswer: [0], transfer: { text: "幼而失怙，家人共抚之。", question: "这句话写的是什么？", options: ["幼年失去父亲", "孩子走失了", "父亲去远游"], answer: 0, reason: "“幼而”提示年幼，“失怙”指失去父亲。" } },
      { id: "ji", term: "及", category: "推理", finalMeaning: "等到", prompts: ["先看“稍长”：它说的是欧阳修长大一些之后。", "前文写四岁，后文写长大，时间正在向后推进。", "全文按成长顺序叙述读书经历，所以“及其稍长”是“等到他稍稍长大”。"], evidencePrompt: "哪一组时间线最能支撑“及”表示“等到”？", evidenceOptions: ["四岁 → 稍长", "借书 → 抄录", "昼夜 → 寝食"], evidenceAnswer: [0], transfer: { text: "及雨止，童子出门。", question: "“及雨止”连接的是什么？", options: ["等到雨停这个时间点", "让雨停下的动作", "跑到雨里"], answer: 0, reason: "后面的“出门”发生在雨停以后。" } },
      { id: "wei", term: "惟", category: "推理", finalMeaning: "只、只是", prompts: ["看本句：“昼夜忘寝食”写他读书投入到忘了睡和吃。", "再看“读书是务”：这里强调最要紧的事是读书。", "全文写他在困难中借书、抄书，说明“惟”用来突出他只把读书当作要务。"], evidencePrompt: "哪两处共同说明欧阳修把读书放在第一位？", evidenceOptions: ["昼夜忘寝食", "读书是务", "四岁而孤"], evidenceAnswer: [0, 1], transfer: { text: "惟求其理，不计其劳。", question: "“惟求其理”表达的重点是？", options: ["只求弄明白道理", "害怕辛劳", "不愿学习"], answer: 0, reason: "“不计其劳”进一步说明他专心追求的是道理。" } },
    ],
    questions: [
      { question: "欧阳修用什么学习写字？", options: ["用荻在地上画字", "用金笔写字", "只听别人读"], correctIndex: 0, explanation: "母亲“以荻画地，教以书字”。" },
      { question: "“及其稍长”中的“及”最合适的意思是？", options: ["和", "等到", "来得及"], correctIndex: 1, explanation: "它连接了“四岁”和“稍长”两个时间阶段。" },
      { question: "欧阳修的读书方式最能体现什么？", options: ["勤奋坚持，主动克服困难", "只依赖家里的书", "害怕写文章"], correctIndex: 0, explanation: "他借书、抄书，甚至昼夜忘记睡觉和吃饭。" },
    ],
  },
];

