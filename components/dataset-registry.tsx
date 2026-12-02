"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDownToLine, Database, FileSpreadsheet, RefreshCw, Scissors, Search } from "lucide-react";
import {
  createResampledDatasetVersion,
  createTrimmedDatasetVersion,
  DATASET_LIBRARY_CHANGED_EVENT,
  datasetToCsv,
  readDatasetVersions,
  type DatasetRole,
  type DatasetVersion,
} from "@/lib/dataset-registry";

type RoleFilter = "all" | DatasetRole;

const ROLE_LABELS: Record<DatasetRole, string> = {
  calibration: "校准 / 辨识",
  validation: "独立验证",
  derived: "派生数据",
};

const SOURCE_LABELS = {
  synthetic: "可复现合成",
  "bench-csv": "台架 CSV",
} as const;

function downloadText(filename: string, content: string, mimeType: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function formatBytes(value: number) {
  if (value < 1024) return value + " B";
  if (value < 1024 * 1024) return (value / 1024).toFixed(1) + " KB";
  return (value / (1024 * 1024)).toFixed(2) + " MB";
}

export function DatasetRegistry() {
  const [versions, setVersions] = useState<DatasetVersion[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [startSample, setStartSample] = useState("0");
  const [endSample, setEndSample] = useState("0");
  const [targetSampleTime, setTargetSampleTime] = useState("0.02");
  const [transformNote, setTransformNote] = useState("剔除启动瞬态或无效采样区间");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);

  function refresh() {
    const next = readDatasetVersions();
    setVersions(next);
    setLoaded(true);
    if (selectedId && !next.some((version) => version.id === selectedId)) setSelectedId("");
  }

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const sync = () => {
      setVersions(readDatasetVersions());
      setLoaded(true);
    };
    sync();
    const requestedId = new URLSearchParams(window.location.search).get("dataset");
    if (requestedId) setSelectedId(requestedId);
    window.addEventListener("storage", sync);
    window.addEventListener(DATASET_LIBRARY_CHANGED_EVENT, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(DATASET_LIBRARY_CHANGED_EVENT, sync);
    };
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const selected = versions.find((version) => version.id === selectedId);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return versions.filter((version) => {
      if (roleFilter !== "all" && version.role !== roleFilter) return false;
      if (!needle) return true;
      return [
        version.id,
        version.name,
        version.sourceFileName ?? "",
        version.contentHash,
        version.sourceChecksum ?? "",
        version.sourceKind,
        version.role,
        ...(version.parentDatasetIds ?? []),
      ].some((value) => value.toLowerCase().includes(needle));
    });
  }, [versions, query, roleFilter]);

  function selectVersion(version: DatasetVersion) {
    setSelectedId(version.id);
    setStartSample("0");
    setEndSample(String(version.intervalCount));
    setTargetSampleTime(Math.min(0.1, version.sampleTime * 2).toFixed(5));
    setError("");
    setNotice("");
  }

  function exportJson(version: DatasetVersion) {
    downloadText(version.id + ".json", JSON.stringify(version, null, 2), "application/json;charset=utf-8");
  }

  function exportCsv(version: DatasetVersion) {
    const raw = version.rawCsvText;
    downloadText(
      version.id + (raw ? "-original.csv" : "-normalized.csv"),
      raw ?? datasetToCsv(version),
      "text/csv;charset=utf-8",
    );
  }

  async function createDerivedVersion() {
    if (!selected) return;
    const start = Number(startSample);
    const end = Number(endSample);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const derived = await createTrimmedDatasetVersion(selected.id, start, end, transformNote);
      setVersions(readDatasetVersions());
      setSelectedId(derived.id);
      setStartSample("0");
      setEndSample(String(derived.intervalCount));
      setNotice("已创建不可覆盖的派生版本 " + derived.id + "；原始数据集 " + selected.id + " 保持不变。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "派生数据集创建失败。");
    } finally {
      setBusy(false);
    }
  }

  async function createResampledVersion() {
    if (!selected) return;
    const target = Number(targetSampleTime);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const derived = await createResampledDatasetVersion(selected.id, target, transformNote);
      setVersions(readDatasetVersions());
      setSelectedId(derived.id);
      setStartSample("0");
      setEndSample(String(derived.intervalCount));
      setTargetSampleTime(Math.min(0.1, derived.sampleTime * 2).toFixed(5));
      setNotice("已创建重采样派生版本 " + derived.id + "。测量通道使用线性插值，电机指令按零阶保持；父版本保持不变。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "重采样派生版本创建失败。");
    } finally {
      setBusy(false);
    }
  }

  const previewRows = selected ? Math.min(6, selected.measurementCount) : 0;
  const storedBytes = versions.reduce((total, version) => total + JSON.stringify(version).length * 2, 0);

  return (
    <section className="dataset-registry">
      <section className="panel">
        <div className="panel-heading">
          <div><div className="eyebrow">IMMUTABLE DATASET VERSIONS</div><h2>数据集版本库</h2></div>
          <div className="registry-heading-actions">
            <span className="tiny-tag">{loaded ? versions.length + " 个版本" : "读取中…"}</span>
            <button className="ghost-button" onClick={refresh}><RefreshCw size={13} />刷新</button>
          </div>
        </div>
        <p className="panel-intro">原始 CSV、合成数据和派生数据分别登记。每个版本保存 SHA-256 内容校验值、采样信息和来源关系；裁剪只创建新版本，不修改父数据集。</p>
        <div className="experiment-toolbar">
          <label className="experiment-search"><Search size={15} /><input aria-label="搜索数据集" placeholder="搜索数据集编号、文件名或 SHA-256…" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
          <select aria-label="按数据集用途筛选" className="field-select experiment-filter" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value as RoleFilter)}>
            <option value="all">全部用途</option>
            <option value="calibration">校准 / 辨识</option>
            <option value="validation">独立验证</option>
            <option value="derived">派生数据</option>
          </select>
          <span className="tiny-tag">本地占用估算 {formatBytes(storedBytes)}</span>
        </div>
        {filtered.length === 0 ? (
          <div className="registry-empty">
            <div className="empty-glyph"><Database size={24} /></div>
            <strong>{versions.length === 0 ? "还没有登记数据集" : "没有匹配的数据集"}</strong>
            <p>{versions.length === 0 ? "在系统辨识实验室导入台架 CSV 或运行合成数据辨识后，数据集会自动登记。" : "调整搜索条件，或返回系统辨识实验室导入新的数据。"}
            </p>
            <a className="primary-link" href="/identification">打开系统辨识实验室 →</a>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="experiment-table dataset-table">
              <thead><tr><th>数据集版本</th><th>来源 / 用途</th><th>样本 / 采样周期</th><th>内容校验</th><th>创建时间</th><th>操作</th></tr></thead>
              <tbody>
                {filtered.map((version) => (
                  <tr key={version.id} className={selectedId === version.id ? "dataset-row-selected" : ""}>
                    <td><button className="dataset-select-button" onClick={() => selectVersion(version)}>{version.id}</button><small className="registry-id">{version.name}</small>{version.parentDatasetIds?.map((parentId) => <small className="registry-id" key={parentId}>父版本：{parentId}</small>)}</td>
                    <td><span className="tiny-tag">{SOURCE_LABELS[version.sourceKind]}</span><small className="registry-id">{ROLE_LABELS[version.role]}</small>{version.sourceFileName && <small className="registry-id">{version.sourceFileName}</small>}</td>
                    <td>{version.intervalCount} 间隔 / {version.measurementCount} 测量点<small className="registry-id">Ts {version.sampleTime.toFixed(5)} s · 起始 {version.timeStartS.toFixed(3)} s</small></td>
                    <td><span className="mono-cell">{version.contentHash.slice(0, 16)}…</span><small className="registry-id">{version.sourceChecksum ? "原始文件 SHA-256 已保存" : "数据内容 SHA-256"}</small></td>
                    <td><span className="mono-cell">{new Date(version.createdAt).toLocaleString()}</span></td>
                    <td><div className="model-row-actions">
                      <button className="ghost-button" onClick={() => selectVersion(version)}>详情</button>
                      <button className="icon-button" title="导出数据集 JSON" aria-label={"导出 " + version.id} onClick={() => exportJson(version)}><ArrowDownToLine size={13} /></button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="registry-footnote">数据保存在当前浏览器，不是云端备份。数据集版本不提供原位编辑或覆盖；清理浏览器站点数据前请先导出重要版本。</div>
      </section>

      {selected && (
        <section className="panel dataset-detail-panel">
          <div className="panel-heading">
            <div><div className="eyebrow">DATASET VERSION DETAIL</div><h2>{selected.name}</h2><span className="mono-cell">{selected.id}</span></div>
            <span className="tiny-tag">{ROLE_LABELS[selected.role]}</span>
          </div>
          <div className="dataset-metadata-grid">
            <div><span>来源类型</span><b>{SOURCE_LABELS[selected.sourceKind]}</b></div>
            <div><span>控制间隔</span><b>{selected.intervalCount}</b></div>
            <div><span>测量点</span><b>{selected.measurementCount}</b></div>
            <div><span>采样周期 / 频率</span><b>{selected.sampleTime.toFixed(5)} s / {(1 / selected.sampleTime).toFixed(1)} Hz</b></div>
            <div><span>起始时间</span><b>{selected.timeStartS.toFixed(6)} s</b></div>
            <div><span>最大转速标定</span><b>{selected.maxMotorSpeedRadS.toFixed(1)} rad/s</b></div>
          </div>
          <div className="dataset-hash-block"><span>内容 SHA-256</span><code>{selected.contentHash}</code>{selected.sourceChecksum && <><span>原始文件 SHA-256</span><code>{selected.sourceChecksum}</code></>}</div>
          {selected.generationConfig && <p className="small-hint">生成配置：{Object.entries(selected.generationConfig).map(([key, value]) => key + "=" + value).join(" · ")}</p>}
          {selected.transformation?.type === "crop" && <p className="small-hint">派生操作：样本区间 [{selected.transformation.startSample}, {selected.transformation.endSampleExclusive}) · {selected.transformation.note || "未填写说明"}</p>}
          {selected.transformation?.type === "resample" && <p className="small-hint">派生操作：Ts {selected.transformation.sourceSampleTime.toFixed(5)} s → {selected.transformation.targetSampleTime.toFixed(5)} s · 测量通道线性插值 / 指令零阶保持 · {selected.transformation.note || "未填写说明"}</p>}
          {selected.parentDatasetIds && <p className="small-hint">父数据集：{selected.parentDatasetIds.join("、")}</p>}
          <div className="dataset-preview-heading"><strong>数据预览</strong><span className="small-hint">前 {previewRows} 个测量点；命令序列比测量序列少一个采样间隔</span></div>
          <div className="table-wrap">
            <table className="experiment-table dataset-preview-table">
              <thead><tr><th>k</th><th>时间 (s)</th><th>M1 (rad/s)</th><th>M2 (rad/s)</th><th>M3 (rad/s)</th><th>M4 (rad/s)</th><th>推力 (N)</th><th>偏航力矩 (N·m)</th></tr></thead>
              <tbody>{selected.data.motorSpeeds.slice(0, previewRows).map((row, index) => (
                <tr key={index}><td>{index}</td><td className="mono-cell">{(selected.timeStartS + index * selected.sampleTime).toFixed(4)}</td>{row.map((value, motor) => <td className="mono-cell" key={motor}>{value.toFixed(2)}</td>)}<td className="mono-cell">{selected.data.totalThrust[index].toFixed(3)}</td><td className="mono-cell">{selected.data.yawTorque[index].toFixed(5)}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <div className="button-row dataset-actions">
            {selected.role === "validation"
              ? <a className="primary-button" href={"/identification?validationDataset=" + encodeURIComponent(selected.id)}>载入独立验证数据</a>
              : <a className="primary-button" href={"/identification?dataset=" + encodeURIComponent(selected.id)}>载入系统辨识</a>}
            <button className="ghost-button" onClick={() => exportCsv(selected)}><FileSpreadsheet size={13} />{selected.rawCsvText ? "导出原始 CSV" : "导出标准 CSV"}</button>
            <button className="ghost-button" onClick={() => exportJson(selected)}><ArrowDownToLine size={13} />导出完整 JSON</button>
          </div>
          {selected.role !== "validation" && (
            <section className="dataset-transform-panel">
              <div className="workbench-section-heading"><div><div className="eyebrow">DERIVED DATASET</div><h3>创建裁剪派生版本</h3></div><span className="tiny-tag">父版本只读</span></div>
              <p className="small-hint">按控制间隔索引裁剪一段连续数据。命令保留 N 个间隔，电机转速、推力和扭矩保留 N+1 个端点；适合去除启动瞬态或隔离特定工况。</p>
              <div className="dataset-transform-controls">
                <div className="lab-field"><label htmlFor="dataset-crop-start">起始间隔索引（含）</label><input id="dataset-crop-start" className="field-number" type="number" min={0} max={selected.intervalCount - 1} value={startSample} onChange={(event) => setStartSample(event.target.value)} /></div>
                <div className="lab-field"><label htmlFor="dataset-crop-end">结束间隔索引（不含）</label><input id="dataset-crop-end" className="field-number" type="number" min={1} max={selected.intervalCount} value={endSample} onChange={(event) => setEndSample(event.target.value)} /></div>
                <div className="lab-field"><label htmlFor="dataset-crop-note">派生说明</label><input id="dataset-crop-note" className="field-number" value={transformNote} onChange={(event) => setTransformNote(event.target.value)} /></div>
              </div>
              <button className="primary-button" onClick={createDerivedVersion} disabled={busy}><Scissors size={14} />{busy ? "创建派生版本…" : "创建不可覆盖的派生版本"}</button>
            </section>
          )}
          {selected.role !== "validation" && (
            <section className="dataset-transform-panel">
              <div className="workbench-section-heading"><div><div className="eyebrow">TIME-BASE DERIVATION</div><h3>创建均匀降采样版本</h3></div><span className="tiny-tag">测量线性插值 / 指令 ZOH</span></div>
              <p className="small-hint">仅支持从当前均匀采样数据降采样，不会凭空提高采样率。四路电机指令按零阶保持映射到新时间网格；转速、推力和扭矩按时间线性插值。不同采样率数据融合前仍需先统一时间基准。</p>
              <div className="dataset-transform-controls">
                <div className="lab-field"><label htmlFor="dataset-resample-ts">目标采样周期 Ts (s)</label><input id="dataset-resample-ts" className="field-number" type="number" min={selected.sampleTime + 0.000001} max={0.1} step={0.001} value={targetSampleTime} onChange={(event) => setTargetSampleTime(event.target.value)} /></div>
                <div className="lab-field"><label htmlFor="dataset-resample-note">派生说明</label><input id="dataset-resample-note" className="field-number" value={transformNote} onChange={(event) => setTransformNote(event.target.value)} /></div>
              </div>
              <button className="primary-button" onClick={createResampledVersion} disabled={busy || selected.sampleTime >= 0.1}><RefreshCw size={14} />{busy ? "重采样中…" : "创建不可覆盖的降采样版本"}</button>
            </section>
          )}
          {error && <div className="error-message">{error}</div>}
          {notice && <p className="small-hint quad-id-notice">{notice}</p>}
        </section>
      )}
    </section>
  );
}
