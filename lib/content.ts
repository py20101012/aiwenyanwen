import { curriculum } from "./curriculum";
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
export type ReadingCompass = {
  stable: string[];
  variable: string[];
  yang: string[];
  yin: string[];
  // 两个针对性干扰项：读起来合理，但原文并不支持。
  yinDecoys: [string, string];
};

export type Article = {
  level?: 1 | 2 | 3 | 4; levelLabel?: string; sourceNumber?: number;
  id: string; title: string; author: string; minutes: number; theme: string;
  // 主题四大类：我与自我 / 我与他人 / 我与社会 / 我与自然宇宙（见《单独打印装订全息语文图》）
  themeCategory: string; summary: string;
  mission: string; reward: string; compass: ReadingCompass; paragraphs: Segment[][]; notes: WordNote[]; questions: Question[];
};

// 原文取自用户提供的“原材料/初级”文件夹；词义、提示、证据与迁移任务为 Demo 标注。
export const classics: Article[] = [
  {
    id: "xuruzi", title: "徐孺子赏月", author: "《世说新语·言语》", minutes: 6, theme: "月下巧思", themeCategory: "我与自然宇宙",
    summary: "九岁的徐孺子用人的眼睛说明月亮为什么不能空无一物。", mission: "月亮里少了什么？用文中的比喻把它找回来。", reward: "拾得「观物」墨印", compass: { stable: ["“尝”常表示曾经", "“譬如”可用来打比方"], variable: ["“若令”在这次对话中表示假使"], yang: ["徐孺子九岁时在月下玩", "他用眼睛和瞳子回答问题"], yin: ["这些回答支持他善于观察、聪慧机智" ], yinDecoys: ["他只是照着大人的话重复，没有自己的判断。", "月亮里真的少了一样看得见的东西，他才这样回答。"] },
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
    id: "shouzhudaitu", title: "守株待兔", author: "《韩非子·五蠹》", minutes: 7, theme: "田边的选择", themeCategory: "我与社会",
    summary: "农夫偶然得到一只兔子后，放下农具等待下一次偶然。", mission: "还原田边发生的事：愿望和事实，到底差在哪里？", reward: "拾得「求证」墨印", compass: { stable: ["古文“走”常表示跑", "“释”常表示放下"], variable: ["“冀”在这里是农夫的希望，不是事实"], yang: ["兔撞树桩而死", "农夫放下农具守着树桩", "兔子没有再出现"], yin: ["故事批评把偶然当必然、荒废耕作的做法"], yinDecoys: ["宋人很有耐心，只要守着树桩就一定还能等到兔子。", "这只是一次偶然的记录，故事并没有批评谁。"] },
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
    id: "ouyang", title: "欧阳苦读", author: "选自「初级」材料（原资料未标出处）", minutes: 8, theme: "荻笔与书灯", themeCategory: "我与自我",
    summary: "欧阳修家贫无书，却借书、抄书，昼夜不忘读书。", mission: "沿着欧阳修的读书脚印，找出他没有停下来的原因。", reward: "拾得「勤学」墨印", compass: { stable: ["“孤”指幼年丧父", "“惟”常有只、只是的意思"], variable: ["“及”在这里依据时间线判断为等到"], yang: ["母亲以荻画地教字", "欧阳修借书、抄书", "他昼夜忘寝食"], yin: ["这些行动支持他勤奋坚持、主动克服困难"], yinDecoys: ["他家藏书很多，所以不需要向别人借书。", "他读书只是为了讨母亲高兴，自己并不想学。"] },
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
  {
    id: "guanning", title: "管宁割席", author: "《世说新语·德行》", minutes: 7, theme: "一席之辨", themeCategory: "我与他人",
    summary: "管宁和华歆一同读书，却在两件小事中显出不同的志趣。", mission: "沿着两人的行动线索，判断管宁为何割席。", reward: "拾得「择友」墨印", compass: { stable: ["“废”常表示放下、停止"], variable: ["“子非吾友”要结合两人不同选择理解"], yang: ["管宁面对金子如瓦石", "华歆放下书去看车马", "管宁割席分坐"], yin: ["这些事实支持两人志趣不同的判断"], yinDecoys: ["管宁割席是因为他和华歆争抢那块金子。", "两人志趣其实相同，只是那天心情不好。"] },
    paragraphs: [
      [{ text: "管宁、华歆共园中锄菜。见地有片金，管挥锄与瓦石不异，华" }, { text: "捉", noteId: "zhuo" }, { text: "而掷去之。" }],
      [{ text: "又尝同席读书，有乘轩冕过门者，宁读书如故，歆" }, { text: "废", noteId: "fei" }, { text: "书出观。" }],
      [{ text: "宁割席分坐，曰：“子非吾友也。”" }],
    ],
    notes: [{ id: "zhuo", term: "捉", category: "推理", finalMeaning: "拾起", prompts: ["先看动作顺序：“捉”后面紧跟“掷去之”，是把它扔出去。", "再看前一句：“见地有片金”——地上有一片金子，人要先去拿它。", "拿了再扔，说明“捉”是拾起，不是现代常说的“抓住”。"], evidencePrompt: "哪一处最能说明“捉”是拾起？", evidenceOptions: ["捉而掷去之", "管挥锄与瓦石不异", "又尝同席读书"], evidenceAnswer: [0], transfer: { text: "童子见道旁遗履，捉而归之。", question: "这里“捉”是什么意思？", options: ["拾起", "抓住", "追赶"], answer: 0, reason: "前面说“道旁遗履”（路边掉落的鞋），后面是“归之”带回去，所以是拾起。" } }, { id: "fei", term: "废", category: "积累", finalMeaning: "放下", prompts: ["先看它后面跟着“书”：华歆本来正在读书。", "后面是“出观”，说明他停止读书，出去看热闹。", "把动作连起来：“废书出观”就是放下书本出去观看。"], evidencePrompt: "哪一处最直接说明华歆不再读书？", evidenceOptions: ["出观", "乘轩冕过门者", "宁读书如故"], evidenceAnswer: [0], transfer: { text: "废卷而起，迎客于门。", question: "“废卷”表示什么？", options: ["放下书卷", "弄坏书卷", "写完书卷"], answer: 0, reason: "后面“而起”说明先停止了读书动作。" } }],
    questions: [
      { question: "华歆“废书出观”是在做什么？", options: ["放下书本去看热闹", "认真继续读书", "去种菜"], correctIndex: 0, explanation: "“废书”是放下书本，“出观”是出去观看。" },
      { question: "管宁为什么割席？", options: ["华歆不是志趣相投的朋友", "席子太小", "他不想读书"], correctIndex: 0, explanation: "华歆面对金子和车马都容易分心，和管宁志趣不同。" },
      { question: "故事告诉我们交友要？", options: ["选择志同道合的朋友", "只看衣服贵不贵", "永远不看车马"], correctIndex: 0, explanation: "管宁用割席表明，他重视朋友是否有共同的志趣。" },
    ],
  },
  {
    id: "wangmei", title: "望梅止渴", author: "《世说新语·假谲》", minutes: 6, theme: "行军的梅林", themeCategory: "我与社会",
    summary: "曹操用一片想象中的梅林，暂时鼓起了口渴士兵的精神。", mission: "找出一句话如何改变了一队人的行动。", reward: "拾得「联想」墨印", compass: { stable: ["“闻”常表示听到"], variable: ["“乘此”要联系前句，指趁着士卒受鼓舞的时机"], yang: ["军队口渴且迷失取水道路", "曹操说前方有梅林", "士卒听后口中生津"], yin: ["曹操巧用联想鼓舞士卒，帮助队伍前进"], yinDecoys: ["曹操真的找到了一片梅林，大家都吃到了梅子。", "士卒不渴了，是因为他们在原地休息了很久。"] },
    paragraphs: [
      [{ text: "魏武行役，失汲道，军皆渴。乃令曰：“前有大梅林，" }, { text: "饶", noteId: "rao" }, { text: "子，甘酸，可以解渴。”" }],
      [{ text: "士卒" }, { text: "闻", noteId: "wen" }, { text: "之，口皆出水。乘此得及前源。" }],
    ],
    notes: [{ id: "rao", term: "饶", category: "推理", finalMeaning: "多、丰盛", prompts: ["看这一句在说梅林的什么：“大梅林，饶子”说的是树上果子。", "后面接“甘酸，可以解渴”——要解一群人的渴，果子数量必须多。", "所以“饶”在这里是果实多、丰盛。"], evidencePrompt: "哪一处支持“饶”表示果实多？", evidenceOptions: ["大梅林，饶子，甘酸，可以解渴", "士卒闻之，口皆出水", "乘此得及前源"], evidenceAnswer: [0], transfer: { text: "秋至谷熟，仓廪饶足。", question: "“饶足”最接近哪种意思？", options: ["充足", "杂乱", "空旷"], answer: 0, reason: "前面说“谷熟”，后面说仓库，写的是粮食充足。" } }, { id: "wen", term: "闻", category: "积累", finalMeaning: "听到", prompts: ["看它后面跟着“之”：士卒得到的是曹操刚才说的话。", "后面“口皆出水”是听到梅子酸甜后产生的反应。", "所以“士卒闻之”是士兵听到这番话。"], evidencePrompt: "哪一处显示士卒接收到了曹操的话？", evidenceOptions: ["口皆出水", "军皆渴", "前有大梅林"], evidenceAnswer: [0], transfer: { text: "闻鼓声，众皆整队。", question: "“闻鼓声”最合适的意思是？", options: ["听到鼓声", "看见鼓声", "制作鼓声"], answer: 0, reason: "“整队”是听到号令后的反应。" } }],
    questions: [
      { question: "士卒“口皆出水”的原因是？", options: ["想到梅子酸甜可以解渴", "已经喝到水", "遇见了大雨"], correctIndex: 0, explanation: "曹操提到甘酸的梅子，激起了士卒对酸味的联想。" },
      { question: "曹操的办法好在哪里？", options: ["巧用联想鼓舞士卒", "真的变出梅子", "让大家停止赶路"], correctIndex: 0, explanation: "这是一种暂时缓解口渴、鼓励继续前进的办法。" },
      { question: "“前源”指什么？", options: ["前方的水源", "一棵梅树", "士卒的家"], correctIndex: 0, explanation: "故事开头说他们迷失了取水的道路，最后到达前方水源。" },
    ],
  },
  {
    id: "wuqi", title: "吴起守信", author: "《吕氏春秋》", minutes: 6, theme: "一顿约饭", themeCategory: "我与他人",
    summary: "朋友失约未到，吴起仍不吃饭等待，直到第二天朋友到来。", mission: "追踪“约定”如何变成一个人的选择。", reward: "拾得「守信」墨印", compass: { stable: ["“期”常表示约定"], variable: ["“待公而食”要联系两人的约定理解"], yang: ["朋友答应回来吃饭", "朋友到晚上没有来", "吴起不吃饭等待"], yin: ["这些行动支持吴起守信用的理解"], yinDecoys: ["朋友失约，所以吴起决定以后不再理他。", "吴起不吃饭，是因为他自己忘了吃饭的时间。"] },
    paragraphs: [
      [{ text: "吴起出，遇故人，而止之食。故人曰：“诺，" }, { text: "期", noteId: "qi" }, { text: "返而食。”吴子曰：“待公而食。”" }],
      [{ text: "故人至暮不来，起不食待之。明日早，令人求故人。故人来，" }, { text: "方", noteId: "fang" }, { text: "与之食。" }],
    ],
    notes: [{ id: "fang", term: "方", category: "推理", finalMeaning: "才", prompts: ["看这句的位置：它是全篇最后一句，在“故人来”之后。", "前面写吴起“不食待之”，一直等到朋友来。", "朋友到了才一起吃饭，所以“方”表示“才”。"], evidencePrompt: "哪一处最能体现“方”是“才”？", evidenceOptions: ["故人来，方与之食", "起不食待之", "期返而食"], evidenceAnswer: [0], transfer: { text: "雨止，方出门。", question: "这里“方”是什么意思？", options: ["才", "将要", "刚才"], answer: 0, reason: "先“雨止”再“出门”，是雨停之后才出门。" } }, { id: "qi", term: "期", category: "积累", finalMeaning: "约定", prompts: ["看后面“返而食”：朋友答应回来一起吃饭。", "再看吴起的行动：他一直等到朋友来，说明两人有约。", "因此“期返而食”是约定返回后一起吃饭。"], evidencePrompt: "哪一处最能证明吴起认真对待这个约定？", evidenceOptions: ["起不食待之", "吴起出", "明日早"], evidenceAnswer: [0], transfer: { text: "与友期于桥，日暮犹待。", question: "“期于桥”是什么意思？", options: ["约在桥边见面", "路过桥边", "修理桥梁"], answer: 0, reason: "“日暮犹待”表明这是一个约定的见面地点。" } }],
    questions: [
      { question: "“期返而食”中的“期”是？", options: ["约定", "日期", "期待"], correctIndex: 0, explanation: "朋友答应返回后一起吃饭，是两人的约定。" },
      { question: "吴起如何对待和朋友的约定？", options: ["一直不吃饭等待朋友", "马上自己吃完", "忘记了约定"], correctIndex: 0, explanation: "朋友到晚上还没来，吴起仍然不吃饭等待。" },
      { question: "故事给人的启发是？", options: ["做人要信守承诺", "吃饭必须很晚", "朋友不能外出"], correctIndex: 0, explanation: "吴起用行动体现了守信用。" },
    ],
  },
  {
    id: "chenyuanfang", title: "陈太丘与友期行", author: "《世说新语·方正》", minutes: 8, theme: "门前的约定", themeCategory: "我与他人",
    summary: "朋友失约又责怪陈太丘，七岁的元方用“信”和“礼”作出回应。", mission: "在一场对话中，找出元方判断是非的两条依据。", reward: "拾得「知礼」墨印", compass: { stable: ["“去”常表示离开", "“期”常表示约定"], variable: ["“无信、无礼”是元方针对具体行为作出的判断"], yang: ["朋友过了正午没有到", "朋友责骂陈太丘", "元方指出两件事", "友人下车想拉元方，元方入门没有回头"], yin: ["元方聪慧善辩、懂得信与礼，态度也很坚定"], yinDecoys: ["元方被朋友责骂以后马上认错，并请对方原谅。", "陈太丘躲开朋友，是因为他害怕对方。"] },
    paragraphs: [
      [{ text: "陈太丘与友期行。期日中，过中不至，太丘舍" }, { text: "去", noteId: "qu" }, { text: "，去后乃至。" }],
      [{ text: "元方时年七岁，门外戏。客问元方：“尊君在不？”答曰：“待君久不至，已去。”" }],
      [{ text: "友人便怒曰：“非人哉！与人期行，相委而去。”元方曰：“君与家君期日中。日中不至，则是无信；对子骂父，则是无礼。”" }],
      [{ text: "友人惭，下车引之。元方入门不" }, { text: "顾", noteId: "gu" }, { text: "。" }],
    ],
    notes: [
      { id: "qu", term: "去", category: "积累", finalMeaning: "离开", prompts: ["看“过中不至”：朋友超过正午仍未到。", "后面说“去后乃至”，说明陈太丘已不在原地。", "前后形成先后：陈太丘离开后，朋友才到。"], evidencePrompt: "哪一处最能印证“去”是离开？", evidenceOptions: ["去后乃至", "期日中", "元方时年七岁"], evidenceAnswer: [0], transfer: { text: "客至，主人已去。", question: "这里“去”是什么意思？", options: ["离开", "前往", "距离"], answer: 0, reason: "客人到达时主人已经不在，说明他离开了。" } },
      { id: "gu", term: "顾", category: "推理", finalMeaning: "回头看", prompts: ["看“入门不顾”：动作发生在元方走进家门之后。", "前面写友人“下车引之”，是想拉住他、表示歉意；元方没有回头回应。", "全文用“不顾”收尾，说明元方态度干脆，不再理会这件事。"], evidencePrompt: "哪一处最能说明元方不想再理会朋友？", evidenceOptions: ["元方入门不顾", "友人下车引之", "期日中"], evidenceAnswer: [0], transfer: { text: "荆轲顾笑武阳。", question: "这里“顾”是什么意思？", options: ["回头看", "照顾", "只是"], answer: 0, reason: "后面接“笑”，是回头对同伴笑了一下。" } },
    ],
    questions: [
      { question: "陈太丘为什么先离开？", options: ["朋友过了约定时间还没到", "他不想见朋友", "元方叫他回家"], correctIndex: 0, explanation: "两人约在正午见面，过了正午朋友仍未到。" },
      { question: "元方指出朋友哪两点不对？", options: ["无信、无礼", "太慢、太饿", "不会读书、不会说话"], correctIndex: 0, explanation: "失约是不守信，骂父亲是不懂礼。" },
      { question: "元方是一个怎样的孩子？", options: ["聪慧善辩、懂礼识信", "胆小怕事", "不关心约定"], correctIndex: 0, explanation: "他能清楚地指出朋友失信无礼的地方。" },
    ],
  },
  {
    id: "jichang", title: "纪昌学射", author: "《列子·汤问》节选", minutes: 7, theme: "不眨眼的练习", themeCategory: "我与自我",
    summary: "纪昌想学射箭，老师先要求他练好最基础的“不瞬”。", mission: "破解箭术第一关：真正先要练的是什么？", reward: "拾得「基本功」墨印", compass: { stable: ["“善”常表示擅长", "“瞬”指眨眼"], variable: ["“而后可言射”说明学习步骤的先后"], yang: ["飞卫先让纪昌练不眨眼", "纪昌练习两年", "锥尖靠近眼眶也不眨"], yin: ["故事强调学习本领必须先练基本功"], yinDecoys: ["纪昌天赋极好，不需要练习也能看准目标。", "飞卫让纪昌先练射箭，是因为箭法比眼力更重要。"] },
    paragraphs: [
      [{ text: "甘蝇，古之" }, { text: "善", noteId: "shan" }, { text: "射者，彀弓而兽伏鸟下。弟子名飞卫，学射于甘蝇，而巧过其师。" }],
      [{ text: "纪昌者，又学射于飞卫。飞卫曰：“尔先学不" }, { text: "瞬", noteId: "shun" }, { text: "，而后可言射矣。”" }],
      [{ text: "纪昌归，偃卧其妻之机下，以目承牵挺。二年之后，虽锥末倒眦，而不瞬也。" }],
    ],
    notes: [
      { id: "shan", term: "善", category: "积累", finalMeaning: "擅长", prompts: ["看“善”后面跟着“射”：这是在评价甘蝇的本领。", "后面写他拉满弓，野兽伏下、飞鸟落下，表现箭术高明。", "因此“善射”就是擅长射箭。"], evidencePrompt: "哪一处行动最能证明甘蝇箭术高明？", evidenceOptions: ["彀弓而兽伏鸟下", "弟子名飞卫", "纪昌归"], evidenceAnswer: [0], transfer: { text: "伯牙善鼓琴，子期善听。", question: "这里两个“善”各表示什么？", options: ["擅长", "善良", "好看"], answer: 0, reason: "后面分别写弹琴和听琴的本领。" } },
      { id: "shun", term: "瞬", category: "推理", finalMeaning: "眨眼", prompts: ["飞卫说“先学不瞬”，这里是在训练眼睛。", "纪昌练习时用眼睛承受织布机的牵挺，两年后锥尖靠近眼眶也不动。", "整段都写眼睛的反应，所以“瞬”是眨眼。"], evidencePrompt: "哪一处最直接写出纪昌练习眼睛？", evidenceOptions: ["以目承牵挺", "彀弓而兽伏鸟下", "学射于甘蝇"], evidenceAnswer: [0], transfer: { text: "风沙扑面，行者不瞬。", question: "“不瞬”最接近哪种状态？", options: ["不眨眼", "不说话", "不走路"], answer: 0, reason: "风沙扑面时仍保持眼睛不眨。" } },
    ],
    questions: [
      { question: "“古之善射者”中“善”表示？", options: ["擅长", "善良", "好"], correctIndex: 0, explanation: "“善射”是擅长射箭。" },
      { question: "飞卫要求纪昌最先练什么？", options: ["不眨眼", "拉满弓", "追赶鸟兽"], correctIndex: 0, explanation: "飞卫说“尔先学不瞬，而后可言射”。" },
      { question: "故事强调学习本领要？", options: ["先练好基本功，勤学苦练", "只学最后一步", "害怕困难就放弃"], correctIndex: 0, explanation: "纪昌花两年练不眨眼，体现基本功的重要。" },
    ],
  },
];

export const articles: Article[] = [...curriculum, ...classics];

