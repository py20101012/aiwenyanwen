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
  transfer: { text: string; question: string; options: string[]; answer: number; reason: string; source?: string };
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
  readingNotice?: string;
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
    readingNotice: "这里欣赏的是对话中的类比与机智，不把人的眼睛和月亮的类比当作天文学证明。",
    summary: "九岁的徐孺子用眼睛与瞳子的关系回应一个关于月亮的假设。", mission: "月亮与眼睛，月中之物与瞳子：找出两组对应关系。", reward: "拾得「观物」墨印", compass: { stable: ["“尝”常表示曾经", "“譬如”可用来打比方"], variable: ["“若令”在这次对话中引出假设"], yang: ["徐孺子九岁时在月下玩", "他用眼睛和瞳子回答问题"], yin: ["这段回答表现出他能用类比机智应答；类比本身不是天文学证明" ], yinDecoys: ["他只是照着大人的话重复，没有自己的判断。", "他亲自检查了月亮里的东西，才这样回答。"] },
    paragraphs: [
      [{ text: "徐孺子年九岁，" }, { text: "尝", noteId: "chang" }, { text: "月下戏。" }],
      [{ text: "人语之曰：“" }, { text: "若令", noteId: "ruoling" }, { text: "月中无物，当极明邪？”" }],
      [{ text: "徐曰：“不然。譬如人眼中有瞳子，无此必不明。”" }],
    ],
    notes: [
      { id: "chang", term: "尝", category: "积累", finalMeaning: "曾经", prompts: ["先找“尝”后面写了哪一个动作。这里有食物作为“尝”的对象吗？", "把积累过的几种“尝”的用法代回“月下戏”：哪一种能与后面的往事衔接？", "全文回述一件童年趣事。仅凭“年九岁”不能证明词义，仍需用常见古义核对。"], evidencePrompt: "哪一处写出“尝”后面的具体活动？先定位搭配，再核对积累的词义。", evidenceOptions: ["月下戏", "年九岁", "不然"], evidenceAnswer: [0], transfer: { text: "童子尝见雁南飞，今复见之。", question: "这里“尝见”最接近哪种意思？", options: ["曾经见过", "正在看见", "试着抓住"], answer: 0, reason: "“今复见之”写现在再次见到，可与“尝”的常见古义相互核对。" } },
      { id: "ruoling", term: "若令", category: "推理", finalMeaning: "假使、假如", prompts: ["把“月中无物”和“当极明邪”连起来：前半句与后半句是什么关系？", "说话的人是在报告已经见到的变化，还是请对方判断某种情况会怎样？", "徐孺子先答“不然”，再举例反驳。联系这组问答，核对“若令”是在引出怎样的话。"], evidencePrompt: "哪一句完整保留了“提出一种情况，再询问结果”的结构？", evidenceOptions: ["若令月中无物，当极明邪", "徐孺子年九岁", "尝月下戏"], evidenceAnswer: [0], transfer: { text: "若令雨止，吾当出门。", question: "这句话表示什么？", options: ["假如雨停，我就出门", "雨已经停了", "我让雨停下来"], answer: 0, reason: "“若令”引出条件，“当出门”写条件成立后的行动；并未断定雨已经停了。" } },
    ],
    questions: [
      { question: "“尝月下戏”中“尝”的意思是？", options: ["品尝", "曾经", "尝试"], correctIndex: 1, explanation: "“尝”在这里表示过去曾发生过的事。" },
      { question: "徐孺子把月亮比作什么？", options: ["人的眼睛", "人的瞳子", "明亮的镜子"], correctIndex: 0, explanation: "他说月亮如同人的眼睛，月中的东西如同瞳子。" },
      { question: "哪种评价有这段对话作依据？", options: ["能用类比机智应答", "只会重复提问者的看法", "已经证明月亮发光的科学原因"], correctIndex: 0, explanation: "他把眼睛与瞳子的关系拿来回应提问，表现了应答的机智；这不等于证明月亮发光的科学原因。" },
    ],
  },
  {
    id: "shouzhudaitu", title: "守株待兔", author: "《韩非子·五蠹》", minutes: 7, theme: "田边的选择", themeCategory: "我与社会",
    summary: "农夫偶然得到一只兔子后，放下农具等待下一次偶然。", mission: "还原田边发生的事：愿望和事实，到底差在哪里？", reward: "拾得「求证」墨印", compass: { stable: ["古文“走”常表示跑", "“释”常表示放下"], variable: ["“冀”在这里是农夫的希望，不是已经实现的事实"], yang: ["兔撞树桩而死", "农夫放下农具守着树桩", "农夫未能再次得到兔子"], yin: ["故事批评把偶然当成可靠办法、荒废耕作的做法"], yinDecoys: ["宋人很有耐心，只要守着树桩就一定还能等到兔子。", "农夫随后继续耕作，所以等待并未耽误他做事。"] },
    paragraphs: [
      [{ text: "宋人有耕田者。田中有株，兔" }, { text: "走", noteId: "zou" }, { text: "触株，折颈而死。" }],
      [{ text: "因" }, { text: "释", noteId: "shi" }, { text: "其耒而守株，" }, { text: "冀", noteId: "ji" }, { text: "复得兔。" }],
      [{ text: "兔不可复得，而身为宋国笑。" }],
    ],
    notes: [
      { id: "zou", term: "走", category: "积累", finalMeaning: "跑", prompts: ["先定位兔子的动作和结果：“走”之后发生了什么？", "试把积累过的古义代回，与“触株，折颈而死”的动作链核对。", "故事起于一次偶然。撞击结果能支持动作理解，但不能单独证明一个字在所有古文中的意思。"], evidencePrompt: "哪组文字写出了兔子移动后的直接结果，可帮助核对“走”的常见古义？", evidenceOptions: ["触株，折颈而死", "宋人有耕田者", "而身为宋国笑"], evidenceAnswer: [0], transfer: { text: "敌既至，众人走避，门遂闭。", question: "这里“走避”怎样还原最合适？", options: ["奔逃躲避", "走去欢迎", "慢慢散步"], answer: 0, reason: "敌人来到、关门，组成了逃避的行动链。" } },
      { id: "shi", term: "释", category: "积累", finalMeaning: "放下", prompts: ["看它后面跟着“其耒”：耒是农具。这个动作的对象是什么？", "比较开头“耕田”和后来“守株”：他的行动发生了什么变化？", "把积累的词义代回“释其耒而守株”，农具与新行动能否连成通顺的画面？"], evidencePrompt: "哪一处直接写出农夫转去做了另一件事？", evidenceOptions: ["而守株", "田中有株", "兔不可复得"], evidenceAnswer: [0], transfer: { text: "释卷而起，出门迎客。", question: "“释卷”是什么意思？", options: ["放下书卷", "写满书卷", "寻找书卷"], answer: 0, reason: "把“释”的常见义与随后起身、迎客的动作连起来，可核对为放下书卷。" } },
      { id: "ji", term: "冀", category: "推理", finalMeaning: "希望", prompts: ["圈出“复”：农夫打算重复得到哪一种收获？", "比较“复得兔”和“不可复得”：前一句写他的打算，还是已经发生的结果？", "全文中他所想的和最后所得一致吗？用这组差别核对“冀”的词义。"], evidencePrompt: "把农夫所想的与最后所得的各找一处，组成对照。", evidenceOptions: ["冀复得兔", "兔不可复得", "宋人有耕田者"], evidenceAnswer: [0, 1], transfer: { text: "雨未止，童子冀其止，乃候于门。", question: "童子当时处于什么状态？", options: ["希望雨停，正在等待", "雨已经停了，他正出门", "正在设法让雨更大"], answer: 0, reason: "“雨未止”写眼前事实，“候于门”写等待，不能把他所希望的事当作已经发生。" } },
    ],
    questions: [
      { question: "“兔走触株”中“走”的意思是？", options: ["跑", "行走", "离开"], correctIndex: 0, explanation: "古文中的“走”常表示跑。" },
      { question: "宋人后来为什么被嘲笑？", options: ["他把农具弄坏了", "他把偶然当成必然，荒废耕作", "他没有看见兔子"], correctIndex: 1, explanation: "农夫希望再次捡到兔子，便放下农具守着树桩。" },
      { question: "哪一种判断符合故事的结局？", options: ["一次偶然收获不能保证还会重复", "只要等得足够久，就一定还能得兔", "有过一次收获，以后就不必劳动"], correctIndex: 0, explanation: "农夫停下耕作守株，却没有再得兔；这说明不能把一次偶然收获当成可靠办法。" },
    ],
  },
  {
    id: "ouyang", title: "欧阳苦读", author: "选自「初级」材料（原资料未标出处）", minutes: 8, theme: "荻笔与书灯", themeCategory: "我与自我",
    readingNotice: "“忘寝食”是在描写投入读书的状态，不是今天的学习要求。勤学也要正常吃饭、休息。",
    summary: "欧阳修家贫无书，却借书、抄书，昼夜不忘读书。", mission: "沿着欧阳修的读书脚印，找出他没有停下来的原因。", reward: "拾得「勤学」墨印", compass: { stable: ["“孤”指幼年丧父", "“惟”常有只、只是的意思"], variable: ["“及”在这里依据时间线判断为等到"], yang: ["母亲以荻画地教字", "欧阳修借书、抄书", "他昼夜忘寝食"], yin: ["这些行动支持他勤奋坚持、主动克服困难"], yinDecoys: ["他家藏书很多，所以不需要向别人借书。", "他读书只是为了讨母亲高兴，自己并不想学。"] },
    paragraphs: [
      [{ text: "欧阳公四岁而" }, { text: "孤", noteId: "gu" }, { text: "，家贫无资。太夫人以荻画地，教以书字。" }],
      [{ text: "多诵古人篇章。" }, { text: "及", noteId: "ji" }, { text: "其稍长，而家无书读，就闾里士人家借而读之，或因而抄录。" }],
      [{ text: "以至昼夜忘寝食，" }, { text: "惟", noteId: "wei" }, { text: "读书是务。自幼所作诗赋文字，下笔一如成人。" }],
    ],
    notes: [
      { id: "gu", term: "孤", category: "积累", finalMeaning: "幼年丧父", prompts: ["先看“四岁而孤”：这句在介绍哪个年龄阶段的处境？", "“家贫无资”和母亲教字提供了求学背景，但能仅凭这些内容断定父亲的情况吗？", "这是需要积累的常见古义。先核对词义，再放回童年求学的背景；不要把家贫当作丧父的证明。"], evidencePrompt: "哪处明确把“孤”的处境放在童年？这项是定位年龄，不是单靠年龄推出词义。", evidenceOptions: ["四岁而孤", "昼夜忘寝食", "下笔一如成人"], evidenceAnswer: [0], transfer: { text: "某生幼孤，母教之读书。", question: "用刚积累的古义理解，“幼孤”写的是什么？", options: ["幼年失去父亲", "暂时独自在家", "与同伴分开走路"], answer: 0, reason: "“孤”在这种童年处境的表述中指幼年丧父；不能仅凭母亲教读书这一点推断父亲去世。" } },
      { id: "ji", term: "及", category: "推理", finalMeaning: "等到", prompts: ["先圈出“稍长”：这里交代的是时间变化、并列人物，还是行走方向？", "把“四岁”和“稍长”放在一条时间线上，前后两段如何衔接？", "全文按成长经历写求学。试把你的词义代回，看它能否带出下一个成长阶段。"], evidencePrompt: "哪一组前后信息构成成长的时间线？", evidenceOptions: ["四岁 → 稍长", "借书 → 抄录", "昼夜 → 寝食"], evidenceAnswer: [0], transfer: { text: "及雨止，童子出门。", question: "“及雨止”在句中起什么作用？", options: ["交代出门所等到的时间点", "补充一个并列的人物", "说明两地相隔的距离"], answer: 0, reason: "雨停是后面出门的时间条件，可以用“等到”连接。" } },
      { id: "wei", term: "惟", category: "推理", finalMeaning: "只、只是（突出一心读书）", prompts: ["先找“惟”后面被强调的事情：“读书是务”把什么作为要务？", "“忘寝食”与前文借书、抄书放在一起，怎样表现他对这件事的投入？", "这里是在列举许多并重的事情，还是集中突出一件事？据此核对“惟”，不要把故事写法当作今天应当不吃不睡的要求。"], evidencePrompt: "哪两处共同突出他把读书作为要务？", evidenceOptions: ["昼夜忘寝食", "读书是务", "四岁而孤"], evidenceAnswer: [0, 1], transfer: { text: "惟求其理，不计其劳。", question: "“惟求其理”表达的重点是？", options: ["只求弄明白道理", "宁可不懂也要省力", "只求得到别人的称赞"], answer: 0, reason: "前后把“求其理”和“不计其劳”对照，强调专注于弄明白道理。" } },
    ],
    questions: [
      { question: "母亲用什么方式教欧阳修写字？", options: ["用荻在地上画字", "在纸上用金笔写字", "只让他背诵而不教写字"], correctIndex: 0, explanation: "原文“以荻画地，教以书字”写的是母亲用荻在地上画字来教他。" },
      { question: "“及其稍长”中的“及”最合适的意思是？", options: ["和", "等到", "来得及"], correctIndex: 1, explanation: "它连接了“四岁”和“稍长”两个时间阶段。" },
      { question: "欧阳修的读书方式最能体现什么？", options: ["勤奋坚持，主动克服困难", "只依赖家里的藏书", "没有书就停止求学"], correctIndex: 0, explanation: "家中无书，他仍去借书、抄书，体现主动求学。“忘寝食”描写投入，不是要求我们牺牲正常饮食和休息。" },
    ],
  },
  {
    id: "guanning", title: "管宁割席", author: "《世说新语·德行》", minutes: 7, theme: "一席之辨", themeCategory: "我与他人",
    summary: "管宁和华歆一同读书，却在两件小事中显出不同的志趣。", mission: "沿着两人的行动线索，判断管宁为何割席。", reward: "拾得「择友」墨印", compass: { stable: ["“废”在读书的语境中可表示停止、放下"], variable: ["“捉”要与地上的金子、随后的投掷连成动作", "“子非吾友”要结合两人的不同选择理解"], yang: ["管宁面对金子如瓦石，华歆拿起后又扔掉", "华歆放下书出去观看，管宁读书如故", "管宁割席分坐"], yin: ["故事用两组行动对照刻画志趣差异，说明管宁重视志趣是否相投"], yinDecoys: ["管宁割席是因为他和华歆争抢那块金子。", "两人面对金子和车马时采取了完全相同的行动。"] },
    paragraphs: [
      [{ text: "管宁、华歆共园中锄菜。见地有片金，管挥锄与瓦石不异，华" }, { text: "捉", noteId: "zhuo" }, { text: "而掷去之。" }],
      [{ text: "又尝同席读书，有乘轩冕过门者，宁读书如故，歆" }, { text: "废", noteId: "fei" }, { text: "书出观。" }],
      [{ text: "宁割席分坐，曰：“子非吾友也。”" }],
    ],
    notes: [{ id: "zhuo", term: "捉", category: "推理", finalMeaning: "拿起、拾取（这里指拾起地上的金子）", prompts: ["看“捉”后面的“掷去之”：要把金子扔出去，前一个动作需满足什么条件？", "再看“见地有片金”：金子原来在什么位置？前后怎样连成动作？", "把两人对同一片金子的反应作对照。你的解释能还原华歆的动作吗？近义的取拿说法不必硬分成对错。"], evidencePrompt: "哪两处一起交代物品的位置和随后的动作，能帮助理解“捉”？", evidenceOptions: ["见地有片金", "捉而掷去之", "又尝同席读书"], evidenceAnswer: [0, 1], transfer: { text: "道旁有遗履，童子捉之，置于石上。", question: "“捉之”在这里写的是什么动作？", options: ["拿起鞋子", "穿好鞋子", "修补鞋子"], answer: 0, reason: "鞋子先在路旁，后来被放到石上，“捉”处是取拿的动作。说拿起或拾起都可，不应把意思相近的表述硬判为错。" } }, { id: "fei", term: "废", category: "积累", finalMeaning: "放下、停止（读书）", prompts: ["先找“废”后面的对象：华歆原本正在做什么？", "把“出观”与“宁读书如故”对照，两人的读书状态有何不同？", "用积累的词义核对这组动作。文中写了书本被损坏吗，还是写人的活动发生了变化？"], evidencePrompt: "哪一处直接写出华歆转去观看的行动？", evidenceOptions: ["出观", "乘轩冕过门者", "宁读书如故"], evidenceAnswer: [0], transfer: { text: "废卷而起，迎客于门。", question: "“废卷”表示什么？", options: ["放下书卷，暂时停读", "把书卷丢弃毁坏", "继续阅读书卷"], answer: 0, reason: "起身迎客与停止读书连成动作链；原句没有说书卷被毁坏。" } }],
    questions: [
      { question: "华歆“废书出观”是在做什么？", options: ["放下书本去看热闹", "认真继续读书", "去种菜"], correctIndex: 0, explanation: "“废书”是放下书本，“出观”是出去观看。" },
      { question: "根据前后两组行动，怎样理解管宁割席更有依据？", options: ["他认为双方的志趣不相投", "他想独占那块金子", "他觉得席子太小坐不下"], correctIndex: 0, explanation: "两人在金子、车马面前的反应不同，管宁又说“子非吾友也”，共同支持志趣不相投的理解。" },
      { question: "故事中的管宁在交友时更看重什么？", options: ["志趣是否相投", "对方服饰是否贵重", "能否替自己得到金子"], correctIndex: 0, explanation: "割席的前文是两组志趣不同的行动。理解这个故事，并不等于现实中一次分歧就足以否定一个朋友的全部品格。" },
    ],
  },
  {
    id: "wangmei", title: "望梅止渴", author: "《世说新语·假谲》", minutes: 6, theme: "行军的梅林", themeCategory: "我与社会",
    summary: "曹操用一片想象中的梅林，暂时鼓起了口渴士兵的精神。", mission: "找出一句话如何改变了一队人的行动。", reward: "拾得「联想」墨印", compass: { stable: ["“闻”常表示听到", "“饶”有多、丰足的常见用法，需结合搭配核对"], variable: ["“饶子”描述果实；不能从想解渴反推出果实的实际数量", "“乘此”联系前句，可理解为趁着士卒受鼓舞的时机"], yang: ["军队口渴且迷失取水道路", "曹操说前方有梅林", "士卒听后口中生津，随后到达前方水源"], yin: ["从话语、生津和继续前进的行动链，可理解曹操借联想暂时鼓舞了队伍"], yinDecoys: ["士卒已经吃到梅子，所以不再需要寻找水源。", "曹操停下队伍不再行进，只让士卒一直想象梅子。"] },
    paragraphs: [
      [{ text: "魏武行役，失汲道，军皆渴。乃令曰：“前有大梅林，" }, { text: "饶", noteId: "rao" }, { text: "子，甘酸，可以解渴。”" }],
      [{ text: "士卒" }, { text: "闻", noteId: "wen" }, { text: "之，口皆出水。乘此得及前源。" }],
    ],
    notes: [{ id: "rao", term: "饶", category: "推理", finalMeaning: "多、丰盛（这里说梅树的果实多）", prompts: ["先看“饶”后面的“子”。联系“梅林”，这里写的是果实还是人？", "借助词义积累，比较“多、丰足”与“宽恕”两种用法：哪种能与这里的“子”搭配？", "“甘酸”写口味，“可以解渴”写用途。这两点能单独证明果实数量吗？核对搭配，不要用愿望代替证据。"], evidencePrompt: "先积累“饶”可表示多，再找出它与梅林、果实相连的搭配位置。", evidenceOptions: ["前有大梅林，饶子", "士卒闻之", "乘此得及前源"], evidenceAnswer: [0], transfer: { text: "仓中谷多，取用有余，乡人曰：“今年饶足。”", question: "“饶足”最接近哪种意思？", options: ["充足有余", "杂乱难寻", "空空如也"], answer: 0, reason: "“谷多”“取用有余”给出了同义语境，可核对“饶足”为充足；不是仅凭丰收愿望推断库存。" } }, { id: "wen", term: "闻", category: "积累", finalMeaning: "听到", prompts: ["先找“之”可能承接的内容。前文哪一个词明确标出曹操正在说话？", "把说话与“士卒闻之”接起来：士卒接收到的是话语、眼前果实，还是气味？", "用常见古义核对整段。口中生津是后续反应，不能脱离前面的说话内容单独用来证明“闻”的词义。"], evidencePrompt: "哪一处明确标出曹操在说话，可帮助判断“闻之”承接的是话语？", evidenceOptions: ["乃令曰", "军皆渴", "口皆出水"], evidenceAnswer: [0], transfer: { text: "闻鼓声，众皆整队。", question: "“闻鼓声”最合适的意思是？", options: ["听到鼓声", "看见鼓声", "敲击出鼓声"], answer: 0, reason: "“鼓声”是听觉对象，可与“闻”的常见义相互核对；整队是随后的行动。" } }],
    questions: [
      { question: "士卒“口皆出水”的原因是？", options: ["想到梅子酸甜可以解渴", "已经喝到水", "遇见了大雨"], correctIndex: 0, explanation: "曹操提到甘酸的梅子，激起了士卒对酸味的联想。" },
      { question: "哪一种理解没有超出原文所写的过程？", options: ["士卒听话生津，队伍随后到达水源", "士卒实际吃到梅子才继续赶路", "士卒从此不需要再寻找饮水"], correctIndex: 0, explanation: "原文依次写说话、生津、到达水源，并未写大家吃到了梅子，也不能把暂时生津理解为以后不用喝水。" },
      { question: "“前源”指什么？", options: ["前方的水源", "一棵梅树", "士卒的家"], correctIndex: 0, explanation: "故事开头说他们迷失了取水的道路，最后到达前方水源。" },
    ],
  },
  {
    id: "wuqi", title: "吴起守信", author: "《吕氏春秋》（据所供材料标注，出处待校）", minutes: 6, theme: "一顿约饭", themeCategory: "我与他人",
    readingNotice: "理解故事中重视约定的态度，不需要模仿长时间不吃饭。今天遇到朋友迟到，可以沟通情况、重新约定。",
    summary: "朋友失约未到，吴起仍不吃饭等待，直到第二天朋友到来。", mission: "追踪“约定”如何变成一个人的选择。", reward: "拾得「守信」墨印", compass: { stable: ["“期”常表示约定"], variable: ["“待公而食”要联系两人的约定理解"], yang: ["朋友答应回来吃饭", "朋友到晚上没有来", "吴起不吃饭等待"], yin: ["这些行动支持吴起守信用的理解"], yinDecoys: ["朋友失约，所以吴起决定以后不再理他。", "吴起不吃饭，是因为他自己忘了吃饭的时间。"] },
    paragraphs: [
      [{ text: "吴起出，遇故人，而止之食。故人曰：“诺，" }, { text: "期", noteId: "qi" }, { text: "返而食。”吴子曰：“待公而食。”" }],
      [{ text: "故人至暮不来，起不食待之。明日早，令人求故人。故人来，" }, { text: "方", noteId: "fang" }, { text: "与之食。" }],
    ],
    notes: [{ id: "fang", term: "方", category: "推理", finalMeaning: "才", prompts: ["把“故人来”和“与之食”分成两件事：哪件事在前？", "前面“不食待之”写他一直没有做什么？最后什么情况改变了？", "用“等待的事发生以后，再做下一件事”的顺序代回句子，核对“方”的用法。"], evidencePrompt: "哪两处一起构成“先等待，等人到后再吃”的前后对照？", evidenceOptions: ["起不食待之", "故人来，方与之食", "吴起出"], evidenceAnswer: [0, 1], transfer: { text: "自晨待雨止，至暮雨歇，方出门。", question: "这里的先后关系怎样理解？", options: ["等到雨停以后才出门", "雨还没停就已经出门", "出门以后才开始下雨"], answer: 0, reason: "从早上等待，到傍晚雨歇，最后才出门，前后的时间线限定了“方”的用法。" } }, { id: "qi", term: "期", category: "积累", finalMeaning: "约定", prompts: ["先看对话：“诺”回应了邀请，后面的“返而食”提到哪件未来要做的事？", "再读“待公而食”，两人的话围绕的是同一顿饭吗？", "把积累过的“期”的用法放回对话，哪种能解释随后等候朋友的行为？"], evidencePrompt: "哪一处写出吴起认真等候朋友的行为？这是核对约定如何影响行动，不是单凭等待证明字义。", evidenceOptions: ["起不食待之", "吴起出", "明日早"], evidenceAnswer: [0], transfer: { text: "与友期于桥，日暮犹待。", question: "“期于桥”是什么意思？", options: ["约在桥边见面", "偶然路过桥边", "一同修理桥梁"], answer: 0, reason: "“与友”与后面的等候配合，可以核对为和朋友约在桥边见面。" } }],
    questions: [
      { question: "“期返而食”中的“期”是？", options: ["约定", "日期", "期待"], correctIndex: 0, explanation: "朋友答应返回后一起吃饭，是两人的约定。" },
      { question: "吴起如何对待和朋友的约定？", options: ["一直不吃饭等待朋友", "马上自己吃完", "忘记了约定"], correctIndex: 0, explanation: "朋友到晚上还没来，吴起仍然不吃饭等待。" },
      { question: "这则故事着重表现了吴起哪一种态度？", options: ["重视自己说过的约定", "认为吃饭越晚越好", "要求朋友绝不能外出"], correctIndex: 0, explanation: "“待公而食”与后面的等待互相照应，表现他看重约定。理解这种态度，不等于今天应模仿长时间不吃饭。" },
    ],
  },
  {
    id: "chenyuanfang", title: "陈太丘与友期行", author: "《世说新语·方正》", minutes: 8, theme: "门前的约定", themeCategory: "我与他人",
    summary: "朋友失约又责怪陈太丘，七岁的元方用“信”和“礼”作出回应。", mission: "在一场对话中，找出元方判断是非的两条依据。", reward: "拾得「知礼」墨印", compass: { stable: ["“去”常表示离开", "“期”常表示约定"], variable: ["“无信、无礼”是元方针对两项具体行为作出的判断", "“不顾”写未回头的动作，不等于已经说明他全部的内心想法"], yang: ["朋友过了正午没有到", "朋友责骂陈太丘", "元方把失约与骂父分别指出", "友人下车想拉元方，元方入门没有回头"], yin: ["元方的应答把具体行为分别对应到信与礼，条理清楚；结尾的待人方式仍可讨论"], yinDecoys: ["元方承认父亲失约在先，因此请友人原谅。", "陈太丘离开是因为他预先知道朋友会发怒。"] },
    paragraphs: [
      [{ text: "陈太丘与友期行。期日中，过中不至，太丘舍" }, { text: "去", noteId: "qu" }, { text: "，去后乃至。" }],
      [{ text: "元方时年七岁，门外戏。客问元方：“尊君在不？”答曰：“待君久不至，已去。”" }],
      [{ text: "友人便怒曰：“非人哉！与人期行，相委而去。”元方曰：“君与家君期日中。日中不至，则是无信；对子骂父，则是无礼。”" }],
      [{ text: "友人惭，下车引之。元方入门不" }, { text: "顾", noteId: "gu" }, { text: "。" }],
    ],
    notes: [
      { id: "qu", term: "去", category: "积累", finalMeaning: "离开", prompts: ["先看“过中不至”：约定的时间过去以后，谁还没来？", "把“去后乃至”拆成两个先后动作：“去”的是谁，“至”的又是谁？", "联系客人后来问“尊君在不”，用积累过的古义核对人物是否还在原地。"], evidencePrompt: "哪一处直接写出陈太丘的动作与友人到达的先后关系？", evidenceOptions: ["去后乃至", "期日中", "元方时年七岁"], evidenceAnswer: [0], transfer: { text: "客至，主人已去，家人出迎。", question: "这里“去”是什么意思？", options: ["离开", "抵达", "距离"], answer: 0, reason: "“已去”与客人“至”相对，又由家人出迎，可核对为主人已经离开。" } },
      { id: "gu", term: "顾", category: "推理", finalMeaning: "回头看", prompts: ["先把“入门不顾”还原成动作：元方正朝哪里走，“不”否定的是哪一种反应？", "前面友人“下车引之”，后面元方继续入门。两人的动作形成了怎样的对照？", "用“顾”的常见用法核对这个收尾。原文写了行动，但没有逐一说出元方内心想法，不要补成“永远不再原谅”。"], evidencePrompt: "哪两处共同形成友人想接近、元方继续入门的行动对照？", evidenceOptions: ["友人惭，下车引之", "元方入门不顾", "期日中"], evidenceAnswer: [0, 1], transfer: { text: "母在其后呼之，童子顾而应曰：“儿在此。”", question: "这里“顾”写的是哪一种反应？", options: ["回头看", "向前奔跑", "低头睡去"], answer: 0, reason: "母亲在身后呼唤，童子转向她回应；身后的位置和回应的动作共同帮助核对“顾”。" } },
    ],
    questions: [
      { question: "陈太丘为什么先离开？", options: ["朋友过了约定时间还没到", "他不想见朋友", "元方叫他回家"], correctIndex: 0, explanation: "两人约在正午见面，过了正午朋友仍未到。" },
      { question: "元方指出朋友哪两点不对？", options: ["无信、无礼", "太慢、太饿", "不会读书、不会说话"], correctIndex: 0, explanation: "失约是不守信，骂父亲是不懂礼。" },
      { question: "元方的反驳，哪一点有原文支持？", options: ["把迟到和骂父分别对应到信与礼", "只猜测朋友内心，却没提具体行为", "承认父亲没有按约定等到正午"], correctIndex: 0, explanation: "“日中不至”和“对子骂父”是两个具体依据。至于结尾“入门不顾”是否合宜，可以继续讨论，不必把所有举动一概评为正确。" },
    ],
  },
  {
    id: "jichang", title: "纪昌学射", author: "《列子·汤问》节选", minutes: 7, theme: "基本功的故事", themeCategory: "我与自我",
    readingNotice: "安全提醒：本篇只作故事阅读。不要模仿用尖物靠近眼睛、靠近运转的织机，或强忍不眨眼的做法。",
    summary: "纪昌想学射箭，老师先要求他练好最基础的“不瞬”。", mission: "破解箭术第一关：真正先要练的是什么？", reward: "拾得「基本功」墨印", compass: { stable: ["“善”修饰技艺时常表示擅长", "“瞬”有眨眼的用法，要与具体句子核对"], variable: ["“先……而后……”限定了本节的学习顺序"], yang: ["飞卫先让纪昌练不眨眼", "纪昌练习两年", "结尾写他面对锥尖靠近仍不眨眼"], yin: ["本节通过学习的先后与练习过程，强调重视基本功；故事场景不是可以照做的训练方案"], yinDecoys: ["纪昌不经练习就已经超过了飞卫。", "飞卫要求纪昌先学射箭，之后再练眼睛。"] },
    paragraphs: [
      [{ text: "甘蝇，古之" }, { text: "善", noteId: "shan" }, { text: "射者，彀弓而兽伏鸟下。弟子名飞卫，学射于甘蝇，而巧过其师。" }],
      [{ text: "纪昌者，又学射于飞卫。飞卫曰：“尔先学不" }, { text: "瞬", noteId: "shun" }, { text: "，而后可言射矣。”" }],
      [{ text: "纪昌归，偃卧其妻之机下，以目承牵挺。二年之后，虽锥末倒眦，而不瞬也。" }],
    ],
    notes: [
      { id: "shan", term: "善", category: "积累", finalMeaning: "擅长", prompts: ["看“善”后面跟着“射”：这是在评价甘蝇哪一方面？", "后面的拉弓与鸟兽反应，怎样呼应开头的介绍？", "把“善良”和另一种表示本领的常见用法分别代回，哪一种更通顺？"], evidencePrompt: "哪一处行动最能支持文中对甘蝇箭术的评价？", evidenceOptions: ["彀弓而兽伏鸟下", "弟子名飞卫", "纪昌归"], evidenceAnswer: [0], transfer: { text: "伯牙善鼓琴，钟子期善听。", source: "所供《20篇小古文》中的《伯牙鼓琴》", question: "这里两个“善”各表示什么？", options: ["擅长", "善良", "好看"], answer: 0, reason: "后面分别写弹琴和听琴的本领。" } },
      { id: "shun", term: "瞬", category: "推理", finalMeaning: "眨眼", prompts: ["先找“先学……而后……”：老师要求先练的反应与哪个身体部位有关？", "“以目……”与结尾的“眦”都指向眼睛，能排除哪些不相干的解释？", "这些线索先限定部位，还需要核对“瞬”的常见古义，不能只因涉及眼睛就随意猜一种动作。只在文字中理解，不模仿训练场景。"], evidencePrompt: "哪一处最直接写出故事中的练习与眼睛有关？注意，这先限定部位，还不是单独的词义证明。", evidenceOptions: ["以目承牵挺", "彀弓而兽伏鸟下", "学射于甘蝇"], evidenceAnswer: [0], transfer: { text: "童子问：“瞬为何意？”师曰：“目一开一合，是也。”", question: "这段话中的“瞬”指什么？", options: ["眨眼", "说话", "迈步"], answer: 0, reason: "回答用眼睛一开一合解释动作，能核对为眨眼。这是自拟释义练习，不要求模仿不眨眼。" } },
    ],
    questions: [
      { question: "“古之善射者”中“善”表示？", options: ["擅长", "心地善良", "赞同他人"], correctIndex: 0, explanation: "“善”后接“射”这项技艺，“善射”是擅长射箭。" },
      { question: "飞卫要求纪昌最先练什么？", options: ["不眨眼", "拉满弓", "追赶鸟兽"], correctIndex: 0, explanation: "飞卫说“尔先学不瞬，而后可言射”。" },
      { question: "本节故事更强调哪一种学习顺序？", options: ["重视基础，再学习后续本领", "跳过基础，只学最后一步", "只靠天赋，不进行练习"], correctIndex: 0, explanation: "“先学……而后……”明确写出先后，两年的练习进一步突出基础的重要；这不意味着读者应照做故事里的危险动作。" },
    ],
  },
];

export const articles: Article[] = [...curriculum, ...classics];

