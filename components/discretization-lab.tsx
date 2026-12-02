"use client";

import { useState } from "react";
import { Play, RotateCcw } from "lucide-react";
import { DiscretizationCharts } from "@/components/discretization-charts";

type ZOHResponse = { Ad: number[][]; Bd: number[][]; sample_time: number };
type Result = {
  Ad: number[][];
  Bd: number[][];
  time: number[];
  zohPosition: number[];
  rk4Position: number[];
  zohVelocity: number[];
  rk4Velocity: number[];
  stateError: number[];
  finalError: number;
  maxError: number;
  config: { damping: number; mass: number; sampleTime: number; input: number; substeps: number };
};

function derivative(state: number[], input: number, damping: number, mass: number) {
  return [state[1], -damping * state[1] + input / mass];
}

function rk4Step(state: number[], input: number, damping: number, mass: number, step: number) {
  const k1 = derivative(state, input, damping, mass);
  const k2 = derivative(
    [state[0] + step * k1[0] / 2, state[1] + step * k1[1] / 2],
    input, damping, mass,
  );
  const k3 = derivative(
    [state[0] + step * k2[0] / 2, state[1] + step * k2[1] / 2],
    input, damping, mass,
  );
  const k4 = derivative(
    [state[0] + step * k3[0], state[1] + step * k3[1]],
    input, damping, mass,
  );
  return [
    state[0] + step * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]) / 6,
    state[1] + step * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]) / 6,
  ];
}

function multiplyState(matrix: number[][], state: number[], inputMatrix: number[][], input: number) {
  return matrix.map((row, index) => row.reduce((sum, value, column) => sum + value * state[column], 0)
    + inputMatrix[index][0] * input);
}

function MatrixView({ title, values }: { title: string; values: number[][] }) {
  return (
    <div className="matrix-card">
      <strong>{title}</strong>
      <div className="matrix-values">
        {values.map((row, rowIndex) => (
          <div className="matrix-row" key={rowIndex}>
            {row.map((value, columnIndex) => <span key={columnIndex}>{value.toFixed(6)}</span>)}
          </div>
        ))}
      </div>
    </div>
  );
}

export function DiscretizationLab() {
  const [damping, setDamping] = useState(0.35);
  const [mass, setMass] = useState(1.2);
  const [sampleTime, setSampleTime] = useState(0.02);
  const [input, setInput] = useState(1);
  const [substeps, setSubsteps] = useState(4);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function runComparison() {
    setBusy(true);
    setError("");
    try {
      const A = [[0, 1], [0, -damping]];
      const B = [[0], [1 / mass]];
      const base = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1";
      const response = await fetch(`${base}/discretization/zoh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ A, B, sample_time: sampleTime }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(typeof body?.detail === "string" ? body.detail : `API 返回 ${response.status}`);
      }
      const zoh = await response.json() as ZOHResponse;
      const zohState = [0, 0];
      const rk4State = [0, 0];
      const time = [0];
      const zohPosition = [0];
      const rk4Position = [0];
      const zohVelocity = [0];
      const rk4Velocity = [0];
      const stateError = [0];
      const intervals = 40;
      const microStep = sampleTime / substeps;

      for (let index = 0; index < intervals; index += 1) {
        const nextZoh = multiplyState(zoh.Ad, zohState, zoh.Bd, input);
        zohState[0] = nextZoh[0];
        zohState[1] = nextZoh[1];

        for (let substep = 0; substep < substeps; substep += 1) {
          const nextRk4 = rk4Step(rk4State, input, damping, mass, microStep);
          rk4State[0] = nextRk4[0];
          rk4State[1] = nextRk4[1];
        }

        time.push((index + 1) * sampleTime);
        zohPosition.push(zohState[0]);
        rk4Position.push(rk4State[0]);
        zohVelocity.push(zohState[1]);
        rk4Velocity.push(rk4State[1]);
        stateError.push(Math.hypot(zohState[0] - rk4State[0], zohState[1] - rk4State[1]));
      }

      setResult({
        Ad: zoh.Ad, Bd: zoh.Bd, time, zohPosition, rk4Position, zohVelocity, rk4Velocity,
        stateError, finalError: stateError[stateError.length - 1],
        maxError: Math.max(...stateError),
        config: { damping, mass, sampleTime, input, substeps },
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "离散化对比失败");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setDamping(0.35);
    setMass(1.2);
    setSampleTime(0.02);
    setInput(1);
    setSubsteps(4);
    setResult(null);
    setError("");
  }

  return (
    <section className="panel discretization-workbench">
      <div className="panel-heading">
        <div><div className="eyebrow">INTERACTIVE EXPERIMENT 02</div><h2>二阶系统 ZOH / RK4 数值对比</h2></div>
        <span className="tiny-tag">连续模型 → 离散预测</span>
      </div>
      <p className="panel-intro">以带线性阻尼的质量—速度模型为对象。在每个采样周期内保持输入不变，比较矩阵指数得到的 ZOH 精确采样结果与 RK4 数值积分结果。调小 RK4 子步长，观察数值误差如何收敛。</p>
      <div className="lab-panel discretization-controls">
        <div className="lab-controls">
          <div className="lab-section-label">PLANT & NUMERICAL SETTINGS</div>
          <div className="control-row"><label htmlFor="mass">等效质量 m</label><strong>{mass.toFixed(2)} kg</strong></div>
          <input id="mass" type="range" min="0.5" max="3" step="0.1" value={mass} onChange={(event) => setMass(Number(event.target.value))} />
          <div className="control-row"><label htmlFor="damping">速度阻尼系数 d</label><strong>{damping.toFixed(2)} s⁻¹</strong></div>
          <input id="damping" type="range" min="0" max="2" step="0.05" value={damping} onChange={(event) => setDamping(Number(event.target.value))} />
          <div className="control-row"><label htmlFor="sample-time-zoh">采样周期 Ts</label><strong>{sampleTime.toFixed(3)} s</strong></div>
          <input id="sample-time-zoh" type="range" min="0.005" max="0.1" step="0.005" value={sampleTime} onChange={(event) => setSampleTime(Number(event.target.value))} />
          <div className="control-row"><label htmlFor="force-input">周期内恒定输入 u</label><strong>{input.toFixed(2)} N</strong></div>
          <input id="force-input" type="range" min="-3" max="3" step="0.1" value={input} onChange={(event) => setInput(Number(event.target.value))} />
          <div className="control-row"><label htmlFor="rk4-substeps">RK4 每周期子步数</label><strong>{substeps}</strong></div>
          <input id="rk4-substeps" type="range" min="1" max="20" step="1" value={substeps} onChange={(event) => setSubsteps(Number(event.target.value))} />
          <div className="button-row">
            <button className="primary-button" onClick={runComparison} disabled={busy}><Play size={15} />{busy ? "计算中…" : "运行数值对比"}</button>
            <button className="ghost-button" onClick={reset} disabled={busy}><RotateCcw size={14} />重置</button>
          </div>
          <p className="small-hint">状态为 x = [位置, 速度]ᵀ，输入为恒定外力。ZOH 由后端矩阵指数计算；RK4 在前端按指定子步数积分同一连续模型。</p>
        </div>
        <div className="result-panel">
          <div className="result-title">离散矩阵与数值误差</div>
          {error ? <div className="error-message">{error}</div> : result ? (
            <>
              <div className="matrix-pair">
                <MatrixView title="A_d" values={result.Ad} />
                <MatrixView title="B_d" values={result.Bd} />
              </div>
              <div className="parameter-grid discretization-metrics">
                <div><span>最终状态误差</span><b>{result.finalError.toExponential(3)}</b></div>
                <div><span>最大状态误差</span><b>{result.maxError.toExponential(3)}</b></div>
                <div><span>RK4 单子步长</span><b>{(result.config.sampleTime / result.config.substeps).toFixed(5)} s</b></div>
              </div>
              <p className="small-hint">误差是两种方法在相同采样时刻的状态向量二范数差值。RK4 子步数越多，通常越接近 ZOH 结果；这不代表 ZOH 对非线性模型也能直接使用。</p>
            </>
          ) : <div className="empty-result"><div className="empty-glyph">eᴬᵀ</div><p>调整质量、阻尼、采样周期和 RK4 子步数。</p><span>运行后显示 A_d、B_d 和误差曲线</span></div>}
        </div>
      </div>
      {result && (
        <>
          <div className="workbench-section-heading"><div><div className="eyebrow">NUMERICAL RESPONSE</div><h3>采样点状态响应</h3></div><span className="tiny-tag">40 个采样区间</span></div>
          <DiscretizationCharts
            time={result.time}
            zohPosition={result.zohPosition}
            rk4Position={result.rk4Position}
            zohVelocity={result.zohVelocity}
            rk4Velocity={result.rk4Velocity}
            stateError={result.stateError}
          />
        </>
      )}
    </section>
  );
}
