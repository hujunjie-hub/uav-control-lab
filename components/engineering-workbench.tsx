"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  Activity, ArrowUpRight, CheckCircle2, CircleDot, Clock3, Database,
  FlaskConical, Layers3, PauseCircle, Play, Plus, RadioTower, ShieldCheck,
} from "lucide-react";
import {
  activateExperimentSession,
  activatePropulsionModelVersion,
  completeActiveExperimentSession,
  createExperimentSession,
  readWorkflowSnapshot,
  WORKFLOW_UPDATED_EVENT,
  type WorkflowSnapshot,
  type WorkflowArtifact,
  type WorkflowArtifactType,
} from "@/lib/engineering-workflow";

const EMPTY_SNAPSHOT: WorkflowSnapshot = {
  sessions: [],
  activeSession: null,
  activeSessionId: null,
  activity: [],
  propulsionModels: [],
  activeModelVersionId: null,
};

type WorkflowStageType = Exclude<WorkflowArtifactType, "model">;

const STAGE_DEFINITIONS: {
  type: WorkflowStageType;
  title: string;
  description: string;
  href: string;
  action: string;
}[] = [
  {
    type: "identification",
    title: "01 / 推进系统辨识",
    description: "设计四电机激励，采集转速、推力与反扭矩，估计 kf、km、τm。",
    href: "/identification",
    action: "打开辨识实验室",
  },
  {
    type: "simulation",
    title: "02 / 六自由度仿真",
    description: "加载推进参数，检查悬停能力、姿态响应、轨迹和外部扰动。",
    href: "/models",
    action: "打开物理模型",
  },
  {
    type: "nmpc",
    title: "03 / NMPC 滚动优化",
    description: "使用同一套动力学参数进行 RK4 预测、约束求解和 SIL 单步推进。",
    href: "/mpc",
    action: "打开 NMPC 工作区",
  },
];

function formatTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "时间未知" : date.toLocaleString();
}

function validationLabel(status: string) {
  if (status === "synthetic-only") return "合成数据 / 仅算法验证";
  if (status === "needs-independent-validation") return "台架数据 / 待独立验证";
  if (status === "independently-validated") return "已独立验证";
  return status;
}

function artifactStatusLabel(artifact: WorkflowArtifact) {
  if (artifact.type === "identification") return validationLabel(artifact.status);
  if (artifact.type === "simulation") return artifact.status === "completed" ? "仿真完成" : artifact.status;
  if (artifact.type === "nmpc") {
    if (artifact.status === "control-authorized-in-sil") return "SIL 控制授权";
    if (artifact.status === "deadline-no-command") return "超时 / 无指令";
    if (artifact.status === "feasible-no-command") return "可行但未授权";
    return artifact.status === "feasible" ? "可行解" : artifact.status;
  }
  return artifact.status;
}

export function EngineeringWorkbench() {
  const [snapshot, setSnapshot] = useState<WorkflowSnapshot>(EMPTY_SNAPSHOT);
  const [sessionName, setSessionName] = useState("四旋翼闭环实验");
  const [notice, setNotice] = useState("");

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const refresh = () => setSnapshot(readWorkflowSnapshot());
    window.addEventListener(WORKFLOW_UPDATED_EVENT, refresh);
    window.addEventListener("storage", refresh);
    refresh();
    return () => {
      window.removeEventListener(WORKFLOW_UPDATED_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const activeSession = snapshot.activeSession;
  const sessionArtifacts = activeSession?.artifacts ?? [];
  const stageCounts = useMemo(() => ({
    identification: sessionArtifacts.filter((item) => item.type === "identification").length,
    simulation: sessionArtifacts.filter((item) => item.type === "simulation").length,
    nmpc: sessionArtifacts.filter((item) => item.type === "nmpc").length,
  }), [sessionArtifacts]);

  function refresh() {
    setSnapshot(readWorkflowSnapshot());
  }

  function handleCreateSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const created = createExperimentSession(sessionName);
      if (!created) {
        setNotice("创建失败：浏览器本地存储不可用或空间不足。");
        return;
      }
      setSessionName("四旋翼闭环实验");
      setNotice(`已创建实验会话 ${created.id}。接下来产生的辨识、仿真和 NMPC 记录将关联到该会话。`);
      refresh();
    } catch {
      setNotice("创建失败：请检查浏览器本地存储权限。");
    }
  }

  function handleCompleteSession() {
    if (!completeActiveExperimentSession()) {
      setNotice("归档失败：当前没有可归档的实验会话。");
      return;
    }
    setNotice("当前实验会话已完成归档，历史记录仍保留在本地浏览器。");
    refresh();
  }

  function handleActivateModel(modelId: string) {
    if (!activatePropulsionModelVersion(modelId)) {
      setNotice("模型切换失败：模型版本不存在或本地存储不可用。");
      return;
    }
    setNotice(`已将 ${modelId} 设为当前推进模型。物理仿真和 NMPC 页面可载入该版本。`);
    refresh();
  }

  function handleResumeSession(sessionId: string) {
    if (!activateExperimentSession(sessionId)) {
      setNotice("无法恢复该会话：会话可能已完成或本地存储不可用。");
      return;
    }
    setNotice("已恢复实验会话，后续新记录将继续关联到该会话。");
    refresh();
  }

  const recentSessions = snapshot.sessions
    .filter((session) => session.id !== activeSession?.id)
    .slice(0, 5);
  const recentActivity = snapshot.activity.slice(0, 8);

  return (
    <div className="engineering-workbench">
      <section className="panel workflow-session-panel">
        <div className="panel-heading">
          <div>
            <div className="eyebrow">EXPERIMENT SESSION / LOCAL WORKSPACE</div>
            <h2>统一实验会话</h2>
          </div>
          <span className="tiny-tag">{snapshot.sessions.length} 个会话</span>
        </div>

        {activeSession ? (
          <div className="active-session-card">
            <div className="active-session-main">
              <div className="active-session-icon"><RadioTower size={20} /></div>
              <div>
                <div className="session-status-line"><span className="state-current">正在进行</span><span className="mono-cell">{activeSession.id}</span></div>
                <h3>{activeSession.name}</h3>
                <p>创建于 {formatTime(activeSession.createdAt)} · 最近更新 {formatTime(activeSession.updatedAt)}</p>
              </div>
            </div>
            <div className="session-summary">
              <div><strong>{sessionArtifacts.length}</strong><span>关联记录</span></div>
              <div><strong>{activeSession.modelVersionId ? "已关联" : "未关联"}</strong><span>推进模型</span></div>
              <button className="ghost-button" onClick={handleCompleteSession}><PauseCircle size={14} />完成并归档</button>
            </div>
          </div>
        ) : (
          <div className="session-create">
            <div>
              <strong>先创建一个实验会话，再开始闭环实验</strong>
              <p>系统会把后续保存的推进辨识、六自由度仿真和 NMPC 求解记录关联起来。</p>
            </div>
            <form className="session-create-form" onSubmit={handleCreateSession}>
              <input
                className="field-number"
                aria-label="实验会话名称"
                value={sessionName}
                onChange={(event) => setSessionName(event.target.value)}
                maxLength={60}
                placeholder="输入实验名称"
              />
              <button className="primary-button" type="submit"><Plus size={14} />创建实验会话</button>
            </form>
          </div>
        )}

        {recentSessions.length > 0 && (
          <div className="session-history">
            <div className="workbench-section-heading">
              <div><div className="eyebrow">RECENT SESSIONS</div><h3>历史会话</h3></div>
            </div>
            {recentSessions.map((session) => (
              <div className="session-history-row" key={session.id}>
                <div>
                  <strong>{session.name}</strong>
                  <span>{session.id} · {session.artifacts.length} 条记录 · {session.status === "paused" ? "已暂停" : "已完成"}</span>
                </div>
                {session.status === "paused" && (
                  <button className="ghost-button" onClick={() => handleResumeSession(session.id)}><Play size={13} />恢复会话</button>
                )}
              </div>
            ))}
          </div>
        )}
        {notice && <p className="workflow-notice" role="status">{notice}</p>}
      </section>

      <div className="metric-grid compact-metrics workflow-metrics">
        <div className="metric-card"><div className="metric-label">推进模型版本</div><div className="metric-value">{snapshot.propulsionModels.length}</div><div className="metric-detail">合成数据与台架数据分开标记</div></div>
        <div className="metric-card"><div className="metric-label">当前会话记录</div><div className="metric-value">{sessionArtifacts.length}</div><div className="metric-detail">辨识 / 仿真 / NMPC</div></div>
        <div className="metric-card"><div className="metric-label">本地活动记录</div><div className="metric-value">{snapshot.activity.length}</div><div className="metric-detail">当前浏览器，最多保留最近 100 条</div></div>
      </div>

      <section className="panel">
        <div className="panel-heading">
          <div><div className="eyebrow">CLOSED-LOOP ENGINEERING PIPELINE</div><h2>闭环工程流程</h2></div>
          <span className="tiny-tag">{activeSession ? "记录自动关联当前会话" : "请先创建实验会话"}</span>
        </div>
        <div className="workflow-stage-grid">
          {STAGE_DEFINITIONS.map((stage) => {
            const count = stageCounts[stage.type];
            const done = count > 0;
            return (
              <article className={done ? "workflow-stage workflow-stage-done" : "workflow-stage"} key={stage.type}>
                <div className="workflow-stage-top">
                  {done ? <CheckCircle2 size={17} /> : <CircleDot size={17} />}
                  <span>{count} 条记录</span>
                </div>
                <h3>{stage.title}</h3>
                <p>{stage.description}</p>
                <Link href={stage.href} className="workflow-stage-link">{stage.action}<ArrowUpRight size={13} /></Link>
              </article>
            );
          })}
        </div>
        {!activeSession && (
          <p className="workflow-footnote">未创建会话时，各实验模块仍可独立运行，但新记录只进入本地活动列表，不会自动归入某个实验档案。</p>
        )}
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div><div className="eyebrow">PROPULSION MODEL VERSIONS</div><h2>推进系统模型版本</h2></div>
          <Link href="/identification" className="text-link">新建辨识 <ArrowUpRight size={13} /></Link>
        </div>
        {snapshot.propulsionModels.length === 0 ? (
          <div className="workflow-empty">
            <Database size={22} />
            <strong>尚无推进系统模型版本</strong>
            <p>完成一次四电机推进系统辨识，并点击“保存为物理模型参数”，版本会自动登记在这里。</p>
          </div>
        ) : (
          <div className="propulsion-version-list">
            {snapshot.propulsionModels.slice(0, 6).map((model) => {
              const active = model.id === snapshot.activeModelVersionId;
              return (
                <div className="propulsion-version-row" key={model.id}>
                  <div className="propulsion-version-main">
                    <div className="version-title-line">
                      <strong>{model.id}</strong>
                      {active && <span className="state-current">当前模型</span>}
                      <span className="tiny-tag">{model.dataSource === "synthetic" ? "合成数据" : "CSV 台架"}</span>
                      <span className="tiny-tag">{model.estimator === "iv" ? (model.ivReliable ? "IV / 诊断通过" : "IV / 需检查") : model.estimator === "ols" ? "OLS" : "方法未记录"}</span>
                    </div>
                    <div className="propulsion-parameter-line">
                      <span>kf <b>{model.parameters.thrustCoefficient.toExponential(3)}</b></span>
                      <span>km <b>{model.parameters.torqueCoefficient.toExponential(3)}</b></span>
                      <span>τm <b>{model.parameters.motorTimeConstant.toFixed(4)} s</b></span>
                    </div>
                    <small>{formatTime(model.createdAt)} · {validationLabel(model.validationStatus)}</small>
                    {model.estimator === "iv" && model.ivInstrumentStrength && (
                      <small>第一阶段 F：电机 {model.ivInstrumentStrength.motor_time_constant_first_stage_f.toFixed(1)} · 推力 {model.ivInstrumentStrength.thrust_first_stage_f.toFixed(1)} · 偏航 {model.ivInstrumentStrength.yaw_torque_first_stage_f.toFixed(1)}</small>
                    )}
                  </div>
                  {!active && (
                    <button className="ghost-button" onClick={() => handleActivateModel(model.id)}><Layers3 size={13} />设为当前模型</button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        <p className="workflow-footnote"><ShieldCheck size={13} />合成数据模型仅用于算法演示；CSV 台架模型仍需独立验证。切换当前模型不会自动启动仿真，也不会改变已保存实验的历史快照。</p>
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div><div className="eyebrow">WORKFLOW ACTIVITY</div><h2>最近工程活动</h2></div>
          <Link href="/experiments" className="text-link">查看实验记录 <ArrowUpRight size={13} /></Link>
        </div>
        {recentActivity.length === 0 ? (
          <div className="workflow-empty compact-empty">
            <Activity size={20} />
            <strong>还没有工程活动</strong>
            <p>保存一次辨识模型、仿真结果或 NMPC 求解后，活动会显示在这里。</p>
          </div>
        ) : (
          <div className="workflow-activity-list">
            {recentActivity.map((item) => (
              <div className="workflow-activity-row" key={item.type + item.id}>
                <div className="activity-type-icon">
                  {item.type === "identification" ? <Activity size={15} /> : item.type === "simulation" ? <RadioTower size={15} /> : item.type === "nmpc" ? <FlaskConical size={15} /> : <Layers3 size={15} />}
                </div>
                <div className="activity-main">
                  <strong>{item.title}</strong>
                  <span>{item.id}{item.sessionId ? ` · ${item.sessionId}` : " · 未关联会话"}</span>
                </div>
                <div className="activity-meta">
                  <span>{artifactStatusLabel(item)}</span>
                  <small><Clock3 size={11} />{formatTime(item.createdAt)}</small>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="workflow-disclaimer"><ShieldCheck size={15} />所有会话、模型版本和活动记录目前保存在当前浏览器本地存储，不代表云端备份，也不代表真实飞行验证。</div>
    </div>
  );
}
