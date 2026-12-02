"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, History, Play, RotateCcw, Save, SlidersHorizontal, Trash2 } from "lucide-react";
import { MathBlock } from "@/components/math-block";
import { QuadrotorCharts, type QuadrotorSample } from "@/components/quadrotor-charts";

type Config = {
  mass: number;
  armLength: number;
  inertiaX: number;
  inertiaY: number;
  inertiaZ: number;
  thrustCoefficient: number;
  torqueCoefficient: number;
  maxMotorSpeed: number;
  motorTimeConstant: number;
  linearDrag: number;
  angularDamping: number;
  sampleTime: number;
  duration: number;
  commandChangeTime: number;
  forceNorth: number;
  forceEast: number;
  forceDown: number;
  initialRoll: number;
  initialPitch: number;
  initialYaw: number;
  motorCommands: number[];
};

type SimulationResponse = {
  status: string;
  integration_method: string;
  coordinate_convention: string;
  integration_steps: number;
  duration_s: number;
  sample_time_s: number;
  motor_command_change_time_s: number;
  external_force_ned_n: number[];
  hover_motor_command: number;
  hover_feasible: boolean;
  thrust_to_weight_ratio: number;
  peak_speed_m_s: number;
  peak_tilt_deg: number;
  final_position_ned_m: number[];
  final_velocity_ned_m_s: number[];
  final_attitude_euler_deg: number[];
  final_body_rates_rad_s: number[];
  trace: QuadrotorSample[];
  assumptions: string[];
  message: string;
};

function RangeControl({
  id, label, value, min, max, step, format, onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="lab-field">
      <div className="control-row"><label htmlFor={id}>{label}</label><strong>{format(value)}</strong></div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />
    </div>
  );
}

const DEFAULT_CONFIG: Config = {
  mass: 1.5,
  armLength: 0.23,
  inertiaX: 0.029,
  inertiaY: 0.029,
  inertiaZ: 0.055,
  thrustCoefficient: 8.5e-6,
  torqueCoefficient: 1.6e-7,
  maxMotorSpeed: 900,
  motorTimeConstant: 0.04,
  linearDrag: 0.12,
  angularDamping: 0.002,
  sampleTime: 0.01,
  duration: 4,
  commandChangeTime: 0,
  forceNorth: 0,
  forceEast: 0,
  forceDown: 0,
  initialRoll: 0,
  initialPitch: 0,
  initialYaw: 0,
  motorCommands: [0.731, 0.731, 0.731, 0.731],
};

const MOTOR_LABELS = ["M1 前右", "M2 后右", "M3 后左", "M4 前左"];
const HISTORY_STORAGE_KEY = "uav-control-lab:quadrotor-simulations:v1";
const IDENTIFIED_PARAMETERS_STORAGE_KEY = "uav-control-lab:quadrotor-identified-parameters:v1";
const MAX_SAVED_RUNS = 5;

type SavedRun = {
  id: string;
  createdAt: string;
  config: Config;
  result: SimulationResponse;
};

function downloadBlob(filename: string, content: string, mimeType: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function exportSimulationCsv(run: SavedRun) {
  const header = [
    "time_s", "north_m", "east_m", "down_m",
    "velocity_north_m_s", "velocity_east_m_s", "velocity_down_m_s",
    "roll_deg", "pitch_deg", "yaw_deg",
    "body_p_rad_s", "body_q_rad_s", "body_r_rad_s",
    "motor_1_rad_s", "motor_2_rad_s", "motor_3_rad_s", "motor_4_rad_s",
    "motor_1_thrust_n", "motor_2_thrust_n", "motor_3_thrust_n", "motor_4_thrust_n",
    "total_thrust_n", "torque_x_nm", "torque_y_nm", "torque_z_nm",
  ];
  const rows = run.result.trace.map((sample) => [
    sample.time_s,
    ...sample.position_ned_m,
    ...sample.velocity_ned_m_s,
    ...sample.attitude_euler_deg,
    ...sample.body_rates_rad_s,
    ...sample.motor_speed_rad_s,
    ...sample.motor_thrust_n,
    sample.total_thrust_n,
    ...sample.body_torque_nm,
  ].map((value) => Number(value).toFixed(9)));
  const csv = "\uFEFF" + [header.join(","), ...rows.map((row) => row.join(","))].join("\n");
  downloadBlob(`${run.id}.csv`, csv, "text/csv;charset=utf-8");
}

function exportSimulationJson(run: SavedRun) {
  downloadBlob(`${run.id}.json`, JSON.stringify(run, null, 2), "application/json;charset=utf-8");
}

export function QuadrotorWorkbench() {
  const [config, setConfig] = useState<Config>(DEFAULT_CONFIG);
  const [result, setResult] = useState<SimulationResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<SavedRun[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [saveNotice, setSaveNotice] = useState("");
  const [identifiedModelNotice, setIdentifiedModelNotice] = useState("");

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
      const saved = raw ? JSON.parse(raw) as SavedRun[] : [];
      setHistory(Array.isArray(saved) ? saved.slice(0, MAX_SAVED_RUNS) : []);
    } catch {
      window.localStorage.removeItem(HISTORY_STORAGE_KEY);
      setHistory([]);
    } finally {
      setHistoryLoaded(true);
    }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const requiredHoverCommand = Math.sqrt(
    config.mass * 9.80665 / (4 * config.thrustCoefficient),
  ) / config.maxMotorSpeed;
  const hoverCommand = Math.min(1, Math.max(0, requiredHoverCommand));
  const livePreview = useMemo(() => {
    const motorSpeeds = config.motorCommands.map((command) => command * config.maxMotorSpeed);
    const motorThrusts = motorSpeeds.map((speed) => config.thrustCoefficient * speed * speed);
    const arm = config.armLength / Math.sqrt(2);
    const totalThrust = motorThrusts.reduce((sum, thrust) => sum + thrust, 0);
    const torque = [
      arm * (-motorThrusts[0] - motorThrusts[1] + motorThrusts[2] + motorThrusts[3]),
      arm * (motorThrusts[0] - motorThrusts[1] - motorThrusts[2] + motorThrusts[3]),
      config.torqueCoefficient * motorSpeeds.reduce((sum, speed, index) => sum + [-1, 1, -1, 1][index] * speed * speed, 0),
    ];
    const roll = config.initialRoll * Math.PI / 180;
    const pitch = config.initialPitch * Math.PI / 180;
    const yaw = config.initialYaw * Math.PI / 180;
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const rotation = [
      [cy * cp, cy * sp * sr - sy * cr, cy * sp * cr + sy * sr],
      [sy * cp, sy * sp * sr + cy * cr, sy * sp * cr - cy * sr],
      [-sp, cp * sr, cp * cr],
    ];
    const thrustNed = rotation.map((row) => -totalThrust * row[2]);
    const netForce = [
      thrustNed[0] + config.forceNorth,
      thrustNed[1] + config.forceEast,
      thrustNed[2] + config.mass * 9.80665 + config.forceDown,
    ];
    const acceleration = netForce.map((force) => force / config.mass);
    return {
      motorSpeeds, motorThrusts, totalThrust, torque, thrustNed, acceleration,
      thrustToWeight: totalThrust / (config.mass * 9.80665),
      hoverFeasible: requiredHoverCommand <= 1,
    };
  }, [config, requiredHoverCommand]);

  function loadIdentifiedParameters() {
    try {
      const raw = window.localStorage.getItem(IDENTIFIED_PARAMETERS_STORAGE_KEY);
      if (!raw) {
        setIdentifiedModelNotice("当前浏览器没有已保存的四旋翼推进系统辨识参数。");
        return;
      }
      const draft = JSON.parse(raw) as {
        id?: string;
        validationStatus?: string;
        parameters?: {
          thrustCoefficient?: number;
          torqueCoefficient?: number;
          motorTimeConstant?: number;
        };
      };
      const parameters = draft.parameters;
      if (
        !parameters
        || !Number.isFinite(parameters.thrustCoefficient)
        || !Number.isFinite(parameters.torqueCoefficient)
        || !Number.isFinite(parameters.motorTimeConstant)
        || (parameters.thrustCoefficient ?? 0) <= 0
        || (parameters.torqueCoefficient ?? 0) <= 0
        || (parameters.motorTimeConstant ?? 0) <= 0
      ) {
        throw new Error("辨识参数文件格式无效或参数不在物理范围内。");
      }
      setConfig((previous) => ({
        ...previous,
        thrustCoefficient: parameters.thrustCoefficient as number,
        torqueCoefficient: parameters.torqueCoefficient as number,
        motorTimeConstant: parameters.motorTimeConstant as number,
      }));
      setResult(null);
      setError("");
      setSaveNotice("");
      setIdentifiedModelNotice(
        "已载入 " + (draft.id ?? "最新辨识记录")
        + (draft.validationStatus === "synthetic-only"
          ? "。来源为合成数据，仅用于算法演示；实机参数必须由标定台架数据重新辨识。"
          : "。请先核对数据来源、单位和独立验证结果。"),
      );
    } catch (cause) {
      setIdentifiedModelNotice(cause instanceof Error ? cause.message : "读取辨识参数失败。");
    }
  }

  function updateConfig<K extends keyof Config>(key: K, value: Config[K]) {
    setConfig((previous) => {
      const next = { ...previous, [key]: value };
      if (key === "duration" && next.commandChangeTime > Number(value)) {
        next.commandChangeTime = Number(value);
      }
      return next;
    });
    setResult(null);
    setError("");
    setSaveNotice("");
  }

  function updateMotor(index: number, value: number) {
    setConfig((previous) => ({
      ...previous,
      motorCommands: previous.motorCommands.map((command, motorIndex) => motorIndex === index ? value : command),
    }));
    setResult(null);
    setError("");
    setSaveNotice("");
  }

  function setHover() {
    setConfig((previous) => ({
      ...previous,
      motorCommands: [hoverCommand, hoverCommand, hoverCommand, hoverCommand],
      commandChangeTime: 0,
    }));
    setResult(null);
    setError("");
    setSaveNotice("");
  }

  function applyRollDifferential() {
    const delta = 0.05;
    setConfig((previous) => ({
      ...previous,
      commandChangeTime: Math.min(0.5, previous.duration),
      motorCommands: [
        Math.min(1, hoverCommand + delta),
        Math.min(1, hoverCommand + delta),
        Math.max(0, hoverCommand - delta),
        Math.max(0, hoverCommand - delta),
      ],
    }));
    setResult(null);
    setError("");
    setSaveNotice("");
  }

  async function runSimulation() {
    setBusy(true);
    setError("");
    setResult(null);
    setSaveNotice("");
    try {
      const base = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1";
      const response = await fetch(`${base}/quadrotor/simulate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mass_kg: config.mass,
          arm_length_m: config.armLength,
          inertia_kg_m2: [config.inertiaX, config.inertiaY, config.inertiaZ],
          thrust_coefficient_n_per_rad_s2: config.thrustCoefficient,
          torque_coefficient_nm_per_rad_s2: config.torqueCoefficient,
          max_motor_speed_rad_s: config.maxMotorSpeed,
          motor_time_constant_s: config.motorTimeConstant,
          linear_drag_n_s_per_m: config.linearDrag,
          angular_damping_nm_s_per_rad: config.angularDamping,
          sample_time_s: config.sampleTime,
          duration_s: config.duration,
          motor_command_change_time_s: config.commandChangeTime,
          external_force_ned_n: [config.forceNorth, config.forceEast, config.forceDown],
          motor_commands: config.motorCommands,
          initial_euler_deg: [config.initialRoll, config.initialPitch, config.initialYaw],
        }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(typeof body?.detail === "string" ? body.detail : `仿真 API 返回 ${response.status}`);
      }
      const simulation = body as SimulationResponse;
      setResult(simulation);
      if (simulation.status !== "completed") setError(simulation.message);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "四旋翼仿真失败");
    } finally {
      setBusy(false);
    }
  }

  function saveCurrentRun() {
    if (!result || !historyLoaded) return;
    const run: SavedRun = {
      id: `QSIM-${Date.now()}`,
      createdAt: new Date().toISOString(),
      config: { ...config, motorCommands: [...config.motorCommands] },
      result,
    };
    const next = [run, ...history].slice(0, MAX_SAVED_RUNS);
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
      setHistory(next);
      setSaveNotice("本次仿真已保存到当前浏览器，可从历史记录重新载入。");
    } catch {
      setSaveNotice("保存失败：浏览器本地存储空间不足。请先导出旧记录或删除历史记录。");
    }
  }

  function loadSavedRun(run: SavedRun) {
    setConfig({ ...run.config, motorCommands: [...run.config.motorCommands] });
    setResult(run.result);
    setError("");
    setSaveNotice(`已载入 ${run.id}，参数与仿真曲线均来自保存时的快照。`);
  }

  function deleteSavedRun(id: string) {
    if (!window.confirm("确定删除这条本地仿真记录吗？")) return;
    const next = history.filter((run) => run.id !== id);
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
      setHistory(next);
      setSaveNotice("仿真记录已从当前浏览器删除。");
    } catch {
      setSaveNotice("删除记录失败，请检查浏览器本地存储。");
    }
  }

  function reset() {
    setConfig(DEFAULT_CONFIG);
    setResult(null);
    setError("");
    setSaveNotice("");
  }

  return (
    <section className="panel quadrotor-workbench">
      <div className="panel-heading">
        <div><div className="eyebrow">QUADROTOR DYNAMICS / RK4</div><h2>四旋翼六自由度物理模型</h2></div>
        <span className="tiny-tag">Rigid body · 4 motors · 17 states</span>
      </div>
      <p className="panel-intro">改变机体质量、惯量、初始姿态或四个电机指令，观察推力差如何产生机体力矩，并通过刚体动力学影响位置、速度和姿态。仿真由后端 RK4 积分，不是前端动画。</p>
      <div className="quadrotor-frame-note">
        <div><strong>NED 世界系</strong><span>X 北 / Y 东 / Z 地</span></div>
        <div><strong>FRD 机体系</strong><span>X 前 / Y 右 / Z 下</span></div>
        <div><strong>姿态参数化</strong><span>内部四元数积分，输出 ZYX 欧拉角</span></div>
        <div><strong>电机布局</strong><span>X 型：前右 → 后右 → 后左 → 前左</span></div>
      </div>

      <div className="quad-equation-section">
        <div className="workbench-section-heading"><div><div className="eyebrow">NONLINEAR EQUATIONS OF MOTION</div><h3>模型状态、输入与物理方程</h3></div></div>
        <p className="panel-intro">先明确模型由哪些状态和输入组成，再看每组方程如何描述平动、转动、推进和姿态变化。理解方程后，再调整下面的参数观察对应结果。</p>
        <div className="formula-grid">
          <MathBlock label="17 维状态向量" formula={String.raw`\mathbf{x}=\begin{bmatrix}\mathbf{p}_n^T&\mathbf{v}_n^T&q_{nb}^T&\boldsymbol\omega_b^T&\Omega_1&\Omega_2&\Omega_3&\Omega_4\end{bmatrix}^{T}\in\mathbb{R}^{17}`} note="状态由 NED 位置 3 维、NED 速度 3 维、机体到 NED 的四元数 4 维、FRD 角速度 3 维和四个电机实际转速 4 维组成。" />
          <MathBlock label="四维控制输入" formula={String.raw`\mathbf{u}=\begin{bmatrix}u_1&u_2&u_3&u_4\end{bmatrix}^{T},\qquad 0\leq u_i\leq1`} note="每个 ui 是对应电机的归一化目标转速比例，不是 PWM，也不是实际电机转速 Ωi。电机一阶动态负责描述目标转速如何变成实际转速。" />
        </div>
        <div className="formula-grid">
          <MathBlock label="平动动力学（NED）" formula={String.raw`\dot{\boldsymbol p}_n=\boldsymbol v_n,\quad \dot{\boldsymbol v}_n=g\boldsymbol e_3-\frac{T}{m}R_{nb}\boldsymbol e_3-\frac{c_v}{m}\boldsymbol v_n+\frac{\boldsymbol F_{ext,n}}{m}`} note="pn：NED 位置（m）；vn：NED 速度（m/s）；g：重力加速度（m/s²）；e3=[0,0,1]ᵀ；T：四电机总推力（N）；m：整机质量（kg）；Rnb：机体系到 NED 世界系的旋转矩阵；cv：平动线性阻尼系数（N·s/m）；Fext,n：NED 外力（N）。机体推力沿 −Zb，因此 NED 重力项为 +g e3。" />
          <MathBlock label="转动动力学（刚体欧拉方程）" formula={String.raw`J\dot{\boldsymbol\omega}=\boldsymbol\tau-\boldsymbol\omega\times(J\boldsymbol\omega)-c_\omega\boldsymbol\omega`} note="J=diag(Jx,Jy,Jz) 为主惯量矩阵（kg·m²）；ω=[p,q,r]ᵀ 为 FRD 机体系角速度（rad/s）；τ 为四电机合成力矩（N·m）；cω 为角速度阻尼系数（N·m·s/rad）。交叉乘项描述刚体角动量耦合。" />
          <MathBlock label="电机一阶动态与推力模型" formula={String.raw`\dot\Omega_i=\frac{u_i(t)\Omega_{\max}-\Omega_i}{\tau_m},\qquad T_i=k_f\Omega_i^2`} note="ui：第 i 个电机归一化目标转速（0–1）；Ωmax：最大电机角速度（rad/s）；Ωi：实际电机角速度（rad/s）；τm：电机时间常数（s）；kf：推力系数；Ti：单个电机推力（N）。" />
          <MathBlock label="X 型四电机分配矩阵" formula={String.raw`\begin{bmatrix}T\\\tau_x\\\tau_y\\\tau_z\end{bmatrix}=\begin{bmatrix}k_f&k_f&k_f&k_f\\-\frac{lk_f}{\sqrt2}&-\frac{lk_f}{\sqrt2}&\frac{lk_f}{\sqrt2}&\frac{lk_f}{\sqrt2}\\\frac{lk_f}{\sqrt2}&-\frac{lk_f}{\sqrt2}&-\frac{lk_f}{\sqrt2}&\frac{lk_f}{\sqrt2}\\-k_m&k_m&-k_m&k_m\end{bmatrix}\begin{bmatrix}\Omega_1^2\\\Omega_2^2\\\Omega_3^2\\\Omega_4^2\end{bmatrix}`} note="电机顺序为前右、后右、后左、前左；l：电机中心到质心的水平臂长（m）；kf：推力系数；km：反扭矩系数；Ωi：实际电机角速度。该矩阵采用本项目定义的旋翼自转符号 [+,-,+,-]，反扭矩符号 [-,+,-,+]。" />
          <MathBlock label="四元数姿态运动学" formula={String.raw`\dot q=\frac{1}{2}q\otimes\begin{bmatrix}0\\\boldsymbol\omega\end{bmatrix},\qquad \|q\|=1`} note="q 为标量在前、表示 FRD 机体系到 NED 世界系的单位四元数；ω 为 FRD 角速度；⊗ 表示四元数乘法。内部积分保持 ||q||=1，避免欧拉角俯仰 ±90° 附近的运动学奇异；欧拉角只用于显示。" />
        </div>
      </div>

      <div className="quad-identified-model-import"><button className="ghost-button" onClick={loadIdentifiedParameters}><Download size={13} />载入最新推进系统辨识参数</button>{identifiedModelNotice && <span>{identifiedModelNotice}</span>}</div>

      <section className="quad-live-preview" aria-label="电机输入到机体力和力矩的实时预览">
        <div className="quad-live-preview-heading">
          <strong>电机指令 → 推力 / 力矩 → NED 加速度</strong>
          <span>LIVE ALGEBRAIC PREVIEW</span>
        </div>
        <div className="quad-live-preview-grid">
          <div className="quad-live-motor-map">
            <svg viewBox="0 0 320 245" role="img" aria-label="X 型四旋翼电机布局与实时单电机推力，M1 前右、M2 后右、M3 后左、M4 前左">
              <text x="160" y="16" textAnchor="middle" fill="#a9bac3" fontSize="9" fontWeight="700">FRONT ↑</text>
              <path d="M 72 42 L 248 178 M 248 42 L 72 178" stroke="#8a969f" strokeWidth="9" strokeLinecap="round" opacity=".72" />
              <path d="M 160 110 L 72 42 M 160 110 L 248 42 M 160 110 L 248 178 M 160 110 L 72 178" stroke="#d2d8dc" strokeWidth="3" opacity=".75" />
              {livePreview.motorThrusts.map((thrust, index) => {
                const points = [{ x: 248, y: 42 }, { x: 248, y: 178 }, { x: 72, y: 178 }, { x: 72, y: 42 }];
                const point = points[index];
                const radius = 13 + 12 * config.motorCommands[index];
                return (
                  <g key={index}>
                    <circle cx={point.x} cy={point.y} r={radius} fill="#253a46" stroke="#6ed6c5" strokeWidth="2" />
                    <path d={`M ${point.x} ${point.y - radius - 5} V ${point.y - radius - 5 - Math.min(30, thrust * 1.2)}`} stroke="#e9b96e" strokeWidth="3" strokeLinecap="round" />
                    <text x={point.x} y={point.y + 4} textAnchor="middle" fill="#edf3f5" fontSize="11" fontWeight="700">M{index + 1}</text>
                    <text x={point.x} y={point.y + radius + 16} textAnchor="middle" fill="#a9bac3" fontSize="9">{thrust.toFixed(2)} N</text>
                  </g>
                );
              })}
              <circle cx="160" cy="110" r="17" fill="#18232b" stroke="#d2d8dc" strokeWidth="2" />
              <text x="160" y="114" textAnchor="middle" fill="#e8eef1" fontSize="10">CG</text>
              <text x="160" y="238" textAnchor="middle" fill="#8396a2" fontSize="9">机体俯视 · FRD · M1 前右 → M4 前左</text>
            </svg>
          </div>
          <div className="quad-live-metrics">
            <div><span>总推力 T</span><b>{livePreview.totalThrust.toFixed(3)} N</b></div>
            <div><span>推重比 T / mg</span><b>{livePreview.thrustToWeight.toFixed(3)}</b></div>
            <div><span>滚转力矩 τx</span><b>{livePreview.torque[0].toFixed(4)} N·m</b></div>
            <div><span>俯仰力矩 τy</span><b>{livePreview.torque[1].toFixed(4)} N·m</b></div>
            <div><span>偏航力矩 τz</span><b>{livePreview.torque[2].toFixed(4)} N·m</b></div>
            <div><span>悬停指令可达</span><b>{livePreview.hoverFeasible ? "是" : "否 · 推力不足"}</b></div>
            <div><span>NED 推力向量</span><b>{livePreview.thrustNed.map((v) => v.toFixed(2)).join(" / ")} N</b></div>
            <div><span>NED 初始加速度</span><b>{livePreview.acceleration.map((v) => v.toFixed(2)).join(" / ")} m/s²</b></div>
          </div>
        </div>
        <p className="small-hint">滑块变化会立即更新四个电机的平方律推力、机体力矩、推重比和初始 NED 加速度。此处是瞬时代数预览：不含电机滞后和 RK4 时间积分；完整 17 维状态轨迹仍需点击下方运行仿真。</p>
      </section>

      <div className="lab-panel quadrotor-controls">
        <div className="lab-controls">
          <div className="lab-section-label">AIRFRAME & INERTIA</div>
          <RangeControl id="quad-mass" label="整机质量 m" value={config.mass} min={0.8} max={3.5} step={0.05} format={(value) => `${value.toFixed(2)} kg`} onChange={(value) => updateConfig("mass", value)} />
          <RangeControl id="quad-arm" label="电机中心到质心距离 l" value={config.armLength} min={0.12} max={0.35} step={0.01} format={(value) => `${value.toFixed(2)} m`} onChange={(value) => updateConfig("armLength", value)} />
          <RangeControl id="quad-ix" label="滚转轴惯量 Jx" value={config.inertiaX} min={0.01} max={0.08} step={0.001} format={(value) => `${value.toFixed(3)} kg·m²`} onChange={(value) => updateConfig("inertiaX", value)} />
          <RangeControl id="quad-iy" label="俯仰轴惯量 Jy" value={config.inertiaY} min={0.01} max={0.08} step={0.001} format={(value) => `${value.toFixed(3)} kg·m²`} onChange={(value) => updateConfig("inertiaY", value)} />
          <RangeControl id="quad-iz" label="偏航轴惯量 Jz" value={config.inertiaZ} min={0.02} max={0.12} step={0.001} format={(value) => `${value.toFixed(3)} kg·m²`} onChange={(value) => updateConfig("inertiaZ", value)} />

          <div className="lab-section-label quad-divider">INITIAL ATTITUDE</div>
          <RangeControl id="quad-roll" label="初始滚转 φ₀" value={config.initialRoll} min={-20} max={20} step={1} format={(value) => `${value.toFixed(0)}°`} onChange={(value) => updateConfig("initialRoll", value)} />
          <RangeControl id="quad-pitch" label="初始俯仰 θ₀" value={config.initialPitch} min={-20} max={20} step={1} format={(value) => `${value.toFixed(0)}°`} onChange={(value) => updateConfig("initialPitch", value)} />
          <RangeControl id="quad-yaw" label="初始偏航 ψ₀" value={config.initialYaw} min={-180} max={180} step={5} format={(value) => `${value.toFixed(0)}°`} onChange={(value) => updateConfig("initialYaw", value)} />

          <div className="lab-section-label quad-divider">MOTOR COMMANDS</div>
          <div className="quad-motor-actions">
            <button className="ghost-button" onClick={setHover}>设置悬停指令</button>
            <button className="ghost-button" onClick={applyRollDifferential}>施加滚转差动</button>
          </div>
          {config.motorCommands.map((command, index) => (
            <RangeControl
              key={index}
              id={`quad-motor-${index + 1}`}
              label={MOTOR_LABELS[index]}
              value={command}
              min={0}
              max={1}
              step={0.01}
              format={(value) => `${(value * 100).toFixed(0)}% 转速指令`}
              onChange={(value) => updateMotor(index, value)}
            />
          ))}
          <RangeControl id="quad-command-change-time" label="目标电机指令切换时刻" value={config.commandChangeTime} min={0} max={config.duration} step={0.1} format={(value) => value === 0 ? "0 s · 立即切换" : `${value.toFixed(1)} s`} onChange={(value) => updateConfig("commandChangeTime", value)} />

          <div className="lab-section-label quad-divider">EXTERNAL FORCE DISTURBANCE</div>
          <RangeControl id="quad-force-north" label="北向外力 FN" value={config.forceNorth} min={-5} max={5} step={0.1} format={(value) => `${value.toFixed(1)} N`} onChange={(value) => updateConfig("forceNorth", value)} />
          <RangeControl id="quad-force-east" label="东向外力 FE" value={config.forceEast} min={-5} max={5} step={0.1} format={(value) => `${value.toFixed(1)} N`} onChange={(value) => updateConfig("forceEast", value)} />
          <RangeControl id="quad-force-down" label="地向外力 FD" value={config.forceDown} min={-5} max={5} step={0.1} format={(value) => `${value.toFixed(1)} N`} onChange={(value) => updateConfig("forceDown", value)} />

          <div className="button-row">
            <button className="primary-button" onClick={runSimulation} disabled={busy}><Play size={15} />{busy ? "积分计算中…" : "运行六自由度仿真"}</button>
            <button className="ghost-button" onClick={reset} disabled={busy}><RotateCcw size={14} />重置</button>
          </div>
          <p className="small-hint">电机指令表示目标转速与最大转速的比值，不等于 PWM。模型从悬停转速初始化，可在指定时刻切换指令；外力以 NED 坐标系恒定力输入。</p>

          <details className="quad-advanced">
            <summary><SlidersHorizontal size={13} /> 电机与气动参数</summary>
            <RangeControl id="quad-kf" label="推力系数 kf" value={config.thrustCoefficient} min={4e-6} max={14e-6} step={0.5e-6} format={(value) => `${value.toExponential(2)} N/(rad/s)²`} onChange={(value) => updateConfig("thrustCoefficient", value)} />
            <RangeControl id="quad-km" label="反扭矩系数 km" value={config.torqueCoefficient} min={0.8e-7} max={3e-7} step={0.1e-7} format={(value) => `${value.toExponential(2)} N·m/(rad/s)²`} onChange={(value) => updateConfig("torqueCoefficient", value)} />
            <RangeControl id="quad-max-rpm" label="最大电机角速度" value={config.maxMotorSpeed} min={700} max={1100} step={25} format={(value) => `${value.toFixed(0)} rad/s`} onChange={(value) => updateConfig("maxMotorSpeed", value)} />
            <RangeControl id="quad-motor-tau" label="电机时间常数 τm" value={config.motorTimeConstant} min={0.02} max={0.12} step={0.005} format={(value) => `${value.toFixed(3)} s`} onChange={(value) => updateConfig("motorTimeConstant", value)} />
            <RangeControl id="quad-drag" label="平动线性阻尼" value={config.linearDrag} min={0} max={0.5} step={0.01} format={(value) => `${value.toFixed(2)} N·s/m`} onChange={(value) => updateConfig("linearDrag", value)} />
            <RangeControl id="quad-angular-damping" label="角速度阻尼" value={config.angularDamping} min={0} max={0.01} step={0.0005} format={(value) => `${value.toFixed(4)} N·m·s/rad`} onChange={(value) => updateConfig("angularDamping", value)} />
          </details>

          <div className="quad-solver-settings">
            <div className="lab-section-label">NUMERICAL INTEGRATION</div>
            <RangeControl id="quad-dt" label="RK4 积分步长 Δt" value={config.sampleTime} min={0.005} max={0.02} step={0.005} format={(value) => `${value.toFixed(3)} s`} onChange={(value) => updateConfig("sampleTime", value)} />
            <RangeControl id="quad-duration" label="仿真时长" value={config.duration} min={1} max={8} step={0.5} format={(value) => `${value.toFixed(1)} s`} onChange={(value) => updateConfig("duration", value)} />
          </div>
        </div>

        <div className="result-panel quad-result-panel">
          <div className="result-title">悬停能力与仿真结果</div>
          <div className="quad-hover-indicator">
            <span>理论悬停单电机转速指令</span>
            <strong>{(requiredHoverCommand * 100).toFixed(1)}%</strong>
            <small>{requiredHoverCommand <= 1 ? "当前最大推力具备悬停能力" : "当前最大推力不足以悬停"}</small>
          </div>
          {error && <div className="error-message">{error}</div>}
          {result ? (
            <>
              <div className="quad-status-row"><span className={result.status === "completed" ? "state-current" : "state-muted"}>{result.status}</span><span>{result.integration_steps} 步 RK4</span><span>{result.duration_s.toFixed(2)} s</span><span>指令切换 {result.motor_command_change_time_s.toFixed(2)} s</span></div>
              <div className="parameter-grid quad-result-grid">
                <div><span>最大推重比</span><b>{result.thrust_to_weight_ratio.toFixed(2)} : 1</b></div>
                <div><span>峰值速度</span><b>{result.peak_speed_m_s.toFixed(2)} m/s</b></div>
                <div><span>最大倾角</span><b>{result.peak_tilt_deg.toFixed(2)}°</b></div>
              </div>
              <div className="quad-final-state">
                <div><span>末端位置 N / E / D</span><strong>{result.final_position_ned_m.map((value) => value.toFixed(3)).join(" / ")} m</strong></div>
                <div><span>末端姿态 Roll / Pitch / Yaw</span><strong>{result.final_attitude_euler_deg.map((value) => value.toFixed(2)).join(" / ")}°</strong></div>
                <div><span>末端速度 N / E / D</span><strong>{result.final_velocity_ned_m_s.map((value) => value.toFixed(3)).join(" / ")} m/s</strong></div>
                <div><span>末端机体系角速度 p / q / r</span><strong>{result.final_body_rates_rad_s.map((value) => value.toFixed(3)).join(" / ")} rad/s</strong></div>
                <div><span>恒定外力 FN / FE / FD</span><strong>{result.external_force_ned_n.map((value) => value.toFixed(2)).join(" / ")} N</strong></div>
              </div>
              <p className="small-hint">{result.message}</p>
              <div className="result-actions quad-run-actions">
                <button className="primary-button" onClick={saveCurrentRun} disabled={!historyLoaded}><Save size={14} />保存实验记录</button>
                <button className="ghost-button" onClick={() => exportSimulationCsv({
                  id: `QSIM-EXPORT-${Date.now()}`,
                  createdAt: new Date().toISOString(),
                  config,
                  result,
                })}><Download size={13} />导出 CSV</button>
                <button className="ghost-button" onClick={() => exportSimulationJson({
                  id: `QSIM-EXPORT-${Date.now()}`,
                  createdAt: new Date().toISOString(),
                  config,
                  result,
                })}><Download size={13} />导出完整 JSON</button>
              </div>
              {saveNotice && <p className="small-hint quad-save-notice">{saveNotice}</p>}
            </>
          ) : (
            <div className="empty-result"><div className="empty-glyph">6-DOF</div><p>调整机体参数和四电机指令</p><span>运行仿真后查看轨迹、姿态、转速和推力响应</span></div>
          )}
        </div>
      </div>

      {result && result.trace.length > 1 && (
        <>
          <div className="workbench-section-heading quad-chart-heading">
            <div><div className="eyebrow">TIME-DOMAIN RESPONSE</div><h3>六自由度状态响应与空间轨迹</h3></div>
            <span className="tiny-tag">{result.integration_method} · {result.coordinate_convention}</span>
          </div>
          <QuadrotorCharts trace={result.trace} />
        </>
      )}

      <section className="panel quad-history-panel">
        <div className="panel-heading">
          <div><div className="eyebrow">LOCAL SIMULATION HISTORY</div><h2>六自由度仿真记录</h2></div>
          <span className="tiny-tag">{historyLoaded ? `${history.length} / ${MAX_SAVED_RUNS} 条` : "读取中…"}</span>
        </div>
        {!historyLoaded ? (
          <div className="history-empty">正在读取本地仿真记录…</div>
        ) : history.length === 0 ? (
          <div className="history-empty"><History size={18} /><p>还没有保存的仿真记录。运行仿真后，可以保存参数、完整状态曲线和模型假设。</p></div>
        ) : (
          <div className="quad-history-list">
            {history.map((run) => (
              <div className="quad-history-item" key={run.id}>
                <div className="quad-history-meta">
                  <strong>{run.id}</strong>
                  <span>{new Date(run.createdAt).toLocaleString()}</span>
                  <small>m={run.config.mass.toFixed(2)} kg · Δt={run.config.sampleTime.toFixed(3)} s · {run.result.integration_steps} 步 · Roll/Pitch/Yaw {run.result.final_attitude_euler_deg.map((value) => value.toFixed(1)).join(" / ")}°</small>
                </div>
                <div className="quad-history-actions">
                  <button className="ghost-button" onClick={() => loadSavedRun(run)}>载入</button>
                  <button className="icon-button" title="导出 CSV" aria-label={`导出 ${run.id} CSV`} onClick={() => exportSimulationCsv(run)}><Download size={13} /></button>
                  <button className="icon-button" title="删除记录" aria-label={`删除 ${run.id}`} onClick={() => deleteSavedRun(run.id)}><Trash2 size={13} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="registry-footnote">最多保留最近 {MAX_SAVED_RUNS} 条仿真记录，保存在当前浏览器本地。完整 JSON 可用于迁移和复现实验；本地记录不是云端备份。</div>
      </section>

      {result && (
        <div className="callout quad-assumptions">
          <strong>模型假设与适用边界</strong>
          {result.assumptions.map((assumption, index) => <span key={index}>• {assumption}</span>)}
        </div>
      )}
    </section>
  );
}
