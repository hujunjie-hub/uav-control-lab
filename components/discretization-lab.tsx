"use client";

import { useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { DiscretizationCharts } from "@/components/discretization-charts";

type Result = {
  Ad: number[][];
  Bd: number[][];
  time: number[];
  zohPosition: number[];
  rk4Position: number[];
  zohVelocity: number[];
  rk4Velocity: number[];
  positionError: number[];
  velocityError: number[];
  finalPositionError: number;
  finalVelocityError: number;
  maxPositionError: number;
  maxVelocityError: number;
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

function exactZohMatrices(damping: number, mass: number, sampleTime: number) {
  if (Math.abs(damping) < 1e-10) {
    return {
      Ad: [[1, sampleTime], [0, 1]],
      Bd: [[sampleTime * sampleTime / (2 * mass)], [sampleTime / mass]],
    };
  }
  const decay = Math.exp(-damping * sampleTime);
  const velocityToPosition = (1 - decay) / damping;
  return {
    Ad: [[1, velocityToPosition], [0, decay]],
    Bd: [
      [(sampleTime - velocityToPosition) / (mass * damping)],
      [velocityToPosition / mass],
    ],
  };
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

  const result = useMemo<Result>(() => {
    const { Ad, Bd } = exactZohMatrices(damping, mass, sampleTime);
    const zohState = [0, 0];
    const rk4State = [0, 0];
    const time = [0];
    const zohPosition = [0];
    const rk4Position = [0];
    const zohVelocity = [0];
    const rk4Velocity = [0];
    const positionError = [0];
    const velocityError = [0];
    const intervals = 40;
    const microStep = sampleTime / substeps;

    for (let index = 0; index < intervals; index += 1) {
      const nextZoh = multiplyState(Ad, zohState, Bd, input);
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
      positionError.push(Math.abs(zohState[0] - rk4State[0]));
      velocityError.push(Math.abs(zohState[1] - rk4State[1]));
    }

    return {
      Ad, Bd, time, zohPosition, rk4Position, zohVelocity, rk4Velocity, positionError, velocityError,
      finalPositionError: positionError[positionError.length - 1],
      finalVelocityError: velocityError[velocityError.length - 1],
      maxPositionError: Math.max(...positionError),
      maxVelocityError: Math.max(...velocityError),
      config: { damping, mass, sampleTime, input, substeps },
    };
  }, [damping, mass, sampleTime, input, substeps]);

  function reset() {
    setDamping(0.35);
    setMass(1.2);
    setSampleTime(0.02);
    setInput(1);
    setSubsteps(4);
  }

  return (
    <section className="panel discretization-workbench simulation-workbench">
      <div className="panel-heading">
        <div><div className="eyebrow">INTERACTIVE EXPERIMENT 02</div><h2>二阶系统 ZOH / RK4 数值对比</h2></div>
        <span className="tiny-tag">实时联动 · 连续模型 → 离散预测</span>
      </div>
      <p className="panel-intro">以带线性阻尼的质量—速度模型为对象。拖动任意参数，ZOH 矩阵、RK4 积分轨迹和数值误差立即重算；不再需要点击运行按钮。</p>
      <div className="lab-panel discretization-controls simulation-split">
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
            <button className="ghost-button" onClick={reset}><RotateCcw size={14} />恢复默认参数</button>
          </div>
          <p className="small-hint">状态 x = [位置, 速度]ᵀ，输入为恒定外力。ZOH 使用该线性系统的解析矩阵指数；RK4 在前端按指定子步数积分同一连续模型。</p>
        </div>
        <div className="result-panel">
          <div className="result-title">实时离散矩阵与数值误差</div>
          <div className="matrix-pair">
            <MatrixView title="A_d = e^(A Ts)" values={result.Ad} />
            <MatrixView title="B_d = ∫ e^(Aτ)B dτ" values={result.Bd} />
          </div>
          <div className="parameter-grid discretization-metrics">
            <div><span>最终位置误差</span><b>{result.finalPositionError.toExponential(3)} m</b></div>
            <div><span>最终速度误差</span><b>{result.finalVelocityError.toExponential(3)} m/s</b></div>
            <div><span>最大位置误差</span><b>{result.maxPositionError.toExponential(3)} m</b></div>
            <div><span>最大速度误差</span><b>{result.maxVelocityError.toExponential(3)} m/s</b></div>
            <div><span>RK4 单子步长</span><b>{(result.config.sampleTime / result.config.substeps).toFixed(5)} s</b></div>
          </div>
          <p className="small-hint">位置误差与速度误差分别报告，避免把 m 与 m/s 混合成一个没有统一量纲的误差范数。RK4 子步数增加时，通常更接近 ZOH 结果；这不代表 ZOH 对非线性模型也能直接使用。</p>
        </div>
      </div>
      <div className="workbench-section-heading"><div><div className="eyebrow">LIVE NUMERICAL RESPONSE</div><h3>采样点状态响应</h3></div><span className="tiny-tag">40 个采样区间 · 自动更新</span></div>
      <DiscretizationCharts
        time={result.time}
        zohPosition={result.zohPosition}
        rk4Position={result.rk4Position}
        zohVelocity={result.zohVelocity}
        rk4Velocity={result.rk4Velocity}
        positionError={result.positionError}
        velocityError={result.velocityError}
      />
    </section>
  );
}
