import { notePrompts, restoreLearningNotes } from "./learning-notes";
import type { Article } from "./content";
import { emptyResources, restoreResources, resourceRevisions, type ResourceProgress } from "./resource-progress";
import { restoreTraining, type TrainingProgress } from './training-progress';
import { restoreTermActivity, type TermHistory } from './term-activity';

export const STORAGE_KEY = "wenyan-path-progress-v1";
export type View = "library" | "study" | "reading" | "practice" | "result" | "texts" | "exams" | "play" | "training";
export type WordProgress = { focus: number; revealed: boolean; evidence: number[]; checked: boolean; transfer: number | null; transferFromResult?: true };
export type ArticleProgress = {
  selectedNoteId: string | null;
  words: Record<string, WordProgress>;
  answers: Record<number, number>;
  completed: boolean;
  stage: "reading" | "practice" | "result";
  facts: number[];
  factsChecked: boolean;
  conclusion: number | null;
  reflection: { scene: string; reasoning: string; whole: string };
};
export type Progress = { learningNotes?: Record<string, string>; view: View; articleId: string; entries: Record<string, ArticleProgress>; favorites: string[]; reviewed: string[]; warmup: { step: number; picked: number | null }; resources: ResourceProgress; training?: TrainingProgress; termActivity?: TermHistory };
export const emptyWord = (): WordProgress => ({ focus: 0, revealed: false, evidence: [], checked: false, transfer: null });
export const emptyArticle = (): ArticleProgress => ({ selectedNoteId: null, words: {}, answers: {}, completed: false, stage: "reading", facts: [], factsChecked: false, conclusion: null, reflection: { scene: "", reasoning: "", whole: "" } });
export const emptyProgress = (articles: Article[]): Progress => ({ view: "library", articleId: articles[0]?.id ?? "", entries: {}, favorites: [], reviewed: [], warmup: { step: 0, picked: null }, resources: emptyResources() });

// 保留原算法以识别已经上线的 v1 备份，不要修改此函数的签名规则。
export function contentRevision(articles: Article[]): string {
  let hash = 2166136261;
  for (const character of "option-order-v1:" + JSON.stringify(articles)) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return (hash >>> 0).toString(16);
}

const OPTION_ORDER_REVISION = "option-order-v1";
const WARMUP_REVISION = "warmup-v1";
// 阴阳结论现用 `${article.id}-insight` 作稳定种子；旧版按全库位置轮换。
const CONCLUSION_ORDER_REVISION = "article-id-insight-v1";
export const MAX_BACKUP_LENGTH = 2_000_000;

// 从已经发布的 Git commit a4979a7 只读重建并核对；用于首次升级时逐篇迁移 v1。
// 旧版只保存全局签名，只有确知该快照时才能反查每篇的签名，不能猜测索引。
const PUBLISHED_V1_REVISIONS: Record<string, Record<string, string>> = {
  "95c097ac": Object.fromEntries([
    ...[
      "4dc186d9eeec5f25", "97876045353d442b", "bb3b91e1f3ec3c01", "d3301504122d7514", "8e00fb24005363d2",
      "f3946ed29dd1c742", "c342371b04f29381", "bc39a446af5c64a0", "6a152cf29fda6d68", "7127e5bd02b2741f",
      "920dd1b5b1338e45", "2cbe59c1f8bc6a3d", "4496b7605d047c3e", "3ab296af8d3afdab", "5839962eecd54532",
      "37110bef8e3e9065", "036b66639632f5f1", "af51c3c12ed00e37", "4e8b91e2d1eb80e2", "6d1613c910cffa6d",
      "0b343ecb3edac1e5", "b3970d66d335d0f2", "dc3812718c6ec0b9", "c35b73188d581a1e", "a45d1092fe7717a2",
      "66bc8619df4126f7", "488b84ffbff92653", "1e266d3552cf3325", "82769880cada5336", "5dd2e36d1eeafa4d",
      "5eb1273f44f4e8e9", "1f7f24a78a8ee06d", "a1452a401d0b95c4", "f45baad13a8133cb", "ba59804365e25395",
      "00ac23472e1c92ed", "10bf51b16c7517eb", "1c78738e2f777724", "dfa6dca1bf04050b", "ad4c79a6c968d9dc",
      "8ffe1e64b46736b6", "4088acfc714256be", "fda53d36b9f0c646", "2a3c8fb814f2759c", "4fec0b345d267742",
      "42f3b1b07b8be892", "9692221a1539f780", "85c12ac603d9d7de", "757f59bf7d895a69", "57af04105317ec2a",
      "3100b61dbc5b43fd", "13408aaf17c7ce2d", "5ca7139b0ac420b7", "65e197258ef19c73", "ff69825e2e8f8d64",
      "610361adca9de595", "ff8f5311116bb29d", "a6c709fed8f2eb0e", "b8530119658bbf17", "3efdd506cd583570",
      "bea65e192033c171", "816952d6c0094ac4", "314f7931c65835d1", "4db11a7adf2fdc9a", "1f360c0819e65bf6",
      "f1859d80b9e3829c", "e8506e4396892e7d", "764262808c50236a", "39e89c90fe6ace82", "69569bdd8fdd430b",
      "4d4b934eb3b18b4c", "5587d9b753f605d5", "1dbb95068fa5c020", "13a25e7742fba139", "c5cdcde94423acfb",
      "121428b21594f084", "d00813a73af16e31", "9d3dbf696558205f", "35a1d57480567446", "31a9613a3ba070a0",
      "05908b3e468974cc", "5ffa48bf23be3e29", "0048272cf734dd7a", "61d92ea8908fc378", "746da5d23585829e",
      "9e7d13b2ca3519b6", "cc1f8fd3aa0042eb", "d19d7c691c4e612f", "398a7d985d75cf8a", "e05c1fe2834fded8",
      "5655b736079e36a8", "da99cb7c8789ee64", "5c90032fcf1d5ac1", "20552fe700f4791b", "52732046539d2440",
      "1eae9c4d6ac4acdd", "9e00b2e24e246e5a", "c868552b18061eb7", "e916d34c07ed8d5c", "9fdc0b6821f5dd88",
    ].map((revision, index) => [`course-${String(index + 1).padStart(3, "0")}`, revision]),
    ["xuruzi", "fb2d7ebc7cbcefc0"], ["shouzhudaitu", "7225e10f19128ad3"], ["ouyang", "d7cf158131b8de31"], ["guanning", "a6c1db12be4ec518"],
    ["wangmei", "552007abb0c71fcd"], ["wuqi", "7791af8230852438"], ["chenyuanfang", "bd11dd338cc1af2d"], ["jichang", "d465389cb8647a66"],
  ]),
};

// 每篇独立签名：增加篇目或修订其他篇目，不再清空本篇的学习记录。
// 修改选项排列算法时也必须更新 OPTION_ORDER_REVISION。
export function articleRevision(article: Article): string {
  const source = `${OPTION_ORDER_REVISION}:${JSON.stringify(article)}`;
  let first = 2166136261;
  let second = 2246822519;
  for (let i = 0; i < source.length; i++) {
    const code = source.charCodeAt(i);
    first = Math.imul(first ^ code, 16777619);
    second = Math.imul(second ^ code, 3266489917);
  }
  return `${(first >>> 0).toString(16).padStart(8, "0")}${(second >>> 0).toString(16).padStart(8, "0")}`;
}

export type RestoreReport = {
  progress: Progress;
  status: "empty" | "restored" | "migrated" | "invalid" | "unsupported";
  canRestore: boolean;
  message: string;
  resetArticleIds: string[];
  resetConclusionArticleIds: string[];
  removedArticleCount: number;
  resetResourceIds: string[];
  resetPlayIds?: string[];
  resetTrainingIds?: string[];
  removedTrainingIds?: string[];
};

const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const index = (value: unknown, size: number): number | null => typeof value === "number" && Number.isInteger(value) && value >= 0 && value < size ? value : null;
const indices = (value: unknown, size: number): number[] => Array.isArray(value) ? [...new Set(value.filter((item): item is number => index(item, size) !== null))] : [];

export function restoreProgressWithReport(raw: string | null, articles: Article[]): RestoreReport {
  const fallback = emptyProgress(articles);
  const failed = (status: RestoreReport["status"], message: string): RestoreReport => ({ progress: fallback, status, canRestore: false, message, resetArticleIds: [], resetConclusionArticleIds: [], removedArticleCount: 0, resetResourceIds: [] });
  if (!raw) return failed("empty", "");
  if (raw.length > MAX_BACKUP_LENGTH) return failed("invalid", "学习备份超过大小限制，尚未恢复。原始备份未被修改，请保留文件。");
  try {
    const saved = record(JSON.parse(raw));
    if (saved.version !== 1 && saved.version !== 2 && saved.version !== 3 && saved.version !== 4 && saved.version !== 5 && saved.version !== 6 && saved.version !== 7) return failed("unsupported", "这份备份的版本无法识别，尚未恢复。请保留原始备份，不要覆盖它。");
    if (!isRecord(saved.data) || !isRecord(saved.data.entries)) return failed("invalid", "学习备份缺少必要的记录，尚未恢复。原始备份未被修改，请保留文件。");
    const data = record(saved.data);
    const result = emptyProgress(articles);
    const entries = record(data.entries);
    const knownLegacy = saved.version === 1 && typeof saved.revision === "string" && Object.hasOwn(PUBLISHED_V1_REVISIONS, saved.revision) ? PUBLISHED_V1_REVISIONS[saved.revision] : null;
    const revisions = saved.version === 1 ? knownLegacy ?? {} : record(saved.articleRevisions);
    const legacyCompatible = saved.version === 1 && saved.revision === contentRevision(articles);
    const resetArticleIds: string[] = [];
    const resetConclusionArticleIds: string[] = [];
    const compatibleArticleIds = new Set<string>();
    for (const article of articles) {
      if (!Object.hasOwn(entries, article.id)) continue;
      const source = record(entries[article.id]);
      const compatible = legacyCompatible || (Object.hasOwn(revisions, article.id) && revisions[article.id] === articleRevision(article));
      if (compatible) compatibleArticleIds.add(article.id);
      else resetArticleIds.push(article.id);
      const entry = emptyArticle();
      const words = record(source.words);
      for (const note of article.notes) {
        if (!Object.hasOwn(words, note.id)) continue;
        const word = record(words[note.id]);
        const evidence = compatible ? indices(word.evidence, note.evidenceOptions.length) : [];
        const revealed = compatible && word.revealed === true;
        // 可以先尝试证据，再核对释义；两种学习动作不互为前置条件。
        const checked = compatible && evidence.length > 0 && word.checked === true;
        const evidencePass = checked && evidence.length === note.evidenceAnswer.length && note.evidenceAnswer.every((item) => evidence.includes(item));
        // Result-page practice can be confirmed independently of the reading evidence exercise.
        const transfer = compatible && (evidencePass || word.transferFromResult === true) ? index(word.transfer, note.transfer.options.length) : null;
        entry.words[note.id] = { focus: index(word.focus, 4) ?? 0, revealed, evidence, checked, transfer,
          ...(transfer !== null && word.transferFromResult === true ? { transferFromResult: true } : {}) };
      }
      entry.selectedNoteId = article.notes.some((note) => note.id === source.selectedNoteId) ? source.selectedNoteId as string : null;
      const answers = record(source.answers);
      if (compatible) article.questions.forEach((question, i) => { const answer = Object.hasOwn(answers, i) ? index(answers[i], question.options.length) : null; if (answer !== null) entry.answers[i] = answer; });
      entry.completed = compatible && source.completed === true && article.questions.length > 0 && Object.keys(entry.answers).length === article.questions.length;
      entry.stage = source.stage === "practice" ? "practice" : source.stage === "result" && entry.completed ? "result" : "reading";
      entry.facts = compatible ? indices(source.facts, article.compass.yang.length) : [];
      entry.factsChecked = compatible && entry.facts.length > 0 && source.factsChecked === true;
      const previousConclusion = entry.factsChecked ? index(source.conclusion, 3) : null;
      if (saved.version >= 2 && saved.conclusionOrderRevision === CONCLUSION_ORDER_REVISION) entry.conclusion = previousConclusion;
      else if (previousConclusion !== null) resetConclusionArticleIds.push(article.id);
      const reflection = record(source.reflection);
      for (const key of ["scene", "reasoning", "whole"] as const) entry.reflection[key] = typeof reflection[key] === "string" ? reflection[key].slice(0, 1000) : "";
      result.entries[article.id] = entry;
    }
    if (articles.some((article) => article.id === data.articleId)) result.articleId = data.articleId as string;
    const articleIds = new Set(articles.map((article) => article.id));
    result.favorites = Array.isArray(data.favorites) ? [...new Set(data.favorites.filter((id): id is string => typeof id === "string" && articleIds.has(id)))] : [];
    // 自评复习标记也对应当时的释义；内容修订后重新温习，但保留个人手记。
    const noteKeys = articles.filter((article) => compatibleArticleIds.has(article.id)).flatMap((article) => article.notes.map((note) => `${article.id}:${note.id}`));
    const validNoteKeys = new Set(noteKeys);
    result.reviewed = Array.isArray(data.reviewed) ? [...new Set(data.reviewed.filter((key): key is string => typeof key === "string" && validNoteKeys.has(key)))] : [];
    const { notes, archived } = restoreLearningNotes(saved.version >= 6 ? data.learningNotes : undefined, articles, record(saved.notePrompts));
    if (Object.keys(notes).length) result.learningNotes = notes;
    const active = result.entries[result.articleId];
    result.view = data.view === "reading" || data.view === "practice" || data.view === "study" || data.view === "texts" || data.view === "exams" || data.view === "play" || saved.version >= 6 && data.view === "training" ? data.view : data.view === "result" && active?.completed ? "result" : "library";
    const warmup = record(data.warmup);
    result.warmup = { step: index(warmup.step, 3) ?? 0, picked: legacyCompatible || knownLegacy !== null || saved.version >= 2 && saved.warmupRevision === WARMUP_REVISION ? index(warmup.picked, 3) : null };
    const resources = restoreResources(data.resources, saved.resourceRevisions);
    result.resources = resources.progress;
    const training = restoreTraining(saved.version >= 6 && Object.hasOwn(data, 'training') ? data.training : undefined);
    if (saved.version >= 6 && Object.hasOwn(data, 'training')) result.training = training.progress;
    if (saved.version >= 6 && Object.hasOwn(data, 'termActivity')) {
      const savedExamRevisions = record(saved.resourceRevisions);
      const compatibleExams = new Set(Object.keys(resourceRevisions).filter(id =>
        Object.hasOwn(savedExamRevisions, id) && savedExamRevisions[id] === resourceRevisions[id]));
      // A learner can clear today's answers while keeping a term's earlier submissions.
      const compatibleCourses = new Set(articles.filter(article =>
        compatibleArticleIds.has(article.id) || (!Object.hasOwn(entries, article.id) &&
          Object.hasOwn(revisions, article.id) && revisions[article.id] === articleRevision(article))).map(article => article.id));
      const history = restoreTermActivity(data.termActivity, articles, compatibleCourses, compatibleExams);
      if (history) result.termActivity = history;
    }
    const removedArticleCount = Object.keys(entries).filter((id) => !articleIds.has(id)).length;
    const migrated = archived > 0 || saved.version < 6 || resetArticleIds.length > 0 || resetConclusionArticleIds.length > 0 || removedArticleCount > 0 || resources.resetIds.length > 0 || Boolean(resources.resetTeachingIds?.length) || Boolean(resources.resetPlayIds?.length) || training.resetGroupIds.length > 0 || training.removedGroupIds.length > 0;
    const message = resetArticleIds.length
      ? `已保留收藏、现有篇目的手记与阅读位置；${resetArticleIds.length} 篇记录的课程内容已变更或旧版签名无法核对，其释义揭晓、练习、证据选择、结论及复习标记已重置，需重新学习。其他可核对篇目的记录保持不变。建议保留更新前的备份。`
      : saved.version === 1 ? "旧版学习记录已安全迁移，已核对的篇后和字词练习记录保留。" : "学习记录已恢复。";
    const conclusionMessage = resetConclusionArticleIds.length ? ` ${resetConclusionArticleIds.length} 篇的阴阳选项排列方式已更新，仅重置结论选择，已核对事实及其他答案保留，请重新判断结论。建议保留更新前的备份。` : "";
    const resourceMessage = resources.resetIds.length ? ` ${resources.resetIds.length} 组配套练习已修订，仅重置这几组的答案，名篇与真题的收藏及手记保留。` : saved.version === 2 ? " 已升级书房备份格式，原有课程进度保留。" : "";
    const teachingMessage = resources.resetTeachingIds?.length ? ` ${resources.resetTeachingIds.length} 项导学有修订，只重置其导学答案；原主问题、收藏和手记不受此项影响。` : saved.version === 3 ? ' 已升级导学备份格式，原有课程、主问题、收藏与手记保留。' : '';
    const playMessage = resources.resetPlayIds?.length ? ` ${resources.resetPlayIds.length} 项积累卡或篇章拼图有修订，仅重置这些互动记录；原题、导学答案、收藏与手记不受此项影响。` : saved.version === 4 ? ' 已升级互动备份格式，原有课程、导学、主问题、收藏与手记保留。' : '';
    const trainingMessage = (saved.version === 5 ? ' 已升级分级训练备份格式，原有课程、名篇、主问题、导学及互动记录保留。' : '')
      + (training.resetGroupIds.length ? ` ${training.resetGroupIds.length} 组分级训练内容或题目已修订，仅重置这些组的草稿、整体理解、提示与作答历史；其他学习记录不受影响。升级前记录请保留原始备份。` : '')
      + (training.removedGroupIds.length ? ` ${training.removedGroupIds.length} 组分级训练已不在当前题库，未导入其记录；请保留原始备份。` : '');
    const notebookMessage = archived ? ` 有 ${archived} 则笔记的原题已修订，正文已保存在学习笔记的「随笔」里。` : "";
    return { progress: result, status: migrated ? "migrated" : "restored", canRestore: true, message: message + conclusionMessage + resourceMessage + teachingMessage + playMessage + trainingMessage + notebookMessage + (removedArticleCount ? ` 另有 ${removedArticleCount} 篇已不在当前课程，未导入其记录；请保留原始备份。` : ""), resetArticleIds, resetConclusionArticleIds, removedArticleCount, resetResourceIds: resources.resetIds, ...(resources.resetPlayIds?.length ? { resetPlayIds: resources.resetPlayIds } : {}), ...(training.resetGroupIds.length ? { resetTrainingIds: training.resetGroupIds } : {}), ...(training.removedGroupIds.length ? { removedTrainingIds: training.removedGroupIds } : {}) };
  } catch { return failed("invalid", "学习备份不是有效的记录，尚未恢复。原始备份未被修改，请保留文件。"); }
}

export function restoreProgress(raw: string | null, articles: Article[]): Progress {
  return restoreProgressWithReport(raw, articles).progress;
}

export function serializeProgress(data: Progress, articles: Article[]): string {
  // Older clients can still read records without the new note types. A v7 envelope
  // makes a pre-notebook client preserve an unfamiliar backup instead of dropping notes.
  const version = Object.keys(data.learningNotes ?? {}).length ? 7 : 6;
  return JSON.stringify({ version, ...(data.learningNotes && version === 7 ? { notePrompts: notePrompts(data.learningNotes, articles) } : {}), revision: contentRevision(articles), articleRevisions: Object.fromEntries(articles.map((article) => [article.id, articleRevision(article)])), warmupRevision: WARMUP_REVISION, conclusionOrderRevision: CONCLUSION_ORDER_REVISION, resourceRevisions, data });
}
