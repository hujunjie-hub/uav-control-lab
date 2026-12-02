"use client";

import { useMemo, useState } from "react";

type SliderProps = {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format?: (value: number) => string;
  onChange: (value: number) => void;
};

function SliderControl({ id, label, value, min, max, step, format, onChange }: SliderProps) {
  return (
    <div className="lab-field derivation-slider">
      <div className="control-row">
        <label htmlFor={id}>{label}</label>
        <strong>{format ? format(value) : value.toFixed(2)}</strong>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value}
        onChange={(event) => onChange(Number(event.target.value))} />
    </div>
  );
}

function MatrixDisplay({ label, values, digits = 4 }: { label: string; values: number[][]; digits?: number }) {
  return (
    <div className="matrix-display">
      <span>{label}</span>
      <div className="matrix-grid" style={{ gridTemplateColumns: "repeat(" + (values[0]?.length ?? 1) + ", minmax(56px, 1fr))" }}>
        {values.flatMap((row, rowIndex) => row.map((value, columnIndex) => (
          <b key={rowIndex + "-" + columnIndex}>{Number.isFinite(value) ? value.toFixed(digits) : "—"}</b>
        )))}
      </div>
    </div>
  );
}

function Metric({ label, value, unit = "" }: { label: string; value: string; unit?: string }) {
  return <div className="derivation-metric"><span>{label}</span><strong>{value}{unit ? " " + unit : ""}</strong></div>;
}

function formatVector(values: number[], digits = 4) {
  return "[" + values.map((value) => value.toFixed(digits)).join(", ") + "]";
}

type NewtonConfig = {
  mass: number; thrust: number; roll: number; pitch: number; yaw: number;
  forceNorth: number; forceEast: number; forceDown: number;
  ix: number; iy: number; iz: number;
  p: number; q: number; r: number;
  tauX: number; tauY: number; tauZ: number;
};

const NEWTON_DEFAULTS: NewtonConfig = {
  mass: 1.5, thrust: 14.709975, roll: 0, pitch: 0, yaw: 0,
  forceNorth: 0, forceEast: 0, forceDown: 0,
  ix: 0.029, iy: 0.029, iz: 0.055,
  p: 0.4, q: -0.2, r: 0.3,
  tauX: 0.02, tauY: -0.015, tauZ: 0.01,
};

export function NewtonEulerWorkbench() {
  const [config, setConfig] = useState<NewtonConfig>(NEWTON_DEFAULTS);
  function update<K extends keyof NewtonConfig>(key: K, value: NewtonConfig[K]) {
    setConfig((previous) => ({ ...previous, [key]: value }));
  }

  const result = useMemo(() => {
    const radians = Math.PI / 180;
    const phi = config.roll * radians;
    const theta = config.pitch * radians;
    const psi = config.yaw * radians;
    const cphi = Math.cos(phi), sphi = Math.sin(phi);
    const ctheta = Math.cos(theta), stheta = Math.sin(theta);
    const cpsi = Math.cos(psi), spsi = Math.sin(psi);
    const rotation = [
      [cpsi * ctheta, cpsi * stheta * sphi - spsi * cphi, cpsi * stheta * cphi + spsi * sphi],
      [spsi * ctheta, spsi * stheta * sphi + cpsi * cphi, spsi * stheta * cphi - cpsi * sphi],
      [-stheta, ctheta * sphi, ctheta * cphi],
    ];
    const thrustNed = rotation.map((row) => -config.thrust * row[2]);
    const gravityNed = [0, 0, config.mass * 9.80665];
    const disturbance = [config.forceNorth, config.forceEast, config.forceDown];
    const totalForce = thrustNed.map((value, index) => value + gravityNed[index] + disturbance[index]);
    const acceleration = totalForce.map((value) => value / config.mass);
    const gyro = [
      (config.iz - config.iy) * config.q * config.r,
      (config.ix - config.iz) * config.r * config.p,
      (config.iy - config.ix) * config.p * config.q,
    ];
    const omega = [config.p, config.q, config.r];
    const moments = [config.tauX, config.tauY, config.tauZ];
    const inertia = [config.ix, config.iy, config.iz];
    const angularAcceleration = moments.map((moment, index) => (moment - gyro[index] - 0.002 * omega[index]) / inertia[index]);
    return { rotation, thrustNed, gravityNed, disturbance, totalForce, acceleration, gyro, angularAcceleration };
  }, [config]);

  return (
    <section className="panel derivation-workbench" aria-label="牛顿欧拉动力学交互推导">
      <div className="panel-heading">
        <div><div className="eyebrow">INTERMEDIATE CALCULATION / PHYSICS MODEL</div><h2>牛顿—欧拉动力学：逐项计算工作台</h2></div>
        <span className="tiny-tag">NED / FRD</span>
      </div>
      <p className="panel-intro">调整质量、总推力、姿态、外力、惯量、角速度和力矩。工作台会按与六自由度仿真相同的符号约定，逐项展示力的坐标变换、合力、陀螺耦合和角加速度。</p>

      <div className="derivation-layout">
        <div className="derivation-controls">
          <div className="lab-section-label">平动：力与姿态</div>
          <SliderControl id="ne-mass" label="质量 m" value={config.mass} min={0.5} max={4} step={0.05} format={(v) => v.toFixed(2) + " kg"} onChange={(v) => update("mass", v)} />
          <SliderControl id="ne-thrust" label="总推力 T" value={config.thrust} min={2} max={45} step={0.1} format={(v) => v.toFixed(2) + " N"} onChange={(v) => update("thrust", v)} />
          <SliderControl id="ne-roll" label="滚转 φ" value={config.roll} min={-35} max={35} step={1} format={(v) => v.toFixed(0) + "°"} onChange={(v) => update("roll", v)} />
          <SliderControl id="ne-pitch" label="俯仰 θ" value={config.pitch} min={-35} max={35} step={1} format={(v) => v.toFixed(0) + "°"} onChange={(v) => update("pitch", v)} />
          <SliderControl id="ne-yaw" label="偏航 ψ" value={config.yaw} min={-180} max={180} step={5} format={(v) => v.toFixed(0) + "°"} onChange={(v) => update("yaw", v)} />
          <SliderControl id="ne-force-n" label="外力 Fₙ" value={config.forceNorth} min={-8} max={8} step={0.1} format={(v) => v.toFixed(1) + " N"} onChange={(v) => update("forceNorth", v)} />
          <SliderControl id="ne-force-e" label="外力 Fₑ" value={config.forceEast} min={-8} max={8} step={0.1} format={(v) => v.toFixed(1) + " N"} onChange={(v) => update("forceEast", v)} />
          <SliderControl id="ne-force-d" label="外力 F_d" value={config.forceDown} min={-8} max={8} step={0.1} format={(v) => v.toFixed(1) + " N"} onChange={(v) => update("forceDown", v)} />

          <div className="lab-section-label derivation-control-divider">转动：角动量与力矩</div>
          <SliderControl id="ne-ix" label="惯量 Iₓ" value={config.ix} min={0.01} max={0.09} step={0.001} format={(v) => v.toFixed(3) + " kg·m²"} onChange={(v) => update("ix", v)} />
          <SliderControl id="ne-iy" label="惯量 Iᵧ" value={config.iy} min={0.01} max={0.09} step={0.001} format={(v) => v.toFixed(3) + " kg·m²"} onChange={(v) => update("iy", v)} />
          <SliderControl id="ne-iz" label="惯量 I_z" value={config.iz} min={0.01} max={0.12} step={0.001} format={(v) => v.toFixed(3) + " kg·m²"} onChange={(v) => update("iz", v)} />
          <SliderControl id="ne-p" label="角速度 p" value={config.p} min={-2} max={2} step={0.05} format={(v) => v.toFixed(2) + " rad/s"} onChange={(v) => update("p", v)} />
          <SliderControl id="ne-q" label="角速度 q" value={config.q} min={-2} max={2} step={0.05} format={(v) => v.toFixed(2) + " rad/s"} onChange={(v) => update("q", v)} />
          <SliderControl id="ne-r" label="角速度 r" value={config.r} min={-2} max={2} step={0.05} format={(v) => v.toFixed(2) + " rad/s"} onChange={(v) => update("r", v)} />
          <SliderControl id="ne-taux" label="力矩 τₓ" value={config.tauX} min={-0.15} max={0.15} step={0.005} format={(v) => v.toFixed(3) + " N·m"} onChange={(v) => update("tauX", v)} />
          <SliderControl id="ne-tauy" label="力矩 τᵧ" value={config.tauY} min={-0.15} max={0.15} step={0.005} format={(v) => v.toFixed(3) + " N·m"} onChange={(v) => update("tauY", v)} />
          <SliderControl id="ne-tauz" label="力矩 τ_z" value={config.tauZ} min={-0.15} max={0.15} step={0.005} format={(v) => v.toFixed(3) + " N·m"} onChange={(v) => update("tauZ", v)} />
          <button className="ghost-button" onClick={() => setConfig(NEWTON_DEFAULTS)}>恢复初始工况</button>
        </div>

        <div className="derivation-results">
          <div className="derivation-result-block">
            <div className="derivation-step-heading"><b>01</b><strong>姿态决定机体系推力在 NED 中的方向</strong></div>
            <p>FRD 的 z 轴向下为正，旋翼推力沿机体 −z 轴，因此机体系合推力为 [0, 0, −T]ᵀ。</p>
            <MatrixDisplay label="机体到 NED 的旋转矩阵 R_b^n" values={result.rotation} />
            <Metric label="推力转换到 NED" value={formatVector(result.thrustNed)} unit="N" />
          </div>
          <div className="derivation-result-block">
            <div className="derivation-step-heading"><b>02</b><strong>重力、推力与外力相加</strong></div>
            <Metric label="重力 m gⁿ" value={formatVector(result.gravityNed)} unit="N" />
            <Metric label="外部扰动力" value={formatVector(result.disturbance)} unit="N" />
            <Metric label="NED 合力 ΣFⁿ" value={formatVector(result.totalForce)} unit="N" />
            <div className="derivation-equation-output">aⁿ = ΣFⁿ / m = {formatVector(result.acceleration)} m/s²</div>
          </div>
          <div className="derivation-result-block">
            <div className="derivation-step-heading"><b>03</b><strong>角动量变化产生陀螺耦合项</strong></div>
            <Metric label="ω × (Iω)" value={formatVector(result.gyro, 6)} unit="N·m" />
            <Metric label="输入机体系力矩 τ" value={formatVector([config.tauX, config.tauY, config.tauZ], 6)} unit="N·m" />
            <Metric label="角加速度 [ṗ, q̇, ṙ]" value={formatVector(result.angularAcceleration, 5)} unit="rad/s²" />
            <p className="small-hint">此处沿用仿真器的角阻尼系数 0.002 N·m·s/rad。关闭阻尼时，核心欧拉方程为 Iω̇ = τ − ω×(Iω)。</p>
          </div>
          <div className="derivation-result-block derivation-insight">
            <div className="derivation-step-heading"><b>04</b><strong>观察因果关系</strong></div>
            <ul>
              <li>改变质量：重力随 m 增大；相同合力产生的线加速度按 1/m 缩小。</li>
              <li>改变滚转/俯仰：推力方向改变，水平加速度与垂直支撑力同时变化。</li>
              <li>改变惯量：相同力矩下角加速度按惯量反比变化。</li>
              <li>改变 p、q、r：陀螺耦合项变化，即使外加力矩不变，角加速度也会改变。</li>
            </ul>
          </div>
        </div>
      </div>
      <div className="assumption-note"><strong>与仿真模型保持一致</strong><span>平动按 NED 世界系计算，姿态矩阵把 FRD 机体系向量转换到 NED；转动方程在 FRD 机体系表达。当前工作台的平动速度固定为零，因此不显示平动阻尼项；后端完整仿真包含线性平动阻尼。工作台展示刚体核心项与线性角阻尼，不包含电机分配、桨叶挥舞和旋翼陀螺力矩。</span></div>
    </section>
  );
}

type StatisticsConfig = { samples: number; processNoise: number; measurementNoise: number; seed: number };

function seededNormal(seed: number) {
  let state = Math.max(1, Math.floor(seed)) % 2147483647;
  const uniform = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  return () => {
    const first = Math.max(uniform(), 1e-12);
    return Math.sqrt(-2 * Math.log(first)) * Math.cos(2 * Math.PI * uniform());
  };
}

function solveLinearSystem(matrix: number[][], vector: number[]) {
  const size = vector.length;
  const augmented = matrix.map((row, index) => [...row, vector[index]]);
  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(augmented[row][column]) > Math.abs(augmented[pivot][column])) pivot = row;
    }
    if (Math.abs(augmented[pivot][column]) < 1e-10) return null;
    [augmented[column], augmented[pivot]] = [augmented[pivot], augmented[column]];
    const divisor = augmented[column][column];
    for (let index = column; index <= size; index += 1) augmented[column][index] /= divisor;
    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const factor = augmented[row][column];
      for (let index = column; index <= size; index += 1) augmented[row][index] -= factor * augmented[column][index];
    }
  }
  return augmented.map((row) => row[size]);
}

function inverseMatrix(matrix: number[][]) {
  const size = matrix.length;
  const columns = Array.from({ length: size }, (_, column) => solveLinearSystem(matrix, Array.from({ length: size }, (_, row) => row === column ? 1 : 0)));
  if (columns.some((column) => column === null)) return null;
  return Array.from({ length: size }, (_, row) => columns.map((column) => (column as number[])[row]));
}

function transposeMultiply(phi: number[][], target: number[]) {
  const columns = phi[0].length;
  return Array.from({ length: columns }, (_, column) => phi.reduce((sum, row, index) => sum + row[column] * target[index], 0));
}

function gramMatrix(phi: number[][]) {
  const columns = phi[0].length;
  return Array.from({ length: columns }, (_, row) =>
    Array.from({ length: columns }, (_, column) => phi.reduce((sum, item) => sum + item[row] * item[column], 0)),
  );
}

export function StatisticsDerivationWorkbench() {
  const [config, setConfig] = useState<StatisticsConfig>({
    samples: 160, processNoise: 0.02, measurementNoise: 0.03, seed: 42,
  });
  const data = useMemo(() => {
    const normal = seededNormal(config.seed);
    const truth = { a: 0.92, b: 0.15, c: 0.01 };
    const state = [0];
    const measured = [normal() * config.measurementNoise];
    const input: number[] = [];
    for (let index = 0; index < config.samples; index += 1) {
      const u = ((Math.floor(index / 8) + config.seed) % 2 === 0) ? 0.7 : -0.7;
      input.push(u);
      const next = truth.a * state[index] + truth.b * u + truth.c + normal() * config.processNoise;
      state.push(next);
      measured.push(next + normal() * config.measurementNoise);
    }
    const phi = input.map((u, index) => [measured[index], u, 1]);
    const target = measured.slice(1);
    const gram = gramMatrix(phi);
    const rhs = transposeMultiply(phi, target);
    const estimate = solveLinearSystem(gram, rhs);
    if (!estimate) return { truth, state, measured, input, phi, target, gram, rhs, estimate: null, residuals: [], variance: 0, standardError: null, rmse: 0 };
    const residuals = target.map((value, index) => value - phi[index].reduce((sum, item, column) => sum + item * estimate[column], 0));
    const rss = residuals.reduce((sum, value) => sum + value * value, 0);
    const variance = rss / Math.max(1, config.samples - 3);
    const covarianceBase = inverseMatrix(gram);
    const standardError = covarianceBase?.map((row, index) => Math.sqrt(Math.max(0, variance * row[index]))) ?? null;
    const rmse = Math.sqrt(rss / config.samples);
    return { truth, state, measured, input, phi, target, gram, rhs, estimate, residuals, variance, standardError, rmse };
  }, [config]);

  const chartRange = useMemo(() => {
    const visible = data.state.slice(0, 80);
    const low = Math.min(-0.2, ...visible);
    const high = Math.max(0.2, ...visible);
    const span = Math.max(0.1, high - low);
    const x = (index: number) => 8 + (index / Math.max(1, visible.length - 1)) * 584;
    const y = (value: number) => 142 - ((value - low) / span) * 124;
    const statePath = visible.map((value, index) => (index === 0 ? "M" : "L") + x(index).toFixed(1) + "," + y(value).toFixed(1)).join(" ");
    const measuredPoints = data.measured.slice(0, 80).filter((_, index) => index % 3 === 0).map((value, index) => ({
      x: x(index * 3), y: y(value),
    }));
    return { statePath, measuredPoints };
  }, [data]);

  function update<K extends keyof StatisticsConfig>(key: K, value: StatisticsConfig[K]) {
    setConfig((previous) => ({ ...previous, [key]: value }));
  }

  return (
    <section className="panel derivation-workbench" aria-label="最小二乘统计推导实验">
      <div className="panel-heading">
        <div><div className="eyebrow">STATISTICAL DERIVATION / REPRODUCIBLE DATA</div><h2>最小二乘：从含噪数据到参数不确定度</h2></div>
        <span className="tiny-tag">ARX(1,1) · OLS</span>
      </div>
      <p className="panel-intro">这里使用固定真值的教学模型重新生成可复现合成数据。改变样本数和两类噪声，观察回归矩阵、正规方程、估计参数、残差方差与标准误差如何一起变化。</p>
      <div className="derivation-layout">
        <div className="derivation-controls">
          <div className="lab-section-label">DATA & NOISE ASSUMPTIONS</div>
          <SliderControl id="stat-samples" label="样本数 n" value={config.samples} min={40} max={320} step={20} format={(v) => String(v)} onChange={(v) => update("samples", v)} />
          <SliderControl id="stat-process-noise" label="过程噪声标准差 σw" value={config.processNoise} min={0} max={0.12} step={0.005} format={(v) => v.toFixed(3)} onChange={(v) => update("processNoise", v)} />
          <SliderControl id="stat-measurement-noise" label="测量噪声标准差 σv" value={config.measurementNoise} min={0} max={0.12} step={0.005} format={(v) => v.toFixed(3)} onChange={(v) => update("measurementNoise", v)} />
          <div className="field-inline"><label className="field-label" htmlFor="stat-seed">随机种子</label><input id="stat-seed" className="field-number" type="number" min={1} max={999999} value={config.seed} onChange={(event) => update("seed", Math.min(999999, Math.max(1, Number(event.target.value) || 1)))} /></div>
          <button className="ghost-button" onClick={() => update("seed", config.seed + 1)}>生成下一组噪声样本</button>
          <p className="small-hint">真实状态由过程噪声驱动，传感器读数再叠加测量噪声。输入为确定性分段 PRBS；同一参数与随机种子可复现。</p>
        </div>
        <div className="derivation-results">
          {data.estimate ? (
            <>
              <div className="derivation-metric-grid">
                <Metric label="估计 â" value={data.estimate[0].toFixed(5)} />
                <Metric label="估计 b̂" value={data.estimate[1].toFixed(5)} />
                <Metric label="估计 ĉ" value={data.estimate[2].toFixed(5)} />
                <Metric label="残差 RMSE" value={data.rmse.toFixed(5)} />
                <Metric label="残差方差 σ̂²" value={data.variance.toFixed(7)} />
                <Metric label="有效样本自由度" value={String(config.samples - 3)} />
              </div>
              <div className="derivation-chart">
                <div className="derivation-chart-legend"><span><i className="legend-state" />真实状态 xₖ</span><span><i className="legend-measure" />测量值 yₖ</span></div>
                <svg viewBox="0 0 600 160" role="img" aria-label="前八十个采样点的真实状态与测量值">
                  <path d="M8 18 H592 M8 80 H592 M8 142 H592" className="chart-grid-line" />
                  <path d={chartRange.statePath} className="derivation-state-line" />
                  {chartRange.measuredPoints.map((point, index) => <circle key={index} cx={point.x} cy={point.y} r="2.7" className="derivation-measure-point" />)}
                </svg>
              </div>
              <div className="derivation-truth-row"><span>仿真真值</span><b>a = {data.truth.a.toFixed(3)}</b><b>b = {data.truth.b.toFixed(3)}</b><b>c = {data.truth.c.toFixed(3)}</b></div>
              <div className="derivation-truth-row"><span>估计标准误差</span><b>{data.standardError?.[0].toFixed(5) ?? "—"}</b><b>{data.standardError?.[1].toFixed(5) ?? "—"}</b><b>{data.standardError?.[2].toFixed(5) ?? "—"}</b></div>
            </>
          ) : <div className="error-message">回归矩阵秩不足，当前数据无法唯一估计三个参数。请增加样本或改变激励。</div>}
        </div>
      </div>
      {data.estimate && (
        <>
          <div className="derivation-step-heading"><b>01</b><strong>正规方程的数值组成</strong></div>
          <div className="two-col-grid">
            <MatrixDisplay label="ΦᵀΦ" values={data.gram} digits={3} />
            <MatrixDisplay label="ΦᵀY" values={[[data.rhs[0]], [data.rhs[1]], [data.rhs[2]]]} digits={4} />
          </div>
          <div className="derivation-equation-output">解正规方程 (ΦᵀΦ) θ̂ = ΦᵀY，得到 θ̂ = {formatVector(data.estimate, 5)}</div>
          <div className="table-wrap derivation-table-wrap">
            <table><thead><tr><th>k</th><th>yₖ（回归量）</th><th>uₖ</th><th>yₖ₊₁（目标）</th><th>残差 ε̂ₖ₊₁</th></tr></thead>
              <tbody>{data.phi.slice(0, 8).map((row, index) => <tr key={index}><td>{index}</td><td>{row[0].toFixed(4)}</td><td>{row[1].toFixed(2)}</td><td>{data.target[index].toFixed(4)}</td><td>{data.residuals[index].toFixed(5)}</td></tr>)}</tbody>
            </table>
          </div>
        </>
      )}
      <div className="assumption-note"><strong>统计解释必须带上前提</strong><span>σ̂² = RSS/(n−p)，Cov(θ̂) ≈ σ̂²(ΦᵀΦ)⁻¹ 依赖误差独立同分布、同方差、回归量外生且 Φ 满列秩等经典假设。本例把测量值 yₖ 放入回归量，测量噪声也因此进入 Φ，严格来说会产生误差变量偏差；标准误差不能覆盖这种偏差。增加样本主要降低随机波动，不能自动消除模型偏差。</span></div>
    </section>
  );
}

export function ZohDerivationWorkbench() {
  const [sampleTime, setSampleTime] = useState(0.2);
  const ad = [[1, sampleTime], [0, 1]];
  const bd = [[sampleTime * sampleTime / 2], [sampleTime]];
  const augmented = [
    [1, sampleTime, sampleTime * sampleTime / 2],
    [0, 1, sampleTime],
    [0, 0, 1],
  ];

  return (
    <section className="panel derivation-workbench" aria-label="ZOH矩阵指数交互推导">
      <div className="panel-heading">
        <div><div className="eyebrow">MATRIX EXPONENTIAL / ZERO-ORDER HOLD</div><h2>ZOH：矩阵指数如何变成 A_d 与 B_d</h2></div>
        <span className="tiny-tag">双积分器示例</span>
      </div>
      <p className="panel-intro">选择采样周期，实时观察状态转移矩阵、输入积分项和增广矩阵指数。这个例子采用位置—速度双积分器，能把矩阵指数的每一项直接算出来。</p>
      <div className="derivation-layout zoh-layout">
        <div className="derivation-controls">
          <SliderControl id="zoh-sample-time" label="采样周期 Tₛ" value={sampleTime} min={0.05} max={0.8} step={0.05} format={(v) => v.toFixed(2) + " s"} onChange={setSampleTime} />
          <div className="derivation-result-block">
            <strong>连续模型</strong>
            <p>状态 x = [位置 p，速度 v]ᵀ，输入 u = 加速度。</p>
            <p>A = [[0, 1], [0, 0]]，B = [0, 1]ᵀ。</p>
            <p>A² = 0，因此矩阵指数的二阶及更高项全部为零。</p>
          </div>
          <div className="assumption-note"><strong>输入保持条件</strong><span>在一个采样区间 [tₖ, tₖ₊₁) 内，u(t) = uₖ。若输入在区间内变化，必须按实际输入波形重新积分，不能直接沿用本次 ZOH 结果。</span></div>
        </div>
        <div className="derivation-results">
          <MatrixDisplay label="A_d = e^(A Tₛ)" values={ad} digits={4} />
          <MatrixDisplay label="B_d = ∫ e^(Aτ)B dτ" values={bd} digits={5} />
          <MatrixDisplay label="增广矩阵指数 exp(M Tₛ)" values={augmented} digits={5} />
          <div className="derivation-step-heading"><b>数值解释</b><strong>采样周期变化如何影响状态更新</strong></div>
          <p className="small-hint">Tₛ 从 {sampleTime.toFixed(2)} s 改变时，位置对速度的累计系数变为 {sampleTime.toFixed(2)}，加速度输入对位置的影响为 {bd[0][0].toFixed(5)}，对速度的影响为 {bd[1][0].toFixed(5)}。</p>
        </div>
      </div>
    </section>
  );
}

export function QpMatrixWorkbench() {
  const [config, setConfig] = useState({
    sampleTime: 0.2, initialPosition: 0, initialVelocity: 0,
    targetPosition: 2, qPosition: 10, qVelocity: 1, r: 0.5,
  });
  function update(key: keyof typeof config, value: number) {
    setConfig((previous) => ({ ...previous, [key]: value }));
  }

  const result = useMemo(() => {
    const dt = config.sampleTime;
    const abar = [
      [1, dt],
      [0, 1],
      [1, 2 * dt],
      [0, 1],
    ];
    const bbar = [
      [dt * dt / 2, 0],
      [dt, 0],
      [1.5 * dt * dt, dt * dt / 2],
      [dt, dt],
    ];
    const weights = [config.qPosition, config.qVelocity, config.qPosition, config.qVelocity];
    const error = [
      config.initialPosition + dt * config.initialVelocity - config.targetPosition,
      config.initialVelocity,
      config.initialPosition + 2 * dt * config.initialVelocity - config.targetPosition,
      config.initialVelocity,
    ];
    const h = Array.from({ length: 2 }, (_, row) =>
      Array.from({ length: 2 }, (_, column) =>
        bbar.reduce((sum, values, index) => sum + weights[index] * values[row] * values[column], 0)
        + (row === column ? config.r : 0),
      ),
    );
    const q = Array.from({ length: 2 }, (_, column) =>
      bbar.reduce((sum, values, index) => sum + values[column] * weights[index] * error[index], 0),
    );
    const constant = 0.5 * error.reduce((sum, value, index) => sum + weights[index] * value * value, 0);
    const determinant = h[0][0] * h[1][1] - h[0][1] * h[1][0];
    const osqpP = h.map((row) => row.map((value) => 2 * value));
    const osqpQ = q.map((value) => 2 * value);
    return { abar, bbar, error, h, q, osqpP, osqpQ, constant, determinant };
  }, [config]);

  return (
    <section className="panel derivation-workbench" aria-label="MPC QP矩阵交互推导">
      <div className="panel-heading">
        <div><div className="eyebrow">CONDENSING / QP COEFFICIENTS</div><h2>从预测矩阵推导 Hessian H 与梯度 q</h2></div>
        <span className="tiny-tag">Np = Nc = 2</span>
      </div>
      <p className="panel-intro">用两步双积分器 MPC 展示完整矩阵来源。改变采样周期、初始状态、目标和 Q/R 权重，观察 H 与 q 哪些部分改变、为什么改变。</p>
      <div className="derivation-layout">
        <div className="derivation-controls">
          <div className="lab-section-label">MODEL & INITIAL CONDITION</div>
          <SliderControl id="qp-ts" label="采样周期 Tₛ" value={config.sampleTime} min={0.05} max={0.5} step={0.05} format={(v) => v.toFixed(2) + " s"} onChange={(v) => update("sampleTime", v)} />
          <SliderControl id="qp-p0" label="初始位置 p₀" value={config.initialPosition} min={-2} max={4} step={0.1} format={(v) => v.toFixed(1) + " m"} onChange={(v) => update("initialPosition", v)} />
          <SliderControl id="qp-v0" label="初始速度 v₀" value={config.initialVelocity} min={-2} max={2} step={0.1} format={(v) => v.toFixed(1) + " m/s"} onChange={(v) => update("initialVelocity", v)} />
          <SliderControl id="qp-target" label="目标位置 r" value={config.targetPosition} min={-2} max={6} step={0.1} format={(v) => v.toFixed(1) + " m"} onChange={(v) => update("targetPosition", v)} />
          <div className="lab-section-label derivation-control-divider">OBJECTIVE WEIGHTS</div>
          <SliderControl id="qp-q-position" label="位置权重 Qp" value={config.qPosition} min={1} max={40} step={1} format={(v) => v.toFixed(0)} onChange={(v) => update("qPosition", v)} />
          <SliderControl id="qp-q-velocity" label="速度权重 Qv" value={config.qVelocity} min={0} max={10} step={0.5} format={(v) => v.toFixed(1)} onChange={(v) => update("qVelocity", v)} />
          <SliderControl id="qp-r" label="控制权重 R" value={config.r} min={0.05} max={5} step={0.05} format={(v) => v.toFixed(2)} onChange={(v) => update("r", v)} />
        </div>
        <div className="derivation-results">
          <div className="derivation-step-heading"><b>01</b><strong>先由单步模型构造堆叠预测矩阵</strong></div>
          <MatrixDisplay label="Ā：初始状态到 X 的映射" values={result.abar} digits={3} />
          <MatrixDisplay label="B̄：控制序列 U 到 X 的映射" values={result.bbar} digits={4} />
          <div className="derivation-step-heading"><b>02</b><strong>构造误差 e₀ = Āx₀ − Xref</strong></div>
          <Metric label="堆叠误差 e₀" value={formatVector(result.error, 4)} />
          <div className="derivation-step-heading"><b>03</b><strong>得到 QP 的二次项与一次项</strong></div>
          <MatrixDisplay label="H = B̄ᵀ Q̄ B̄ + R̄" values={result.h} digits={5} />
          <MatrixDisplay label="q = B̄ᵀ Q̄ e₀" values={[[result.q[0]], [result.q[1]]]} digits={5} />
          <div className="derivation-equation-output">J(U) = ½ Uᵀ H U + qᵀ U + 常数项（{result.constant.toFixed(5)}）</div>
          <MatrixDisplay label="OSQP P = 2H" values={result.osqpP} digits={5} />
          <MatrixDisplay label="OSQP q = 2q" values={[[result.osqpQ[0]], [result.osqpQ[1]]]} digits={5} />
          <div className="derivation-metric-grid">
            <Metric label="det(H)" value={result.determinant.toFixed(7)} />
            <Metric label="H₁₂ 与 H₂₁" value={Math.abs(result.h[0][1] - result.h[1][0]) < 1e-10 ? "对称" : "需检查"} />
          </div>
          <div className="assumption-note"><strong>观察矩阵依赖关系</strong><span>在线性时不变模型、固定时域和固定权重下，H 由 B̄、Q̄、R̄ 决定，不直接依赖当前状态 x₀ 和参考 Xref；q 则通过 e₀ = Āx₀ − Xref 随当前状态与参考变化。提高 R 会增大 H 的控制惩罚部分；改变 Q 或 Tₛ 会同时改变预测代价映射。本工作台采用等权两步状态代价，不含后端求解器对终端状态的 5 倍加权。</span></div>
        </div>
      </div>
    </section>
  );
}
