"use client";

import { useState } from "react";
import { CheckCircle2, CircleHelp, Lightbulb, RotateCcw } from "lucide-react";
import { curriculumStages } from "@/lib/learning-curriculum";

type CheckpointState = {
  selected?: number;
  submitted: boolean;
  showHint: boolean;
};

export function KnowledgeCheckpoints({ stageIds }: { stageIds: readonly string[] }) {
  const stages = stageIds.map((id) => {
    const stage = curriculumStages.find((item) => item.id === id);
    if (!stage) throw new Error(`Unknown checkpoint stage ID: ${id}`);
    return stage;
  });
  const [states, setStates] = useState<Record<string, CheckpointState>>({});

  function stateFor(id: string): CheckpointState {
    return states[id] ?? { submitted: false, showHint: false };
  }

  function selectAnswer(id: string, selected: number) {
    setStates((previous) => {
      const current = previous[id] ?? { submitted: false, showHint: false };
      return { ...previous, [id]: { ...current, selected, submitted: false } };
    });
  }

  function submitAnswer(id: string) {
    setStates((previous) => {
      const current = previous[id] ?? { submitted: false, showHint: false };
      return { ...previous, [id]: { ...current, submitted: true } };
    });
  }

  function toggleHint(id: string) {
    setStates((previous) => {
      const current = previous[id] ?? { submitted: false, showHint: false };
      return { ...previous, [id]: { ...current, showHint: !current.showHint } };
    });
  }

  function retry(id: string) {
    setStates((previous) => ({
      ...previous,
      [id]: { submitted: false, showHint: false },
    }));
  }

  return (
    <section className="panel knowledge-checkpoints" aria-label="阶段知识检查">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">LEARNING CHECKPOINTS</div>
          <h2>检查是否真正理解</h2>
        </div>
        <span className="tiny-tag">{stages.length} 个阶段检查</span>
      </div>
      <p className="panel-intro">先独立作答，再查看解释。答错时不要只记住正确选项，重点理解错误判断为什么不成立。</p>
      <div className="knowledge-checkpoint-list">
        {stages.map((stage) => {
          const checkpoint = stage.checkpoint;
          const state = stateFor(stage.id);
          const correct = state.selected === checkpoint.correctIndex;
          return (
            <details className="knowledge-checkpoint" key={stage.id}>
              <summary>
                <span className="knowledge-checkpoint-stage">{stage.id}</span>
                <strong>{stage.title} · 检查理解</strong>
                <span className="knowledge-checkpoint-summary-state">
                  {state.submitted ? (correct ? "已掌握本题" : "需要再想一步") : "展开作答"}
                </span>
              </summary>
              <div className="knowledge-checkpoint-body">
                <fieldset>
                  <legend>{checkpoint.question}</legend>
                  {checkpoint.options.map((option, index) => (
                    <label
                      className={state.selected === index ? "knowledge-checkpoint-option is-selected" : "knowledge-checkpoint-option"}
                      key={option}
                    >
                      <input
                        type="radio"
                        name={`knowledge-checkpoint-${stage.id}`}
                        checked={state.selected === index}
                        onChange={() => selectAnswer(stage.id, index)}
                      />
                      <span>{option}</span>
                    </label>
                  ))}
                </fieldset>
                <div className="knowledge-checkpoint-actions">
                  <button
                    type="button"
                    className="primary-button"
                    disabled={state.selected === undefined}
                    onClick={() => submitAnswer(stage.id)}
                  >
                    <CheckCircle2 size={13} />检查答案
                  </button>
                  <button type="button" className="ghost-button" onClick={() => toggleHint(stage.id)}>
                    <Lightbulb size={13} />{state.showHint ? "收起提示" : "给我一点提示"}
                  </button>
                  {state.submitted && (
                    <button type="button" className="ghost-button" onClick={() => retry(stage.id)}>
                      <RotateCcw size={13} />重新作答
                    </button>
                  )}
                </div>
                {state.showHint && (
                  <div className="knowledge-checkpoint-hint">
                    <Lightbulb size={13} />
                    <span>{checkpoint.hint}</span>
                  </div>
                )}
                {state.submitted && (
                  <div
                    className={correct ? "knowledge-checkpoint-feedback is-correct" : "knowledge-checkpoint-feedback is-retry"}
                    role="status"
                    aria-live="polite"
                  >
                    <strong>{correct ? "判断正确" : "这次判断还不准确"}</strong>
                    <p>{checkpoint.explanation}</p>
                    {!correct && <span>可以根据上面的解释重新作答，不需要猜答案。</span>}
                  </div>
                )}
              </div>
            </details>
          );
        })}
      </div>
      <div className="knowledge-checkpoint-footnote">
        <CircleHelp size={13} />
        <span>检查结果只用于本次学习反馈，不代表课程完成或工程能力认证。</span>
      </div>
    </section>
  );
}
