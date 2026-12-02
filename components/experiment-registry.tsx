"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, RefreshCw, Search } from "lucide-react";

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
  result: { a: number; b: number; c: number; rmse: number; r2: number };
};

const STORAGE_KEY = "uav-control-lab:identification-runs:v1";
const excitationLabels = {
  prbs: "PRBS",
  step: "分段阶跃",
  multisine: "多正弦",
};

function exportRun(run: RunRecord & { input: number[]; output: number[]; result: RunRecord["result"] & { predicted: number[]; residual: number[] } }) {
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

export function ExperimentRegistry() {
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [query, setQuery] = useState("");
  const [excitation, setExcitation] = useState("all");
  const [loaded, setLoaded] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const saved = raw ? JSON.parse(raw) : [];
      setRuns(Array.isArray(saved) ? saved : []);
    } catch {
      setRuns([]);
    } finally {
      setLoaded(true);
    }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  function refresh() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const saved = raw ? JSON.parse(raw) : [];
      setRuns(Array.isArray(saved) ? saved : []);
    } catch {
      setRuns([]);
    }
  }

  const filtered = useMemo(() => {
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
  }, [runs, query, excitation]);

  return (
    <section className="panel experiment-registry">
      <div className="panel-heading">
        <div><div className="eyebrow">LOCAL EXPERIMENT REGISTRY</div><h2>实验运行记录</h2></div>
        <div className="registry-heading-actions">
          <span className="tiny-tag">{loaded ? `${runs.length} 条本地记录` : "读取中…"}</span>
          <button className="ghost-button" onClick={refresh}><RefreshCw size={13} />刷新</button>
        </div>
      </div>
      <div className="experiment-toolbar">
        <label className="experiment-search">
          <Search size={15} />
          <input aria-label="搜索实验记录" placeholder="搜索实验编号、激励类型或辨识结果…" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <select aria-label="按激励类型筛选" className="field-select experiment-filter" value={excitation} onChange={(event) => setExcitation(event.target.value)}>
          <option value="all">全部激励类型</option>
          <option value="prbs">PRBS</option>
          <option value="step">分段阶跃</option>
          <option value="multisine">多正弦</option>
        </select>
      </div>
      {filtered.length === 0 ? (
        <div className="registry-empty">
          <div className="empty-glyph">∅</div>
          <strong>{runs.length === 0 ? "还没有实验记录" : "没有匹配的实验记录"}</strong>
          <p>{runs.length === 0 ? "先到系统辨识实验室运行一次实验，记录会自动保存在当前浏览器。" : "试试更短的搜索词，或切换激励类型筛选。"}</p>
          <a className="primary-link" href="/identification">打开系统辨识实验室 →</a>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="experiment-table">
            <thead><tr><th>运行时间</th><th>激励</th><th>样本 / Ts</th><th>估计 a</th><th>估计 b</th><th>RMSE</th><th>R²</th><th>数据</th></tr></thead>
            <tbody>
              {filtered.map((run) => (
                <tr key={run.id}>
                  <td><span className="mono-cell">{new Date(run.createdAt).toLocaleString()}</span><small className="registry-id">{run.id}</small></td>
                  <td><span className="tiny-tag">{excitationLabels[run.config.excitation]}</span></td>
                  <td>{run.config.samples} / {run.config.sampleTime.toFixed(3)} s</td>
                  <td className="mono-cell">{run.result.a.toFixed(5)}</td>
                  <td className="mono-cell">{run.result.b.toFixed(5)}</td>
                  <td className="mono-cell">{run.result.rmse.toFixed(5)}</td>
                  <td className="mono-cell">{run.result.r2.toFixed(4)}</td>
                  <td><button className="icon-button" aria-label={`导出实验 ${run.id}`} title="导出 CSV" onClick={() => exportRun(run as Parameters<typeof exportRun>[0])}><Download size={14} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="registry-footnote">数据范围：当前浏览器本地存储。清理浏览器站点数据会删除这些记录；尚未同步到 Supabase 或其他云端。</div>
    </section>
  );
}
