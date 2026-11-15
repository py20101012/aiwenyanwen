/** Imported from the user-supplied workbook, not official exam grading rules. */
export interface TrainingSourceRow { sheet: string; row: number }

export interface TrainingLevel {
  id: number;
  name: string;
  wordRange: string;
  vocabulary: string;
  syntax: string;
  evidenceSpan: string;
  tasks: string;
  support: string;
  minutes: number;
  goal: string;
  sourceRow: TrainingSourceRow;
}

export interface TrainingCard {
  id: string;
  level: number;
  module: string;
  title: string;
  rule: string;
  boundary: string;
  examples: string;
  exampleSource: string;
  questionIds: string[];
  sourceRow: TrainingSourceRow;
  revision: string;
}

export interface TrainingPassage {
  label: string;
  title: string;
  text: string;
  source: string;
  sourceRows: TrainingSourceRow[];
}

export interface TrainingUnit {
  id: string;
  level: number;
  title: string;
  materialKind: string;
  wordCount: number;
  minutes: number;
  goals: string;
  notes: string;
  difficulty: string;
  method: string;
  source: string;
  boundary: string;
  teacher: string;
  passages: TrainingPassage[];
  questionIds: string[];
  sourceRow: TrainingSourceRow;
  revision: string;
}

export interface TrainingQuestion {
  id: string;
  kind: 'choice' | 'short';
  groupId: string;
  level: number;
  skill: string;
  prompt: string;
  /** Knowledge-card question quotation; reading questions use their unit passages. */
  text: string;
  options: string[];
  answerIndex: number | null;
  answer: string;
  explanation: string;
  /** Exact source text; line breaks separate evidence fragments. */
  evidence: string;
  rubric: string[];
  rubricPoints: number[];
  optionNotes: string[];
  hints: string[];
  maxScore: number;
  grading: string;
  sourceRow: TrainingSourceRow;
  answerSourceRow: TrainingSourceRow;
  revision: string;
}

/** Supplementary source tables retain rows and their original workbook locations. */
export interface TrainingTable {
  title: string;
  notice: string;
  headers: string[];
  rows: string[][];
  sourceRows: TrainingSourceRow[];
}

export interface TrainingExamSample {
  id: string;
  year: number;
  examType: string;
  title: string;
  text: string;
  boundary: string;
  sourceIds: string[];
  sourceRows: TrainingSourceRow[];
  /** Archive-only samples never silently become automatically scored questions. */
  use: 'archive-only';
}

export interface TrainingCorrection {
  questionId: string;
  field: 'answer' | 'prompt' | 'options[0]';
  original: string;
  revised: string;
  reason: string;
  sourceRow: TrainingSourceRow;
}

export interface TrainingData {
  source: { fileName: string; sha256: string; notice: string };
  levels: TrainingLevel[];
  cards: TrainingCard[];
  units: TrainingUnit[];
  questions: TrainingQuestion[];
  /** Explicit website editorial corrections; the supplied workbook stays unchanged. */
  corrections: TrainingCorrection[];
  skills: TrainingTable;
  examSamples: TrainingExamSample[];
  sourceRecords: TrainingTable;
  examTypes: TrainingTable;
  generationTemplate: TrainingTable;
  /** Remaining source notes, policy text, and passage boundaries are not discarded. */
  overview: TrainingTable;
  levelNotes: TrainingTable;
  passageSources: TrainingTable;
}
