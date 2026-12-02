"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, GitCompareArrows, Search } from "lucide-react";

type SavedModel = {
  id: string;
  sourceRunId: string;
  createdAt: string;
  modelType: string;
  dataKind: string;
  validationStatus: string;
  config: {
    excitation: string;
    samples: number;
    sampleTime: number;
    amplitude: number;
    processNoise: number;
    measurementNoise: number;
    seed: number;
  };
  coefficients: { a: number; b: number; c: number };
  parameterStd: { a: number; b: number; c: number };
  metrics: { rmse: number; r2: number; conditionNumber: number };
};

const STORAGE_KEY = "uav-control-lab:model-versions:v1";

function exportModel(model: SavedModel) {
  const blob = new Blob([JSON.stringify(model, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${model.id}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function ModelRegistry() {
  const [models, setModels] = useState<SavedModel[]>([]);
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const saved = raw ? JSON.parse(raw) : [];
      setModels(Array.isArray(saved) ? saved : []);
    } catch {
      setModels([]);
    } finally {
      setLoaded(true);
    }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return models;
    return models.filter((model) => [
      model.id, model.sourceRunId, model.modelType, model.validationStatus,
      String(model.coefficients.a), String(model.coefficients.b), String(model.metrics.rmse),
    ].some((value) => value.toLowerCase().includes(needle)));
  }, [models, query]);

  const selected = models.filter((model) => selectedIds.includes(model.id));

  function toggleCompare(id: string) {
    setSelectedIds((previous) => {
      if (previous.includes(id)) return previous.filter((value) => value !== id);
      if (previous.length >= 2) return [previous[1], id];
      return [...previous, id];
    });
  }

  function removeModel(id: string) {
    if (!window.confirm("确定删除这个浏览器本地模型版本吗？此操作不会影响来源实验记录。")) return;
    const next = models.filter((model) => model.id !== id);
    setModels(next);
    setSelectedIds((previous) => previous.filter((value) => value !== id));
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }

  return (
    <section className="panel model-registry">
      <div className="panel-heading">
        <div><div className="eyebrow">LOCAL MODEL REGISTRY</div><h2>已登记的模型版本</h2></div>
        <span className="tiny-tag">{loaded ? `${models.length} 个版本` : "读取中…"}</span>
      </div>
      <div className="experiment-toolbar">
        <label className="experiment-search"><Search size={15} /><input aria-label="搜索模型版本" placeholder="搜索模型编号、来源实验或参数…" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <div className="model-compare-hint"><GitCompareArrows size={14} />选择最多两个版本进行参数对比（{selectedIds.length}/2）</div>
      </div>

      {filtered.length === 0 ? (
        <div className="registry-empty">
          <div className="empty-glyph">A,B</div>
          <strong>{models.length === 0 ? "模型库还没有版本" : "没有匹配的模型"}</strong>
          <p>{models.length === 0 ? "运行系统辨识实验后，点击“保存为模型版本”，即可在这里登记、搜索和比较参数。" : "请调整搜索关键词。"}</p>
          <a className="primary-link" href="/identification">进入系统辨识实验室 →</a>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="model-table">
            <thead><tr><th>模型版本</th><th>模型类型</th><th>采样周期</th><th>a</th><th>b</th><th>c</th><th>RMSE</th><th>状态</th><th>操作</th></tr></thead>
            <tbody>
              {filtered.map((model) => (
                <tr key={model.id}>
                  <td><span className="mono-cell">{model.id}</span><small className="registry-id">来源 {model.sourceRunId}</small></td>
                  <td>{model.modelType}<small className="registry-id">{model.config.excitation.toUpperCase()} · {model.config.samples} 点</small></td>
                  <td>{model.config.sampleTime.toFixed(3)} s</td>
                  <td className="mono-cell">{model.coefficients.a.toFixed(5)}</td>
                  <td className="mono-cell">{model.coefficients.b.toFixed(5)}</td>
                  <td className="mono-cell">{model.coefficients.c.toFixed(5)}</td>
                  <td className="mono-cell">{model.metrics.rmse.toFixed(5)}</td>
                  <td><span className="tiny-tag">{model.validationStatus}</span></td>
                  <td><div className="model-row-actions">
                    <button className={selectedIds.includes(model.id) ? "ghost-button selected-action" : "ghost-button"} onClick={() => toggleCompare(model.id)}>{selectedIds.includes(model.id) ? "取消对比" : "对比"}</button>
                    <button className="icon-button" title="导出 JSON" aria-label={`导出 ${model.id}`} onClick={() => exportModel(model)}><Download size={13} /></button>
                    <button className="icon-button" title="删除本地模型版本" aria-label={`删除 ${model.id}`} onClick={() => removeModel(model.id)}>×</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected.length === 2 && (
        <div className="model-comparison">
          <div className="workbench-section-heading"><div><div className="eyebrow">MODEL COMPARISON</div><h3>参数与验证指标对比</h3></div><span className="tiny-tag">仅比较登记数据</span></div>
          <div className="table-wrap">
            <table className="comparison-table">
              <thead><tr><th>指标</th><th>{selected[0].id}</th><th>{selected[1].id}</th><th>差值（版本 2 − 版本 1）</th></tr></thead>
              <tbody>
                {([
                  ["a", selected[0].coefficients.a, selected[1].coefficients.a],
                  ["b", selected[0].coefficients.b, selected[1].coefficients.b],
                  ["c", selected[0].coefficients.c, selected[1].coefficients.c],
                  ["RMSE", selected[0].metrics.rmse, selected[1].metrics.rmse],
                  ["R²", selected[0].metrics.r2, selected[1].metrics.r2],
                  ["条件数", selected[0].metrics.conditionNumber, selected[1].metrics.conditionNumber],
                ] as [string, number, number][]).map(([label, first, second]) => (
                  <tr key={label}><td>{label}</td><td className="mono-cell">{first.toFixed(6)}</td><td className="mono-cell">{second.toFixed(6)}</td><td className="mono-cell">{(second - first).toFixed(6)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <div className="registry-footnote">模型版本只登记参数、来源实验、工况和验证指标摘要。当前数据来自教学合成信号，状态为待独立验证；本地存储不是云端备份。</div>
    </section>
  );
}
