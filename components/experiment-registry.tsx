"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, History, RefreshCw, Search } from "lucide-react";
import {
  EXPERIMENT_REGISTRY_CHANGED_EVENT,
  readClosedLoopSessions,
  type ClosedLoopSession,
} from "@/lib/experiment-session";

type RunRecord = {
  id: string;
  createdAt: string;
  config: {
    excitation: "prbs" | "step" | "multisine";
    samples: number;
    amplitude: number;
    processNoise: number;
    measurementNoise: number;
    seed: number;
    sampleTime: number;
  };
  input: number[];
  output: number[];
  result: { a: number; b: number; c: number; rmse: number; r2: number; predicted: number[]; residual: number[] };
};

type RegistryType = "all" | "identification" | "sil";

const STORAGE_KEY = "uav-control-lab:identification-runs:v1";
const excitationLabels: Record<RunRecord["config"]["excitation"], string> = {
  prbs: "PRBS",
  step: "分段阶跃",
  multisine: "多正弦",
};

function readIdentificationRuns(): RunRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const saved: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(saved) ? saved as RunRecord[] : [];
  } catch {
    return [];
  }
}

function exportRun(run: RunRecord) {
  const rows = [
    ["k", "time_s", "input_u", "measured_y", "predicted_y", "residual"],
    ...run.input.map((value, index) => [
      String(index),
      ((index + 1) * run.config.sampleTime).toFixed(6),
      value.toFixed(9),
      run.output[index + 1].toFixed(9),
      run.result.predicted[index].toFixed(9),
      run.result.residual[index].toFixed(9),
    ]),
  ];
  const csv = "\uFEFF" + rows.map((row) => row.join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `identification-${run.id}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function exportClosedLoopSession(session: ClosedLoopSession) {
  const blob = new Blob([JSON.stringify(session, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = session.id + ".json";
  anchor.click();
  URL.revokeObjectURL(url);
}

function percentile(values: number[], quantile: number): number | null {
  const sorted = values.filter(Number.isFinite).sort((first, second) => first - second);
  if (sorted.length === 0) return null;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(quantile * sorted.length) - 1))];
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function sessionStatusLabel(session: ClosedLoopSession) {
  if (session.status === "completed") return session.summary.reachedTarget ? "完成 / 达到目标" : "完成 / 未达目标";
  if (session.status === "stopped") return "手动停止";
  if (session.status === "infeasible") return "不可行";
  return "异常终止";
}

function formatMetric(value: number | null, digits = 3) {
  return value === null || !Number.isFinite(value) ? "—" : value.toFixed(digits);
}

export function ExperimentRegistry() {
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [closedLoopSessions, setClosedLoopSessions] = useState<ClosedLoopSession[]>([]);
  const [query, setQuery] = useState("");
  const [recordType, setRecordType] = useState<RegistryType>("all");
  const [excitation, setExcitation] = useState("all");
  const [loaded, setLoaded] = useState(false);

  function refresh() {
    setRuns(readIdentificationRuns());
    setClosedLoopSessions(readClosedLoopSessions());
    setLoaded(true);
  }

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const sync = () => {
      setRuns(readIdentificationRuns());
      setClosedLoopSessions(readClosedLoopSessions());
      setLoaded(true);
    };
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener(EXPERIMENT_REGISTRY_CHANGED_EVENT, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(EXPERIMENT_REGISTRY_CHANGED_EVENT, sync);
    };
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const filteredRuns = useMemo(() => {
    if (recordType === "sil") return [];
    const needle = query.trim().toLowerCase();
    return runs.filter((run) => {
      const matchesExcitation = excitation === "all" || run.config.excitation === excitation;
      const matchesQuery = !needle || [
        run.id,
        excitationLabels[run.config.excitation],
        run.createdAt,
        String(run.result.a),
        String(run.result.rmse),
      ].some((value) => value.toLowerCase().includes(needle));
      return matchesExcitation && matchesQuery;
    });
  }, [runs, query, excitation, recordType]);

  const filteredSessions = useMemo(() => {
    if (recordType === "identification") return [];
    const needle = query.trim().toLowerCase();
    return closedLoopSessions.filter((session) => !needle || [
      session.id,
      session.modelVersion.id,
      session.modelVersion.source,
      session.modelVersion.validationStatus,
      session.createdAt,
      session.status,
      session.failureMessage ?? "",
      String(session.configuration.sampleTime),
      String(session.configuration.horizon),
      String(session.summary.finalDistance),
    ].some((value) => value.toLowerCase().includes(needle)));
  }, [closedLoopSessions, query, recordType]);

  const totalRecords = runs.length + closedLoopSessions.length;
  const hasFilteredRecords = filteredRuns.length > 0 || filteredSessions.length > 0;

  return (
    <section className="panel experiment-registry">
      <div className="panel-heading">
        <div><div className="eyebrow">LOCAL EXPERIMENT REGISTRY</div><h2>统一实验运行记录</h2></div>
        <div className="registry-heading-actions">
          <span className="tiny-tag">{loaded ? totalRecords + " 条本地记录" : "读取中…"}</span>
          <button className="ghost-button" onClick={refresh}><RefreshCw size={13} />刷新</button>
        </div>
      </div>
      <div className="experiment-toolbar">
        <label className="experiment-search">
          <Search size={15} />
          <input aria-label="搜索实验记录" placeholder="搜索实验编号、模型版本、激励或结果…" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <select aria-label="按实验类型筛选" className="field-select experiment-filter" value={recordType} onChange={(event) => setRecordType(event.target.value as RegistryType)}>
          <option value="all">全部实验类型</option>
          <option value="identification">ARX 系统辨识</option>
          <option value="sil">NMPC 闭环 SIL</option>
        </select>
        <select aria-label="按激励类型筛选" className="field-select experiment-filter" value={excitation} onChange={(event) => setExcitation(event.target.value)} disabled={recordType === "sil"}>
          <option value="all">全部激励类型</option>
          <option value="prbs">PRBS</option>
          <option value="step">分段阶跃</option>
          <option value="multisine">多正弦</option>
        </select>
      </div>

      {!hasFilteredRecords ? (
        <div className="registry-empty">
          <div className="empty-glyph">∅</div>
          <strong>{totalRecords === 0 ? "还没有实验记录" : "没有匹配的实验记录"}</strong>
          <p>{totalRecords === 0
            ? recordType === "sil"
              ? "运行一次 NMPC + SIL 闭环实验后，记录会自动出现在这里。"
              : "先运行系统辨识或闭环 SIL 实验，记录会保存在当前浏览器。"
            : "试试更短的搜索词，或切换实验类型筛选。"}
          </p>
          <a className="primary-link" href={recordType === "sil" ? "/workspace" : "/identification"}>
            {recordType === "sil" ? "打开闭环实验工作台 →" : "打开系统辨识实验室 →"}
          </a>
        </div>
      ) : (
        <>
          {filteredRuns.length > 0 && (
            <section className="experiment-registry-group">
              <div className="workbench-section-heading"><div><div className="eyebrow">ARX / SYSTEM IDENTIFICATION</div><h3>系统辨识运行</h3></div><span className="tiny-tag">{filteredRuns.length} 条</span></div>
              <div className="table-wrap">
                <table className="experiment-table">
                  <thead><tr><th>运行时间</th><th>激励</th><th>样本 / Ts</th><th>估计 a</th><th>估计 b</th><th>RMSE</th><th>R²</th><th>数据</th></tr></thead>
                  <tbody>
                    {filteredRuns.map((run) => (
                      <tr key={run.id}>
                        <td><span className="mono-cell">{new Date(run.createdAt).toLocaleString()}</span><small className="registry-id">{run.id}</small></td>
                        <td><span className="tiny-tag">{excitationLabels[run.config.excitation]}</span></td>
                        <td>{run.config.samples} / {run.config.sampleTime.toFixed(3)} s</td>
                        <td className="mono-cell">{run.result.a.toFixed(5)}</td>
                        <td className="mono-cell">{run.result.b.toFixed(5)}</td>
                        <td className="mono-cell">{run.result.rmse.toFixed(5)}</td>
                        <td className="mono-cell">{run.result.r2.toFixed(4)}</td>
                        <td><button className="icon-button" aria-label={`导出实验 ${run.id}`} title="导出 CSV" onClick={() => exportRun(run)}><Download size={14} /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {filteredSessions.length > 0 && (
            <section className="experiment-registry-group">
              <div className="workbench-section-heading"><div><div className="eyebrow">NMPC / CLOSED-LOOP SIL</div><h3>闭环飞行实验</h3></div><span className="tiny-tag">{filteredSessions.length} 条</span></div>
              <div className="table-wrap">
                <table className="experiment-table sil-experiment-table">
                  <thead><tr><th>运行时间 / 编号</th><th>模型版本</th><th>状态</th><th>Ts / 预测步长</th><th>控制周期</th><th>终点误差</th><th>平均 / P95 求解</th><th>操作</th></tr></thead>
                  <tbody>
                    {filteredSessions.map((session) => {
                      const solverTimes = session.samples.map((sample) => sample.solver_time_ms);
                      return (
                        <tr key={session.id}>
                          <td><span className="mono-cell">{new Date(session.createdAt).toLocaleString()}</span><small className="registry-id">{session.id}</small></td>
                          <td><span className="mono-cell">{session.modelVersion.id}</span><small className="registry-id">{session.modelVersion.validationStatus}</small></td>
                          <td><span className="tiny-tag">{sessionStatusLabel(session)}</span></td>
                          <td>{session.configuration.sampleTime.toFixed(3)} s / {session.configuration.horizon}</td>
                          <td>{session.summary.steps}</td>
                          <td className="mono-cell">{session.samples.length ? session.summary.finalDistance.toFixed(3) + " m" : "—"}</td>
                          <td className="mono-cell">{formatMetric(mean(solverTimes), 2)} / {formatMetric(percentile(solverTimes, 0.95), 2)} ms</td>
                          <td>
                            <div className="model-row-actions">
                              <a className="ghost-button" href={"/workspace?session=" + encodeURIComponent(session.id)}><History size={12} />回放</a>
                              <button className="icon-button" title="导出 JSON" aria-label={"导出 " + session.id} onClick={() => exportClosedLoopSession(session)}><Download size={13} /></button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
      <div className="registry-footnote">数据范围：当前浏览器本地存储。清理浏览器站点数据会删除这些记录；尚未同步到 Supabase 或其他云端。闭环 SIL 记录可直接跳转到工作台逐采样回放。</div>
    </section>
  );
}
