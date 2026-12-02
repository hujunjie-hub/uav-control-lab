"use client";

import { useMemo, useState } from "react";
import { Activity, RotateCcw, StepForward } from "lucide-react";
import { VariableLinks } from "@/components/variable-links";

type Config = { target: number; nonlinearDrag: number; initialDefectAmplitude: number };
type QpSolution = {
  step: number[];
  equalityMultipliers: number[];
  activeConstraints: number[];
  inequalityMultipliers: number[];
  value: number;
};
type Analysis = {
  objective: number;
  residuals: number[];
  jacobian: number[][];
  qp: QpSolution | null;
  nextDecision: number[];
  lineSearchStep: number;
  nextResiduals: number[];
  currentMerit: number;
  nextMerit: number;
  linearizedResidual: number;
};

const INITIAL_CONFIG: Config = { target: 1.2, nonlinearDrag: 0.35, initialDefectAmplitude: 0.2 };
const X0 = 0.25;
const STEP = 0.25;
const STATE_LIMIT = 2.0;
const CONTROL_MIN = 0.0;
const CONTROL_MAX = 1.0;
const Q1 = 4.0;
const Q_TERMINAL = 8.0;
const R_CONTROL = 0.5;
const MERIT_PENALTY = 10.0;

function transition(state: number, control: number, nonlinearDrag: number) {
  return state + STEP * (control - nonlinearDrag * state * state);
}

function residuals(decision: number[], config: Config) {
  const [x1, x2, u0, u1] = decision;
  return [
    x1 - transition(X0, u0, config.nonlinearDrag),
    x2 - transition(x1, u1, config.nonlinearDrag),
  ];
}

function objective(decision: number[], target: number) {
  const [x1, x2, u0, u1] = decision;
  return 0.5 * Q1 * (x1 - target) ** 2
    + 0.5 * Q_TERMINAL * (x2 - target) ** 2
    + 0.5 * R_CONTROL * (u0 * u0 + u1 * u1);
}

function merit(decision: number[], config: Config) {
  return objective(decision, config.target)
    + MERIT_PENALTY * residuals(decision, config).reduce((sum, value) => sum + Math.abs(value), 0);
}

function initialDecision(config: Config) {
  const u0 = 0.55;
  const u1 = 0.55;
  const x1 = transition(X0, u0, config.nonlinearDrag) + config.initialDefectAmplitude;
  const x2 = transition(x1, u1, config.nonlinearDrag) + config.initialDefectAmplitude;
  return [x1, x2, u0, u1];
}

function solveLinearSystem(matrix: number[][], rhs: number[]) {
  const size = rhs.length;
  const augmented = matrix.map((row, index) => [...row, rhs[index]]);
  for (let column = 0; column < size; column += 1) {
    let pivotRow = column;
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(augmented[row][column]) > Math.abs(augmented[pivotRow][column])) {
        pivotRow = row;
      }
    }
    if (Math.abs(augmented[pivotRow][column]) < 1e-10) return null;
    [augmented[column], augmented[pivotRow]] = [augmented[pivotRow], augmented[column]];
    const pivot = augmented[column][column];
    for (let entry = column; entry <= size; entry += 1) {
      augmented[column][entry] /= pivot;
    }
    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const factor = augmented[row][column];
      for (let entry = column; entry <= size; entry += 1) {
        augmented[row][entry] -= factor * augmented[column][entry];
      }
    }
  }
  return augmented.map((row) => row[size]);
}

function solveBoundedEqualityQp(decision: number[], config: Config): {
  qp: QpSolution | null;
  jacobian: number[][];
  residuals: number[];
} {
  const [x1, x2, u0, u1] = decision;
  const g = residuals(decision, config);
  const jacobian = [
    [1, 0, -STEP, 0],
    [-(1 - 2 * STEP * config.nonlinearDrag * x1), 1, 0, -STEP],
  ];
  const hessian = [
    [Q1, 0, 0, 0],
    [0, Q_TERMINAL, 0, 0],
    [0, 0, R_CONTROL, 0],
    [0, 0, 0, R_CONTROL],
  ];
  const gradient = [
    Q1 * (x1 - config.target),
    Q_TERMINAL * (x2 - config.target),
    R_CONTROL * u0,
    R_CONTROL * u1,
  ];
  const inequalityMatrix = [
    [1, 0, 0, 0],
    [-1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, -1, 0, 0],
    [0, 0, 1, 0],
    [0, 0, -1, 0],
    [0, 0, 0, 1],
    [0, 0, 0, -1],
  ];
  const inequalityBounds = [
    STATE_LIMIT - x1,
    STATE_LIMIT + x1,
    STATE_LIMIT - x2,
    STATE_LIMIT + x2,
    CONTROL_MAX - u0,
    u0 - CONTROL_MIN,
    CONTROL_MAX - u1,
    u1 - CONTROL_MIN,
  ];

  let best: QpSolution | null = null;
  // In four decision dimensions with two independent equalities, at most two
  // independent box constraints are needed in a non-degenerate active set.
  for (let mask = 0; mask < 2 ** inequalityMatrix.length; mask += 1) {
    const active = inequalityMatrix
      .map((_, index) => index)
      .filter((index) => (mask & (1 << index)) !== 0);
    if (active.length > 2) continue;
    const activeRows = active.map((index) => inequalityMatrix[index]);
    const activeBounds = active.map((index) => inequalityBounds[index]);
    const activeCount = active.length;
    const size = 4 + 2 + activeCount;
    const kkt = Array.from({ length: size }, () => Array(size).fill(0) as number[]);
    const rhs = Array(size).fill(0) as number[];

    for (let row = 0; row < 4; row += 1) {
      for (let column = 0; column < 4; column += 1) kkt[row][column] = hessian[row][column];
      rhs[row] = -gradient[row];
      for (let equality = 0; equality < 2; equality += 1) {
        kkt[row][4 + equality] = jacobian[equality][row];
      }
      for (let activeIndex = 0; activeIndex < activeCount; activeIndex += 1) {
        kkt[row][6 + activeIndex] = activeRows[activeIndex][row];
      }
    }
    for (let equality = 0; equality < 2; equality += 1) {
      for (let column = 0; column < 4; column += 1) {
        kkt[4 + equality][column] = jacobian[equality][column];
      }
      rhs[4 + equality] = -g[equality];
    }
    for (let activeIndex = 0; activeIndex < activeCount; activeIndex += 1) {
      for (let column = 0; column < 4; column += 1) {
        kkt[6 + activeIndex][column] = activeRows[activeIndex][column];
      }
      rhs[6 + activeIndex] = activeBounds[activeIndex];
    }

    const solution = solveLinearSystem(kkt, rhs);
    if (!solution) continue;
    const step = solution.slice(0, 4);
    const equalityMultipliers = solution.slice(4, 6);
    const inequalityMultipliers = solution.slice(6);
    const primalViolation = Math.max(...inequalityMatrix.map((row, index) =>
      row.reduce((sum, value, column) => sum + value * step[column], 0) - inequalityBounds[index],
    ));
    if (primalViolation > 1e-7) continue;
    if (inequalityMultipliers.some((value) => value < -1e-7)) continue;
    const value = 0.5 * step.reduce((sum, entry, index) =>
      sum + entry * hessian[index].reduce((inner, coefficient, column) => inner + coefficient * step[column], 0),
    0) + step.reduce((sum, entry, index) => sum + gradient[index] * entry, 0);
    if (!best || value < best.value) {
      best = { step, equalityMultipliers, activeConstraints: active, inequalityMultipliers, value };
    }
  }
  return { qp: best, jacobian, residuals: g };
}

function analyseIteration(decision: number[], config: Config): Analysis {
  const { qp, jacobian, residuals: g } = solveBoundedEqualityQp(decision, config);
  const currentMerit = merit(decision, config);
  let nextDecision = decision;
  let lineSearchStep = 0;
  let nextMerit = currentMerit;
  if (qp) {
    const candidates = [1, 0.5, 0.25, 0.125, 0.0625];
    for (const candidateLineSearchStep of candidates) {
      const candidate = decision.map((value, index) => value + candidateLineSearchStep * qp.step[index]);
      const candidateMerit = merit(candidate, config);
      if (candidateMerit < nextMerit - 1e-10) {
        nextDecision = candidate;
        lineSearchStep = candidateLineSearchStep;
        nextMerit = candidateMerit;
      }
    }
  }
  const nextResiduals = residuals(nextDecision, config);
  const linearizedResidual = qp
    ? Math.max(...jacobian.map((row, index) =>
      Math.abs(g[index] + row.reduce((sum, value, column) => sum + value * qp.step[column], 0)),
    ))
    : Number.POSITIVE_INFINITY;
  return {
    objective: objective(decision, config.target),
    residuals: g,
    jacobian,
    qp,
    nextDecision,
    lineSearchStep,
    nextResiduals,
    currentMerit,
    nextMerit,
    linearizedResidual,
  };
}

function fmt(value: number, digits = 4) {
  return Number.isFinite(value) ? value.toFixed(digits) : "—";
}

type SqpHistorySample = { iteration: number; merit: number; defect: number };

function SqpConvergenceChart({ history }: { history: SqpHistorySample[] }) {
  const pathFor = (field: "merit" | "defect") => {
    const values = history.map((item) => item[field]);
    const maxValue = Math.max(1e-8, ...values);
    const minValue = Math.min(0, ...values);
    const span = Math.max(1e-8, maxValue - minValue);
    return values.map((value, index) => {
      const x = 28 + (history.length <= 1 ? 0 : index / (history.length - 1) * 500);
      const y = 94 - ((value - minValue) / span) * 72;
      return (index === 0 ? "M" : "L") + x.toFixed(2) + " " + y.toFixed(2);
    }).join(" ");
  };
  return (
    <section className="sqp-convergence-panel">
      <div className="workbench-section-heading">
        <div><div className="eyebrow">ITERATION TRACE</div><h3>SQP 迭代收敛过程</h3></div>
        <span className="tiny-tag">{history.length - 1} / 8 updates</span>
      </div>
      <div className="sqp-convergence-grid">
        <div>
          <div className="chart-card-heading"><strong>Merit 函数</strong><span>越低越好</span></div>
          <svg viewBox="0 0 560 120" role="img" aria-label="SQP merit 函数随迭代次数变化">
            {[22, 58, 94].map((y) => <line key={y} x1="28" y1={y} x2="528" y2={y} className="chart-grid-line" />)}
            <path d={pathFor("merit")} className="sqp-merit-line" />
            {history.map((item, index) => {
              const values = history.map((entry) => entry.merit);
              const maxValue = Math.max(1e-8, ...values);
              const minValue = Math.min(0, ...values);
              const span = Math.max(1e-8, maxValue - minValue);
              const x = 28 + (history.length <= 1 ? 0 : index / (history.length - 1) * 500);
              const y = 94 - ((item.merit - minValue) / span) * 72;
              return <circle key={item.iteration} cx={x} cy={y} r="3.5" className="sqp-merit-point" />;
            })}
            <text x="28" y="113" className="rk4-chart-label">0</text>
            <text x="528" y="113" textAnchor="end" className="rk4-chart-label">{history.length - 1}</text>
          </svg>
        </div>
        <div>
          <div className="chart-card-heading"><strong>最大动力学缺陷 ‖g‖∞</strong><span>越低越好</span></div>
          <svg viewBox="0 0 560 120" role="img" aria-label="SQP 最大动力学缺陷随迭代次数变化">
            {[22, 58, 94].map((y) => <line key={y} x1="28" y1={y} x2="528" y2={y} className="chart-grid-line" />)}
            <path d={pathFor("defect")} className="sqp-defect-line" />
            {history.map((item, index) => {
              const values = history.map((entry) => entry.defect);
              const maxValue = Math.max(1e-8, ...values);
              const minValue = Math.min(0, ...values);
              const span = Math.max(1e-8, maxValue - minValue);
              const x = 28 + (history.length <= 1 ? 0 : index / (history.length - 1) * 500);
              const y = 94 - ((item.defect - minValue) / span) * 72;
              return <circle key={item.iteration} cx={x} cy={y} r="3.5" className="sqp-defect-point" />;
            })}
            <text x="28" y="113" className="rk4-chart-label">0</text>
            <text x="528" y="113" textAnchor="end" className="rk4-chart-label">{history.length - 1}</text>
          </svg>
        </div>
      </div>
      <p className="small-hint">参数滑块改变时，迭代轨迹重置到新的初始猜测；每点击一次“下一次 SQP 迭代”，追加一组实际教学算法计算出的 merit 与动力学残差。它不是用动画伪造的收敛曲线。</p>
    </section>
  );
}

const activeConstraintNames = [
  "x₁ 上界",
  "x₁ 下界",
  "x₂ 上界",
  "x₂ 下界",
  "u₀ 上界",
  "u₀ 下界",
  "u₁ 上界",
  "u₁ 下界",
];

function ParameterSlider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="lab-field derivation-slider">
      <div className="control-row">
        <label>{label}</label>
        <strong>{format(value)}</strong>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={(event) => onChange(Number(event.target.value))} />
    </div>
  );
}

export function NmpcSqpWorkbench() {
  const [config, setConfig] = useState<Config>(INITIAL_CONFIG);
  const [decision, setDecision] = useState<number[]>(() => initialDecision(INITIAL_CONFIG));
  const [iteration, setIteration] = useState(0);
  const [history, setHistory] = useState<SqpHistorySample[]>(() => {
    const initial = initialDecision(INITIAL_CONFIG);
    return [{ iteration: 0, merit: merit(initial, INITIAL_CONFIG), defect: Math.max(...residuals(initial, INITIAL_CONFIG).map(Math.abs)) }];
  });
  const analysis = useMemo(() => analyseIteration(decision, config), [decision, config]);
  const variables = ["x₁", "x₂", "u₀", "u₁"];
  const warmStart = [0.58, 0.61, 0.64, 0.67, 0.70];
  const shiftedWarmStart = warmStart.slice(1).concat(warmStart[warmStart.length - 1]);

  function updateConfig(patch: Partial<Config>) {
    const next = { ...config, ...patch };
    const initial = initialDecision(next);
    setConfig(next);
    setDecision(initial);
    setIteration(0);
    setHistory([{ iteration: 0, merit: merit(initial, next), defect: Math.max(...residuals(initial, next).map(Math.abs)) }]);
  }

  function reset() {
    const initial = initialDecision(config);
    setDecision(initial);
    setIteration(0);
    setHistory([{ iteration: 0, merit: merit(initial, config), defect: Math.max(...residuals(initial, config).map(Math.abs)) }]);
  }

  function applyIteration() {
    if (!analysis.qp || analysis.lineSearchStep === 0 || iteration >= 8) return;
    const next = analysis.nextDecision;
    const nextHistory = {
      iteration: iteration + 1,
      merit: merit(next, config),
      defect: Math.max(...residuals(next, config).map(Math.abs)),
    };
    setDecision(next);
    setIteration((value) => value + 1);
    setHistory((previous) => [...previous, nextHistory]);
  }

  return (
    <section className="panel derivation-workbench nmpc-sqp-workbench" id="nmpc-sqp-workbench">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">MULTIPLE SHOOTING / SQP / WARM START</div>
          <h2>多重打靶与 SQP 迭代工作台</h2>
        </div>
        <span className="tiny-tag">2-step nonlinear example</span>
      </div>
      <p className="panel-intro">用一个两步非线性系统，把“状态节点也是优化变量”“动力学残差如何线性化”“QP 如何给出修正步”放在同一张工作台里。它是结构教学模型，不是四旋翼动力学的替代品。</p>

      <div className="lab-panel nmpc-sqp-layout">
        <div className="lab-controls">
          <div className="result-title">模型与初始猜测</div>
          <ParameterSlider label="目标状态 r" value={config.target} min={0.3} max={1.5} step={0.05}
            format={(value) => value.toFixed(2)} onChange={(value) => updateConfig({ target: value })} />
          <ParameterSlider label="非线性阻力系数 c_nl" value={config.nonlinearDrag} min={0.1} max={0.7} step={0.02}
            format={(value) => value.toFixed(2)} onChange={(value) => updateConfig({ nonlinearDrag: value })} />
          <ParameterSlider label="初始节点缺陷幅值 δ₀" value={config.initialDefectAmplitude} min={0} max={0.3} step={0.01}
            format={(value) => value.toFixed(2)} onChange={(value) => updateConfig({ initialDefectAmplitude: value })} />
          <VariableLinks items={[{ id: "reference-stack", label: "r" }, { id: "nonlinear-drag-factor", label: "c_nl" }, { id: "shooting-defect-amplitude", label: "δ₀" }, { id: "sqp-line-search", label: "α_j" }, { id: "sqp-step", label: "d_j" }, { id: "lagrange-multiplier", label: "λ、μ" }]} />
          <div className="button-row">
            <button className="primary-button" onClick={applyIteration} disabled={!analysis.qp || analysis.lineSearchStep === 0 || iteration >= 8}>
              <StepForward size={14} /> 下一次 SQP 迭代
            </button>
            <button className="ghost-button" onClick={reset}>
              <RotateCcw size={13} /> 重置初值
            </button>
          </div>
          <p className="small-hint">每次点击只执行一次教学 SQP 步：构造线性化等式约束、求解带盒约束的 QP，再用简单 L1 merit 函数选择步长。最多展示 8 次迭代。</p>
        </div>

        <div className="result-panel">
          <div className="result-title">当前迭代状态 · j = {iteration}</div>
          <div className="nmpc-sqp-metrics">
            <div><span>原目标函数 J(zʲ)</span><b>{fmt(analysis.objective, 5)}</b></div>
            <div><span>最大动力学缺陷 ‖g‖∞</span><b>{fmt(Math.max(...analysis.residuals.map(Math.abs)), 6)}</b></div>
            <div><span>QP 线性化等式残差</span><b>{fmt(analysis.linearizedResidual, 8)}</b></div>
            <div><span>线搜索步长 α_j</span><b>{fmt(analysis.lineSearchStep, 3)}</b></div>
          </div>
          <div className="nmpc-sqp-state-table-wrap">
            <table className="reference-table nmpc-sqp-state-table">
              <thead><tr><th>变量</th><th>当前 zʲ</th><th>QP 步 dʲ</th><th>更新后 zʲ⁺¹</th></tr></thead>
              <tbody>
                {variables.map((label, index) => (
                  <tr key={label}>
                    <td className="symbol-cell">{label}</td>
                    <td>{fmt(decision[index], 5)}</td>
                    <td>{fmt(analysis.qp?.step[index] ?? 0, 5)}</td>
                    <td>{fmt(analysis.nextDecision[index], 5)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="result-foot">
            <span>当前 merit <b>{fmt(analysis.currentMerit, 5)}</b></span>
            <span>更新 merit <b>{fmt(analysis.nextMerit, 5)}</b></span>
            <span>更新后缺陷 ‖g⁺‖∞ <b>{fmt(Math.max(...analysis.nextResiduals.map(Math.abs)), 6)}</b></span>
          </div>
          {!analysis.qp ? <p className="small-hint">当前线性化 QP 没有找到满足盒约束的活动集解；调整目标或初始节点缺陷后重试。</p>
            : analysis.lineSearchStep === 0 ? <p className="small-hint">当前点已没有找到能降低教学 merit 的步长；这不等同于真实 NMPC 的全局最优证明。</p>
              : <p className="small-hint">活动边界：{analysis.qp.activeConstraints.length
                ? analysis.qp.activeConstraints.map((index) => activeConstraintNames[index]).join("、")
                : "无"}；等式乘子 λ = [{analysis.qp.equalityMultipliers.map((value) => fmt(value, 4)).join(", ")}]；活动不等式乘子 μ = [{analysis.qp.inequalityMultipliers.map((value) => fmt(value, 4)).join(", ")}]。</p>}
        </div>
      </div>

      <SqpConvergenceChart history={history} />

      <div className="two-col-grid nmpc-sqp-detail-grid">
        <div className="result-panel">
          <div className="workbench-section-heading"><div><div className="eyebrow">DECISION VECTOR</div><h3>多重打靶决策变量</h3></div><Activity size={17} /></div>
          <p className="small-hint">状态节点 x₁、x₂ 与控制输入 u₀、u₁ 同时作为优化变量。x₀ 是已测量的初始状态，不属于决策向量。</p>
          <div className="nmpc-sqp-equation">F(x,u)=x+0.25(u−c_nl x²)</div>
          <p className="small-hint">c_nl 是本标量教学模型的无量纲非线性阻力系数；δ₀ 是人为加入的初始节点缺陷；二者都不是四旋翼实机参数。</p>
          <p className="small-hint"><a href="/reference#variable-nonlinear-drag-factor">c_nl 定义</a> · <a href="/reference#variable-shooting-defect-amplitude">δ₀ 定义</a> · <a href="/reference#variable-sqp-line-search">α_j 定义</a></p>
          <div className="nmpc-sqp-vector">zʲ = [{decision.map((value) => fmt(value, 3)).join("，")}]ᵀ</div>
          <div className="nmpc-sqp-equation-pair">
            <div><span>g₀ = x₁ − F(x₀,u₀)</span><b>{fmt(analysis.residuals[0], 6)}</b></div>
            <div><span>g₁ = x₂ − F(x₁,u₁)</span><b>{fmt(analysis.residuals[1], 6)}</b></div>
          </div>
        </div>
        <div className="result-panel">
          <div className="workbench-section-heading"><div><div className="eyebrow">LINEARIZED DYNAMICS</div><h3>动力学约束雅可比矩阵</h3></div><span className="tiny-tag">2 × 4</span></div>
          <p className="small-hint">每一行只连接相邻状态节点和当前控制量，因此矩阵呈局部块稀疏结构。</p>
          <div className="nmpc-sqp-table-wrap">
            <table className="reference-table nmpc-sqp-jacobian-table">
              <thead><tr><th>约束</th><th>x₁</th><th>x₂</th><th>u₀</th><th>u₁</th></tr></thead>
              <tbody>
                {analysis.jacobian.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    <td className="symbol-cell">g{rowIndex}</td>
                    {row.map((value, columnIndex) => (
                      <td className={Math.abs(value) > 1e-12 ? "nmpc-sqp-nonzero" : "nmpc-sqp-zero"} key={columnIndex}>
                        {fmt(value, 4)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="small-hint">非零块的含义：∂gᵢ/∂xᵢ = I；∂gᵢ/∂xᵢ₋₁ = −Aᵢ；∂gᵢ/∂uᵢ = −Bᵢ。这里是单状态、单输入的标量示例。</p>
        </div>
      </div>

      <div className="result-panel nmpc-sqp-qp-panel">
        <div className="workbench-section-heading"><div><div className="eyebrow">SQP QUADRATIC SUBPROBLEM</div><h3>本轮 QP 子问题与 KKT 系统</h3></div><span className="tiny-tag">Hessian approximation · active set</span></div>
        <div className="nmpc-sqp-qp-grid">
          <div>
            <p className="small-hint">二次目标在当前点附近近似；非线性动力学等式由一阶泰勒展开替代；状态和控制盒约束同步线性化。</p>
            <div className="nmpc-sqp-equation">min<sub>d</sub> ∇J(zʲ)ᵀd + ½dᵀBʲd</div>
            <div className="nmpc-sqp-equation">J<sub>g</sub>(zʲ)d = −g(zʲ)</div>
            <div className="nmpc-sqp-equation">C d ≤ b(zʲ)</div>
            <div className="nmpc-sqp-equation">Bʲ = diag(4，8，0.5，0.5)</div>
          </div>
          <div>
            <p className="small-hint">对当前活动集，QP 的 KKT 线性系统为：</p>
            <div className="nmpc-sqp-equation nmpc-sqp-kkt">[ B  Jgᵀ  Cₐᵀ ; Jg  0  0 ; Cₐ  0  0 ] [ d ; λ ; μ ] = [ −∇J ; −g ; bₐ ]</div>
            <div className="nmpc-sqp-metrics nmpc-sqp-kkt-metrics">
              <div><span>活动不等式数量</span><b>{analysis.qp?.activeConstraints.length ?? 0}</b></div>
              <div><span>KKT 系统阶数</span><b>{analysis.qp ? 6 + analysis.qp.activeConstraints.length : "—"}</b></div>
            </div>
          </div>
        </div>
        <p className="small-hint">此工作台使用正定对角 B 近似并枚举小规模盒约束活动集，目的是把 SQP 的“局部 QP → KKT 线性系统 → 修正步”展示出来；它不是 SciPy SLSQP 内部 QP 实现的复刻。</p>
      </div>

      <div className="two-col-grid nmpc-sqp-detail-grid">
        <div className="result-panel">
          <div className="workbench-section-heading"><div><div className="eyebrow">SINGLE VS MULTIPLE SHOOTING</div><h3>两种问题转录方式</h3></div></div>
          <div className="nmpc-sqp-compare-row"><span>单重打靶变量</span><b>N nᵤ</b><strong>只优化控制序列，状态沿模型递推</strong></div>
          <div className="nmpc-sqp-compare-row"><span>多重打靶变量</span><b>N(nₓ+nᵤ)</b><strong>状态节点和控制节点一起优化</strong></div>
          <div className="nmpc-sqp-compare-row"><span>多重打靶动力学等式</span><b>N nₓ</b><strong>显式约束相邻节点满足离散模型</strong></div>
          <p className="small-hint">当前四旋翼后端 nₓ=17、nᵤ=4、默认 N=10：多重打靶共有 210 个决策变量、170 个动力学等式和 30 个状态不等式。单重打靶的控制变量为 40 个，但状态被递推消元，并非不需要动力学。</p>
        </div>
        <div className="result-panel">
          <div className="workbench-section-heading"><div><div className="eyebrow">RECEDING-HORIZON WARM START</div><h3>控制序列如何平移？</h3></div></div>
          <div className="nmpc-sqp-warm-table-wrap">
            <table className="reference-table nmpc-sqp-warm-table">
              <thead><tr><th>步</th><th>本轮最优控制</th><th>下一轮初始猜测</th></tr></thead>
              <tbody>
                {warmStart.map((value, index) => (
                  <tr key={index}>
                    <td>{"k + " + index}</td>
                    <td>{"[" + value.toFixed(2) + "] × 4"}</td>
                    <td>{"[" + shiftedWarmStart[index].toFixed(2) + "] × 4"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="small-hint">下一轮丢弃已经执行的首个控制量，把末端控制量延续一格以保持长度。实际 SIL 还会使用新的带噪声测量状态，从该状态重新积分生成状态节点初值；优化器随后重新求解，不会直接照搬旧序列。</p>
        </div>
      </div>
    </section>
  );
}
