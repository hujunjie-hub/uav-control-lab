"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import type { Data, Layout } from "plotly.js";
import { Download, History, Play, RefreshCw, RotateCcw, Save, UploadCloud } from "lucide-react";
import {
  readClosedLoopSessions,
  saveClosedLoopSession,
  type ClosedLoopConfiguration,
  type ClosedLoopPhysicsModel,
  type ClosedLoopSample,
  type ClosedLoopSession,
} from "@/lib/experiment-session";
import {
  readModelVersions,
  saveModelVersion,
  type ModelKind,
  type ModelVersion,
} from "@/lib/model-registry";

const Plot = dynamic(() => import("react-plotly.js"), {
  ssr: false,
  loading: () => <div className="chart-loading">正在载入闭环 SIL 曲线…</div>,
});

type FlightState = {
  position: number[];
  velocity: number[];
  attitude: number[];
  bodyRates: number[];
  motorSpeeds: number[];
};

type ActiveModel = {
  id: string;
  source: string;
  validationStatus: string;
  kind?: ModelKind;
  title?: string;
  sourceRunId?: string;
  createdAt?: string;
  estimator?: string;
  dataSource?: string;
  operatingConditions?: Record<string, string | number | null>;
  parameterStd?: Record<string, number>;
  metrics?: Record<string, number>;
  parentModelIds?: string[];
};

type SILRolloutSample = {
  step: number;
  time_s: number;
  actual_position_ned_m: number[];
  measured_position_ned_m: number[];
  actual_velocity_ned_m_s: number[];
  actual_attitude_euler_deg: number[];
  actual_body_rates_rad_s: number[];
  actual_motor_speeds_rad_s: number[];
  first_motor_commands: number[] | null;
  solver_status: string;
  solver_time_ms: number;
  objective: number | null;
  dynamics_max_residual: number;
  decision_bound_max_violation: number;
  active_constraints: string[];
  control_authorized: boolean;
};

type SILRolloutResponse = {
  status: string;
  steps_requested: number;
  steps_completed: number;
  solver_failures: number;
  total_solver_time_ms: number;
  final_position_ned_m: number[];
  final_velocity_ned_m_s: number[];
  final_position_error_ned_m: number[];
  trace: SILRolloutSample[];
  message: string;
};

const DEFAULT_PHYSICS: ClosedLoopPhysicsModel = {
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
};

const DEFAULT_CONFIGURATION: ClosedLoopConfiguration = {
  sampleTime: 0.02,
  horizon: 6,
  maxSteps: 8,
  targetNorth: 0.2,
  targetEast: 0,
  targetDown: 0,
  forceNorth: 0,
  forceEast: 0,
  forceDown: 0,
  massMismatchPercent: 0,
  inertiaMismatchPercent: 0,
  thrustMismatchPercent: 0,
  motorLagMismatchPercent: 0,
  sensorNoiseScale: 1,
  randomSeed: 42,
  qPosition: 100,
  qVelocity: 1,
  qAttitude: 4,
  qBodyRates: 0.5,
  rMotor: 0.05,
  rMotorDelta: 0.2,
  maxVelocity: 5,
  maxTilt: 25,
  maxBodyRate: 4,
  timeLimit: 0.5,
  maxIterations: 20,
};

const EMPTY_MODEL: ActiveModel = {
  id: "quadrotor-default-v1",
  source: "内置教学参数",
  validationStatus: "默认参数 / 未经实机验证",
};

const BASE_LAYOUT: Partial<Layout> = {
  autosize: true,
  height: 270,
  margin: { l: 42, r: 12, t: 12, b: 42 },
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor: "rgba(0,0,0,0)",
  font: { color: "#9aabc0", family: "Manrope, sans-serif", size: 10 },
  xaxis: { title: { text: "时间 (s)" }, gridcolor: "#243247" },
  yaxis: { gridcolor: "#243247" },
  legend: { orientation: "h", y: -0.28, font: { size: 9 } },
};

function createInitialState(model: ClosedLoopPhysicsModel): FlightState {
  const hoverSpeed = Math.sqrt(model.mass * 9.80665 / (4 * model.thrustCoefficient));
  return {
    position: [0, 0, 0],
    velocity: [0, 0, 0],
    attitude: [0, 0, 0],
    bodyRates: [0, 0, 0],
    motorSpeeds: [hoverSpeed, hoverSpeed, hoverSpeed, hoverSpeed],
  };
}

function downloadFile(filename: string, content: string, mimeType: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function exportSessionJson(session: ClosedLoopSession) {
  downloadFile(session.id + ".json", JSON.stringify(session, null, 2), "application/json;charset=utf-8");
}

function exportSessionCsv(session: ClosedLoopSession) {
  const header = [
    "step", "time_s",
    "north_m", "east_m", "down_m",
    "velocity_north_m_s", "velocity_east_m_s", "velocity_down_m_s",
    "roll_deg", "pitch_deg", "yaw_deg",
    "body_p_rad_s", "body_q_rad_s", "body_r_rad_s",
    "motor_1_rad_s", "motor_2_rad_s", "motor_3_rad_s", "motor_4_rad_s",
    "measured_north_m", "measured_east_m", "measured_down_m",
    "command_m1", "command_m2", "command_m3", "command_m4",
    "solver_status", "solver_time_ms", "objective", "dynamics_max_residual",
    "decision_bound_max_violation", "control_authorized", "active_constraints",
  ];
  const rows = session.samples.map((sample) => [
    sample.step,
    sample.time_s,
    ...sample.position_ned_m,
    ...sample.velocity_ned_m_s,
    ...sample.attitude_euler_deg,
    ...sample.body_rates_rad_s,
    ...sample.motor_speed_rad_s,
    ...sample.measured_position_ned_m,
    ...(sample.motor_commands ?? [NaN, NaN, NaN, NaN]),
    sample.solver_status,
    sample.solver_time_ms,
    sample.objective ?? "",
    sample.dynamics_max_residual,
    sample.decision_bound_max_violation,
    sample.control_authorized,
    '"' + JSON.stringify(sample.active_constraints).replace(/"/g, '""') + '"',
  ].join(","));
  downloadFile(session.id + ".csv", [header.join(","), ...rows].join("\n"), "text/csv;charset=utf-8");
}

function percentile(values: number[], quantile: number) {
  const sorted = values.filter(Number.isFinite).sort((first, second) => first - second);
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(quantile * sorted.length) - 1));
  return sorted[index];
}

function NumberControl({
  id, label, value, min, max, step, unit, onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="lab-field">
      <div className="control-row"><label htmlFor={id}>{label}</label><strong>{Math.abs(value) > 0 && Math.abs(value) < 0.001 ? value.toExponential(2) : value.toFixed(step < 0.01 ? 4 : step < 1 ? 2 : 1)}{unit ? " " + unit : ""}</strong></div>
      <input id={id} className="field-number" type="number" min={min} max={max} step={step} value={value}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (Number.isFinite(next)) onChange(Math.min(max, Math.max(min, next)));
        }} />
    </div>
  );
}

function RangeControl({
  id, label, value, min, max, step, unit, onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="lab-field">
      <div className="control-row"><label htmlFor={id}>{label}</label><strong>{value.toFixed(1)}{unit ? " " + unit : ""}</strong></div>
      <input id={id} type="range" min={min} max={max} step={step} value={value}
        onChange={(event) => onChange(Number(event.target.value))} />
    </div>
  );
}

export function ClosedLoopWorkbench() {
  const [physics, setPhysics] = useState<ClosedLoopPhysicsModel>(DEFAULT_PHYSICS);
  const [configuration, setConfiguration] = useState<ClosedLoopConfiguration>(DEFAULT_CONFIGURATION);
  const [activeModel, setActiveModel] = useState<ActiveModel>(EMPTY_MODEL);
  const [modelVersions, setModelVersions] = useState<ModelVersion[]>([]);
  const [selectedModelId, setSelectedModelId] = useState("");
  const [samples, setSamples] = useState<ClosedLoopSample[]>([]);
  const [selectedSampleIndex, setSelectedSampleIndex] = useState(0);
  const [sessions, setSessions] = useState<ClosedLoopSession[]>([]);
  const [comparisonSessionIds, setComparisonSessionIds] = useState<[string, string]>(["", ""]);
  const [requestedSessionId, setRequestedSessionId] = useState("");
  const [lastSession, setLastSession] = useState<ClosedLoopSession | null>(null);
  const [currentState, setCurrentState] = useState<FlightState>(() => createInitialState(DEFAULT_PHYSICS));
  const [latestSolver, setLatestSolver] = useState<ClosedLoopSample | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const versions = readModelVersions();
      const controllerModels = versions.filter((model) => model.kind !== "arx-identification");
      setModelVersions(versions);
      setSelectedModelId(controllerModels[0]?.id ?? "");
      const storedSessions = readClosedLoopSessions();
      setSessions(storedSessions);
      setComparisonSessionIds([storedSessions[1]?.id ?? "", storedSessions[0]?.id ?? ""]);
      setRequestedSessionId(new URLSearchParams(window.location.search).get("session") ?? "");
    } catch {
      setNotice("读取本地模型库或实验数据失败；可以继续运行新实验。");
    }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  function updatePhysics<K extends keyof ClosedLoopPhysicsModel>(key: K, value: ClosedLoopPhysicsModel[K]) {
    setPhysics((previous) => ({ ...previous, [key]: value }));
    setSamples([]);
    setSelectedSampleIndex(0);
    setLatestSolver(null);
    setLastSession(null);
  }

  function updateConfiguration<K extends keyof ClosedLoopConfiguration>(key: K, value: ClosedLoopConfiguration[K]) {
    setConfiguration((previous) => ({ ...previous, [key]: value }));
    setSamples([]);
    setSelectedSampleIndex(0);
    setLatestSolver(null);
    setLastSession(null);
  }

  function refreshModelVersions() {
    const versions = readModelVersions();
    setModelVersions(versions);
    const controllerModels = versions.filter((model) => model.kind !== "arx-identification");
    if (!controllerModels.some((model) => model.id === selectedModelId)) {
      setSelectedModelId(controllerModels[0]?.id ?? "");
    }
    setNotice("模型库已刷新，共 " + controllerModels.length + " 个可用于控制器的模型版本。");
  }

  function loadSelectedModel() {
    const selected = modelVersions.find((model) => model.id === selectedModelId);
    if (!selected || selected.kind === "arx-identification") {
      setNotice("请选择推进模型或六自由度物理模型版本。");
      return;
    }
    const requiredParameters = selected.kind === "quadrotor-physics"
      ? ["mass", "armLength", "inertiaX", "inertiaY", "inertiaZ", "thrustCoefficient", "torqueCoefficient", "maxMotorSpeed", "motorTimeConstant", "linearDrag", "angularDamping"]
      : ["thrustCoefficient", "torqueCoefficient", "motorTimeConstant"];
    if (requiredParameters.some((key) => !Number.isFinite(selected.parameters[key]) || selected.parameters[key] <= 0)) {
      setError("模型 " + selected.id + " 的必要参数缺失或不合法，未载入控制器。");
      return;
    }

    const nextPhysics: ClosedLoopPhysicsModel = selected.kind === "quadrotor-physics"
      ? {
          mass: selected.parameters.mass,
          armLength: selected.parameters.armLength,
          inertiaX: selected.parameters.inertiaX,
          inertiaY: selected.parameters.inertiaY,
          inertiaZ: selected.parameters.inertiaZ,
          thrustCoefficient: selected.parameters.thrustCoefficient,
          torqueCoefficient: selected.parameters.torqueCoefficient,
          maxMotorSpeed: selected.parameters.maxMotorSpeed,
          motorTimeConstant: selected.parameters.motorTimeConstant,
          linearDrag: selected.parameters.linearDrag,
          angularDamping: selected.parameters.angularDamping,
        }
      : {
          ...physics,
          thrustCoefficient: selected.parameters.thrustCoefficient,
          torqueCoefficient: selected.parameters.torqueCoefficient,
          motorTimeConstant: selected.parameters.motorTimeConstant,
        };

    setPhysics(nextPhysics);
    setActiveModel({
      id: selected.id,
      source: selected.source,
      validationStatus: selected.validationStatus,
      kind: selected.kind,
      title: selected.title,
      sourceRunId: selected.sourceRunId,
      createdAt: selected.createdAt,
      estimator: selected.estimator,
      dataSource: selected.dataSource,
      operatingConditions: selected.operatingConditions,
      parameterStd: selected.parameterStd,
      metrics: selected.metrics,
      parentModelIds: selected.parentModelIds,
    });
    setCurrentState(createInitialState(nextPhysics));
    setSamples([]);
    setSelectedSampleIndex(0);
    setLastSession(null);
    setLatestSolver(null);
    setError("");
    setNotice("已载入模型版本 " + selected.id + "（" + selected.title + "）。模型来源、工况和父版本关系会随实验保存。");
  }

  function saveCurrentPhysicsModel() {
    const id = "QPHYS-" + Date.now();
    const model: ModelVersion = {
      schemaVersion: 1,
      id,
      kind: "quadrotor-physics",
      title: "四旋翼六自由度物理模型",
      sourceRunId: activeModel.sourceRunId ?? (activeModel.id === EMPTY_MODEL.id ? lastSession?.id ?? activeModel.id : activeModel.id),
      parentModelIds: activeModel.id === EMPTY_MODEL.id ? [] : [activeModel.id],
      createdAt: new Date().toISOString(),
      source: "闭环实验工作台",
      dataSource: "user-configured-physics",
      estimator: "manual-parameter-configuration",
      validationStatus: lastSession ? "SIL 结果已记录 / 非独立验证" : "未验证 / 待独立验证",
      operatingConditions: {
        coordinateFrame: "NED / FRD",
        sampleTime: configuration.sampleTime,
        horizon: configuration.horizon,
      },
      parameters: { ...physics },
      parameterStd: activeModel.parameterStd,
      metrics: {
        validationSampleCount: lastSession?.summary.steps ?? 0,
        ...(lastSession ? {
          lastRunFinalDistanceM: lastSession.summary.finalDistance,
          lastRunMaxDynamicsResidual: lastSession.summary.maxDynamicsResidual,
          lastRunSolverTimeMs: lastSession.summary.totalSolverTimeMs,
        } : {}),
      },
    };
    try {
      const versions = saveModelVersion(model);
      setModelVersions(versions);
      setSelectedModelId(id);
      setActiveModel({
        id,
        source: model.source,
        validationStatus: model.validationStatus,
        kind: model.kind,
        title: model.title,
        sourceRunId: model.sourceRunId,
        createdAt: model.createdAt,
        estimator: model.estimator,
        dataSource: model.dataSource,
        operatingConditions: model.operatingConditions,
        parameterStd: model.parameterStd,
        metrics: model.metrics,
        parentModelIds: model.parentModelIds,
      });
      setNotice("已将当前六自由度物理参数保存为模型版本 " + id + "。旧版本保持不变。");
    } catch {
      setError("模型版本保存失败，请检查浏览器本地存储空间。");
    }
  }

  async function runClosedLoop() {
    setBusy(true);
    setProgress(0);
    setSamples([]);
    setSelectedSampleIndex(0);
    setLastSession(null);
    setLatestSolver(null);
    setError("");
    setNotice("");

    const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1";
    const target = [configuration.targetNorth, configuration.targetEast, configuration.targetDown];
    const disturbance = [configuration.forceNorth, configuration.forceEast, configuration.forceDown];
    const initialState = createInitialState(physics);
    const massScale = 1 + configuration.massMismatchPercent / 100;
    const inertiaScale = 1 + configuration.inertiaMismatchPercent / 100;
    const thrustScale = 1 + configuration.thrustMismatchPercent / 100;
    const motorLagScale = 1 + configuration.motorLagMismatchPercent / 100;
    const noiseScale = configuration.sensorNoiseScale;
    const plantModel = {
      mass: physics.mass * massScale,
      inertia: [physics.inertiaX, physics.inertiaY, physics.inertiaZ].map((value) => value * inertiaScale),
      thrustCoefficient: physics.thrustCoefficient * thrustScale,
      torqueCoefficient: physics.torqueCoefficient,
      motorTimeConstant: physics.motorTimeConstant * motorLagScale,
      linearDrag: physics.linearDrag,
      angularDamping: physics.angularDamping,
    };

    const controller = {
      mass_kg: physics.mass,
      arm_length_m: physics.armLength,
      inertia_kg_m2: [physics.inertiaX, physics.inertiaY, physics.inertiaZ],
      thrust_coefficient_n_per_rad_s2: physics.thrustCoefficient,
      torque_coefficient_nm_per_rad_s2: physics.torqueCoefficient,
      max_motor_speed_rad_s: physics.maxMotorSpeed,
      motor_time_constant_s: physics.motorTimeConstant,
      linear_drag_n_s_per_m: physics.linearDrag,
      angular_damping_nm_s_per_rad: physics.angularDamping,
      sample_time_s: configuration.sampleTime,
      horizon: configuration.horizon,
      initial_position_ned_m: initialState.position,
      initial_velocity_ned_m_s: initialState.velocity,
      initial_euler_deg: initialState.attitude,
      initial_body_rates_rad_s: initialState.bodyRates,
      initial_motor_speed_rad_s: initialState.motorSpeeds,
      target_position_ned_m: target,
      target_euler_deg: [0, 0, 0],
      external_force_ned_n: [0, 0, 0],
      q_position: configuration.qPosition,
      q_velocity: configuration.qVelocity,
      q_attitude: configuration.qAttitude,
      q_body_rates: configuration.qBodyRates,
      r_motor: configuration.rMotor,
      r_motor_delta: configuration.rMotorDelta,
      max_velocity_m_s: configuration.maxVelocity,
      max_tilt_deg: configuration.maxTilt,
      max_body_rate_rad_s: configuration.maxBodyRate,
      time_limit_s: configuration.timeLimit,
      max_iterations: configuration.maxIterations,
      warm_start_motor_commands: null,
    };

    try {
      const health = await fetch(apiBase + "/health");
      if (!health.ok) throw new Error("FastAPI 健康检查失败，请确认后端运行在端口 8000。");

      const response = await fetch(apiBase + "/nmpc/quadrotor-sil-rollout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          controller,
          steps: configuration.maxSteps,
          disturbance_force_ned_n: disturbance,
          plant_mass_scale: massScale,
          plant_inertia_scale: inertiaScale,
          plant_thrust_coefficient_scale: thrustScale,
          plant_torque_coefficient_scale: 1,
          plant_motor_time_constant_scale: motorLagScale,
          plant_linear_drag_scale: 1,
          plant_angular_damping_scale: 1,
          sensor_noise_position_std_m: 0.001 * noiseScale,
          sensor_noise_velocity_std_m_s: 0.005 * noiseScale,
          sensor_noise_attitude_std_deg: 0.05 * noiseScale,
          sensor_noise_body_rate_std_rad_s: 0.002 * noiseScale,
          sensor_noise_motor_speed_std_rad_s: 0.5 * noiseScale,
          random_seed: configuration.randomSeed,
        }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        const detail = typeof body?.detail === "string" ? body.detail : "SIL rollout API 返回 " + response.status;
        throw new Error(detail);
      }

      const result = body as SILRolloutResponse;
      const runSamples: ClosedLoopSample[] = result.trace.map((sample) => ({
        step: sample.step,
        time_s: sample.time_s,
        position_ned_m: [...sample.actual_position_ned_m],
        measured_position_ned_m: [...sample.measured_position_ned_m],
        velocity_ned_m_s: [...sample.actual_velocity_ned_m_s],
        attitude_euler_deg: [...sample.actual_attitude_euler_deg],
        body_rates_rad_s: [...sample.actual_body_rates_rad_s],
        motor_speed_rad_s: [...sample.actual_motor_speeds_rad_s],
        motor_commands: sample.first_motor_commands ? [...sample.first_motor_commands] : null,
        solver_status: sample.solver_status,
        solver_time_ms: sample.solver_time_ms,
        objective: sample.objective,
        dynamics_max_residual: sample.dynamics_max_residual,
        decision_bound_max_violation: sample.decision_bound_max_violation,
        control_authorized: sample.control_authorized,
        active_constraints: [...sample.active_constraints],
      }));
      const lastSample = runSamples[runSamples.length - 1] ?? null;
      const finalPosition = [...result.final_position_ned_m];
      const finalDistance = Math.hypot(...result.final_position_error_ned_m);
      const finalSpeed = Math.hypot(...result.final_velocity_ned_m_s);
      const reachedTarget = result.status === "completed" && finalDistance <= 0.05 && finalSpeed <= 0.15;
      const session: ClosedLoopSession = {
        id: "SIL-" + Date.now(),
        createdAt: new Date().toISOString(),
        mode: "SIL",
        status: result.status === "completed" ? "completed" : "infeasible",
        failureMessage: result.status === "completed" ? undefined : result.message,
        modelVersion: { ...activeModel },
        controllerModel: { ...physics },
        plantModel,
        configuration: { ...configuration },
        samples: runSamples,
        summary: {
          steps: result.steps_completed,
          reachedTarget,
          finalPosition,
          finalDistance,
          totalSolverTimeMs: result.total_solver_time_ms,
          maxDynamicsResidual: runSamples.reduce((maximum, sample) => Math.max(maximum, sample.dynamics_max_residual), 0),
          solverFailures: result.solver_failures,
        },
      };

      setSamples(runSamples);
      setSelectedSampleIndex(Math.max(0, runSamples.length - 1));
      setProgress(result.steps_completed);
      setLatestSolver(lastSample);
      setCurrentState(lastSample ? {
        position: [...result.final_position_ned_m],
        velocity: [...result.final_velocity_ned_m_s],
        attitude: [...lastSample.attitude_euler_deg],
        bodyRates: [...lastSample.body_rates_rad_s],
        motorSpeeds: [...lastSample.motor_speed_rad_s],
      } : initialState);
      setLastSession(session);
      if (result.status !== "completed") {
        setError(result.message + " 未授权的控制量没有施加到被控模型。");
      }
      try {
        const savedSessions = saveClosedLoopSession(session);
        setSessions(savedSessions);
        setComparisonSessionIds((previous) => (
          previous[0] && previous[1]
            ? previous
            : [savedSessions[1]?.id ?? "", savedSessions[0]?.id ?? ""]
        ));
        setNotice(
          "实验 " + session.id + " 已保存到当前浏览器。完成 " + result.steps_completed
          + " / " + result.steps_requested + " 个控制周期，最终距离目标 "
          + finalDistance.toFixed(3) + " m。",
        );
      } catch {
        setNotice("实验已运行，但本地存储失败。请立即导出 JSON，避免关闭页面后丢失记录。");
      }
    } catch (cause) {
      const failureMessage = cause instanceof Error ? cause.message : "闭环 SIL 实验失败。";
      setError(failureMessage);
      const failedSession: ClosedLoopSession = {
        id: "SIL-" + Date.now(),
        createdAt: new Date().toISOString(),
        mode: "SIL",
        status: "error",
        failureMessage,
        modelVersion: { ...activeModel },
        controllerModel: { ...physics },
        plantModel,
        configuration: { ...configuration },
        samples: [],
        summary: {
          steps: 0,
          reachedTarget: false,
          finalPosition: [...initialState.position],
          finalDistance: Math.hypot(...target),
          totalSolverTimeMs: 0,
          maxDynamicsResidual: 0,
          solverFailures: 0,
        },
      };
      setLastSession(failedSession);
      setSamples([]);
      setSelectedSampleIndex(0);
      setLatestSolver(null);
      try {
        const savedSessions = saveClosedLoopSession(failedSession);
        setSessions(savedSessions);
        setComparisonSessionIds((previous) => (
          previous[0] && previous[1]
            ? previous
            : [savedSessions[1]?.id ?? "", savedSessions[0]?.id ?? ""]
        ));
        setNotice("异常终止的实验 " + failedSession.id + " 已保存。");
      } catch {
        setNotice("实验异常终止，且本地存储不可用；请检查浏览器存储空间。");
      }
    } finally {
      setBusy(false);
    }
  }

  function resetExperiment() {
    setPhysics(DEFAULT_PHYSICS);
    setConfiguration(DEFAULT_CONFIGURATION);
    setActiveModel(EMPTY_MODEL);
    setCurrentState(createInitialState(DEFAULT_PHYSICS));
    setSamples([]);
    setSelectedSampleIndex(0);
    setLastSession(null);
    setLatestSolver(null);
    setProgress(0);
    setError("");
    setNotice("");
  }

  const loadSession = useCallback((session: ClosedLoopSession) => {
    setLastSession(session);
    setSelectedSampleIndex(Math.max(0, session.samples.length - 1));
    setLatestSolver(session.samples[session.samples.length - 1] ?? null);
    setPhysics({ ...session.controllerModel });
    setConfiguration({ ...session.configuration });
    setActiveModel({ ...session.modelVersion });
    setSamples([...session.samples]);
    const last = session.samples[session.samples.length - 1];
    if (last) {
      setCurrentState({
        position: [...last.position_ned_m],
        velocity: [...last.velocity_ned_m_s],
        attitude: [...last.attitude_euler_deg],
        bodyRates: [...last.body_rates_rad_s],
        motorSpeeds: [...last.motor_speed_rad_s],
      });
    } else {
      setCurrentState(createInitialState(session.controllerModel));
    }
    setNotice("已载入 " + session.id + " 的本地回放。回放数据不会重新运行求解器。");
    setError("");
  }, []);

  useEffect(() => {
    if (!requestedSessionId) return;
    const requestedSession = sessions.find((session) => session.id === requestedSessionId);
    if (!requestedSession) return;
    const frameId = window.requestAnimationFrame(() => {
      loadSession(requestedSession);
      setRequestedSessionId("");
      const url = new URL(window.location.href);
      url.searchParams.delete("session");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [requestedSessionId, sessions, loadSession]);

  function updateComparisonSession(slot: 0 | 1, sessionId: string) {
    setComparisonSessionIds((previous) => {
      const next: [string, string] = [...previous];
      next[slot] = sessionId;
      if (sessionId && next[1 - slot] === sessionId) next[1 - slot] = "";
      return next;
    });
  }

  const comparisonSessions = comparisonSessionIds
    .map((id) => sessions.find((session) => session.id === id))
    .filter((session): session is ClosedLoopSession => Boolean(session));
  const comparisonFirst = comparisonSessions[0] ?? null;
  const comparisonSecond = comparisonSessions[1] ?? null;
  const comparisonPositionData: Data[] = comparisonSessions.flatMap((session, index) => {
    const label = (index === 0 ? "A" : "B") + " · " + session.id;
    const dash = index === 0 ? "solid" : "dash";
    return [
      { type: "scatter", mode: "lines", name: label + " / N", x: session.samples.map((sample) => sample.time_s), y: session.samples.map((sample) => sample.position_ned_m[0]), line: { dash } },
      { type: "scatter", mode: "lines", name: label + " / E", x: session.samples.map((sample) => sample.time_s), y: session.samples.map((sample) => sample.position_ned_m[1]), line: { dash } },
      { type: "scatter", mode: "lines", name: label + " / D", x: session.samples.map((sample) => sample.time_s), y: session.samples.map((sample) => sample.position_ned_m[2]), line: { dash } },
    ];
  });
  const comparisonMeasurementErrorData: Data[] = comparisonSessions.flatMap((session, index) =>
    ["N", "E", "D"].map((axis, axisIndex) => ({
      type: "scatter" as const,
      mode: "lines" as const,
      name: (index === 0 ? "A" : "B") + " · " + axis,
      x: session.samples.map((sample) => sample.time_s),
      y: session.samples.map((sample) => sample.measured_position_ned_m[axisIndex] - sample.position_ned_m[axisIndex]),
      line: { dash: index === 0 ? "solid" as const : "dash" as const },
    })),
  );
  const comparisonMotorData: Data[] = comparisonSessions.flatMap((session, index) =>
    [0, 1, 2, 3].map((motor) => ({
      type: "scatter" as const,
      mode: "lines" as const,
      name: (index === 0 ? "A" : "B") + " · M" + (motor + 1),
      x: session.samples.map((sample) => sample.time_s),
      y: session.samples.map((sample) => sample.motor_commands?.[motor] ?? NaN),
      line: { dash: index === 0 ? "solid" as const : "dash" as const },
    })),
  );
  const comparisonSolverData: Data[] = comparisonSessions.map((session, index) => ({
    type: "scatter",
    mode: "lines+markers",
    name: (index === 0 ? "A" : "B") + " · " + session.id,
    x: session.samples.map((sample) => sample.time_s),
    y: session.samples.map((sample) => sample.solver_time_ms),
    line: { dash: index === 0 ? "solid" : "dash" },
  }));
  const comparisonResidualData: Data[] = comparisonSessions.flatMap((session, index) => {
    const label = index === 0 ? "A" : "B";
    const dash = index === 0 ? "solid" : "dash";
    return [
      { type: "scatter", mode: "lines", name: label + " · 动力学残差", x: session.samples.map((sample) => sample.time_s), y: session.samples.map((sample) => sample.dynamics_max_residual), line: { dash } },
      { type: "scatter", mode: "lines", name: label + " · 决策边界违反", x: session.samples.map((sample) => sample.time_s), y: session.samples.map((sample) => sample.decision_bound_max_violation), line: { dash, shape: "hv" } },
    ];
  });
  const comparisonMetricRows = comparisonFirst && comparisonSecond ? [
    { label: "终点目标误差", first: comparisonFirst.summary.finalDistance, second: comparisonSecond.summary.finalDistance, unit: "m" },
    {
      label: "平均求解耗时",
      first: comparisonFirst.samples.length ? comparisonFirst.samples.reduce((sum, sample) => sum + sample.solver_time_ms, 0) / comparisonFirst.samples.length : 0,
      second: comparisonSecond.samples.length ? comparisonSecond.samples.reduce((sum, sample) => sum + sample.solver_time_ms, 0) / comparisonSecond.samples.length : 0,
      unit: "ms",
    },
    {
      label: "P95 求解耗时",
      first: percentile(comparisonFirst.samples.map((sample) => sample.solver_time_ms), 0.95),
      second: percentile(comparisonSecond.samples.map((sample) => sample.solver_time_ms), 0.95),
      unit: "ms",
    },
    { label: "求解失败次数", first: comparisonFirst.summary.solverFailures, second: comparisonSecond.summary.solverFailures, unit: "次" },
    {
      label: "最大动力学残差",
      first: comparisonFirst.summary.maxDynamicsResidual,
      second: comparisonSecond.summary.maxDynamicsResidual,
      unit: "",
    },
    {
      label: "最大决策边界违反",
      first: comparisonFirst.samples.reduce((maximum, sample) => Math.max(maximum, sample.decision_bound_max_violation), 0),
      second: comparisonSecond.samples.reduce((maximum, sample) => Math.max(maximum, sample.decision_bound_max_violation), 0),
      unit: "",
    },
  ] : [];

  const trajectoryData: Data[] = samples.length > 0 ? [
    {
      type: "scatter3d",
      mode: "lines+markers",
      name: "SIL 被控模型轨迹",
      x: [0, ...samples.map((sample) => sample.position_ned_m[0])],
      y: [0, ...samples.map((sample) => sample.position_ned_m[1])],
      z: [0, ...samples.map((sample) => sample.position_ned_m[2])],
      line: { width: 5 },
      marker: { size: 3 },
    },
    {
      type: "scatter3d",
      mode: "markers",
      name: "目标位置",
      x: [configuration.targetNorth],
      y: [configuration.targetEast],
      z: [configuration.targetDown],
      marker: { size: 6, symbol: "diamond" },
    },
    ...(samples[selectedSampleIndex] ? [{
      type: "scatter3d" as const,
      mode: "markers" as const,
      name: "选中采样点",
      x: [samples[selectedSampleIndex].position_ned_m[0]],
      y: [samples[selectedSampleIndex].position_ned_m[1]],
      z: [samples[selectedSampleIndex].position_ned_m[2]],
      marker: { size: 8, symbol: "circle-open" as const },
    }] : []),
  ] : [];
  const positionData: Data[] = [
    { type: "scatter", mode: "lines", name: "北向 N", x: [0, ...samples.map((sample) => sample.time_s)], y: [0, ...samples.map((sample) => sample.position_ned_m[0])] },
    { type: "scatter", mode: "lines", name: "东向 E", x: [0, ...samples.map((sample) => sample.time_s)], y: [0, ...samples.map((sample) => sample.position_ned_m[1])] },
    { type: "scatter", mode: "lines", name: "地向 D", x: [0, ...samples.map((sample) => sample.time_s)], y: [0, ...samples.map((sample) => sample.position_ned_m[2])] },
    { type: "scatter", mode: "lines", name: "测量北向 N（含噪声）", x: [0, ...samples.map((sample) => sample.time_s)], y: [0, ...samples.map((sample) => sample.measured_position_ned_m[0])], line: { dash: "dot" } },
    { type: "scatter", mode: "lines", name: "测量东向 E（含噪声）", x: [0, ...samples.map((sample) => sample.time_s)], y: [0, ...samples.map((sample) => sample.measured_position_ned_m[1])], line: { dash: "dot" } },
    { type: "scatter", mode: "lines", name: "测量地向 D（含噪声）", x: [0, ...samples.map((sample) => sample.time_s)], y: [0, ...samples.map((sample) => sample.measured_position_ned_m[2])], line: { dash: "dot" } },
    ...(samples[selectedSampleIndex] ? [{
      type: "scatter" as const,
      mode: "markers" as const,
      name: "当前选中周期",
      x: [samples[selectedSampleIndex].time_s],
      y: [samples[selectedSampleIndex].position_ned_m[0]],
      marker: { size: 10, symbol: "circle-open" as const },
    }] : []),
  ];
  const motorData: Data[] = [0, 1, 2, 3].flatMap((motor) => {
    const series: Data[] = [{
      type: "scatter",
      mode: "lines",
      name: "M" + (motor + 1),
      x: [0, ...samples.map((sample) => sample.time_s)],
      y: [samples[0]?.motor_commands?.[motor] ?? NaN, ...samples.map((sample) => sample.motor_commands?.[motor] ?? NaN)],
    }];
    const selected = samples[selectedSampleIndex];
    if (selected?.motor_commands) {
      series.push({
        type: "scatter",
        mode: "markers",
        name: "M" + (motor + 1) + " 选中点",
        showlegend: false,
        x: [selected.time_s],
        y: [selected.motor_commands[motor]],
        marker: { size: 9, symbol: "circle-open" },
      });
    }
    return series;
  });
  const finalDistance = Math.hypot(
    configuration.targetNorth - currentState.position[0],
    configuration.targetEast - currentState.position[1],
    configuration.targetDown - currentState.position[2],
  );
  const selectedSample = samples[selectedSampleIndex] ?? null;
  const latestTime = selectedSample?.time_s ?? 0;

  function selectTimelineSample(index: number) {
    const boundedIndex = Math.max(0, Math.min(samples.length - 1, index));
    const sample = samples[boundedIndex];
    if (!sample) return;
    setSelectedSampleIndex(boundedIndex);
    setLatestSolver(sample);
    setCurrentState({
      position: [...sample.position_ned_m],
      velocity: [...sample.velocity_ned_m_s],
      attitude: [...sample.attitude_euler_deg],
      bodyRates: [...sample.body_rates_rad_s],
      motorSpeeds: [...sample.motor_speed_rad_s],
    });
  }

  return (
    <section className="panel closed-loop-workbench">
      <div className="panel-heading">
        <div><div className="eyebrow">UNIFIED EXPERIMENT / NMPC + SIX-DOF SIL</div><h2>闭环实验控制台</h2></div>
        <span className="tiny-tag">{busy ? "SIL RUNNING" : lastSession ? "最近 " + lastSession.id : "LOCAL SESSION"}</span>
      </div>
      <div className="closed-loop-model-bar">
        <div className="closed-loop-model-current"><span>当前控制器模型</span><strong>{activeModel.id}</strong><small>{activeModel.title || activeModel.source} · {activeModel.validationStatus}</small></div>
        <div className="closed-loop-model-actions">
          <select className="field-select" aria-label="选择控制器模型版本" value={selectedModelId} onChange={(event) => setSelectedModelId(event.target.value)} disabled={busy}>
            <option value="">选择模型库版本</option>
            {modelVersions.filter((model) => model.kind !== "arx-identification").map((model) => (
              <option key={model.id} value={model.id}>{model.id} · {model.kind === "quadrotor-physics" ? "六自由度" : "推进模型"}</option>
            ))}
          </select>
          <button className="ghost-button" onClick={refreshModelVersions} disabled={busy}><RefreshCw size={13} />刷新模型库</button>
          <button className="ghost-button" onClick={loadSelectedModel} disabled={busy || !selectedModelId}><UploadCloud size={14} />载入模型</button>
          <button className="ghost-button" onClick={saveCurrentPhysicsModel} disabled={busy}><Save size={13} />保存当前物理模型</button>
        </div>
      </div>

      {modelVersions.every((model) => model.kind === "arx-identification") && (
        <div className="closed-loop-model-empty">
          模型库暂无可供 NMPC 使用的推进或六自由度模型。请先到 <a href="/models">模型中心</a> 完成推进辨识并保存版本。
        </div>
      )}

      <div className="closed-loop-controls">
        <div className="lab-controls">
          <div className="lab-section-label">01 / NOMINAL CONTROLLER MODEL</div>
          <div className="closed-loop-control-grid">
            <NumberControl id="cl-mass" label="整机质量" value={physics.mass} min={0.3} max={20} step={0.05} unit="kg" onChange={(value) => updatePhysics("mass", value)} />
            <NumberControl id="cl-arm" label="电机臂长" value={physics.armLength} min={0.05} max={0.8} step={0.01} unit="m" onChange={(value) => updatePhysics("armLength", value)} />
            <NumberControl id="cl-kf" label="推力系数 kf" value={physics.thrustCoefficient} min={1e-7} max={1e-4} step={1e-7} onChange={(value) => updatePhysics("thrustCoefficient", value)} />
            <NumberControl id="cl-km" label="反扭矩系数 km" value={physics.torqueCoefficient} min={1e-9} max={1e-5} step={1e-9} onChange={(value) => updatePhysics("torqueCoefficient", value)} />
            <NumberControl id="cl-tau" label="电机时间常数 τm" value={physics.motorTimeConstant} min={0.002} max={1} step={0.001} unit="s" onChange={(value) => updatePhysics("motorTimeConstant", value)} />
            <NumberControl id="cl-max-rpm" label="最大电机角速度" value={physics.maxMotorSpeed} min={101} max={3000} step={10} unit="rad/s" onChange={(value) => updatePhysics("maxMotorSpeed", value)} />
          </div>

          <div className="lab-section-label closed-loop-section-divider">02 / REFERENCE & EXECUTION</div>
          <div className="closed-loop-control-grid">
            <NumberControl id="cl-target-n" label="目标北向 N" value={configuration.targetNorth} min={-20} max={20} step={0.05} unit="m" onChange={(value) => updateConfiguration("targetNorth", value)} />
            <NumberControl id="cl-target-e" label="目标东向 E" value={configuration.targetEast} min={-20} max={20} step={0.05} unit="m" onChange={(value) => updateConfiguration("targetEast", value)} />
            <NumberControl id="cl-target-d" label="目标地向 D" value={configuration.targetDown} min={-20} max={20} step={0.05} unit="m" onChange={(value) => updateConfiguration("targetDown", value)} />
            <NumberControl id="cl-ts" label="控制采样周期 Ts" value={configuration.sampleTime} min={0.005} max={0.02} step={0.001} unit="s" onChange={(value) => updateConfiguration("sampleTime", value)} />
            <NumberControl id="cl-horizon" label="预测步长 N" value={configuration.horizon} min={4} max={15} step={1} onChange={(value) => updateConfiguration("horizon", Math.round(value))} />
            <NumberControl id="cl-steps" label="SIL 控制周期数" value={configuration.maxSteps} min={1} max={10} step={1} onChange={(value) => updateConfiguration("maxSteps", Math.round(value))} />
          </div>

          <div className="lab-section-label closed-loop-section-divider">03 / PLANT MISMATCH & DISTURBANCE</div>
          <div className="closed-loop-control-grid">
            <RangeControl id="cl-mass-mismatch" label="被控模型质量偏差" value={configuration.massMismatchPercent} min={-20} max={20} step={1} unit="%" onChange={(value) => updateConfiguration("massMismatchPercent", value)} />
            <RangeControl id="cl-inertia-mismatch" label="被控模型惯量偏差" value={configuration.inertiaMismatchPercent} min={-20} max={20} step={1} unit="%" onChange={(value) => updateConfiguration("inertiaMismatchPercent", value)} />
            <RangeControl id="cl-kf-mismatch" label="被控模型推力系数偏差" value={configuration.thrustMismatchPercent} min={-20} max={20} step={1} unit="%" onChange={(value) => updateConfiguration("thrustMismatchPercent", value)} />
            <RangeControl id="cl-tau-mismatch" label="被控模型电机滞后偏差" value={configuration.motorLagMismatchPercent} min={-20} max={20} step={1} unit="%" onChange={(value) => updateConfiguration("motorLagMismatchPercent", value)} />
            <RangeControl id="cl-sensor-noise" label="传感器噪声强度" value={configuration.sensorNoiseScale} min={0} max={3} step={0.1} unit="×" onChange={(value) => updateConfiguration("sensorNoiseScale", value)} />
            <NumberControl id="cl-random-seed" label="可复现实验随机种子" value={configuration.randomSeed} min={1} max={999999} step={1} onChange={(value) => updateConfiguration("randomSeed", Math.round(value))} />
            <NumberControl id="cl-force-n" label="外力 N" value={configuration.forceNorth} min={-20} max={20} step={0.1} unit="N" onChange={(value) => updateConfiguration("forceNorth", value)} />
            <NumberControl id="cl-force-e" label="外力 E" value={configuration.forceEast} min={-20} max={20} step={0.1} unit="N" onChange={(value) => updateConfiguration("forceEast", value)} />
            <NumberControl id="cl-force-d" label="外力 D" value={configuration.forceDown} min={-20} max={20} step={0.1} unit="N" onChange={(value) => updateConfiguration("forceDown", value)} />
          </div>

          <details className="quad-nmpc-advanced closed-loop-advanced">
            <summary>高级优化参数与动力学参数</summary>
            <div className="closed-loop-control-grid">
              <NumberControl id="cl-ix" label="惯量 Ix" value={physics.inertiaX} min={0.001} max={2} step={0.001} unit="kg·m²" onChange={(value) => updatePhysics("inertiaX", value)} />
              <NumberControl id="cl-iy" label="惯量 Iy" value={physics.inertiaY} min={0.001} max={2} step={0.001} unit="kg·m²" onChange={(value) => updatePhysics("inertiaY", value)} />
              <NumberControl id="cl-iz" label="惯量 Iz" value={physics.inertiaZ} min={0.001} max={2} step={0.001} unit="kg·m²" onChange={(value) => updatePhysics("inertiaZ", value)} />
              <NumberControl id="cl-drag" label="平动阻尼" value={physics.linearDrag} min={0} max={10} step={0.01} onChange={(value) => updatePhysics("linearDrag", value)} />
              <NumberControl id="cl-damping" label="角速度阻尼" value={physics.angularDamping} min={0} max={1} step={0.001} onChange={(value) => updatePhysics("angularDamping", value)} />
              <NumberControl id="cl-q-position" label="位置权重 Qp" value={configuration.qPosition} min={1} max={10000} step={1} onChange={(value) => updateConfiguration("qPosition", value)} />
              <NumberControl id="cl-q-velocity" label="速度权重 Qv" value={configuration.qVelocity} min={0} max={10000} step={0.1} onChange={(value) => updateConfiguration("qVelocity", value)} />
              <NumberControl id="cl-r-motor" label="电机输入权重 R" value={configuration.rMotor} min={0.001} max={10000} step={0.01} onChange={(value) => updateConfiguration("rMotor", value)} />
              <NumberControl id="cl-r-delta" label="电机变化率权重 RΔ" value={configuration.rMotorDelta} min={0} max={10000} step={0.01} onChange={(value) => updateConfiguration("rMotorDelta", value)} />
              <NumberControl id="cl-max-velocity" label="最大速度" value={configuration.maxVelocity} min={0.2} max={50} step={0.1} unit="m/s" onChange={(value) => updateConfiguration("maxVelocity", value)} />
              <NumberControl id="cl-max-tilt" label="最大倾角" value={configuration.maxTilt} min={5} max={60} step={1} unit="deg" onChange={(value) => updateConfiguration("maxTilt", value)} />
              <NumberControl id="cl-max-rate" label="最大角速度" value={configuration.maxBodyRate} min={0.1} max={20} step={0.1} unit="rad/s" onChange={(value) => updateConfiguration("maxBodyRate", value)} />
              <NumberControl id="cl-time-limit" label="单次求解预算" value={configuration.timeLimit} min={0.06} max={5} step={0.05} unit="s" onChange={(value) => updateConfiguration("timeLimit", value)} />
              <NumberControl id="cl-iterations" label="最大迭代次数" value={configuration.maxIterations} min={5} max={150} step={1} onChange={(value) => updateConfiguration("maxIterations", Math.round(value))} />
            </div>
          </details>

          <div className="button-row closed-loop-actions">
            <button className="primary-button" onClick={runClosedLoop} disabled={busy}><Play size={15} />{busy ? "闭环运行中…" : "运行闭环 SIL 实验"}</button>
            <button className="ghost-button" onClick={resetExperiment} disabled={busy}><RotateCcw size={14} />重置参数</button>
          </div>
          {lastSession && <div className="button-row closed-loop-actions">
            <button className="ghost-button" onClick={() => exportSessionJson(lastSession)}><Download size={13} />导出最近实验 JSON</button>
            <button className="ghost-button" onClick={() => exportSessionCsv(lastSession)}><Save size={13} />导出最近实验 CSV</button>
          </div>}
          {(busy || samples.length > 0) && <div className="closed-loop-progress"><div><span>{busy ? "后端正在执行闭环 SIL 批量仿真" : "已完成控制周期"}</span><strong>{busy ? configuration.maxSteps + " 个周期" : progress + " / " + configuration.maxSteps}</strong></div><div className={busy ? "progress-track closed-loop-indeterminate" : "progress-track"}><span style={busy ? undefined : { width: (progress / configuration.maxSteps * 100) + "%" }} /></div></div>}
          {error && <div className="error-message">{error}</div>}
          {notice && <p className="small-hint closed-loop-notice">{notice}</p>}
        </div>

        <div className="result-panel closed-loop-state-panel">
          <div className="result-title">被控模型当前状态 / SIL</div>
          <div className="quad-nmpc-current-state">
            <div><span>北向位置 N</span><b>{currentState.position[0].toFixed(3)} m</b></div>
            <div><span>东向位置 E</span><b>{currentState.position[1].toFixed(3)} m</b></div>
            <div><span>地向位置 D</span><b>{currentState.position[2].toFixed(3)} m</b></div>
            <div><span>距离目标</span><b>{finalDistance.toFixed(3)} m</b></div>
            <div><span>速度模长</span><b>{Math.hypot(...currentState.velocity).toFixed(3)} m/s</b></div>
            <div><span>仿真时间</span><b>{latestTime.toFixed(3)} s</b></div>
            <div><span>当前 Roll / Pitch</span><b>{currentState.attitude[0].toFixed(2)}° / {currentState.attitude[1].toFixed(2)}°</b></div>
            <div><span>控制周期</span><b>{samples.length}</b></div>
          </div>
          {latestSolver && (
            <>
              <div className="closed-loop-solver-grid">
                <div><span>求解器</span><b>预定义 SLSQP / SQP</b></div>
                <div><span>最近一次状态</span><b>{latestSolver.solver_status}</b></div>
                <div><span>最近一次耗时</span><b>{latestSolver.solver_time_ms.toFixed(2)} ms</b></div>
                <div><span>控制授权</span><b>{latestSolver.control_authorized ? "已授权" : "未授权"}</b></div>
                <div><span>动力学约束残差</span><b>{latestSolver.dynamics_max_residual.toExponential(2)}</b></div>
                <div><span>决策边界最大违规</span><b>{latestSolver.decision_bound_max_violation.toExponential(2)}</b></div>
              </div>
              <div className="quad-nmpc-motors">
                {latestSolver.motor_commands ? latestSolver.motor_commands.map((command, index) => (
                  <div key={index}><span>M{index + 1} 电机指令</span><b>{command.toFixed(4)}</b></div>
                )) : <p className="small-hint">求解器未授权控制量，本周期没有向被控模型施加电机指令。</p>}
              </div>
              <p className="small-hint">活跃约束：{latestSolver.active_constraints.length ? latestSolver.active_constraints.join("、") : "当前无活跃约束"}</p>
            </>
          )}
        </div>
      </div>

      <section className="closed-loop-timeline">
        <div className="panel-heading">
          <div><div className="eyebrow">SAMPLE-BY-SAMPLE REPLAY</div><h3>实验时间轴</h3></div>
          <span className="tiny-tag">{selectedSample ? "k=" + selectedSample.step + " · " + selectedSample.time_s.toFixed(3) + " s" : "等待实验数据"}</span>
        </div>
        {samples.length === 0 ? (
          <div className="closed-loop-timeline-empty">运行闭环实验或从历史记录载入会话后，可逐采样点检查状态、控制量与求解诊断。</div>
        ) : (
          <>
            <div className="closed-loop-timeline-range">
              <span>起点 k{samples[0].step}</span>
              <input
                type="range"
                aria-label="选择实验采样周期"
                min={0}
                max={samples.length - 1}
                step={1}
                value={selectedSampleIndex}
                onChange={(event) => selectTimelineSample(Number(event.target.value))}
              />
              <span>终点 k{samples[samples.length - 1].step}</span>
            </div>
            <div className="closed-loop-timeline-steps" role="group" aria-label="实验采样点">
              {samples.map((sample, index) => (
                <button
                  key={sample.step + "-" + index}
                  type="button"
                  className={selectedSampleIndex === index ? "closed-loop-timeline-step selected" : "closed-loop-timeline-step"}
                  aria-pressed={selectedSampleIndex === index}
                  onClick={() => selectTimelineSample(index)}
                >
                  <strong>k{sample.step}</strong>
                  <small>{sample.time_s.toFixed(3)} s</small>
                  <i className={sample.control_authorized ? "timeline-status authorized" : "timeline-status rejected"} />
                </button>
              ))}
            </div>
            {selectedSample && (
              <div className="closed-loop-timeline-detail">
                <div><span>实际位置 N / E / D</span><strong>{selectedSample.position_ned_m.map((value) => value.toFixed(3)).join(" / ")} m</strong></div>
                <div><span>测量位置 N / E / D</span><strong>{selectedSample.measured_position_ned_m.map((value) => value.toFixed(3)).join(" / ")} m</strong></div>
                <div><span>速度模长</span><strong>{Math.hypot(...selectedSample.velocity_ned_m_s).toFixed(3)} m/s</strong></div>
                <div><span>求解 / 授权</span><strong>{selectedSample.solver_status} · {selectedSample.control_authorized ? "已授权" : "未授权"}</strong></div>
              </div>
            )}
          </>
        )}
      </section>

      <div className="closed-loop-evidence-note">
        <strong>验证边界</strong>
        <span>后端在每个采样点加入可复现的传感器噪声，再运行 NMPC；只有获得控制授权的首个电机指令才会施加到独立参数配置的六自由度 SIL 被控模型。外力只施加到被控模型，控制器不知道该扰动。两侧共用当前 RK4 物理方程实现，但可设置质量、惯量、推力系数和电机滞后失配。该工作台只运行软件仿真，不连接真实飞控硬件；结果用于理解闭环控制、模型失配、噪声与扰动的影响。</span>
      </div>

      <div className="closed-loop-chart-grid">
        <section className="chart-card closed-loop-trajectory-card">
          <div className="chart-card-heading"><strong>三维闭环轨迹</strong><span>NED · m</span></div>
          <Plot data={trajectoryData} layout={{
            ...BASE_LAYOUT,
            height: 330,
            margin: { l: 0, r: 0, t: 4, b: 4 },
            showlegend: true,
            scene: {
              aspectmode: "data",
              xaxis: { title: { text: "北 N (m)" }, gridcolor: "#243247", backgroundcolor: "#111c2a", color: "#9aabc0" },
              yaxis: { title: { text: "东 E (m)" }, gridcolor: "#243247", backgroundcolor: "#111c2a", color: "#9aabc0" },
              zaxis: { title: { text: "地 D (m)" }, gridcolor: "#243247", backgroundcolor: "#111c2a", color: "#9aabc0", autorange: "reversed" },
              bgcolor: "#111c2a",
            },
          }} config={{ displayModeBar: true, displaylogo: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
        </section>
        <section className="chart-card">
          <div className="chart-card-heading"><strong>位置闭环响应</strong><span>N / E / D · m</span></div>
          <Plot data={positionData} layout={{ ...BASE_LAYOUT, yaxis: { ...BASE_LAYOUT.yaxis, title: { text: "位置 (m)" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
        </section>
        <section className="chart-card">
          <div className="chart-card-heading"><strong>四电机控制指令</strong><span>归一化 · 0–1</span></div>
          <Plot data={motorData} layout={{ ...BASE_LAYOUT, yaxis: { ...BASE_LAYOUT.yaxis, title: { text: "电机指令" }, range: [0, 1] } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
        </section>
      </div>

      <section className="closed-loop-history">
        <div className="panel-heading"><div><div className="eyebrow">LOCAL SESSION REGISTRY</div><h3>闭环实验记录</h3></div><span className="tiny-tag">{sessions.length} 条本地记录</span></div>
        {sessions.length === 0 ? (
          <div className="registry-empty"><History size={20} /><strong>暂无闭环实验记录</strong><p>运行一次闭环 SIL 实验后，系统会自动保存模型版本、参数、状态轨迹和求解器诊断。</p></div>
        ) : (
          <div className="closed-loop-session-list">
            {sessions.map((session) => (
              <div className="closed-loop-session-row" key={session.id}>
                <div><strong>{session.id}</strong><small>{new Date(session.createdAt).toLocaleString()} · {session.modelVersion.id}</small><span className="tiny-tag">{session.status === "completed" ? "完成" : session.status === "stopped" ? "手动停止" : session.status === "infeasible" ? "不可行" : "异常终止"}</span>{session.failureMessage && <small>{session.failureMessage}</small>}</div>
                <div className="closed-loop-session-metrics"><span>{session.summary.steps} 周期</span><span>终点误差 {session.summary.finalDistance.toFixed(3)} m</span><span>{session.summary.totalSolverTimeMs.toFixed(1)} ms 求解累计</span><span>{session.summary.solverFailures} 次求解失败</span></div>
                <div className="closed-loop-session-actions">
                  <button className="ghost-button" onClick={() => loadSession(session)}><History size={12} />回放</button>
                  <button className="icon-button" title="导出 JSON" aria-label={"导出 " + session.id} onClick={() => exportSessionJson(session)}><Download size={13} /></button>
                  <button className="icon-button" title="导出 CSV" aria-label={"导出 " + session.id + " CSV"} onClick={() => exportSessionCsv(session)}><Save size={13} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="closed-loop-comparison">
        <div className="panel-heading">
          <div><div className="eyebrow">CROSS-SESSION ANALYSIS</div><h3>跨实验对比</h3></div>
          <span className="tiny-tag">{comparisonFirst && comparisonSecond ? "A / B 已选定" : "选择两次实验"}</span>
        </div>
        <div className="closed-loop-comparison-selectors">
          <label>
            <span>实验 A · 基准</span>
            <select className="field-select" aria-label="选择对比实验 A" value={comparisonSessionIds[0]} onChange={(event) => updateComparisonSession(0, event.target.value)}>
              <option value="">选择基准实验</option>
              {sessions.map((session) => <option key={session.id} value={session.id}>{session.id} · {session.modelVersion.id}</option>)}
            </select>
          </label>
          <label>
            <span>实验 B · 对照</span>
            <select className="field-select" aria-label="选择对比实验 B" value={comparisonSessionIds[1]} onChange={(event) => updateComparisonSession(1, event.target.value)}>
              <option value="">选择对照实验</option>
              {sessions.map((session) => <option key={session.id} value={session.id}>{session.id} · {session.modelVersion.id}</option>)}
            </select>
          </label>
        </div>
        {comparisonFirst && comparisonSecond ? (
          <>
            <div className="closed-loop-comparison-meta">
              <span>A：{comparisonFirst.modelVersion.id} · Ts {comparisonFirst.configuration.sampleTime} s · N {comparisonFirst.configuration.horizon} · 目标 ({comparisonFirst.configuration.targetNorth}, {comparisonFirst.configuration.targetEast}, {comparisonFirst.configuration.targetDown}) m</span>
              <span>B：{comparisonSecond.modelVersion.id} · Ts {comparisonSecond.configuration.sampleTime} s · N {comparisonSecond.configuration.horizon} · 目标 ({comparisonSecond.configuration.targetNorth}, {comparisonSecond.configuration.targetEast}, {comparisonSecond.configuration.targetDown}) m</span>
              <span>A：{comparisonFirst.status} / {comparisonFirst.summary.reachedTarget ? "达到目标判据" : "未达到目标判据"} · B：{comparisonSecond.status} / {comparisonSecond.summary.reachedTarget ? "达到目标判据" : "未达到目标判据"}</span>
              <span>横轴统一使用各实验从启动时刻起算的真实 elapsed time；不同采样周期保留原始采样点，不做插值伪造。</span>
            </div>
            <div className="closed-loop-comparison-grid">
              <section className="chart-card">
                <div className="chart-card-heading"><strong>位置响应对比</strong><span>N / E / D · m</span></div>
                <Plot data={comparisonPositionData} layout={{ ...BASE_LAYOUT, showlegend: true, xaxis: { ...BASE_LAYOUT.xaxis, title: { text: "经过时间 (s)" } }, yaxis: { ...BASE_LAYOUT.yaxis, title: { text: "位置 (m)" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
              </section>
              <section className="chart-card">
                <div className="chart-card-heading"><strong>传感器位置测量误差</strong><span>测量值 − 实际值 · m</span></div>
                <Plot data={comparisonMeasurementErrorData} layout={{ ...BASE_LAYOUT, showlegend: true, xaxis: { ...BASE_LAYOUT.xaxis, title: { text: "经过时间 (s)" } }, yaxis: { ...BASE_LAYOUT.yaxis, title: { text: "测量误差 (m)" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
              </section>
              <section className="chart-card">
                <div className="chart-card-heading"><strong>四电机指令对比</strong><span>归一化 · 0–1</span></div>
                <Plot data={comparisonMotorData} layout={{ ...BASE_LAYOUT, showlegend: true, xaxis: { ...BASE_LAYOUT.xaxis, title: { text: "经过时间 (s)" } }, yaxis: { ...BASE_LAYOUT.yaxis, title: { text: "电机指令" }, range: [0, 1] } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
              </section>
              <section className="chart-card">
                <div className="chart-card-heading"><strong>NMPC 求解耗时对比</strong><span>ms / sample</span></div>
                <Plot data={comparisonSolverData} layout={{ ...BASE_LAYOUT, showlegend: true, xaxis: { ...BASE_LAYOUT.xaxis, title: { text: "经过时间 (s)" } }, yaxis: { ...BASE_LAYOUT.yaxis, title: { text: "求解耗时 (ms)" }, rangemode: "tozero" } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
              </section>
              <section className="chart-card">
                <div className="chart-card-heading"><strong>动力学与约束残差</strong><span>每个控制周期</span></div>
                <Plot data={comparisonResidualData} layout={{ ...BASE_LAYOUT, showlegend: true, xaxis: { ...BASE_LAYOUT.xaxis, title: { text: "经过时间 (s)" } }, yaxis: { ...BASE_LAYOUT.yaxis, title: { text: "残差" }, rangemode: "tozero" } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
              </section>
            </div>
            <div className="table-wrap closed-loop-comparison-table">
              <table className="comparison-table">
                <thead><tr><th>指标</th><th>实验 A</th><th>实验 B</th><th>差值（B − A）</th></tr></thead>
                <tbody>
                  {comparisonMetricRows.map((row) => (
                    <tr key={row.label}>
                      <td>{row.label}</td>
                      <td className="mono-cell">{row.first.toFixed(5)} {row.unit}</td>
                      <td className="mono-cell">{row.second.toFixed(5)} {row.unit}</td>
                      <td className="mono-cell">{(row.second - row.first).toFixed(5)} {row.unit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="closed-loop-comparison-empty">
            {sessions.length < 2
              ? "至少保存两次闭环实验后，才能进行跨实验对比。"
              : "请选择两次不同的实验。系统按实际 elapsed time 叠加曲线，不会把不同采样频率的数据强行按样本序号对齐。"}
          </div>
        )}
      </section>
    </section>
  );
}
