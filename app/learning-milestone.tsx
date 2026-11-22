import './learning-milestone.css';

type Props = {
  title: string;
  detail: string;
  celebrate?: boolean;
};

/** Only a newly completed learning action should animate the seal. */
export function LearningMilestone({ title, detail, celebrate = false }: Props) {
  return <div className="learning-milestone" data-celebrate={celebrate} role={celebrate ? 'status' : undefined}>
    <span className="learning-milestone-seal" aria-hidden="true">習</span>
    <div className="learning-milestone-copy">
      <strong>{title}</strong><p>{detail}</p>
    </div>
  </div>;
}
