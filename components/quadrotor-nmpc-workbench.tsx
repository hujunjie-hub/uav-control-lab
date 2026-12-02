"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import type { Data, Layout } from "plotly.js";
import { SimulationTimeline } from "@/components/simulation-timeline";
import { Activity, Download, Play, RotateCcw, StepForward } from "lucide-react";

const Plot = dynamic(() => import("react-plotly.js"), {
  ssr: false,
  loading: () => <div className="chart-loading">正在载入 NMPC 预测轨迹…</div>,
});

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
  horizon: number;
  targetNorth: number;
  targetEast: number;
  targetDown: number;
  qPosition: number;
  qVelocity: number;
  qAttitude: number;
  qBodyRates: number;
  rMotor: number;
  rMotorDelta: number;
  maxVelocity: number;
  maxTilt: number;
  maxBodyRate: number;
  timeLimit: number;
  maxIterations: number;
};

type CurrentState = {
  position: number[];
  velocity: number[];
  attitude: number[];
  bodyRates: number[];
  motorSpeeds: number[];
};

type SILRolloutResponse = {
  status: string;
  steps_requested: number;
  steps_completed: number;
  solver_failures: number;
  total_solver_time_ms: number;
  mean_solver_time_ms: number;
  mean_solver_iterations: number;
  warm_start_cycles: number;
  position_prediction_rmse_m: number | null;
  position_prediction_max_error_m: number | null;
  velocity_prediction_rmse_m_s: number | null;
  final_position_ned_m: number[];
  final_velocity_ned_m_s: number[];
  final_position_error_ned_m: number[];
  trace: {
    step: number;
    time_s: number;
    actual_position_ned_m: number[];
    measured_position_ned_m: number[];
    actual_velocity_ned_m_s: number[];
    actual_attitude_euler_deg: number[];
    actual_motor_speeds_rad_s: number[];
    first_motor_commands: number[] | null;
    predicted_position_ned_m: number[] | null;
    position_prediction_error_ned_m: number[] | null;
    predicted_velocity_ned_m_s: number[] | null;
    velocity_prediction_error_ned_m_s: number[] | null;
    solver_status: string;
    solver_time_ms: number;
    iterations: number;
    warm_start_used: boolean;
    dynamics_max_residual: number;
    control_authorized: boolean;
  }[];
  message: string;
};

type SILBenchmarkResponse = {
  cold_start: SILRolloutResponse;
  warm_start: SILRolloutResponse;
  summary: {
    cold_mean_solver_time_ms: number;
    warm_mean_solver_time_ms: number;
    cold_mean_solver_iterations: number;
    warm_mean_solver_iterations: number;
    solver_time_reduction_percent: number | null;
    iteration_reduction_percent: number | null;
    cold_position_prediction_rmse_m: number | null;
    warm_position_prediction_rmse_m: number | null;
    cold_final_position_error_norm_m: number;
    warm_final_position_error_norm_m: number;
    cold_steps_completed: number;
    warm_steps_completed: number;
    note: string;
  };
};

type PlantTruthOverride = {
  mass: number;
  inertia: number[];
  thrustCoefficient: number;
  torqueCoefficient: number;
  motorTimeConstant: number;
  linearDrag: number;
  angularDamping: number;
};

type FlightDynamicsIdentificationResponse = {
  status: string;
  identifiable: boolean;
  safe_to_apply: boolean;
  samples: number;
  sample_time_s: number;
  estimated_parameters: {
    mass_kg: number;
    inertia_kg_m2: number[];
    linear_drag_n_s_per_m: number;
    angular_damping_nm_s_per_rad: number;
    motor_time_constant_s: number;
  } | null;
  truth_parameters: {
    mass_kg: number;
    inertia_kg_m2: number[];
    thrust_coefficient_n_per_rad_s2: number;
    torque_coefficient_nm_per_rad_s2: number;
    motor_time_constant_s: number;
    linear_drag_n_s_per_m: number;
    angular_damping_nm_s_per_rad: number;
  };
  parameter_std: {
    mass_kg: number;
    inertia_kg_m2: number[];
    linear_drag_n_s_per_m: number;
    angular_damping_nm_s_per_rad: number;
    motor_time_constant_s: number;
  } | null;
  diagnostics: {
    translational_rmse_m_s2: number;
    translational_r2: number;
    translational_condition_number: number;
    angular_torque_rmse_nm: number;
    angular_r2: number;
    angular_condition_number: number;
    motor_speed_rmse_rad_s: number;
    motor_speed_r2: number;
    motor_condition_number: number;
    motor_excitation_rms_rad_s: number;
    maximum_tilt_deg: number;
  };
  convergence: {
    sample_count: number;
    time_s: number;
    mass_kg: number | null;
    inertia_kg_m2: number[] | null;
    linear_drag_n_s_per_m: number | null;
    angular_damping_nm_s_per_rad: number | null;
    motor_time_constant_s: number | null;
  }[];
  trace: {
    time_s: number;
    position_ned_m: number[];
    attitude_euler_deg: number[];
    body_rates_rad_s: number[];
    motor_commands: number[];
  }[];
  calibration_note: string;
  warnings: string[];
  message: string;
};

type NMPCResponse = {
  status: string;
  feasible: boolean;
  control_authorized: boolean;
  fallback_action: string;
  solver_deadline_reached: boolean;
  solver_message: string;
  solver_name: string;
  solver_time_ms: number;
  iterations: number;
  objective: number | null;
  warm_start_used: boolean;
  dynamics_max_residual: number;
  decision_bound_max_violation: number;
  max_predicted_velocity_m_s: number;
  peak_tilt_deg: number;
  first_motor_commands: number[] | null;
  control_sequence: number[][];
  predicted_positions_ned_m: number[][];
  predicted_velocities_ned_m_s: number[][];
  predicted_attitude_euler_deg: number[][];
  predicted_body_rates_rad_s: number[][];
  predicted_motor_speeds_rad_s: number[][];
  active_constraints: string[];
  message: string;
};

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
  sampleTime: 0.02,
  horizon: 10,
  targetNorth: 0.1,
  targetEast: 0,
  targetDown: 0,
  qPosition: 100,
  qVelocity: 1,
  qAttitude: 4,
  qBodyRates: 0.5,
  rMotor: 0.05,
  rMotorDelta: 0.2,
  maxVelocity: 5,
  maxTilt: 25,
  maxBodyRate: 4,
  timeLimit: 5,
  maxIterations: 20,
};

const IDENTIFIED_PARAMETERS_STORAGE_KEY = "uav-control-lab:quadrotor-identified-parameters:v1";
const MOTOR_LABELS = ["M1 前右", "M2 后右", "M3 后左", "M4 前左"];

function createInitialState(config: Config): CurrentState {
  const hoverSpeed = Math.sqrt(
    config.mass * 9.80665 / (4 * config.thrustCoefficient),
  );
  return {
    position: [0, 0, 0],
    velocity: [0, 0, 0],
    attitude: [0, 0, 0],
    bodyRates: [0, 0, 0],
    motorSpeeds: [hoverSpeed, hoverSpeed, hoverSpeed, hoverSpeed],
  };
}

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

function NumberControl({
  id, label, value, min, max, step, onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="lab-field">
      <div className="control-row"><label htmlFor={id}>{label}</label></div>
      <input id={id} className="field-number" type="number" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Math.min(max, Math.max(min, Number(event.target.value) || 0)))} />
    </div>
  );
}

const chartLayout: Partial<Layout> = {
  autosize: true,
  height: 320,
  margin: { l: 0, r: 0, t: 6, b: 6 },
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor: "rgba(0,0,0,0)",
  font: { color: "#9aabc0", family: "Manrope, sans-serif", size: 10 },
  showlegend: true,
  legend: { orientation: "h", y: -0.1, font: { size: 9 } },
  scene: {
    aspectmode: "data",
    xaxis: { title: { text: "北 N (m)" }, gridcolor: "#243247", backgroundcolor: "#111c2a", color: "#9aabc0" },
    yaxis: { title: { text: "东 E (m)" }, gridcolor: "#243247", backgroundcolor: "#111c2a", color: "#9aabc0" },
    zaxis: { title: { text: "地 D (m)" }, gridcolor: "#243247", backgroundcolor: "#111c2a", color: "#9aabc0", autorange: "reversed" },
    bgcolor: "#111c2a",
  },
};

const lineChartLayout: Partial<Layout> = {
  ...chartLayout,
  height: 230,
  scene: undefined,
  xaxis: { title: { text: "采样步" }, gridcolor: "#243247", color: "#9aabc0" },
  yaxis: { title: { text: "误差 / 耗时" }, gridcolor: "#243247", color: "#9aabc0", rangemode: "tozero" },
};

export function QuadrotorNMPCWorkbench() {
  const [config, setConfig] = useState<Config>(DEFAULT_CONFIG);
  const [currentState, setCurrentState] = useState<CurrentState>(() => createInitialState(DEFAULT_CONFIG));
  const [warmStart, setWarmStart] = useState<number[][] | null>(null);
  const [enforceSampleDeadline, setEnforceSampleDeadline] = useState(false);
  const [result, setResult] = useState<NMPCResponse | null>(null);
  const [predictionIndex, setPredictionIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [silSteps, setSilSteps] = useState(3);
  const [silDisturbance, setSilDisturbance] = useState(0.05);
  const [silBusy, setSilBusy] = useState(false);
  const [silError, setSilError] = useState("");
  const [silResult, setSilResult] = useState<SILRolloutResponse | null>(null);
  const [silBenchmarkBusy, setSilBenchmarkBusy] = useState(false);
  const [silBenchmarkError, setSilBenchmarkError] = useState("");
  const [silBenchmarkResult, setSilBenchmarkResult] = useState<SILBenchmarkResponse | null>(null);
  const [modelUpdateBaseline, setModelUpdateBaseline] = useState<SILBenchmarkResponse | null>(null);
  const [modelUpdateAfter, setModelUpdateAfter] = useState<SILBenchmarkResponse | null>(null);
  const [flightIdSamples, setFlightIdSamples] = useState(400);
  const [flightIdVelocityNoise, setFlightIdVelocityNoise] = useState(0.0005);
  const [flightIdAttitudeNoise, setFlightIdAttitudeNoise] = useState(0.02);
  const [flightIdBodyRateNoise, setFlightIdBodyRateNoise] = useState(0.0005);
  const [flightIdMotorNoise, setFlightIdMotorNoise] = useState(0.1);
  const [flightIdBusy, setFlightIdBusy] = useState(false);
  const [flightIdError, setFlightIdError] = useState("");
  const [flightIdResult, setFlightIdResult] = useState<FlightDynamicsIdentificationResponse | null>(null);
  const [plantTruthOverride, setPlantTruthOverride] = useState<PlantTruthOverride | null>(null);
  const [plantMassScale, setPlantMassScale] = useState(1.02);
  const [plantInertiaScale, setPlantInertiaScale] = useState(1.03);
  const [plantThrustScale, setPlantThrustScale] = useState(0.98);
  const [plantTorqueScale, setPlantTorqueScale] = useState(1.0);
  const [plantMotorTimeScale, setPlantMotorTimeScale] = useState(1.1);
  const [plantLinearDragScale, setPlantLinearDragScale] = useState(1.1);
  const [plantAngularDampingScale, setPlantAngularDampingScale] = useState(1.0);
  const [sensorPositionNoise, setSensorPositionNoise] = useState(0.001);
  const [sensorVelocityNoise, setSensorVelocityNoise] = useState(0.005);
  const [sensorAttitudeNoise, setSensorAttitudeNoise] = useState(0.05);
  const [sensorBodyRateNoise, setSensorBodyRateNoise] = useState(0.002);
  const [sensorMotorSpeedNoise, setSensorMotorSpeedNoise] = useState(0.5);

  function updateConfig<K extends keyof Config>(key: K, value: Config[K]) {
    setConfig((previous) => ({ ...previous, [key]: value }));
    setWarmStart(null);
    setResult(null);
    setError("");
    setNotice("");
    setSilError("");
    setSilResult(null);
    setSilBenchmarkError("");
    setSilBenchmarkResult(null);
    setFlightIdError("");
    setFlightIdResult(null);
    setModelUpdateBaseline(null);
    setModelUpdateAfter(null);
  }

  function loadIdentifiedParameters() {
    try {
      const raw = window.localStorage.getItem(IDENTIFIED_PARAMETERS_STORAGE_KEY);
      if (!raw) {
        setNotice("当前浏览器没有已保存的推进系统辨识参数。");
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
        throw new Error("辨识参数文件格式无效。");
      }
      const next = {
        ...config,
        thrustCoefficient: parameters.thrustCoefficient as number,
        torqueCoefficient: parameters.torqueCoefficient as number,
        motorTimeConstant: parameters.motorTimeConstant as number,
      };
      setConfig(next);
      setCurrentState(createInitialState(next));
      setWarmStart(null);
      setResult(null);
      setSilResult(null);
      setSilBenchmarkResult(null);
      setSilError("");
      setSilBenchmarkError("");
      setFlightIdError("");
      setFlightIdResult(null);
      setModelUpdateBaseline(null);
      setModelUpdateAfter(null);
      setNotice(
        "已载入 " + (draft.id ?? "辨识记录")
        + (draft.validationStatus === "synthetic-only"
          ? "。参数来自合成数据，仅用于算法演示。"
          : "。参数来自导入测量数据，独立验证前仅用于教学仿真。"),
      );
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "读取辨识参数失败。");
    }
  }

  function buildControllerPayload() {
    return {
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
      horizon: config.horizon,
      initial_position_ned_m: currentState.position,
      initial_velocity_ned_m_s: currentState.velocity,
      initial_euler_deg: currentState.attitude,
      initial_body_rates_rad_s: currentState.bodyRates,
      initial_motor_speed_rad_s: currentState.motorSpeeds,
      target_position_ned_m: [config.targetNorth, config.targetEast, config.targetDown],
      target_euler_deg: [0, 0, 0],
      q_position: config.qPosition,
      q_velocity: config.qVelocity,
      q_attitude: config.qAttitude,
      q_body_rates: config.qBodyRates,
      r_motor: config.rMotor,
      r_motor_delta: config.rMotorDelta,
      max_velocity_m_s: config.maxVelocity,
      max_tilt_deg: config.maxTilt,
      max_body_rate_rad_s: config.maxBodyRate,
      time_limit_s: enforceSampleDeadline ? Math.min(config.timeLimit, config.sampleTime) : config.timeLimit,
      max_iterations: config.maxIterations,
      warm_start_motor_commands: warmStart,
    };
  }

  function invalidateSilResults() {
    setSilResult(null);
    setSilBenchmarkResult(null);
    setSilError("");
    setSilBenchmarkError("");
    setFlightIdResult(null);
    setFlightIdError("");
    setModelUpdateBaseline(null);
    setModelUpdateAfter(null);
  }

  function buildSilRequest(
    useWarmStart: boolean,
    initialWarmStart: number[][] | null,
    freshInitialState = false,
  ) {
    const initialState = freshInitialState ? createInitialState(config) : currentState;
    return {
      controller: {
        ...buildControllerPayload(),
        initial_position_ned_m: initialState.position,
        initial_velocity_ned_m_s: initialState.velocity,
        initial_euler_deg: initialState.attitude,
        initial_body_rates_rad_s: initialState.bodyRates,
        initial_motor_speed_rad_s: freshInitialState ? null : initialState.motorSpeeds,
        warm_start_motor_commands: initialWarmStart,
      },
      steps: silSteps,
      use_warm_start: useWarmStart,
      disturbance_force_ned_n: [silDisturbance, 0, 0],
      plant_mass_scale: plantMassScale,
      plant_inertia_scale: plantInertiaScale,
      plant_thrust_coefficient_scale: plantThrustScale,
      plant_torque_coefficient_scale: plantTorqueScale,
      plant_motor_time_constant_scale: plantMotorTimeScale,
      plant_linear_drag_scale: plantLinearDragScale,
      plant_angular_damping_scale: plantAngularDampingScale,
      plant_mass_kg_override: plantTruthOverride?.mass,
      plant_inertia_kg_m2_override: plantTruthOverride?.inertia,
      plant_thrust_coefficient_n_per_rad_s2_override: plantTruthOverride?.thrustCoefficient,
      plant_torque_coefficient_nm_per_rad_s2_override: plantTruthOverride?.torqueCoefficient,
      plant_motor_time_constant_s_override: plantTruthOverride?.motorTimeConstant,
      plant_linear_drag_n_s_per_m_override: plantTruthOverride?.linearDrag,
      plant_angular_damping_nm_s_per_rad_override: plantTruthOverride?.angularDamping,
      sensor_noise_position_std_m: sensorPositionNoise,
      sensor_noise_velocity_std_m_s: flightIdVelocityNoise,
      sensor_noise_attitude_std_deg: flightIdAttitudeNoise,
      sensor_noise_body_rate_std_rad_s: flightIdBodyRateNoise,
      sensor_noise_motor_speed_std_rad_s: flightIdMotorNoise,
      random_seed: 42,
    };
  }

  async function solve() {
    setBusy(true);
    setError("");
    setNotice("");
    setResult(null);
    try {
      const base = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1";
      const response = await fetch(base + "/nmpc/quadrotor-position", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildControllerPayload()),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(typeof body?.detail === "string" ? body.detail : "NMPC API 返回 " + response.status);
      }
      setResult(body as NMPCResponse);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "四旋翼 NMPC 求解失败");
    } finally {
      setBusy(false);
    }
  }

  function buildFlightDynamicsIdentificationRequest() {
    return {
      controller: {
        ...buildControllerPayload(),
        warm_start_motor_commands: null,
      },
      samples: flightIdSamples,
      random_seed: 42,
      plant_mass_scale: plantMassScale,
      plant_inertia_scale: plantInertiaScale,
      plant_thrust_coefficient_scale: plantThrustScale,
      plant_torque_coefficient_scale: plantTorqueScale,
      plant_motor_time_constant_scale: plantMotorTimeScale,
      plant_linear_drag_scale: plantLinearDragScale,
      plant_angular_damping_scale: plantAngularDampingScale,
      plant_mass_kg_override: plantTruthOverride?.mass,
      plant_inertia_kg_m2_override: plantTruthOverride?.inertia,
      plant_thrust_coefficient_n_per_rad_s2_override: plantTruthOverride?.thrustCoefficient,
      plant_torque_coefficient_nm_per_rad_s2_override: plantTruthOverride?.torqueCoefficient,
      plant_motor_time_constant_s_override: plantTruthOverride?.motorTimeConstant,
      plant_linear_drag_n_s_per_m_override: plantTruthOverride?.linearDrag,
      plant_angular_damping_nm_s_per_rad_override: plantTruthOverride?.angularDamping,
      sensor_noise_velocity_std_m_s: sensorVelocityNoise,
      sensor_noise_attitude_std_deg: sensorAttitudeNoise,
      sensor_noise_body_rate_std_rad_s: sensorBodyRateNoise,
      sensor_noise_motor_speed_std_rad_s: sensorMotorSpeedNoise,
    };
  }

  async function runFlightDynamicsIdentification() {
    setFlightIdBusy(true);
    setFlightIdError("");
    setFlightIdResult(null);
    try {
      const base = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1";
      const response = await fetch(base + "/identification/quadrotor-flight-dynamics-sil", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildFlightDynamicsIdentificationRequest()),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(typeof body?.detail === "string" ? body.detail : "飞行动力学辨识 API 返回 " + response.status);
      }
      setFlightIdResult(body as FlightDynamicsIdentificationResponse);
    } catch (cause) {
      setFlightIdError(cause instanceof Error ? cause.message : "飞行动力学 RLS 辨识失败");
    } finally {
      setFlightIdBusy(false);
    }
  }

  function applyFlightDynamicsIdentification() {
    const estimate = flightIdResult?.estimated_parameters;
    if (!flightIdResult?.safe_to_apply || !estimate) return;
    const physicalPlant: PlantTruthOverride = plantTruthOverride ?? {
      mass: config.mass * plantMassScale,
      inertia: [
        config.inertiaX * plantInertiaScale,
        config.inertiaY * plantInertiaScale,
        config.inertiaZ * plantInertiaScale,
      ],
      thrustCoefficient: config.thrustCoefficient * plantThrustScale,
      torqueCoefficient: config.torqueCoefficient * plantTorqueScale,
      motorTimeConstant: config.motorTimeConstant * plantMotorTimeScale,
      linearDrag: config.linearDrag * plantLinearDragScale,
      angularDamping: config.angularDamping * plantAngularDampingScale,
    };
    const nextConfig: Config = {
      ...config,
      mass: estimate.mass_kg,
      inertiaX: estimate.inertia_kg_m2[0],
      inertiaY: estimate.inertia_kg_m2[1],
      inertiaZ: estimate.inertia_kg_m2[2],
      motorTimeConstant: estimate.motor_time_constant_s,
      linearDrag: estimate.linear_drag_n_s_per_m,
      angularDamping: estimate.angular_damping_nm_s_per_rad,
    };
    setModelUpdateBaseline(silBenchmarkResult);
    setModelUpdateAfter(null);
    setPlantTruthOverride(physicalPlant);
    setPlantMassScale(Math.min(1.5, Math.max(0.5, physicalPlant.mass / nextConfig.mass)));
    setPlantInertiaScale(Math.min(1.5, Math.max(0.5, (
      physicalPlant.inertia[0] / nextConfig.inertiaX
      + physicalPlant.inertia[1] / nextConfig.inertiaY
      + physicalPlant.inertia[2] / nextConfig.inertiaZ
    ) / 3)));
    setPlantThrustScale(physicalPlant.thrustCoefficient / nextConfig.thrustCoefficient);
    setPlantTorqueScale(physicalPlant.torqueCoefficient / nextConfig.torqueCoefficient);
    setPlantMotorTimeScale(Math.min(1.5, Math.max(0.5, physicalPlant.motorTimeConstant / nextConfig.motorTimeConstant)));
    setPlantLinearDragScale(Math.min(1.5, Math.max(0.5, physicalPlant.linearDrag / Math.max(nextConfig.linearDrag, 1e-9))));
    setPlantAngularDampingScale(Math.min(1.5, Math.max(0.5, physicalPlant.angularDamping / Math.max(nextConfig.angularDamping, 1e-9))));
    setConfig(nextConfig);
    setCurrentState(createInitialState(nextConfig));
    setWarmStart(null);
    setResult(null);
    setError("");
    setSilResult(null);
    setSilBenchmarkResult(null);
    setNotice("已将通过质量门槛的 RLS 参数应用到 NMPC 控制模型。被控对象的绝对物理参数已锁定，因此更新前后仍是同一个仿真对象；kf/km 保持已标定值不变。");
  }

  async function runClosedLoopSIL() {
    setSilBusy(true);
    setSilError("");
    setSilResult(null);
    setSilBenchmarkResult(null);
    setSilBenchmarkError("");
    try {
      const base = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1";
      const response = await fetch(base + "/nmpc/quadrotor-sil-rollout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildSilRequest(true, warmStart)),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(typeof body?.detail === "string" ? body.detail : "SIL rollout API 返回 " + response.status);
      }
      setSilResult(body as SILRolloutResponse);
    } catch (cause) {
      setSilError(cause instanceof Error ? cause.message : "闭环 SIL 仿真失败");
    } finally {
      setSilBusy(false);
    }
  }

  async function runClosedLoopBenchmark() {
    setSilBenchmarkBusy(true);
    setSilBenchmarkError("");
    setSilBenchmarkResult(null);
    setSilResult(null);
    setSilError("");
    try {
      const base = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1";
      const response = await fetch(base + "/nmpc/quadrotor-sil-benchmark", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildSilRequest(true, null, true)),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(typeof body?.detail === "string" ? body.detail : "SIL benchmark API 返回 " + response.status);
      }
      const benchmarkResult = body as SILBenchmarkResponse;
      setSilBenchmarkResult(benchmarkResult);
      if (modelUpdateBaseline) setModelUpdateAfter(benchmarkResult);
    } catch (cause) {
      setSilBenchmarkError(cause instanceof Error ? cause.message : "冷启动 / Warm Start 对比失败");
    } finally {
      setSilBenchmarkBusy(false);
    }
  }

  function executeFirstPredictedStep() {
    if (!result?.feasible || !result.control_sequence.length) return;
    const nextPosition = result.predicted_positions_ned_m[0];
    const nextVelocity = result.predicted_velocities_ned_m_s[0];
    const nextAttitude = result.predicted_attitude_euler_deg[0];
    const nextRates = result.predicted_body_rates_rad_s[0];
    const nextMotorSpeeds = result.predicted_motor_speeds_rad_s[0];
    if (!nextPosition || !nextVelocity || !nextAttitude || !nextRates || !nextMotorSpeeds) return;
    const lastControl = result.control_sequence[result.control_sequence.length - 1];
    if (!lastControl) return;
    setCurrentState({
      position: [...nextPosition],
      velocity: [...nextVelocity],
      attitude: [...nextAttitude],
      bodyRates: [...nextRates],
      motorSpeeds: [...nextMotorSpeeds],
    });
    setWarmStart([
      ...result.control_sequence.slice(1).map((control) => [...control]),
      [...lastControl],
    ]);
    setResult(null);
    setNotice("已在 SIL 预测模型中推进一个采样周期，并将剩余控制序列左移作为下一次 Warm Start。这里推进的是模型预测状态，不是真实飞行器反馈。");
  }

  function reset() {
    setConfig(DEFAULT_CONFIG);
    setCurrentState(createInitialState(DEFAULT_CONFIG));
    setWarmStart(null);
    setResult(null);
    setError("");
    setNotice("");
    setSilError("");
    setSilResult(null);
    setSilBenchmarkBusy(false);
    setSilBenchmarkError("");
    setSilBenchmarkResult(null);
    setModelUpdateBaseline(null);
    setModelUpdateAfter(null);
    setFlightIdSamples(400);
    setFlightIdVelocityNoise(0.0005);
    setFlightIdAttitudeNoise(0.02);
    setFlightIdBodyRateNoise(0.0005);
    setFlightIdMotorNoise(0.1);
    setFlightIdBusy(false);
    setFlightIdError("");
    setFlightIdResult(null);
    setPlantTruthOverride(null);
    setSilSteps(3);
    setSilDisturbance(0.05);
    setPlantMassScale(1.02);
    setPlantInertiaScale(1.03);
    setPlantThrustScale(0.98);
    setPlantTorqueScale(1.0);
    setPlantMotorTimeScale(1.1);
    setPlantLinearDragScale(1.1);
    setPlantAngularDampingScale(1.0);
    setSensorPositionNoise(0.001);
    setSensorVelocityNoise(0.005);
    setSensorAttitudeNoise(0.05);
    setSensorBodyRateNoise(0.002);
    setSensorMotorSpeedNoise(0.5);
    setEnforceSampleDeadline(false);
  }

  const predictionMaxIndex = result
    ? Math.max(0, Math.min(
      result.predicted_positions_ned_m.length,
      result.predicted_velocities_ned_m_s.length,
      result.predicted_attitude_euler_deg.length,
      result.predicted_motor_speeds_rad_s.length,
      result.control_sequence.length,
    ) - 1)
    : 0;
  const activePredictionIndex = Math.min(predictionMaxIndex, predictionIndex);
  const selectedPredictionPosition = result?.predicted_positions_ned_m[activePredictionIndex + 1];
  const selectedPredictionVelocity = result?.predicted_velocities_ned_m_s[activePredictionIndex + 1];
  const selectedPredictionAttitude = result?.predicted_attitude_euler_deg[activePredictionIndex + 1];
  const selectedPredictionMotorSpeed = result?.predicted_motor_speeds_rad_s[activePredictionIndex + 1];
  const selectedPredictionControl = result?.control_sequence[activePredictionIndex];
  const predictionTime = (activePredictionIndex + 1) * config.sampleTime;
  const trajectoryData: Data[] = result ? [
    {
      type: "scatter3d",
      mode: "lines+markers",
      name: "NMPC 预测轨迹",
      x: result.predicted_positions_ned_m.map((point) => point[0]),
      y: result.predicted_positions_ned_m.map((point) => point[1]),
      z: result.predicted_positions_ned_m.map((point) => point[2]),
      line: { width: 4 },
      marker: { size: 3 },
    },
    ...(selectedPredictionPosition ? [{
      type: "scatter3d" as const,
      mode: "markers" as const,
      name: "当前选中预测节点",
      x: [selectedPredictionPosition[0]],
      y: [selectedPredictionPosition[1]],
      z: [selectedPredictionPosition[2]],
      marker: { color: "#f0c36d", size: 8, line: { color: "#fff0c7", width: 1 } },
    }] : []),
    {
      type: "scatter3d",
      mode: "markers",
      name: "目标位置",
      x: [config.targetNorth],
      y: [config.targetEast],
      z: [config.targetDown],
      marker: { size: 6, symbol: "diamond" },
    },
    {
      type: "scatter3d",
      mode: "markers",
      name: "当前状态",
      x: [currentState.position[0]],
      y: [currentState.position[1]],
      z: [currentState.position[2]],
      marker: { size: 5, symbol: "circle" },
    },
  ] : [];

  const silTrajectoryData: Data[] = silResult ? [
    {
      type: "scatter3d",
      mode: "lines+markers",
      name: "实际被控对象轨迹",
      x: silResult.trace.map((sample) => sample.actual_position_ned_m[0]),
      y: silResult.trace.map((sample) => sample.actual_position_ned_m[1]),
      z: silResult.trace.map((sample) => sample.actual_position_ned_m[2]),
      line: { width: 4 },
      marker: { size: 3 },
    },
    {
      type: "scatter3d",
      mode: "lines+markers",
      name: "控制模型一步预测",
      x: silResult.trace.filter((sample) => sample.predicted_position_ned_m).map((sample) => sample.predicted_position_ned_m![0]),
      y: silResult.trace.filter((sample) => sample.predicted_position_ned_m).map((sample) => sample.predicted_position_ned_m![1]),
      z: silResult.trace.filter((sample) => sample.predicted_position_ned_m).map((sample) => sample.predicted_position_ned_m![2]),
      line: { width: 3, dash: "dash" },
      marker: { size: 3 },
    },
    {
      type: "scatter3d",
      mode: "markers",
      name: "目标位置",
      x: [config.targetNorth],
      y: [config.targetEast],
      z: [config.targetDown],
      marker: { size: 6, symbol: "diamond" },
    },
  ] : [];

  const silPositionPredictionErrorData: Data[] = silResult ? [{
    type: "scatter",
    mode: "lines+markers",
    name: "位置一步预测误差",
    x: silResult.trace.map((sample) => sample.step),
    y: silResult.trace.map((sample) => sample.position_prediction_error_ned_m
      ? Math.hypot(...sample.position_prediction_error_ned_m)
      : null),
  }] : [];

  const silVelocityPredictionErrorData: Data[] = silResult ? [{
    type: "scatter",
    mode: "lines+markers",
    name: "速度一步预测误差",
    x: silResult.trace.map((sample) => sample.step),
    y: silResult.trace.map((sample) => sample.velocity_prediction_error_ned_m_s
      ? Math.hypot(...sample.velocity_prediction_error_ned_m_s)
      : null),
  }] : [];

  const benchmarkSolverTimeData: Data[] = silBenchmarkResult ? [
    {
      type: "scatter",
      mode: "lines+markers",
      name: "Cold Start",
      x: silBenchmarkResult.cold_start.trace.map((sample) => sample.step),
      y: silBenchmarkResult.cold_start.trace.map((sample) => sample.solver_time_ms),
    },
    {
      type: "scatter",
      mode: "lines+markers",
      name: "Warm Start",
      x: silBenchmarkResult.warm_start.trace.map((sample) => sample.step),
      y: silBenchmarkResult.warm_start.trace.map((sample) => sample.solver_time_ms),
    },
  ] : [];

  const benchmarkPredictionErrorData: Data[] = silBenchmarkResult ? [
    {
      type: "scatter",
      mode: "lines+markers",
      name: "Cold Start",
      x: silBenchmarkResult.cold_start.trace.map((sample) => sample.step),
      y: silBenchmarkResult.cold_start.trace.map((sample) => sample.position_prediction_error_ned_m
        ? Math.hypot(...sample.position_prediction_error_ned_m)
        : null),
    },
    {
      type: "scatter",
      mode: "lines+markers",
      name: "Warm Start",
      x: silBenchmarkResult.warm_start.trace.map((sample) => sample.step),
      y: silBenchmarkResult.warm_start.trace.map((sample) => sample.position_prediction_error_ned_m
        ? Math.hypot(...sample.position_prediction_error_ned_m)
        : null),
    },
  ] : [];

  const benchmarkTrajectoryData: Data[] = silBenchmarkResult ? [
    {
      type: "scatter3d",
      mode: "lines+markers",
      name: "Cold Start 实际轨迹",
      x: silBenchmarkResult.cold_start.trace.map((sample) => sample.actual_position_ned_m[0]),
      y: silBenchmarkResult.cold_start.trace.map((sample) => sample.actual_position_ned_m[1]),
      z: silBenchmarkResult.cold_start.trace.map((sample) => sample.actual_position_ned_m[2]),
      line: { width: 3 },
      marker: { size: 3 },
    },
    {
      type: "scatter3d",
      mode: "lines+markers",
      name: "Warm Start 实际轨迹",
      x: silBenchmarkResult.warm_start.trace.map((sample) => sample.actual_position_ned_m[0]),
      y: silBenchmarkResult.warm_start.trace.map((sample) => sample.actual_position_ned_m[1]),
      z: silBenchmarkResult.warm_start.trace.map((sample) => sample.actual_position_ned_m[2]),
      line: { width: 3, dash: "dash" },
      marker: { size: 3 },
    },
    {
      type: "scatter3d",
      mode: "markers",
      name: "目标位置",
      x: [config.targetNorth],
      y: [config.targetEast],
      z: [config.targetDown],
      marker: { size: 6, symbol: "diamond" },
    },
  ] : [];

  const flightMassConvergenceData: Data[] = flightIdResult ? [
    {
      type: "scatter",
      mode: "lines",
      name: "RLS 质量估计",
      x: flightIdResult.convergence.map((sample) => sample.sample_count),
      y: flightIdResult.convergence.map((sample) => sample.mass_kg),
    },
    {
      type: "scatter",
      mode: "lines",
      name: "仿真质量真值",
      x: flightIdResult.convergence.map((sample) => sample.sample_count),
      y: flightIdResult.convergence.map(() => flightIdResult.truth_parameters.mass_kg),
      line: { dash: "dash" },
    },
  ] : [];

  const flightInertiaConvergenceData: Data[] = flightIdResult ? [0, 1, 2].map((axis) => ({
    type: "scatter",
    mode: "lines",
    name: ["Ixx", "Iyy", "Izz"][axis],
    x: flightIdResult.convergence.map((sample) => sample.sample_count),
    y: flightIdResult.convergence.map((sample) => sample.inertia_kg_m2?.[axis] ?? null),
  })) : [];

  const flightActuatorConvergenceData: Data[] = flightIdResult ? [
    {
      type: "scatter",
      mode: "lines",
      name: "RLS 电机时间常数",
      x: flightIdResult.convergence.map((sample) => sample.sample_count),
      y: flightIdResult.convergence.map((sample) => sample.motor_time_constant_s),
    },
    {
      type: "scatter",
      mode: "lines",
      name: "仿真时间常数真值",
      x: flightIdResult.convergence.map((sample) => sample.sample_count),
      y: flightIdResult.convergence.map(() => flightIdResult.truth_parameters.motor_time_constant_s),
      line: { dash: "dash" },
    },
  ] : [];

  const flightDampingConvergenceData: Data[] = flightIdResult ? [
    {
      type: "scatter",
      mode: "lines",
      name: "RLS 角阻尼",
      x: flightIdResult.convergence.map((sample) => sample.sample_count),
      y: flightIdResult.convergence.map((sample) => sample.angular_damping_nm_s_per_rad),
    },
    {
      type: "scatter",
      mode: "lines",
      name: "仿真角阻尼真值",
      x: flightIdResult.convergence.map((sample) => sample.sample_count),
      y: flightIdResult.convergence.map(() => flightIdResult.truth_parameters.angular_damping_nm_s_per_rad),
      line: { dash: "dash" },
    },
  ] : [];
  const flightEstimate = flightIdResult?.estimated_parameters;
  const targetDistance = Math.hypot(
    config.targetNorth - currentState.position[0],
    config.targetEast - currentState.position[1],
    config.targetDown - currentState.position[2],
  );
  const targetPreviewData: Data[] = [
    {
      type: "scatter3d",
      mode: "lines",
      name: "目标误差向量",
      x: [currentState.position[0], config.targetNorth],
      y: [currentState.position[1], config.targetEast],
      z: [currentState.position[2], config.targetDown],
      line: { color: "#e9b96e", width: 5, dash: "dash" },
    },
    {
      type: "scatter3d",
      mode: "text+markers",
      name: "当前状态",
      x: [currentState.position[0]],
      y: [currentState.position[1]],
      z: [currentState.position[2]],
      text: ["当前状态"],
      textposition: "top center",
      marker: { color: "#7db5ed", size: 6 },
    },
    {
      type: "scatter3d",
      mode: "text+markers",
      name: "局部目标",
      x: [config.targetNorth],
      y: [config.targetEast],
      z: [config.targetDown],
      text: ["目标点"],
      textposition: "top center",
      marker: { color: "#6ed6c5", size: 7, symbol: "diamond" },
    },
  ];

  return (
    <section className="panel quadrotor-nmpc-workbench" id="quadrotor-nmpc-workbench">
      <div className="panel-heading">
        <div><div className="eyebrow">NONLINEAR MPC / RK4 MULTIPLE SHOOTING</div><h2>四旋翼六自由度 NMPC</h2></div>
        <span className="tiny-tag">17 states · 4 motor inputs · SQP</span>
      </div>
      <p className="panel-intro">直接使用六自由度物理模型作为非线性预测约束。每个预测节点包含位置、速度、四元数、机体系角速度和四电机转速；优化变量同时包含预测状态与电机指令。求解后可在 SIL 预测模型中推进一步，再用新状态和移位控制序列重新求解。</p>
      <div className="quad-nmpc-import-row">
        <button className="ghost-button" onClick={loadIdentifiedParameters} disabled={busy || silBusy || silBenchmarkBusy || flightIdBusy}><Download size={13} />载入推进系统辨识参数</button>
        <span>{warmStart ? "Warm Start 已就绪" : "首次求解使用悬停电机指令作为初值"}</span>
      </div>
      {notice && <p className="small-hint quad-nmpc-notice">{notice}</p>}

      <div className="lab-panel quad-nmpc-controls">
        <div className="lab-controls">
          <div className="lab-section-label">REFERENCE / LOCAL TARGET (NED)</div>
          <div className="quad-nmpc-target-grid">
            <RangeControl id="nmpc-target-n" label="目标北向 N" value={config.targetNorth} min={-20} max={20} step={0.1} format={(value) => value.toFixed(1) + " m"} onChange={(value) => updateConfig("targetNorth", value)} />
            <RangeControl id="nmpc-target-e" label="目标东向 E" value={config.targetEast} min={-20} max={20} step={0.1} format={(value) => value.toFixed(1) + " m"} onChange={(value) => updateConfig("targetEast", value)} />
            <RangeControl id="nmpc-target-d" label="目标地向 D" value={config.targetDown} min={-20} max={20} step={0.1} format={(value) => value.toFixed(1) + " m"} onChange={(value) => updateConfig("targetDown", value)} />
          </div>

          <div className="lab-section-label quad-divider">PREDICTION / COMPUTE BUDGET</div>
          <RangeControl id="nmpc-dt" label="控制采样周期 Ts" value={config.sampleTime} min={0.005} max={0.02} step={0.005} format={(value) => value.toFixed(3) + " s"} onChange={(value) => updateConfig("sampleTime", value)} />
          <RangeControl id="nmpc-horizon" label="预测步长 N" value={config.horizon} min={4} max={15} step={1} format={(value) => value.toFixed(0) + " 步"} onChange={(value) => updateConfig("horizon", value)} />
          <RangeControl id="nmpc-time-limit" label="离线求解时间上限" value={config.timeLimit} min={0.25} max={5} step={0.25} format={(value) => value.toFixed(2) + " s"} onChange={(value) => updateConfig("timeLimit", value)} />
          <label className="quad-nmpc-deadline-toggle">
            <input
              type="checkbox"
              checked={enforceSampleDeadline}
              onChange={(event) => {
                setEnforceSampleDeadline(event.target.checked);
                setResult(null);
                setSilResult(null);
                setSilBenchmarkResult(null);
                setSilBenchmarkError("");
                setError("");
                setSilError("");
              }}
            />
            <span>严格控制周期软截止（求解预算不超过 Ts）</span>
            <strong>{(Math.min(config.timeLimit, config.sampleTime) * 1000).toFixed(0)} ms</strong>
          </label>
          <p className="small-hint">严格模式：本次仿真求解预算 = min(离线时间上限, Ts)。关闭时使用离线时间上限；即使结果数值可行，也可能错过设定的模拟采样周期。该指标用于教学和算法对比，不代表硬实时能力。</p>
          <RangeControl id="nmpc-iterations" label="SQP 最大迭代次数" value={config.maxIterations} min={5} max={150} step={5} format={(value) => value.toFixed(0)} onChange={(value) => updateConfig("maxIterations", value)} />

          <div className="lab-section-label quad-divider">COST WEIGHTS</div>
          <RangeControl id="nmpc-q-position" label="位置误差权重 Qp" value={config.qPosition} min={1} max={1000} step={5} format={(value) => value.toFixed(0)} onChange={(value) => updateConfig("qPosition", value)} />
          <RangeControl id="nmpc-q-velocity" label="速度误差权重 Qv" value={config.qVelocity} min={0} max={30} step={0.5} format={(value) => value.toFixed(1)} onChange={(value) => updateConfig("qVelocity", value)} />
          <RangeControl id="nmpc-q-attitude" label="姿态误差权重 Qatt" value={config.qAttitude} min={1} max={100} step={1} format={(value) => value.toFixed(0)} onChange={(value) => updateConfig("qAttitude", value)} />
          <RangeControl id="nmpc-r-motor" label="电机输入权重 R" value={config.rMotor} min={0.01} max={5} step={0.05} format={(value) => value.toFixed(2)} onChange={(value) => updateConfig("rMotor", value)} />
          <RangeControl id="nmpc-r-delta" label="电机变化率权重 Δu" value={config.rMotorDelta} min={0} max={10} step={0.1} format={(value) => value.toFixed(1)} onChange={(value) => updateConfig("rMotorDelta", value)} />

          <div className="lab-section-label quad-divider">HARD CONSTRAINTS</div>
          <RangeControl id="nmpc-max-velocity" label="最大速度" value={config.maxVelocity} min={1} max={15} step={0.5} format={(value) => value.toFixed(1) + " m/s"} onChange={(value) => updateConfig("maxVelocity", value)} />
          <RangeControl id="nmpc-max-tilt" label="最大倾角" value={config.maxTilt} min={5} max={45} step={1} format={(value) => value.toFixed(0) + "°"} onChange={(value) => updateConfig("maxTilt", value)} />
          <RangeControl id="nmpc-max-rate" label="最大机体系角速度" value={config.maxBodyRate} min={1} max={10} step={0.5} format={(value) => value.toFixed(1) + " rad/s"} onChange={(value) => updateConfig("maxBodyRate", value)} />

          <details className="quad-nmpc-advanced">
            <summary>物理模型参数（默认值）</summary>
            <RangeControl id="nmpc-mass" label="整机质量" value={config.mass} min={0.8} max={3.5} step={0.05} format={(value) => value.toFixed(2) + " kg"} onChange={(value) => updateConfig("mass", value)} />
            <RangeControl id="nmpc-kf" label="推力系数 kf" value={config.thrustCoefficient} min={4e-6} max={14e-6} step={0.25e-6} format={(value) => value.toExponential(2)} onChange={(value) => updateConfig("thrustCoefficient", value)} />
            <RangeControl id="nmpc-km" label="反扭矩系数 km" value={config.torqueCoefficient} min={0.8e-7} max={3e-7} step={0.1e-7} format={(value) => value.toExponential(2)} onChange={(value) => updateConfig("torqueCoefficient", value)} />
            <RangeControl id="nmpc-tau" label="电机时间常数 τm" value={config.motorTimeConstant} min={0.02} max={0.12} step={0.005} format={(value) => value.toFixed(3) + " s"} onChange={(value) => updateConfig("motorTimeConstant", value)} />
          </details>

          <div className="button-row">
            <button className="primary-button" onClick={solve} disabled={busy || silBusy || silBenchmarkBusy || flightIdBusy}><Play size={15} />{busy ? "SQP 求解中…" : "求解非线性 MPC"}</button>
            <button className="ghost-button" onClick={reset} disabled={busy || silBusy || silBenchmarkBusy || flightIdBusy}><RotateCcw size={14} />重置实验</button>
          </div>
          <p className="small-hint">控制输入是四个电机的归一化目标转速，不是 PWM。当前求解器为 SciPy SLSQP（SQP）+ RK4 多重打靶；初始控制序列由目标方向生成启发式差动，再由 SQP 优化。时间预算通过 SQP 迭代边界回调实施软截止；无法中断正在执行的单次迭代，因此不是硬实时保证。预算超限或约束不可行时，不返回可执行首控制量。</p>

          <div className="quad-nmpc-identification-panel">
            <div className="lab-section-label">FLIGHT DYNAMICS / RECURSIVE LEAST SQUARES</div>
            <div className="result-title">模型失配后的在线参数辨识</div>
            <p className="small-hint">
              按当前采样周期生成多正弦集体、滚转、俯仰和偏航激励，加入可调传感器噪声，再用递归最小二乘逐样本估计质量、三轴惯量、线性阻尼、角阻尼和电机时间常数。这里是独立的 SIL 辨识实验，不是 NMPC 闭环控制过程。推力系数 kf、反扭矩系数 km、机臂长度和最大电机转速视为已标定常量；若推力/反扭矩倍率不为 1，系统只显示诊断结果，不允许应用估计参数。
            </p>
            <details className="quad-nmpc-advanced quad-nmpc-sil-advanced">
              <summary>辨识传感器噪声 · 1σ（独立于闭环 SIL 噪声）</summary>
              <RangeControl id="nmpc-flight-id-velocity-noise" label="速度噪声标准差" value={flightIdVelocityNoise} min={0} max={0.005} step={0.0001} format={(value) => value.toFixed(4) + " m/s"} onChange={(value) => { setFlightIdVelocityNoise(value); setFlightIdResult(null); setFlightIdError(""); }} />
              <RangeControl id="nmpc-flight-id-attitude-noise" label="姿态噪声标准差" value={flightIdAttitudeNoise} min={0} max={0.2} step={0.005} format={(value) => value.toFixed(3) + "°"} onChange={(value) => { setFlightIdAttitudeNoise(value); setFlightIdResult(null); setFlightIdError(""); }} />
              <RangeControl id="nmpc-flight-id-rate-noise" label="角速度噪声标准差" value={flightIdBodyRateNoise} min={0} max={0.005} step={0.0001} format={(value) => value.toFixed(4) + " rad/s"} onChange={(value) => { setFlightIdBodyRateNoise(value); setFlightIdResult(null); setFlightIdError(""); }} />
              <RangeControl id="nmpc-flight-id-motor-noise" label="电机转速噪声标准差" value={flightIdMotorNoise} min={0} max={1} step={0.02} format={(value) => value.toFixed(2) + " rad/s"} onChange={(value) => { setFlightIdMotorNoise(value); setFlightIdResult(null); setFlightIdError(""); }} />
            </details>
            <div className="quad-nmpc-id-actions">
              <NumberControl
                id="nmpc-flight-id-samples"
                label="激励样本数"
                value={flightIdSamples}
                min={100}
                max={2000}
                step={50}
                onChange={(value) => { setFlightIdSamples(value); setFlightIdResult(null); setFlightIdError(""); }}
              />
              <button
                className="primary-button quad-nmpc-sil-button"
                onClick={runFlightDynamicsIdentification}
                disabled={busy || silBusy || silBenchmarkBusy || flightIdBusy}
              >
                <Activity size={13} />{flightIdBusy ? "RLS 逐样本辨识中…" : "运行飞行动力学辨识"}
              </button>
            </div>
            {plantTruthOverride && (
              <div className="quad-nmpc-model-lock">
                <strong>被控对象已锁定</strong>
                <span>模型参数更新后，仿真被控对象仍使用更新前的绝对物理参数，可在相同对象上重新运行闭环 SIL。</span>
              </div>
            )}
            {flightIdError && <div className="error-message">{flightIdError}</div>}
            {flightIdResult && (
              <div className="quad-nmpc-flight-id-result">
                <div className="quad-nmpc-status">
                  <span className={flightIdResult.safe_to_apply ? "state-current" : "state-muted"}>
                    {flightIdResult.safe_to_apply ? "IDENTIFIABLE · APPLY ENABLED" : "DIAGNOSTICS ONLY"}
                  </span>
                  <span>{flightIdResult.samples} samples</span>
                  <span>Ts {flightIdResult.sample_time_s.toFixed(3)} s</span>
                </div>
                <div className="quad-nmpc-sil-metrics">
                  <div><span>平动模型 R²</span><b>{flightIdResult.diagnostics.translational_r2.toFixed(5)}</b></div>
                  <div><span>转动模型 R²</span><b>{flightIdResult.diagnostics.angular_r2.toFixed(5)}</b></div>
                  <div><span>电机模型 R²</span><b>{flightIdResult.diagnostics.motor_speed_r2.toFixed(5)}</b></div>
                  <div><span>平动条件数</span><b>{flightIdResult.diagnostics.translational_condition_number.toFixed(2)}</b></div>
                  <div><span>转动条件数</span><b>{flightIdResult.diagnostics.angular_condition_number.toFixed(2)}</b></div>
                  <div><span>电机条件数</span><b>{flightIdResult.diagnostics.motor_condition_number.toFixed(2)}</b></div>
                  <div><span>平动 RMSE</span><b>{flightIdResult.diagnostics.translational_rmse_m_s2.toFixed(4)} m/s²</b></div>
                  <div><span>转动力矩 RMSE</span><b>{flightIdResult.diagnostics.angular_torque_rmse_nm.toExponential(2)} N·m</b></div>
                  <div><span>电机转速 RMSE</span><b>{flightIdResult.diagnostics.motor_speed_rmse_rad_s.toFixed(3)} rad/s</b></div>
                  <div><span>电机激励 RMS</span><b>{flightIdResult.diagnostics.motor_excitation_rms_rad_s.toFixed(2)} rad/s</b></div>
                  <div><span>最大倾角</span><b>{flightIdResult.diagnostics.maximum_tilt_deg.toFixed(2)}°</b></div>
                </div>
                {flightEstimate && (
                  <>
                    <div className="result-title">估计参数与仿真真值</div>
                    <div className="table-wrap">
                      <table className="experiment-table quad-nmpc-id-table">
                        <thead><tr><th>参数</th><th>RLS 估计</th><th>仿真真值</th><th>相对偏差</th><th>估计 1σ</th></tr></thead>
                        <tbody>
                          <tr>
                            <td>质量 m (kg)</td>
                            <td>{flightEstimate.mass_kg.toFixed(4)}</td>
                            <td>{flightIdResult.truth_parameters.mass_kg.toFixed(4)}</td>
                            <td>{((flightEstimate.mass_kg / flightIdResult.truth_parameters.mass_kg - 1) * 100).toFixed(2)}%</td>
                            <td>{flightIdResult.parameter_std?.mass_kg.toExponential(2) ?? "—"}</td>
                          </tr>
                          {["Ixx", "Iyy", "Izz"].map((label, axis) => (
                            <tr key={label}>
                              <td>{label} (kg·m²)</td>
                              <td>{flightEstimate.inertia_kg_m2[axis].toFixed(5)}</td>
                              <td>{flightIdResult.truth_parameters.inertia_kg_m2[axis].toFixed(5)}</td>
                              <td>{((flightEstimate.inertia_kg_m2[axis] / flightIdResult.truth_parameters.inertia_kg_m2[axis] - 1) * 100).toFixed(2)}%</td>
                              <td>{flightIdResult.parameter_std?.inertia_kg_m2[axis].toExponential(2) ?? "—"}</td>
                            </tr>
                          ))}
                          <tr>
                            <td>线性阻尼 d (N·s/m)</td>
                            <td>{flightEstimate.linear_drag_n_s_per_m.toFixed(5)}</td>
                            <td>{flightIdResult.truth_parameters.linear_drag_n_s_per_m.toFixed(5)}</td>
                            <td>{((flightEstimate.linear_drag_n_s_per_m / Math.max(flightIdResult.truth_parameters.linear_drag_n_s_per_m, 1e-12) - 1) * 100).toFixed(2)}%</td>
                            <td>{flightIdResult.parameter_std?.linear_drag_n_s_per_m.toExponential(2) ?? "—"}</td>
                          </tr>
                          <tr>
                            <td>角阻尼 dω (N·m·s/rad)</td>
                            <td>{flightEstimate.angular_damping_nm_s_per_rad.toExponential(3)}</td>
                            <td>{flightIdResult.truth_parameters.angular_damping_nm_s_per_rad.toExponential(3)}</td>
                            <td>{((flightEstimate.angular_damping_nm_s_per_rad / Math.max(flightIdResult.truth_parameters.angular_damping_nm_s_per_rad, 1e-12) - 1) * 100).toFixed(2)}%</td>
                            <td>{flightIdResult.parameter_std?.angular_damping_nm_s_per_rad.toExponential(2) ?? "—"}</td>
                          </tr>
                          <tr>
                            <td>电机时间常数 τm (s)</td>
                            <td>{flightEstimate.motor_time_constant_s.toFixed(5)}</td>
                            <td>{flightIdResult.truth_parameters.motor_time_constant_s.toFixed(5)}</td>
                            <td>{((flightEstimate.motor_time_constant_s / flightIdResult.truth_parameters.motor_time_constant_s - 1) * 100).toFixed(2)}%</td>
                            <td>{flightIdResult.parameter_std?.motor_time_constant_s.toExponential(2) ?? "—"}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    <div className="quad-nmpc-id-chart-grid">
                      <section className="chart-card">
                        <div className="chart-card-heading"><strong>质量在线收敛</strong><span>kg · RLS vs simulation truth</span></div>
                        <Plot data={flightMassConvergenceData} layout={lineChartLayout} config={{ displayModeBar: true, displaylogo: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
                      </section>
                      <section className="chart-card">
                        <div className="chart-card-heading"><strong>三轴惯量在线收敛</strong><span>kg·m² · Ixx / Iyy / Izz</span></div>
                        <Plot data={flightInertiaConvergenceData} layout={lineChartLayout} config={{ displayModeBar: true, displaylogo: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
                      </section>
                      <section className="chart-card">
                        <div className="chart-card-heading"><strong>电机时间常数收敛</strong><span>s · RLS vs simulation truth</span></div>
                        <Plot data={flightActuatorConvergenceData} layout={lineChartLayout} config={{ displayModeBar: true, displaylogo: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
                      </section>
                      <section className="chart-card">
                        <div className="chart-card-heading"><strong>角阻尼收敛</strong><span>N·m·s/rad · RLS vs simulation truth</span></div>
                        <Plot data={flightDampingConvergenceData} layout={lineChartLayout} config={{ displayModeBar: true, displaylogo: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
                      </section>
                    </div>
                  </>
                )}
                <div className="small-hint">{flightIdResult.calibration_note}</div>
                {flightIdResult.warnings.map((warning, index) => (
                  <div className="small-hint quad-nmpc-id-warning" key={index}>{warning}</div>
                ))}
                <p className="small-hint">{flightIdResult.message}</p>
                {!silBenchmarkResult && !modelUpdateBaseline && (
                  <p className="small-hint">建议先运行一次 Cold/Warm Start 配对实验保存更新前基线，再应用参数；这样才能定量比较模型更新前后的控制效果。</p>
                )}
                <button
                  className="primary-button quad-nmpc-id-apply"
                  onClick={applyFlightDynamicsIdentification}
                  disabled={!flightIdResult.safe_to_apply || !flightEstimate || busy || silBusy || silBenchmarkBusy || flightIdBusy}
                >
                  <Activity size={13} />应用辨识参数到 NMPC 控制模型
                </button>
              </div>
            )}
          </div>
          <div className="quad-nmpc-sil-panel">
            <div className="lab-section-label">CLOSED-LOOP SIL / MODEL MISMATCH</div>
            <div className="quad-nmpc-sil-controls">
              <NumberControl id="nmpc-sil-steps" label="闭环采样步数" value={silSteps} min={1} max={10} step={1} onChange={(value) => { setSilSteps(value); invalidateSilResults(); }} />
              <NumberControl id="nmpc-sil-disturbance" label="北向外部扰动力 (N)" value={silDisturbance} min={-2} max={2} step={0.05} onChange={(value) => { setSilDisturbance(value); invalidateSilResults(); }} />
            </div>
            <details className="quad-nmpc-advanced quad-nmpc-sil-advanced">
              <summary>被控对象参数偏差与传感器噪声</summary>
              <RangeControl id="nmpc-sil-mass-scale" label="质量倍率" value={plantMassScale} min={0.8} max={1.2} step={0.01} format={(value) => value.toFixed(2) + " ×"} onChange={(value) => { setPlantMassScale(value); setPlantTruthOverride(null); invalidateSilResults(); }} />
              <RangeControl id="nmpc-sil-inertia-scale" label="惯量倍率" value={plantInertiaScale} min={0.8} max={1.2} step={0.01} format={(value) => value.toFixed(2) + " ×"} onChange={(value) => { setPlantInertiaScale(value); setPlantTruthOverride(null); invalidateSilResults(); }} />
              <RangeControl id="nmpc-sil-thrust-scale" label="推力系数倍率" value={plantThrustScale} min={0.8} max={1.2} step={0.01} format={(value) => value.toFixed(2) + " ×"} onChange={(value) => { setPlantThrustScale(value); setPlantTruthOverride(null); invalidateSilResults(); }} />
              <RangeControl id="nmpc-sil-torque-scale" label="反扭矩系数倍率" value={plantTorqueScale} min={0.8} max={1.2} step={0.01} format={(value) => value.toFixed(2) + " ×"} onChange={(value) => { setPlantTorqueScale(value); setPlantTruthOverride(null); invalidateSilResults(); }} />
              <RangeControl id="nmpc-sil-motor-scale" label="电机时间常数倍率" value={plantMotorTimeScale} min={0.5} max={1.5} step={0.01} format={(value) => value.toFixed(2) + " ×"} onChange={(value) => { setPlantMotorTimeScale(value); setPlantTruthOverride(null); invalidateSilResults(); }} />
              <RangeControl id="nmpc-sil-drag-scale" label="线性阻尼倍率" value={plantLinearDragScale} min={0.5} max={1.5} step={0.01} format={(value) => value.toFixed(2) + " ×"} onChange={(value) => { setPlantLinearDragScale(value); setPlantTruthOverride(null); invalidateSilResults(); }} />
              <RangeControl id="nmpc-sil-angular-damping-scale" label="角阻尼倍率" value={plantAngularDampingScale} min={0.5} max={1.5} step={0.01} format={(value) => value.toFixed(2) + " ×"} onChange={(value) => { setPlantAngularDampingScale(value); setPlantTruthOverride(null); invalidateSilResults(); }} />
              <div className="lab-section-label quad-divider">SENSOR NOISE · 1σ</div>
              <RangeControl id="nmpc-sil-position-noise" label="位置噪声标准差" value={sensorPositionNoise} min={0} max={0.02} step={0.0005} format={(value) => value.toFixed(4) + " m"} onChange={(value) => { setSensorPositionNoise(value); invalidateSilResults(); }} />
              <RangeControl id="nmpc-sil-velocity-noise" label="速度噪声标准差" value={sensorVelocityNoise} min={0} max={0.1} step={0.0025} format={(value) => value.toFixed(4) + " m/s"} onChange={(value) => { setSensorVelocityNoise(value); invalidateSilResults(); }} />
              <RangeControl id="nmpc-sil-attitude-noise" label="姿态噪声标准差" value={sensorAttitudeNoise} min={0} max={0.5} step={0.01} format={(value) => value.toFixed(3) + "°"} onChange={(value) => { setSensorAttitudeNoise(value); invalidateSilResults(); }} />
              <RangeControl id="nmpc-sil-rate-noise" label="角速度噪声标准差" value={sensorBodyRateNoise} min={0} max={0.02} step={0.0005} format={(value) => value.toFixed(4) + " rad/s"} onChange={(value) => { setSensorBodyRateNoise(value); invalidateSilResults(); }} />
              <RangeControl id="nmpc-sil-motor-noise" label="电机转速噪声标准差" value={sensorMotorSpeedNoise} min={0} max={5} step={0.1} format={(value) => value.toFixed(2) + " rad/s"} onChange={(value) => { setSensorMotorSpeedNoise(value); invalidateSilResults(); }} />
            </details>
            <div className="quad-nmpc-sil-actions">
              <button className="ghost-button quad-nmpc-sil-button" onClick={runClosedLoopSIL} disabled={busy || silBusy || silBenchmarkBusy || flightIdBusy}>
                <Activity size={13} />{silBusy ? "闭环滚动仿真中…" : "运行单次闭环 SIL"}
              </button>
              <button className="primary-button quad-nmpc-sil-button" onClick={runClosedLoopBenchmark} disabled={busy || silBusy || silBenchmarkBusy || flightIdBusy}>
                <Activity size={13} />{silBenchmarkBusy ? "配对对比计算中…" : "对比 Cold Start / Warm Start"}
              </button>
            </div>
            <p className="small-hint">每次采样都重新求解，并将首个控制量作用于参数不同的六自由度被控对象。配对对比使用相同初始状态、随机种子、扰动和噪声流；Cold Start 每步重新生成初值，Warm Start 从第二步开始移位上一轮控制序列。</p>
            {silError && <div className="error-message">{silError}</div>}
            {silBenchmarkError && <div className="error-message">{silBenchmarkError}</div>}

            {modelUpdateBaseline && !modelUpdateAfter && (
              <div className="quad-nmpc-model-lock">
                <strong>更新前基线已保存</strong>
                <span>现在运行一次配对 Cold/Warm Start 实验，即可与更新前同一被控对象的结果对比。</span>
              </div>
            )}
            {modelUpdateBaseline && modelUpdateAfter && (
              <div className="quad-nmpc-model-comparison">
                <div className="result-title">同一被控对象 · 模型更新前后对比</div>
                <p className="small-hint">两次实验均从该被控对象的真实悬停转速初始化，使用相同随机种子、噪声设置、目标和 Cold/Warm Start 流程。下表比较 Warm Start 结果。</p>
                <div className="quad-nmpc-benchmark-grid">
                  <div className="quad-nmpc-benchmark-card">
                    <div className="eyebrow">BEFORE MODEL UPDATE</div>
                    <strong>原控制模型</strong>
                    <span>位置一步预测 RMSE：{modelUpdateBaseline.summary.warm_position_prediction_rmse_m?.toFixed(5) ?? "—"} m</span>
                    <span>最终位置误差：{modelUpdateBaseline.summary.warm_final_position_error_norm_m.toFixed(5)} m</span>
                    <span>平均求解时间：{modelUpdateBaseline.summary.warm_mean_solver_time_ms.toFixed(2)} ms</span>
                    <span>平均 SQP 迭代：{modelUpdateBaseline.summary.warm_mean_solver_iterations.toFixed(1)}</span>
                  </div>
                  <div className="quad-nmpc-benchmark-card">
                    <div className="eyebrow">AFTER MODEL UPDATE</div>
                    <strong>RLS 更新后的控制模型</strong>
                    <span>位置一步预测 RMSE：{modelUpdateAfter.summary.warm_position_prediction_rmse_m?.toFixed(5) ?? "—"} m</span>
                    <span>最终位置误差：{modelUpdateAfter.summary.warm_final_position_error_norm_m.toFixed(5)} m</span>
                    <span>平均求解时间：{modelUpdateAfter.summary.warm_mean_solver_time_ms.toFixed(2)} ms</span>
                    <span>平均 SQP 迭代：{modelUpdateAfter.summary.warm_mean_solver_iterations.toFixed(1)}</span>
                  </div>
                </div>
                <div className="quad-nmpc-benchmark-delta">
                  <div>
                    <span>一步预测误差变化</span>
                    <b>{modelUpdateBaseline.summary.warm_position_prediction_rmse_m && modelUpdateAfter.summary.warm_position_prediction_rmse_m !== null
                      ? (((modelUpdateBaseline.summary.warm_position_prediction_rmse_m - modelUpdateAfter.summary.warm_position_prediction_rmse_m) / modelUpdateBaseline.summary.warm_position_prediction_rmse_m) * 100).toFixed(1) + "%"
                      : "—"}</b>
                  </div>
                  <div>
                    <span>最终跟踪误差变化</span>
                    <b>{modelUpdateBaseline.summary.warm_final_position_error_norm_m > 1e-12
                      ? (((modelUpdateBaseline.summary.warm_final_position_error_norm_m - modelUpdateAfter.summary.warm_final_position_error_norm_m) / modelUpdateBaseline.summary.warm_final_position_error_norm_m) * 100).toFixed(1) + "%"
                      : "—"}</b>
                  </div>
                </div>
                <p className="small-hint">正值表示更新后误差下降，负值表示误差上升。模型更新不保证必然改善结果；应结合拟合质量、约束残差和求解状态解释。</p>
              </div>
            )}
            {silBenchmarkResult && (
              <div className="quad-nmpc-benchmark-result">
                <div className="result-title">配对闭环对比 · 同一随机种子</div>
                <div className="quad-nmpc-benchmark-grid">
                  <div className="quad-nmpc-benchmark-card">
                    <div className="eyebrow">COLD START</div>
                    <strong>每个采样点重新生成初值</strong>
                    <span>完成步数：{silBenchmarkResult.cold_start.steps_completed}/{silBenchmarkResult.cold_start.steps_requested}</span>
                    <span>平均求解时间：{silBenchmarkResult.summary.cold_mean_solver_time_ms.toFixed(2)} ms</span>
                    <span>平均 SQP 迭代：{silBenchmarkResult.summary.cold_mean_solver_iterations.toFixed(1)}</span>
                    <span>位置预测 RMSE：{silBenchmarkResult.summary.cold_position_prediction_rmse_m?.toFixed(4) ?? "—"} m</span>
                    <span>最终位置误差：{silBenchmarkResult.summary.cold_final_position_error_norm_m.toFixed(4)} m</span>
                  </div>
                  <div className="quad-nmpc-benchmark-card">
                    <div className="eyebrow">WARM START</div>
                    <strong>移位上一轮控制序列</strong>
                    <span>完成步数：{silBenchmarkResult.warm_start.steps_completed}/{silBenchmarkResult.warm_start.steps_requested}</span>
                    <span>平均求解时间：{silBenchmarkResult.summary.warm_mean_solver_time_ms.toFixed(2)} ms</span>
                    <span>平均 SQP 迭代：{silBenchmarkResult.summary.warm_mean_solver_iterations.toFixed(1)}</span>
                    <span>Warm Start 周期：{silBenchmarkResult.warm_start.warm_start_cycles}</span>
                    <span>位置预测 RMSE：{silBenchmarkResult.summary.warm_position_prediction_rmse_m?.toFixed(4) ?? "—"} m</span>
                    <span>最终位置误差：{silBenchmarkResult.summary.warm_final_position_error_norm_m.toFixed(4)} m</span>
                  </div>
                </div>
                <div className="quad-nmpc-benchmark-delta">
                  <div><span>求解时间下降率</span><b>{silBenchmarkResult.summary.solver_time_reduction_percent === null ? "—" : silBenchmarkResult.summary.solver_time_reduction_percent.toFixed(1) + "%"}</b></div>
                  <div><span>迭代次数下降率</span><b>{silBenchmarkResult.summary.iteration_reduction_percent === null ? "—" : silBenchmarkResult.summary.iteration_reduction_percent.toFixed(1) + "%"}</b></div>
                </div>
                <p className="small-hint">{silBenchmarkResult.summary.note}</p>
              </div>
            )}
            {silResult && (
              <div className="quad-nmpc-sil-result">
                <div className="quad-nmpc-status"><span className={silResult.status === "completed" ? "state-current" : "state-muted"}>{silResult.status}</span><span>{silResult.steps_completed}/{silResult.steps_requested} 步</span><span>{silResult.total_solver_time_ms.toFixed(1)} ms 求解总耗时</span></div>
                <div className="small-hint">最终位置误差 N / E / D：{silResult.final_position_error_ned_m.map((value) => value.toFixed(4)).join(" / ")} m</div>
                <div className="quad-nmpc-sil-metrics">
                  <div><span>平均求解时间</span><b>{silResult.mean_solver_time_ms.toFixed(2)} ms</b></div>
                  <div><span>平均 SQP 迭代</span><b>{silResult.mean_solver_iterations.toFixed(1)}</b></div>
                  <div><span>Warm Start 周期</span><b>{silResult.warm_start_cycles}/{silResult.steps_completed}</b></div>
                  <div><span>位置一步预测 RMSE</span><b>{silResult.position_prediction_rmse_m?.toFixed(4) ?? "—"} m</b></div>
                  <div><span>位置最大预测偏差</span><b>{silResult.position_prediction_max_error_m?.toFixed(4) ?? "—"} m</b></div>
                  <div><span>速度一步预测 RMSE</span><b>{silResult.velocity_prediction_rmse_m_s?.toFixed(4) ?? "—"} m/s</b></div>
                </div>
                <div className="small-hint">求解失败次数：{silResult.solver_failures}</div>
                <p className="small-hint">{silResult.message}</p>
              </div>
            )}
          </div>
        </div>

        <div className="result-panel quad-nmpc-result">
          <div className="result-title">非线性优化诊断</div>
          <section className="quad-nmpc-live-target">
            <div className="chart-card-heading"><strong>目标位置与当前状态 · 实时几何预览</strong><span>拖动目标坐标即时更新</span></div>
            <Plot
              data={targetPreviewData}
              layout={{ ...chartLayout, height: 235, margin: { l: 0, r: 0, t: 6, b: 0 } }}
              config={{ displayModeBar: false, displaylogo: false, responsive: true }}
              useResizeHandler
              style={{ width: "100%" }}
            />
            <div className="quad-nmpc-live-summary">
              <span>当前目标距离 <strong>{targetDistance.toFixed(3)} m</strong></span>
              <span>预测时域 <strong>{config.horizon} × {config.sampleTime.toFixed(3)} = {(config.horizon * config.sampleTime).toFixed(3)} s</strong></span>
            </div>
            <p className="small-hint">该图只显示当前状态与局部目标的几何关系，不代表 SQP 已找到可行轨迹。非线性优化和闭环 SIL 仍需显式运行，以便检查求解时间、动力学残差与控制授权。</p>
          </section>
          {error ? <div className="error-message">{error}</div> : result ? (
            <>
              <div className="quad-nmpc-status"><span className={result.feasible ? "state-current" : "state-muted"}>{result.status}</span><span>{result.iterations} 次迭代</span><span>{result.solver_time_ms.toFixed(1)} ms</span></div>
              <div className="parameter-grid quad-nmpc-metrics">
                <div><span>目标函数 J</span><b>{result.objective?.toFixed(3) ?? "—"}</b></div>
                <div><span>动力学最大残差</span><b>{result.dynamics_max_residual.toExponential(2)}</b></div>
                <div><span>决策变量边界最大越界</span><b>{result.decision_bound_max_violation.toExponential(2)}</b></div>
                <div><span>峰值预测速度</span><b>{result.max_predicted_velocity_m_s.toFixed(2)} m/s</b></div>
                <div><span>峰值倾角</span><b>{result.peak_tilt_deg.toFixed(2)}°</b></div>
                <div><span>控制周期占用</span><b>{(result.solver_time_ms / (config.sampleTime * 1000) * 100).toFixed(1)}%</b></div>
              </div>
              {result.first_motor_commands && (
                <div className="quad-nmpc-motors">
                  {result.first_motor_commands.map((command, index) => (
                    <div key={index}><span>{MOTOR_LABELS[index]}</span><b>{(command * 100).toFixed(1)}%</b></div>
                  ))}
                </div>
              )}
              <div className="small-hint">仿真步执行许可：{result.control_authorized ? "通过本次 SIL 动力学与边界检查" : "当前步停止，不应用 NMPC 输出；" + result.fallback_action}</div>
              {result.solver_deadline_reached && <div className="error-message">求解时间预算已触发，当前结果没有控制授权。</div>}
              <div className="small-hint">求解器：{result.solver_message}</div>
              <div className="small-hint">Warm Start：{result.warm_start_used ? "已使用上一轮移位控制序列" : "未使用，采用悬停初值"}</div>
              <div className="small-hint">活跃约束：{result.active_constraints.length ? result.active_constraints.join(" · ") : "无"}</div>
              <p className="small-hint">{result.message}</p>
              <button className="primary-button quad-nmpc-step-button" onClick={executeFirstPredictedStep} disabled={!result.feasible || busy || silBusy || silBenchmarkBusy || flightIdBusy}><StepForward size={14} />在 SIL 预测模型中推进首个采样周期</button>
            </>
          ) : (
            <div className="empty-result"><div className="empty-glyph">NMPC</div><p>设置目标位置、预测步长和约束后运行 SQP。</p><span>优化状态、首个电机指令、预测轨迹和约束活动将在这里显示。</span></div>
          )}
            </div>
      </div>

      {result && (
        <>
          <div className="workbench-section-heading quad-nmpc-chart-heading">
            <div><div className="eyebrow">MULTIPLE-SHOOTING PREDICTION</div><h3>预测轨迹与状态</h3></div>
            <span className="tiny-tag">{config.horizon} steps · {config.sampleTime.toFixed(3)} s</span>
          </div>
          <SimulationTimeline
            title="拖动 NMPC 预测时域，定位每个状态节点与控制量"
            index={activePredictionIndex}
            maxIndex={predictionMaxIndex}
            currentTime={predictionTime}
            endTime={result.predicted_positions_ned_m.length * config.sampleTime}
            startLabel="预测节点 1"
            endLabel={`预测节点 ${result.predicted_positions_ned_m.length}`}
            detail="黄色标记定位当前 x[k+1]；下方同时显示该节点状态、转速和产生它的控制输入"
            onChange={setPredictionIndex}
          />
          {selectedPredictionPosition && selectedPredictionVelocity && selectedPredictionAttitude && selectedPredictionMotorSpeed && selectedPredictionControl && (
            <div className="simulation-scrub-readouts">
              <div><span>预测节点</span><b>x[{activePredictionIndex + 1}] · {predictionTime.toFixed(3)} s</b></div>
              <div><span>预测位置 N / E / D</span><b>{selectedPredictionPosition.map((value) => value.toFixed(3)).join(" / ")} m</b></div>
              <div><span>预测速度 N / E / D</span><b>{selectedPredictionVelocity.map((value) => value.toFixed(3)).join(" / ")} m/s</b></div>
              <div><span>预测姿态 Roll / Pitch / Yaw</span><b>{selectedPredictionAttitude.map((value) => value.toFixed(2)).join(" / ")}°</b></div>
              <div><span>预测电机转速 M1–M4</span><b>{selectedPredictionMotorSpeed.map((value) => value.toFixed(1)).join(" / ")} rad/s</b></div>
              <div><span>对应控制输入 u[{activePredictionIndex}]</span><b>{selectedPredictionControl.map((value) => (value * 100).toFixed(1)).join(" / ")}%</b></div>
            </div>
          )}
          <div className="quad-nmpc-chart-grid">
            <section className="chart-card">
              <div className="chart-card-heading"><strong>三维预测轨迹</strong><span>NED · m</span></div>
              <Plot data={trajectoryData} layout={chartLayout} config={{ displayModeBar: true, displaylogo: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
            </section>
            <section className="chart-card">
              <div className="chart-card-heading"><strong>四电机首步指令</strong><span>uᵢ · 0…1</span></div>
              <div className="quad-nmpc-command-bars">
                {(result.first_motor_commands ?? [0, 0, 0, 0]).map((value, index) => (
                  <div key={index}><span>{MOTOR_LABELS[index]}</span><div><i style={{ width: (value * 100) + "%" }} /></div><b>{(value * 100).toFixed(1)}%</b></div>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
      {silResult && (
        <>
          <section className="chart-card quad-nmpc-sil-chart">
            <div className="chart-card-heading"><strong>实际轨迹与控制模型一步预测</strong><span>预测与被控对象逐采样对齐 · NED</span></div>
            <Plot data={silTrajectoryData} layout={chartLayout} config={{ displayModeBar: true, displaylogo: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
          </section>
          <div className="quad-nmpc-chart-grid">
            <section className="chart-card">
              <div className="chart-card-heading"><strong>位置一步预测误差</strong><span>‖x_actual − x_predicted‖₂ · m</span></div>
              <Plot data={silPositionPredictionErrorData} layout={lineChartLayout} config={{ displayModeBar: true, displaylogo: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
            </section>
            <section className="chart-card">
              <div className="chart-card-heading"><strong>速度一步预测误差</strong><span>‖v_actual − v_predicted‖₂ · m/s</span></div>
              <Plot data={silVelocityPredictionErrorData} layout={lineChartLayout} config={{ displayModeBar: true, displaylogo: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
            </section>
          </div>
        </>
      )}
      {silBenchmarkResult && (
        <>
          <section className="chart-card quad-nmpc-sil-chart">
            <div className="chart-card-heading"><strong>Cold Start / Warm Start 实际轨迹</strong><span>同一初始状态与噪声序列</span></div>
            <Plot data={benchmarkTrajectoryData} layout={chartLayout} config={{ displayModeBar: true, displaylogo: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
          </section>
          <div className="quad-nmpc-chart-grid">
            <section className="chart-card">
              <div className="chart-card-heading"><strong>逐周期求解时间</strong><span>ms / sample</span></div>
              <Plot data={benchmarkSolverTimeData} layout={lineChartLayout} config={{ displayModeBar: true, displaylogo: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
            </section>
            <section className="chart-card">
              <div className="chart-card-heading"><strong>逐周期位置预测误差</strong><span>m · Euclidean norm</span></div>
              <Plot data={benchmarkPredictionErrorData} layout={lineChartLayout} config={{ displayModeBar: true, displaylogo: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
            </section>
          </div>
        </>
      )}

      <div className="quad-nmpc-current-state">
        <div><span>当前 SIL 位置 N / E / D</span><b>{currentState.position.map((value) => value.toFixed(3)).join(" / ")} m</b></div>
        <div><span>当前速度 N / E / D</span><b>{currentState.velocity.map((value) => value.toFixed(3)).join(" / ")} m/s</b></div>
        <div><span>当前姿态 Roll / Pitch / Yaw</span><b>{currentState.attitude.map((value) => value.toFixed(2)).join(" / ")}°</b></div>
        <div><span>当前四电机转速</span><b>{currentState.motorSpeeds.map((value) => value.toFixed(0)).join(" / ")} rad/s</b></div>
      </div>
    </section>
  );
}
