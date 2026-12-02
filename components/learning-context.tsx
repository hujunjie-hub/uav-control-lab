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
  const selectedStageIds = new Set(stages.map((stage) => stage.id));
  const prerequisiteIds = [...new Set(stages.flatMap((stage) => stage.prerequisiteStageIds))]
    .filter((id) => !selectedStageIds.has(id));
  const prerequisiteStages = prerequisiteIds.map((id) => {
    const prerequisite = curriculumStages.find((stage) => stage.id === id);
    if (!prerequisite) throw new Error(`Unknown prerequisite stage ID: ${id}`);
    return prerequisite;
  });
  const prerequisiteNote = [...new Set(stages.map((stage) => stage.prerequisite))].join("；");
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
        <div className="learning-context-prerequisites">
          <span>前置阶段</span>
          {prerequisiteStages.length > 0 ? (
            <div className="learning-context-prerequisite-links">
              {prerequisiteStages.map((stage) => (
                <Link href={stage.href} key={stage.id}>{stage.id} · {stage.title}</Link>
              ))}
            </div>
          ) : <strong>无</strong>}
          <small>{prerequisiteNote}</small>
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
