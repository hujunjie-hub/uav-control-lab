import Link from "next/link";
import { curriculumStages } from "@/lib/learning-curriculum";

export function LearningContext({ stageIds }: { stageIds: readonly string[] }) {
  if (stageIds.length === 0) {
    throw new Error("LearningContext requires at least one curriculum stage ID.");
  }

  const stages = stageIds.map((id) => {
    const stage = curriculumStages.find((item) => item.id === id);
    if (!stage) throw new Error(`Unknown curriculum stage ID: ${id}`);
    return stage;
  });

  const firstStage = stages[0];
  const lastStage = stages[stages.length - 1];
  const lastIndex = curriculumStages.findIndex((stage) => stage.id === lastStage.id);
  const nextStage = curriculumStages[lastIndex + 1];
  const nextHref = nextStage?.href ?? lastStage.continuation?.href;
  const nextLabel = nextStage
    ? `阶段 ${nextStage.id} · ${nextStage.title}`
    : lastStage.continuation?.label;
  const layers = [...new Set(stages.map((stage) => stage.layer))];
  const stageRange = stages.length === 1
    ? `阶段 ${firstStage.id}`
    : `阶段 ${firstStage.id}–${lastStage.id}`;
  const position = `${stageRange} · ${layers.join(" → ")}`;
  const outcome = stages
    .map((stage) => `${stage.id} ${stage.title}：${stage.output}`)
    .join("；");

  return (
    <section className="learning-context" aria-label="本节学习位置">
      <div className="learning-context-heading">
        <span className="eyebrow">LEARNING CONTEXT</span>
        <strong>{position}</strong>
      </div>
      <div className="learning-context-grid">
        <div>
          <span>前置知识</span>
          <strong>{firstStage.prerequisite}</strong>
        </div>
        <div>
          <span>本页阶段产出</span>
          <strong>{outcome}</strong>
        </div>
      </div>
      <div className="learning-context-handoff">
        <div>
          <span>知识交接</span>
          <p>{lastStage.nextStep}</p>
        </div>
        {nextHref && nextLabel && (
          <Link href={nextHref}>继续：{nextLabel} →</Link>
        )}
      </div>
    </section>
  );
}
