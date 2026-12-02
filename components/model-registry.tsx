"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, GitCompareArrows, RefreshCw, Search } from "lucide-react";
import {
  deleteModelVersion,
  MODEL_LIBRARY_CHANGED_EVENT,
  readModelVersions,
  type ModelKind,
  type ModelVersion,
} from "@/lib/model-registry";

type ModelFilter = "all" | ModelKind;

const KIND_LABELS: Record<ModelKind, string> = {
  "arx-identification": "ARX 系统辨识",
  "quadrotor-propulsion": "四旋翼推进模型",
  "quadrotor-physics": "六自由度物理模型",
};

const PARAMETER_LABELS: Record<string, string> = {
  a: "a",
  b: "b",
  c: "c",
  thrustCoefficient: "kf",
  torqueCoefficient: "km",
  motorTimeConstant: "τm",
  mass: "质量",
  armLength: "臂长",
  inertiaX: "Ix",
  inertiaY: "Iy",
  inertiaZ: "Iz",
  maxMotorSpeed: "最大转速",
  linearDrag: "线性阻力",
  angularDamping: "角阻尼",
};

const METRIC_LABELS: Record<string, string> = {
  rmse: "RMSE",
  r2: "R²",
  conditionNumber: "条件数",
  motorSpeedRmse: "转速 RMSE",
  thrustRmse: "推力 RMSE",
  thrustR2: "推力 R²",
  yawTorqueRmse: "偏航力矩 RMSE",
  yawTorqueR2: "偏航力矩 R²",
  validationSampleCount: "验证样本",
};

function formatValue(value: number) {
  if (!Number.isFinite(value)) return "—";
  if (value !== 0 && Math.abs(value) < 0.001) return value.toExponential(3);
  return value.toFixed(5);
}

function summarizeConditions(model: ModelVersion) {
  const conditions = model.operatingConditions;
  const parts: string[] = [];
  if (typeof conditions.coordinateFrame === "string") parts.push(conditions.coordinateFrame);
  if (typeof conditions.excitation === "string") parts.push(conditions.excitation.toUpperCase());
  if (typeof conditions.samples === "number") parts.push(conditions.samples + " 点");
  if (typeof conditions.sampleTime === "number") parts.push("Ts " + conditions.sampleTime + " s");
  if (typeof conditions.horizon === "number") parts.push("N " + conditions.horizon);
  if (typeof conditions.maxMotorSpeed === "number") parts.push("最大转速 " + conditions.maxMotorSpeed + " rad/s");
  if (typeof conditions.seed === "number") parts.push("Seed " + conditions.seed);
  return parts.length > 0 ? parts.join(" · ") : "未记录工况";
}

function exportModel(model: ModelVersion) {
  const blob = new Blob([JSON.stringify(model, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = model.id + ".json";
  anchor.click();
  URL.revokeObjectURL(url);
}

export function ModelRegistry() {
  const [models, setModels] = useState<ModelVersion[]>([]);
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<ModelFilter>("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);

  function refresh() {
    const next = readModelVersions();
    setModels(next);
    setSelectedIds((previous) => previous.filter((id) => next.some((model) => model.id === id)));
  }

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setModels(readModelVersions());
    setLoaded(true);
    const refreshModels = () => {
      const next = readModelVersions();
      setModels(next);
      setSelectedIds((previous) => previous.filter((id) => next.some((model) => model.id === id)));
    };
    const handleStorage = (event: StorageEvent) => {
      if (!event.key || event.key.includes("model") || event.key.includes("identified-parameters")) refreshModels();
    };
    window.addEventListener("storage", handleStorage);
    window.addEventListener(MODEL_LIBRARY_CHANGED_EVENT, refreshModels);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(MODEL_LIBRARY_CHANGED_EVENT, refreshModels);
    };
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return models.filter((model) => {
      if (kindFilter !== "all" && model.kind !== kindFilter) return false;
      if (!needle) return true;
      return [
        model.id,
        model.title,
        model.sourceRunId,
        model.source,
        model.dataSource,
        model.validationStatus,
        model.estimator,
        ...Object.keys(model.parameters),
        ...Object.values(model.parameters).map(String),
        ...Object.values(model.metrics).map(String),
      ].some((value) => value.toLowerCase().includes(needle));
    });
  }, [models, query, kindFilter]);

  const selected = selectedIds.flatMap((id) => {
    const model = models.find((item) => item.id === id);
    return model ? [model] : [];
  });
  const comparable = selected.length === 2 && selected[0].kind === selected[1].kind;
  const comparisonKeys = comparable
    ? [...new Set([...Object.keys(selected[0].parameters), ...Object.keys(selected[1].parameters), ...Object.keys(selected[0].metrics), ...Object.keys(selected[1].metrics)])]
    : [];

  function toggleCompare(model: ModelVersion) {
    setSelectedIds((previous) => {
      if (previous.includes(model.id)) return previous.filter((id) => id !== model.id);
      const current = models.find((item) => item.id === previous[previous.length - 1]);
      if (current && current.kind !== model.kind) return [model.id];
      if (previous.length >= 2) return [previous[1], model.id];
      return [...previous, model.id];
    });
  }

  function removeModel(model: ModelVersion) {
    if (!window.confirm("确定从统一模型库删除 " + model.id + " 吗？来源实验和已经保存的实验快照不会被删除。")) return;
    try {
      setModels(deleteModelVersion(model.id));
      setSelectedIds((previous) => previous.filter((id) => id !== model.id));
    } catch {
      window.alert("删除失败，请检查浏览器本地存储空间。");
    }
  }

  return (
    <section className="panel model-registry">
      <div className="panel-heading">
        <div><div className="eyebrow">UNIFIED MODEL LIBRARY</div><h2>统一模型版本库</h2></div>
        <div className="registry-heading-actions">
          <span className="tiny-tag">{loaded ? models.length + " 个版本" : "读取中…"}</span>
          <button className="ghost-button" onClick={refresh}><RefreshCw size={13} />刷新</button>
        </div>
      </div>
      <div className="experiment-toolbar">
        <label className="experiment-search"><Search size={15} /><input aria-label="搜索模型版本" placeholder="搜索模型编号、来源、参数或指标…" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <select aria-label="按模型类型筛选" className="field-select experiment-filter" value={kindFilter} onChange={(event) => setKindFilter(event.target.value as ModelFilter)}>
          <option value="all">全部模型类型</option>
          <option value="arx-identification">ARX 系统辨识</option>
          <option value="quadrotor-propulsion">四旋翼推进模型</option>
          <option value="quadrotor-physics">六自由度物理模型</option>
        </select>
        <div className="model-compare-hint"><GitCompareArrows size={14} />同类型最多选择两个版本对比（{selectedIds.length}/2）</div>
      </div>

      {filtered.length === 0 ? (
        <div className="registry-empty">
          <div className="empty-glyph">M/V</div>
          <strong>{models.length === 0 ? "模型库还没有版本" : "没有匹配的模型"}</strong>
          <p>{models.length === 0 ? "运行系统辨识或四旋翼推进辨识后保存模型，历史版本会自动汇入统一模型库。" : "请调整搜索关键词或模型类型。"}</p>
          <a className="primary-link" href="/identification">进入系统辨识实验室 →</a>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="model-table unified-model-table">
            <thead><tr><th>模型版本</th><th>类型 / 来源</th><th>工况</th><th>参数</th><th>验证指标</th><th>验证状态</th><th>操作</th></tr></thead>
            <tbody>
              {filtered.map((model) => (
                <tr key={model.id}>
                  <td><span className="mono-cell">{model.id}</span><small className="registry-id">{model.title} · {new Date(model.createdAt).toLocaleString()}</small>{model.parentModelIds && model.parentModelIds.length > 0 && <small className="registry-id">父版本：{model.parentModelIds.join(", ")}</small>}{model.datasetVersionIds && model.datasetVersionIds.length > 0 && <small className="registry-id">数据集：{model.datasetVersionIds.map((datasetId, index) => <span key={datasetId}>{index > 0 ? "、" : ""}<a href={"/datasets?dataset=" + encodeURIComponent(datasetId)}>{datasetId}</a></span>)}</small>}</td>
                  <td><span className="tiny-tag">{KIND_LABELS[model.kind]}</span><small className="registry-id">{model.source} · {model.dataSource}</small><small className="registry-id">估计器：{model.estimator}</small><small className="registry-id">来源 {model.sourceRunId}</small></td>
                  <td><small>{summarizeConditions(model)}</small></td>
                  <td><div className="model-value-list">{Object.entries(model.parameters).map(([key, value]) => {
                    const standardDeviation = model.parameterStd?.[key];
                    return <span key={key}><b>{PARAMETER_LABELS[key] || key}</b> {formatValue(value)}{standardDeviation === undefined ? "" : " ± " + formatValue(standardDeviation)}</span>;
                  })}</div></td>
                  <td><div className="model-value-list">{Object.entries(model.metrics).length > 0 ? Object.entries(model.metrics).map(([key, value]) => <span key={key}><b>{METRIC_LABELS[key] || key}</b> {formatValue(value)}</span>) : <span>未记录</span>}</div></td>
                  <td><span className="tiny-tag">{model.validationStatus}</span></td>
                  <td><div className="model-row-actions">
                    <button className={selectedIds.includes(model.id) ? "ghost-button selected-action" : "ghost-button"} onClick={() => toggleCompare(model)}>{selectedIds.includes(model.id) ? "取消对比" : "对比"}</button>
                    <button className="icon-button" title="导出 JSON" aria-label={"导出 " + model.id} onClick={() => exportModel(model)}><Download size={13} /></button>
                    <button className="icon-button" title="删除模型版本" aria-label={"删除 " + model.id} onClick={() => removeModel(model)}>×</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {comparable && (
        <div className="model-comparison">
          <div className="workbench-section-heading"><div><div className="eyebrow">MODEL VERSION DIFF</div><h3>同类型模型参数与指标差异</h3></div><span className="tiny-tag">{KIND_LABELS[selected[0].kind]}</span></div>
          <div className="table-wrap">
            <table className="comparison-table">
              <thead><tr><th>参数 / 指标</th><th>{selected[0].id}</th><th>{selected[1].id}</th><th>差值（版本 2 − 版本 1）</th></tr></thead>
              <tbody>
                {comparisonKeys.map((key) => {
                  const first = selected[0].parameters[key] ?? selected[0].metrics[key];
                  const second = selected[1].parameters[key] ?? selected[1].metrics[key];
                  return <tr key={key}><td>{PARAMETER_LABELS[key] || METRIC_LABELS[key] || key}</td><td className="mono-cell">{first === undefined ? "—" : formatValue(first)}</td><td className="mono-cell">{second === undefined ? "—" : formatValue(second)}</td><td className="mono-cell">{first === undefined || second === undefined ? "—" : formatValue(second - first)}</td></tr>;
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <div className="registry-footnote">统一模型库会兼容迁移旧版 ARX 与推进辨识记录。模型版本保存参数、来源、工况和验证指标；本地存储不是云端备份。合成数据或未完成独立验证的模型不会被标记为可飞行模型。</div>
    </section>
  );
}
