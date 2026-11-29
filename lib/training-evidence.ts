import type { TrainingCard, TrainingQuestion, TrainingUnit } from "./training-types";

export type EvidenceGroup = TrainingUnit | TrainingCard;
export type EvidenceLocation = {
  questionId: string;
  /** -1 means the quotation printed in the knowledge-card question itself. */
  passageIndex: number;
  paragraphIndex: number;
  start: number;
  end: number;
  label: string;
};

export function trainingParagraphs(text: string): string[] {
  return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
}

function occurrences(text: string, quote: string): number[] {
  const positions: number[] = [];
  for (let i = text.indexOf(quote); i !== -1; i = text.indexOf(quote, i + 1)) positions.push(i);
  return positions;
}

export function locateTrainingEvidence(group: EvidenceGroup, question: TrainingQuestion, evidence = question.evidence) {
  const original = trainingParagraphs(question.evidence);
  const material = "passages" in group
    ? group.passages.map((p, index) => ({ index, text: p.text, label: p.label }))
    : [{ index: -1, text: question.text, label: "本题引文" }];
  return trainingParagraphs(evidence).map(quote => {
    const locations: EvidenceLocation[] = [];
    if (group.id !== question.groupId || !group.questionIds.includes(question.id)) return { quote, locations };
    // A rubric may use a shorter quotation. Match inside its attested evidence
    // span so a common phrase elsewhere in the same work cannot steal the link.
    const parents = original.filter(line => line.includes(quote));
    for (const passage of material) {
      trainingParagraphs(passage.text).forEach((paragraph, paragraphIndex) => {
        const starts = new Set<number>();
        for (const parent of parents) {
          const offsets = occurrences(parent, quote);
          for (const index of occurrences(paragraph, parent)) {
            offsets.forEach(offset => starts.add(index + offset));
          }
        }
        for (const start of [...starts].sort((a, b) => a - b)) {
          locations.push({
            questionId: question.id, passageIndex: passage.index, paragraphIndex, start, end: start + quote.length,
            label: passage.index === -1 ? passage.label : `${passage.label}第 ${paragraphIndex + 1} 段`,
          });
        }
      });
    }
    return { quote, locations };
  });
}
