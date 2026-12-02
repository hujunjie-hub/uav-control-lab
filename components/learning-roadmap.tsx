"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { curriculumLayers, curriculumStages } from "@/lib/learning-curriculum";

const STORAGE_KEY = "uav-control-lab:learning-progress:v2";

export function LearningRoadmap() {
  const [completed, setCompleted] = useState<Record<string, boolean>>({});
  const [loaded, setLoaded] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const saved = raw ? JSON.parse(raw) : {};
      if (saved && typeof saved === "object" && !Array.isArray(saved)) {
        setCompleted(saved as Record<string, boolean>);
      }
    } catch {
      window.localStorage.removeItem(STORAGE_KEY);
    } finally {
      setLoaded(true);
    }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (loaded) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(completed));
  }, [completed, loaded]);

  const totals = useMemo(() => {
    const topics = curriculumStages.flatMap((stage) =>
      stage.topics.map((topic) => `${stage.id}:${topic.id}`),
    );
    const done = topics.filter((key) => completed[key]).length;
    return { total: topics.length, done, percent: Math.round((done / topics.length) * 100) };
  }, [completed]);

  function toggleTopic(key: string, value: boolean) {
    setCompleted((previous) => ({ ...previous, [key]: value }));
  }

  return (
    <>
      <section className="panel curriculum-overview">
        <div className="panel-heading">
          <div><div className="eyebrow">KNOWLEDGE DEPENDENCY MAP</div><h2>先建立基础，再逐层深入</h2></div>
          <span className="tiny-tag">10 个阶段 · 5 个知识层</span>
        </div>
        <p className="panel-intro">每一层都以前一层的产出为输入。系统辨识负责从数据估计模型参数，离散化负责把连续模型转换为离散预测关系；两者解决不同问题。</p>
        <div className="curriculum-map">
          {curriculumLayers.map((layer, index) => (
            <div className="curriculum-layer" key={layer.range}>
              <span>{String(index + 1).padStart(2, "0")} · 阶段 {layer.range}</span>
              <strong>{layer.title}</strong>
              <small>{layer.summary}</small>
            </div>
          ))}
        </div>
        <div className="curriculum-principle">
          <strong>贯穿全程的学习方法</strong>
          <span>问题是什么 → 为什么需要 → 数学表达 → 逐步推导 → 数值例子 → 图形解释 → 交互实验 → 适用边界与结论。</span>
        </div>
      </section>

      <section className="panel learning-progress-panel">
        <div className="learning-progress-heading">
          <div><div className="eyebrow">YOUR LEARNING PROGRESS</div><h2>学习进度</h2></div>
          <strong>{totals.percent}%</strong>
        </div>
        <div className="progress-track learning-total-track"><span style={{ width: `${totals.percent}%` }} /></div>
        <p>{totals.done} / {totals.total} 个知识目标已学习 · 勾选仅记录学习进度，不代表已经掌握</p>
      </section>

      <div className="phase-list">
        {curriculumStages.map((stage, index) => {
          const done = stage.topics.filter((topic) => completed[`${stage.id}:${topic.id}`]).length;
          const percent = Math.round((done / stage.topics.length) * 100);
          const prerequisiteStages = stage.prerequisiteStageIds.map((id) => {
            const prerequisite = curriculumStages.find((item) => item.id === id);
            if (!prerequisite) throw new Error(`Unknown prerequisite stage ID: ${id}`);
            return prerequisite;
          });
          return (
            <section className={`phase-card ${index === 0 ? "phase-active" : ""}`} key={stage.id}>
              <div className="phase-index">{stage.id}</div>
              <div className="phase-content">
                <div className="phase-head">
                  <div>
                    <div className="phase-meta">{stage.layer} · {stage.duration}</div>
                    <h2>{stage.title}</h2>
                  </div>
                  <span className={percent === 100 ? "state-current" : "state-muted"}>{done}/{stage.topics.length} 已学习</span>
                </div>
                <p className="phase-purpose">{stage.purpose}</p>
                <div className="phase-context-grid">
                  <div className="phase-prerequisite">
                    <span>前置阶段</span>
                    {prerequisiteStages.length > 0 ? (
                      <div className="phase-prerequisite-links">
                        {prerequisiteStages.map((prerequisite) => (
                          <Link href={prerequisite.href} key={prerequisite.id}>
                            {prerequisite.id} · {prerequisite.title}
                          </Link>
                        ))}
                      </div>
                    ) : <strong>无</strong>}
                    <small>{stage.prerequisite}</small>
                  </div>
                  <div><span>阶段产出</span><strong>{stage.output}</strong></div>
                </div>
                <div className="phase-progress">
                  <div className="progress-track"><span style={{ width: `${percent}%` }} /></div>
                  <small>{percent}%</small>
                </div>
                <div className="topic-grid">
                  {stage.topics.map((topic) => {
                    const key = `${stage.id}:${topic.id}`;
                    return (
                      <label className={completed[key] ? "topic-item topic-complete" : "topic-item"} key={key}>
                        <input type="checkbox" checked={Boolean(completed[key])} onChange={(event) => toggleTopic(key, event.target.checked)} />
                        <span>{topic.title}</span>
                      </label>
                    );
                  })}
                </div>
                <div className="phase-handoff">
                  <div><span>交给下一阶段</span><p>{stage.nextStep}</p></div>
                  <Link href={stage.href} className="phase-module-link">进入本阶段内容 <ArrowUpRight size={13} /></Link>
                </div>
              </div>
            </section>
          );
        })}
      </div>
      <div className="callout">
        <strong>阶段完成不是“看完页面”</strong>
        <span>请尝试独立解释关键公式、复核一个数值案例、说明模型假设，并运行实验解释参数变化造成的结果。完成勾选只是提醒，不替代理解和验证。</span>
      </div>
    </>
  );
}
