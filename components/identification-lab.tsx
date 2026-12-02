"use client";

import { useEffect, useMemo, useState } from "react";
import { Database, Download, Play, RotateCcw, Trash2 } from "lucide-react";
import { IdentificationCharts } from "@/components/identification-charts";

type Excitation = "prbs" | "step" | "multisine";
type Config = {
  excitation: Excitation;
  samples: number;
  amplitude: number;
  processNoise: number;
  measurementNoise: number;
  seed: number;
  sampleTime: number;
};
type ApiResult = {
  a: number;
  b: number;
  c: number;
  rmse: number;
  r2: number;
  samples: number;
  predicted: number[];
  residual: number[];
  parameter_std: { a: number; b: number; c: number };
  condition_number: number;
  residual_autocorrelation: number[];
};
type RunRecord = {
  id: string;
  createdAt: string;
  config: Config;
  input: number[];
  output: number[];
  truth: { a: number; b: number; c: number };
  result: ApiResult;
};

const STORAGE_KEY = "uav-control-lab:identification-runs:v1";
const MODEL_STORAGE_KEY = "uav-control-lab:model-versions:v1";
const CONTINUOUS_PLANT = { decayRate: 9.43, inputGain: 16.7467, biasRate: 1.0467 };

function createRandom(seed: number) {
  let state = Math.max(1, Math.floor(seed)) % 2147483647;
  const uniform = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  const normal = () => {
    const first = Math.max(uniform(), 1e-12);
    return Math.sqrt(-2 * Math.log(first)) * Math.cos(2 * Math.PI * uniform());
  };
  return { uniform, normal };
}

function createExcitation(config: Config) {
  const input: number[] = [];
  let register = (Math.floor(config.seed) & 0x7f) || 0x5d;

  for (let index = 0; index < config.samples; index += 1) {
    if (config.excitation === "prbs") {
      const bit = register & 1;
      const feedback = ((register >> 6) ^ (register >> 5)) & 1;
      register = ((register << 1) | feedback) & 0x7f;
      input.push(bit ? config.amplitude : -config.amplitude);
    } else if (config.excitation === "step") {
      const segment = Math.floor((index / config.samples) * 4);
      input.push([config.amplitude, -config.amplitude, config.amplitude * 0.5, 0][segment] ?? 0);
    } else {
      const first = Math.sin((2 * Math.PI * 0.025 * index));
      const second = Math.sin((2 * Math.PI * 0.09 * index));
      input.push(config.amplitude * (0.65 * first + 0.35 * second));
    }
  }
  return input;
}

function makeSyntheticDataset(config: Config) {
  const random = createRandom(config.seed);
  const input = createExcitation(config);
  const a = Math.exp(-CONTINUOUS_PLANT.decayRate * config.sampleTime);
  const inputScale = (1 - a) / CONTINUOUS_PLANT.decayRate;
  const truth = {
    a,
    b: CONTINUOUS_PLANT.inputGain * inputScale,
    c: CONTINUOUS_PLANT.biasRate * inputScale,
  };
  const state = [0];
  const output = [random.normal() * config.measurementNoise];

  for (let index = 0; index < input.length; index += 1) {
    const next = truth.a * state[index] + truth.b * input[index] + truth.c
      + random.normal() * config.processNoise;
    state.push(next);
    output.push(next + random.normal() * config.measurementNoise);
  }
  return { input, output, truth };
}


function solveThreeByThree(matrix: number[][], vector: number[]) {
  const augmented = matrix.map((row, index) => [...row, vector[index]]);
  for (let column = 0; column < 3; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < 3; row += 1) {
      if (Math.abs(augmented[row][column]) > Math.abs(augmented[pivot][column])) pivot = row;
    }
    if (Math.abs(augmented[pivot][column]) < 1e-12) return null;
    [augmented[column], augmented[pivot]] = [augmented[pivot], augmented[column]];
    const divisor = augmented[column][column];
    for (let index = column; index < 4; index += 1) augmented[column][index] /= divisor;
    for (let row = 0; row < 3; row += 1) {
      if (row === column) continue;
      const factor = augmented[row][column];
      for (let index = column; index < 4; index += 1) augmented[row][index] -= factor * augmented[column][index];
    }
  }
  return augmented.map((row) => row[3]);
}

function createLivePreview(config: Config) {
  const dataset = makeSyntheticDataset(config);
  const target = dataset.output.slice(1);
  const regressors = dataset.input.map((input, index) => [dataset.output[index], input, 1]);
  const gram = Array.from({ length: 3 }, (_, row) =>
    Array.from({ length: 3 }, (_, column) =>
      regressors.reduce((sum, values) => sum + values[row] * values[column], 0),
    ),
  );
  const rhs = Array.from({ length: 3 }, (_, column) =>
    regressors.reduce((sum, values, index) => sum + values[column] * target[index], 0),
  );
  const estimate = solveThreeByThree(gram, rhs);
  const predicted = estimate
    ? regressors.map((values) => values.reduce((sum, value, index) => sum + value * estimate[index], 0))
    : target.map(() => 0);
  const residual = target.map((value, index) => value - predicted[index]);
  const mean = target.reduce((sum, value) => sum + value, 0) / Math.max(1, target.length);
  const rss = residual.reduce((sum, value) => sum + value * value, 0);
  const tss = target.reduce((sum, value) => sum + (value - mean) ** 2, 0);
  return {
    dataset,
    estimate,
    predicted,
    residual,
    rmse: Math.sqrt(rss / Math.max(1, residual.length)),
    r2: tss > 1e-12 ? 1 - rss / tss : 0,
  };
}

function downloadCsv(run: RunRecord) {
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

function FieldRange({
  id, label, value, min, max, step, format, onChange,
}: {
  id: string; label: string; value: number; min: number; max: number; step: number;
  format: (value: number) => string; onChange: (value: number) => void;
}) {
  return (
    <div className="lab-field">
      <div className="control-row"><label htmlFor={id}>{label}</label><strong>{format(value)}</strong></div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />
    </div>
  );
}

export function IdentificationLab() {
  const [config, setConfig] = useState<Config>({
    excitation: "prbs", samples: 240, amplitude: 0.8,
    processNoise: 0.02, measurementNoise: 0.03, seed: 42, sampleTime: 0.01,
  });
  const [current, setCurrent] = useState<RunRecord | null>(null);
  const [history, setHistory] = useState<RunRecord[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [savedModelRunIds, setSavedModelRunIds] = useState<string[]>([]);
  const [modelNotice, setModelNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const preview = useMemo(() => createLivePreview(config), [config]);

  // Browser-local history is restored after hydration to avoid server/client markup mismatch.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const modelRaw = window.localStorage.getItem(MODEL_STORAGE_KEY);
      const savedModels = modelRaw ? JSON.parse(modelRaw) as { sourceRunId: string }[] : [];
      if (Array.isArray(savedModels)) setSavedModelRunIds(savedModels.map((model) => model.sourceRunId));
    } catch {
      window.localStorage.removeItem(MODEL_STORAGE_KEY);
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as RunRecord[];
        if (Array.isArray(saved)) {
          setHistory(saved);
          if (saved.length > 0) setCurrent(saved[0]);
        }
      }
    } catch {
      window.localStorage.removeItem(STORAGE_KEY);
    } finally {
      setHistoryLoaded(true);
    }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (historyLoaded) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
  }, [history, historyLoaded]);

  function updateConfig<K extends keyof Config>(key: K, value: Config[K]) {
    setConfig((previous) => ({ ...previous, [key]: value }));
  }

  async function runExperiment() {
    setBusy(true);
    setError("");
    try {
      const dataset = makeSyntheticDataset(config);
      const base = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1";
      const response = await fetch(`${base}/identification/least-squares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: dataset.input, output: dataset.output, model: "arx_1_1" }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        const detail = typeof body?.detail === "string" ? body.detail : `API 返回 ${response.status}`;
        throw new Error(detail);
      }
      const result = await response.json() as ApiResult;
      const record: RunRecord = {
        id: `${Date.now()}`,
        createdAt: new Date().toISOString(),
        config: { ...config },
        input: dataset.input,
        output: dataset.output,
        truth: dataset.truth,
        result,
      };
      setCurrent(record);
      setModelNotice("");
      setHistory((previous) => [record, ...previous.filter((item) => item.id !== record.id)].slice(0, 12));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "实验运行失败");
    } finally {
      setBusy(false);
    }
  }

  const residualMean = preview.residual.reduce((sum, value) => sum + value, 0) / Math.max(1, preview.residual.length);
  const residualStd = Math.sqrt(
    preview.residual.reduce((sum, value) => sum + (value - residualMean) ** 2, 0) / Math.max(1, preview.residual.length),
  );

  function saveCurrentAsModel() {
    if (!current) return;
    try {
      const raw = window.localStorage.getItem(MODEL_STORAGE_KEY);
      const saved = raw ? JSON.parse(raw) as { sourceRunId: string }[] : [];
      const models = Array.isArray(saved) ? saved : [];
      if (models.some((model) => model.sourceRunId === current.id)) {
        setModelNotice("该实验已经登记为模型版本。");
        return;
      }
      const model = {
        id: `MODEL-${Date.now()}`,
        sourceRunId: current.id,
        createdAt: new Date().toISOString(),
        modelType: "ARX(1,1)",
        dataKind: "synthetic",
        validationStatus: "待独立验证",
        config: current.config,
        coefficients: { a: current.result.a, b: current.result.b, c: current.result.c },
        parameterStd: current.result.parameter_std,
        metrics: {
          rmse: current.result.rmse,
          r2: current.result.r2,
          conditionNumber: current.result.condition_number,
        },
      };
      window.localStorage.setItem(MODEL_STORAGE_KEY, JSON.stringify([model, ...models].slice(0, 50)));
      setSavedModelRunIds((previous) => [...previous, current.id]);
      setModelNotice("已保存为本地模型版本；该合成数据模型仍需独立验证。");
    } catch {
      setModelNotice("模型版本保存失败，请检查浏览器本地存储空间。");
    }
  }

  function resetControls() {
    setConfig({
      excitation: "prbs", samples: 240, amplitude: 0.8,
      processNoise: 0.02, measurementNoise: 0.03, seed: 42, sampleTime: 0.01,
    });
    setError("");
  }

  return (
    <div className="identification-workbench">
      <div className="lab-panel">
        <div className="lab-controls">
          <div className="lab-section-label">EXCITATION & NOISE</div>
          <label className="field-label" htmlFor="excitation-type">激励信号类型</label>
          <select id="excitation-type" className="field-select" value={config.excitation} onChange={(event) => updateConfig("excitation", event.target.value as Excitation)}>
            <option value="prbs">PRBS 伪随机二进制序列</option>
            <option value="step">分段阶跃</option>
            <option value="multisine">多正弦</option>
          </select>

          <FieldRange id="sample-count" label="采样点数" value={config.samples} min={80} max={600} step={40} format={(value) => String(value)} onChange={(value) => updateConfig("samples", value)} />
          <FieldRange id="input-amplitude" label="激励幅值" value={config.amplitude} min={0.2} max={1.5} step={0.05} format={(value) => value.toFixed(2)} onChange={(value) => updateConfig("amplitude", value)} />
          <FieldRange id="process-noise" label="过程噪声标准差 σw" value={config.processNoise} min={0} max={0.12} step={0.005} format={(value) => value.toFixed(3)} onChange={(value) => updateConfig("processNoise", value)} />
          <FieldRange id="measurement-noise" label="测量噪声标准差 σv" value={config.measurementNoise} min={0} max={0.12} step={0.005} format={(value) => value.toFixed(3)} onChange={(value) => updateConfig("measurementNoise", value)} />
          <FieldRange id="sample-time" label="采样周期 Ts" value={config.sampleTime} min={0.002} max={0.05} step={0.002} format={(value) => `${value.toFixed(3)} s`} onChange={(value) => updateConfig("sampleTime", value)} />

          <div className="field-inline">
            <label className="field-label" htmlFor="random-seed">随机种子（保证复现）</label>
            <input id="random-seed" className="field-number" type="number" min={1} max={999999} value={config.seed} onChange={(event) => updateConfig("seed", Math.min(999999, Math.max(1, Number(event.target.value) || 1)))} />
          </div>
          <div className="button-row">
            <button className="primary-button" onClick={runExperiment} disabled={busy}><Play size={15} />{busy ? "计算中…" : "运行辨识实验"}</button>
            <button className="ghost-button" onClick={resetControls} disabled={busy}><RotateCcw size={14} />恢复默认参数</button>
          </div>
          <p className="small-hint">仿真对象为教学用一阶离散系统。过程噪声作用于状态方程，测量噪声作用于传感器输出。改变随机种子可生成另一组数据；相同参数和种子可复现实验。</p>
        </div>

        <div className="result-panel">
          <div className="result-title">参数与模型预测 · 实时预览</div>
          <span className="tiny-tag">前端本地计算 · 不写入实验历史</span>
          {preview.estimate ? (
            <>
              <div className="parameter-grid">
                <div><span>实时估计 a</span><b>{preview.estimate[0].toFixed(5)}</b><small>当前模型真值 {preview.dataset.truth.a.toFixed(3)}</small></div>
                <div><span>实时估计 b</span><b>{preview.estimate[1].toFixed(5)}</b><small>当前模型真值 {preview.dataset.truth.b.toFixed(3)}</small></div>
                <div><span>实时估计 c</span><b>{preview.estimate[2].toFixed(5)}</b><small>当前模型真值 {preview.dataset.truth.c.toFixed(3)}</small></div>
              </div>
              <div className="result-foot">
                <span>实时 RMSE <b>{preview.rmse.toFixed(5)}</b></span>
                <span>实时 R² <b>{preview.r2.toFixed(4)}</b></span>
                <span>样本 <b>{config.samples}</b></span>
              </div>
            </>
          ) : <div className="error-message">当前激励条件下回归矩阵奇异，参数不可辨识；请调整激励或增加样本。</div>}
          {error && <div className="error-message">{error}</div>}
          {current && (
            <div className="identification-backend-confirmation">
              <strong>最近一次后端辨识结果</strong>
              <span>a = {current.result.a.toFixed(5)} · b = {current.result.b.toFixed(5)} · c = {current.result.c.toFixed(5)}</span>
              <span>RMSE = {current.result.rmse.toFixed(5)} · R² = {current.result.r2.toFixed(4)} · {current.result.samples} samples</span>
              <div className="result-actions">
                <button className="ghost-button" onClick={saveCurrentAsModel} disabled={savedModelRunIds.includes(current.id)}><Database size={13} />{savedModelRunIds.includes(current.id) ? "已登记模型" : "保存为模型版本"}</button>
                <button className="ghost-button" onClick={() => downloadCsv(current)}><Download size={13} />导出后端结果 CSV</button>
              </div>
              {modelNotice && <p className="small-hint">{modelNotice}</p>}
            </div>
          )}
        </div>
      </div>

      <div className="workbench-section-heading"><div><div className="eyebrow">LIVE SIGNAL INSPECTION</div><h3>信号、模型预测与残差实时联动</h3></div><span className="tiny-tag">Ts = {config.sampleTime.toFixed(3)} s · {config.samples} samples</span></div>
      <IdentificationCharts
        input={preview.dataset.input}
        measured={preview.dataset.output.slice(1)}
        predicted={preview.predicted}
        residual={preview.residual}
        sampleTime={config.sampleTime}
      />
      <section className="residual-summary">
        <div><span>实时残差均值</span><b>{residualMean.toFixed(6)}</b></div>
        <div><span>实时残差标准差</span><b>{residualStd.toFixed(6)}</b></div>
        <div><span>实时 RMSE</span><b>{preview.rmse.toFixed(6)}</b></div>
        <div><span>当前随机种子</span><b>{config.seed}</b></div>
      </section>
      <p className="small-hint">拖动激励幅值、采样数、过程噪声或测量噪声，信号与本地最小二乘预览会立即重算。点击“运行辨识实验”才会调用 FastAPI 后端并生成可保存的正式实验记录。测量噪声进入回归量 y[k] 时，普通最小二乘可能产生误差变量偏差。</p>

      <section className="history-panel">
        <div className="workbench-section-heading"><div><div className="eyebrow">LOCAL RUN HISTORY</div><h3>本浏览器实验历史</h3></div><div className="history-actions"><span className="tiny-tag">{history.length} 条记录</span><button className="ghost-button" onClick={() => { setHistory([]); setCurrent(null); }} disabled={history.length === 0}><Trash2 size={13} />清空历史</button></div></div>
        {history.length === 0 ? <div className="history-empty">运行实验后，记录会保存在当前浏览器中；不会上传到云端。</div> : (
          <div className="history-list">
            {history.map((item) => (
              <button className={current?.id === item.id ? "history-item selected" : "history-item"} key={item.id} onClick={() => { setCurrent(item); setError(""); setModelNotice(""); }}>
                <span><strong>{item.config.excitation.toUpperCase()} · {item.config.samples} 点</strong><small>{new Date(item.createdAt).toLocaleString()}</small></span>
                <span><b>a = {item.result.a.toFixed(4)}</b><small>RMSE {item.result.rmse.toFixed(4)}</small></span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
