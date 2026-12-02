import Link from "next/link";

export function LearningContext({
  position,
  prerequisite,
  outcome,
  nextLabel,
  nextHref,
}: {
  position: string;
  prerequisite: string;
  outcome: string;
  nextLabel: string;
  nextHref: string;
}) {
  return (
    <section className="learning-context" aria-label="本节学习位置">
      <div className="learning-context-heading">
        <span className="eyebrow">LEARNING CONTEXT</span>
        <strong>{position}</strong>
      </div>
      <div className="learning-context-grid">
        <div><span>前置知识</span><strong>{prerequisite}</strong></div>
        <div><span>本节产出</span><strong>{outcome}</strong></div>
      </div>
      <div className="learning-context-next">
        <span>下一步</span>
        <Link href={nextHref}>{nextLabel} →</Link>
      </div>
    </section>
  );
}
