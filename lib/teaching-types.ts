/** 本项目依据所提供教学材料编写的导学草案，不是教师原话或审定答案。 */
export type ReadingLesson = {
  orientation: string;
  route: { quote: string; gist: string }[];
  focus: {
    term: string;
    quote: string;
    knowledge: string;
    prompt: string;
    options: string[];
    correctIndex: number;
    hints: [string, string, string];
    reason: string;
    optionNotes: string[];
  };
  inquiry: {
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
    yang: string;
    yin: string;
    boundary: string;
  };
  transfer: { text: string; prompt: string; options: string[]; correctIndex: number; explanation: string };
  accumulation: string[];
};

export type ExamCoaching = {
  known: string;
  variable: string;
  hints: [string, string, string];
  evidenceOptions: { passageIndex: number; quote: string }[];
  evidenceCorrectIndex: number;
  evidenceReason: string;
  optionNotes: string[];
  yang: string;
  yin: string;
  boundary: string;
  transfer: ReadingLesson['transfer'];
};
