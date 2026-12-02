"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { Data, Layout } from "plotly.js";
import { Activity, Download, Play, RotateCcw, Save, Upload } from "lucide-react";
import { findModelVersion, saveModelVersion } from "@/lib/model-registry";
import { findDatasetVersion, saveDatasetVersion, type BenchDataset } from "@/lib/dataset-registry";

const Plot = dynamic(() => import("react-plotly.js"), {
  ssr: false,
  loading: () => <div className="chart-loading">正在载入四旋翼辨识曲线…</div>,
});

type Config = {
  samples: number;
  sampleTime: number;
  maxMotorSpeed: number;
  thrustCoefficient: number;
  torqueCoefficient: number;
  motorTimeConstant: number;
  processNoiseRatio: number;
  measurementNoiseRatio: number;
  seed: number;
};

type Dataset = BenchDataset;

type IdentificationResult = {
  status: string;
  estimator: "ols" | "iv";
  ols_parameters: {
    thrust_coefficient_n_per_rad_s2: number;
    torque_coefficient_nm_per_rad_s2: number;
    motor_time_constant_s: number;
  };
  iv_parameters: {
    thrust_coefficient_n_per_rad_s2: number;
    torque_coefficient_nm_per_rad_s2: number;
    motor_time_constant_s: number;
  } | null;
  iv_instrument_strength: {
    motor_time_constant_first_stage_f: number;
    thrust_first_stage_f: number;
    yaw_torque_first_stage_f: number;
    burn_in_samples: number;
  } | null;
  iv_reliable: boolean;
  warnings: string[];
  samples: number;
  motor_transitions: number;
  thrust_coefficient_n_per_rad_s2: number;
  torque_coefficient_nm_per_rad_s2: number;
  motor_time_constant_s: number;
  motor_decay_factor: number;
  thrust_sensor_bias_n: number;
  yaw_torque_sensor_bias_nm: number;
  parameter_std: {
    thrust_coefficient_n_per_rad_s2: number;
    torque_coefficient_nm_per_rad_s2: number;
    motor_time_constant_s: number;
  };
  motor_speed_rmse_rad_s: number;
  motor_speed_r2: number;
  thrust_rmse_n: number;
  thrust_r2: number;
  yaw_torque_rmse_nm: number;
  yaw_torque_r2: number;
  thrust_condition_number: number;
  yaw_torque_condition_number: number;
  motor_excitation_rms_rad_s: number;
  predicted_motor_speeds_rad_s: number[][];
  motor_speed_residuals_rad_s: number[][];
  predicted_total_thrust_n: number[];
  thrust_residuals_n: number[];
  predicted_yaw_torque_nm: number[];
  yaw_torque_residuals_nm: number[];
  message: string;
};


type ValidationMetric = {
  rmse: number;
  mae: number;
  mean_error: number;
  r2: number;
  samples: number;
};

type ValidationResponse = {
  status: string;
  reference_run_id: string;
  max_parameter_drift_percent: number;
  results: {
    run_id: string;
    condition: {
      label: string;
      battery_voltage_v: number | null;
      motor_temperature_c: number | null;
      payload_mass_kg: number | null;
      propeller_id: string | null;
    };
    estimator: "ols" | "iv";
    assessment: "parameter_drift_within_limit" | "parameter_drift_exceeds_limit" | "parameter_estimate_unavailable";
    reference_prediction_metrics: {
      motor_speed: ValidationMetric;
      thrust: ValidationMetric;
      yaw_torque: ValidationMetric;
    };
    estimated_parameters: {
      thrust_coefficient_n_per_rad_s2: number;
      torque_coefficient_nm_per_rad_s2: number;
      motor_time_constant_s: number;
    } | null;
    parameter_drift_percent: {
      max_motor_speed_percent: number;
      thrust_coefficient_percent: number;
      torque_coefficient_percent: number;
      motor_time_constant_percent: number;
    } | null;
    warnings: string[];
    estimation_error: string | null;
  }[];
  message: string;
  referenceDatasetVersionId?: string;
  validationDatasetVersionId?: string;
};

const DEFAULT_CONFIG: Config = {
  samples: 400,
  sampleTime: 0.01,
  maxMotorSpeed: 900,
  thrustCoefficient: 8.5e-6,
  torqueCoefficient: 1.6e-7,
  motorTimeConstant: 0.04,
  processNoiseRatio: 0.0005,
  measurementNoiseRatio: 0.0005,
  seed: 42,
};

const STORAGE_KEY = "uav-control-lab:quadrotor-identified-parameters:v1";
const VALIDATION_HISTORY_KEY = "uav-control-lab:quadrotor-validation-history:v1";
const ROTOR_SPIN_SIGNS = [1, -1, 1, -1];
const MOTOR_LABELS = ["M1 前右", "M2 后右", "M3 后左", "M4 前左"];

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


function parseBenchCsv(csvText: string, maxMotorSpeed: number): { dataset: Dataset; sampleTime: number; timeStartS: number } {
  const lines = csvText.replace(/^\uFEFF/, "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length < 10 || lines.length > 2002) {
    throw new Error("CSV 需要包含表头和 9 至 2001 行等间隔测量数据。");
  }
  const headers = lines[0].split(",").map((value) => value.trim().toLowerCase());
  const required = [
    "time_s", "command_m1", "command_m2", "command_m3", "command_m4",
    "speed_m1_rad_s", "speed_m2_rad_s", "speed_m3_rad_s", "speed_m4_rad_s",
    "total_thrust_n", "yaw_torque_nm",
  ];
  const column = new Map<string, number>();
  headers.forEach((name, index) => column.set(name, index));
  for (const name of required) {
    if (!column.has(name)) throw new Error("CSV 缺少必需列：" + name);
  }
  const rows = lines.slice(1).map((line) => line.split(",").map((value) => value.trim()));
  const valueAt = (row: string[], name: string, rowNumber: number) => {
    const raw = row[column.get(name) as number];
    if (raw === undefined || raw === "") throw new Error("CSV 第 " + rowNumber + " 行缺少 " + name);
    const value = Number(raw);
    if (!Number.isFinite(value)) throw new Error("CSV 第 " + rowNumber + " 行的 " + name + " 不是有限数值");
    return value;
  };
  const time = rows.map((row, index) => valueAt(row, "time_s", index + 2));
  const differences = time.slice(1).map((value, index) => value - time[index]);
  if (differences.some((value) => value <= 0)) throw new Error("time_s 必须严格递增。");
  const sorted = [...differences].sort((a, b) => a - b);
  const sampleTime = sorted[Math.floor(sorted.length / 2)];
  if (sampleTime > 0.1) throw new Error("采样周期超过 API 上限 0.1 s。");
  const tolerance = Math.max(1e-6, sampleTime * 0.05);
  if (differences.some((value) => Math.abs(value - sampleTime) > tolerance)) {
    throw new Error("当前辨识器要求近似等间隔采样；请先按统一 Ts 重采样。");
  }
  const motorNames = ["m1", "m2", "m3", "m4"];
  const commands = rows.slice(0, -1).map((row, index) =>
    motorNames.map((motor) => valueAt(row, "command_" + motor, index + 2)),
  );
  const motorSpeeds = rows.map((row, index) =>
    motorNames.map((motor) => valueAt(row, "speed_" + motor + "_rad_s", index + 2)),
  );
  if (commands.some((sample) => sample.some((value) => value < 0 || value > 1))) {
    throw new Error("command_m1 至 command_m4 必须是 0 至 1 的归一化转速指令。");
  }
  if (motorSpeeds.some((sample) => sample.some((value) => value < 0 || value > maxMotorSpeed * 1.2))) {
    throw new Error("实测电机转速必须位于 0 至 1.2 × Ωmax 范围内。");
  }
  return {
    dataset: {
      commands,
      motorSpeeds,
      totalThrust: rows.map((row, index) => valueAt(row, "total_thrust_n", index + 2)),
      yawTorque: rows.map((row, index) => valueAt(row, "yaw_torque_nm", index + 2)),
    },
    sampleTime,
    timeStartS: time[0],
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

const chartBase: Partial<Layout> = {
  autosize: true,
  height: 245,
  margin: { l: 54, r: 14, t: 12, b: 44 },
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor: "rgba(0,0,0,0)",
  font: { color: "#9aabc0", family: "Manrope, sans-serif", size: 10 },
  xaxis: { title: { text: "时间 (s)" }, gridcolor: "#243247" },
  yaxis: { gridcolor: "#243247" },
  legend: { orientation: "h", y: -0.3, font: { size: 9 } },
};

export function QuadrotorMotorIdentificationLab() {
  const [config, setConfig] = useState<Config>(DEFAULT_CONFIG);
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [datasetVersionId, setDatasetVersionId] = useState("");
  const [result, setResult] = useState<IdentificationResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dataSource, setDataSource] = useState<"synthetic" | "csv">("synthetic");
  const [estimator, setEstimator] = useState<"ols" | "iv">("ols");
  const [calibrationRunId, setCalibrationRunId] = useState(() => "CAL-" + Date.now());
  const [validationRunId, setValidationRunId] = useState(() => "HOLDOUT-" + Date.now());
  const [validationDataset, setValidationDataset] = useState<Dataset | null>(null);
  const [validationDatasetVersionId, setValidationDatasetVersionId] = useState("");
  const [validationSampleTime, setValidationSampleTime] = useState(DEFAULT_CONFIG.sampleTime);
  const [validationMaxMotorSpeed, setValidationMaxMotorSpeed] = useState(DEFAULT_CONFIG.maxMotorSpeed);
  const [validationFileName, setValidationFileName] = useState("");
  const [validationConditionLabel, setValidationConditionLabel] = useState("独立台架批次");
  const [validationBatteryVoltage, setValidationBatteryVoltage] = useState(16.0);
  const [validationMotorTemperature, setValidationMotorTemperature] = useState(25.0);
  const [validationPayloadMass, setValidationPayloadMass] = useState(0.0);
  const [validationPropellerId, setValidationPropellerId] = useState("当前桨叶");
  const [maxParameterDriftPercent, setMaxParameterDriftPercent] = useState(10);
  const [validationBusy, setValidationBusy] = useState(false);
  const [validationError, setValidationError] = useState("");
  const [validationHistory, setValidationHistory] = useState<ValidationResponse[]>([]);
  const [validationHistoryLoaded, setValidationHistoryLoaded] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(VALIDATION_HISTORY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ValidationResponse[];
        if (Array.isArray(parsed)) setValidationHistory(parsed);
      }
    } catch {
      setNotice("读取本地独立验证历史失败；当前会话仍可继续验证。");
    } finally {
      setValidationHistoryLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!validationHistoryLoaded) return;
    try {
      window.localStorage.setItem(VALIDATION_HISTORY_KEY, JSON.stringify(validationHistory));
    } catch {
      setNotice("独立验证结果无法写入浏览器本地存储；请保留当前页面或截图记录。");
    }
  }, [validationHistory, validationHistoryLoaded]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const calibrationId = params.get("dataset");
    const holdoutId = params.get("validationDataset");
    const notices: string[] = [];
    if (calibrationId) {
      const version = findDatasetVersion(calibrationId);
      if (version && version.role !== "validation") {
        setDataset(version.data);
        setDatasetVersionId(version.id);
        setDataSource(version.sourceKind === "synthetic" ? "synthetic" : "csv");
        setConfig((previous) => ({
          ...previous,
          samples: version.intervalCount,
          sampleTime: version.sampleTime,
          maxMotorSpeed: version.maxMotorSpeedRadS,
        }));
        setResult(null);
        notices.push("已从数据集库载入 " + version.id + "。");
      } else {
        setError("找不到可用于辨识的校准数据集：" + calibrationId);
      }
    }
    if (holdoutId) {
      const version = findDatasetVersion(holdoutId);
      if (version?.role === "validation") {
        setValidationDataset(version.data);
        setValidationDatasetVersionId(version.id);
        setValidationSampleTime(version.sampleTime);
        setValidationMaxMotorSpeed(version.maxMotorSpeedRadS);
        setValidationFileName(version.sourceFileName || version.name);
        notices.push("已载入独立验证数据集 " + version.id + "。");
      } else {
        setValidationError("找不到独立验证数据集：" + holdoutId);
      }
    }
    if (notices.length > 0) setNotice(notices.join(" "));
    if (calibrationId || holdoutId) {
      params.delete("dataset");
      params.delete("validationDataset");
      window.history.replaceState(null, "", window.location.pathname + (params.size ? "?" + params.toString() : "") + window.location.hash);
    }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  function updateConfig<K extends keyof Config>(key: K, value: Config[K]) {
    setConfig((previous) => ({ ...previous, [key]: value }));
    setDataset(null);
    setDatasetVersionId("");
    setDataSource("synthetic");
    setResult(null);
    setError("");
    setNotice("");
  }

  function generateDataset(): Dataset {
    const random = createRandom(config.seed);
    const commands: number[][] = [];
    const levels = [0.35, 0.5, 0.65, 0.8, 0.95];
    for (let index = 0; index < config.samples; index += 1) {
      if (index % 4 === 0 || index === 0) {
        commands.push(Array.from({ length: 4 }, () => levels[Math.floor(random.uniform() * levels.length)]));
      } else {
        commands.push([...commands[index - 1]]);
      }
    }

    const alpha = Math.exp(-config.sampleTime / config.motorTimeConstant);
    const initialHoverSpeed = Math.sqrt(1.5 * 9.80665 / (4 * config.thrustCoefficient));
    const trueSpeeds: number[][] = [[0, 1, 2, 3].map(() => Math.min(config.maxMotorSpeed * 0.95, initialHoverSpeed))];
    const processStd = config.processNoiseRatio * config.maxMotorSpeed;
    const measurementStd = config.measurementNoiseRatio * config.maxMotorSpeed;
    for (let index = 0; index < config.samples; index += 1) {
      const next = [0, 1, 2, 3].map((motor) => {
        const target = commands[index][motor] * config.maxMotorSpeed;
        const propagated = alpha * trueSpeeds[index][motor] + (1 - alpha) * target;
        return Math.max(0, Math.min(config.maxMotorSpeed * 1.05, propagated + processStd * random.normal()));
      });
      trueSpeeds.push(next);
    }

    const measuredSpeeds = trueSpeeds.map((sample) =>
      sample.map((speed) => Math.max(0, Math.min(
        config.maxMotorSpeed * 1.2,
        speed + measurementStd * random.normal(),
      ))),
    );
    const fullScaleThrust = 4 * config.thrustCoefficient * config.maxMotorSpeed ** 2;
    const fullScaleYawTorque = 4 * config.torqueCoefficient * config.maxMotorSpeed ** 2;
    const totalThrust = trueSpeeds.map((sample) =>
      config.thrustCoefficient * sample.reduce((sum, speed) => sum + speed * speed, 0)
      + config.measurementNoiseRatio * fullScaleThrust * random.normal(),
    );
    const yawTorque = trueSpeeds.map((sample) =>
      -config.torqueCoefficient * sample.reduce(
        (sum, speed, motor) => sum + ROTOR_SPIN_SIGNS[motor] * speed * speed,
        0,
      ) + config.measurementNoiseRatio * fullScaleYawTorque * random.normal(),
    );

    return { commands, motorSpeeds: measuredSpeeds, totalThrust, yawTorque };
  }

  async function importBenchCsv(file: File) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const rawCsvText = await file.text();
      const parsed = parseBenchCsv(rawCsvText, config.maxMotorSpeed);
      const savedDataset = await saveDatasetVersion({
        name: file.name,
        sourceKind: "bench-csv",
        role: "calibration",
        sampleTime: parsed.sampleTime,
        timeStartS: parsed.timeStartS,
        maxMotorSpeedRadS: config.maxMotorSpeed,
        sourceFileName: file.name,
        rawCsvText,
        data: parsed.dataset,
      });
      setDataset(parsed.dataset);
      setDatasetVersionId(savedDataset.id);
      setDataSource("csv");
      setResult(null);
      setConfig((previous) => ({
        ...previous,
        samples: parsed.dataset.commands.length,
        sampleTime: parsed.sampleTime,
      }));
      setNotice("已导入并登记原始数据集 " + savedDataset.id + "；" + parsed.dataset.commands.length + " 个控制间隔、"
        + parsed.dataset.motorSpeeds.length + " 组测量值。原始 CSV 不会被后续处理覆盖。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "CSV 文件读取失败。");
    } finally {
      setBusy(false);
    }
  }


  async function importValidationCsv(file: File) {
    setValidationError("");
    setValidationDataset(null);
    setValidationDatasetVersionId("");
    setValidationFileName("");
    try {
      const rawCsvText = await file.text();
      const parsed = parseBenchCsv(rawCsvText, validationMaxMotorSpeed);
      const savedDataset = await saveDatasetVersion({
        name: file.name,
        sourceKind: "bench-csv",
        role: "validation",
        sampleTime: parsed.sampleTime,
        timeStartS: parsed.timeStartS,
        maxMotorSpeedRadS: validationMaxMotorSpeed,
        sourceFileName: file.name,
        rawCsvText,
        data: parsed.dataset,
      });
      setValidationDataset(parsed.dataset);
      setValidationDatasetVersionId(savedDataset.id);
      setValidationSampleTime(parsed.sampleTime);
      setValidationFileName(file.name);
      setNotice("已登记独立验证数据集 " + savedDataset.id + "，共 " + parsed.dataset.commands.length + " 个控制间隔。该文件不会参与参考参数拟合。");
    } catch (cause) {
      setValidationError(cause instanceof Error ? cause.message : "独立验证 CSV 读取失败。");
    }
  }

  async function runIndependentValidation() {
    if (!result || !validationDataset) {
      setValidationError("请先完成参考模型辨识，并导入另一批独立台架 CSV 数据。");
      return;
    }
    if (validationHistory.some((batch) => batch.results.some((item) => item.run_id === validationRunId.trim()))) {
      setValidationError("该验证批次 ID 已经记录，请使用新的批次 ID。");
      return;
    }
    if (validationRunId.trim() === calibrationRunId.trim()) {
      setValidationError("验证批次 ID 必须与参考校准批次 ID 不同。");
      return;
    }
    const referenceModel = findModelVersion(calibrationRunId);
    const referenceDataset = datasetVersionId ? findDatasetVersion(datasetVersionId) : undefined;
    const holdoutDataset = validationDatasetVersionId ? findDatasetVersion(validationDatasetVersionId) : undefined;
    if (!referenceModel || !referenceDataset || !holdoutDataset || holdoutDataset.role !== "validation") {
      setValidationError("请先保存参考模型，并确保校准数据集和独立验证数据集均已登记。");
      return;
    }
    if (referenceDataset.contentHash === holdoutDataset.contentHash) {
      setValidationError("校准数据与验证数据内容完全相同，不能作为独立验证。请导入另一批真实采集数据。");
      return;
    }
    setValidationBusy(true);
    setValidationError("");
    try {
      const base = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1";
      const response = await fetch(base + "/identification/quadrotor-motors/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reference_run_id: calibrationRunId,
          reference_parameters: {
            max_motor_speed_rad_s: config.maxMotorSpeed,
            thrust_coefficient_n_per_rad_s2: result.thrust_coefficient_n_per_rad_s2,
            torque_coefficient_nm_per_rad_s2: result.torque_coefficient_nm_per_rad_s2,
            motor_time_constant_s: result.motor_time_constant_s,
            thrust_sensor_bias_n: result.thrust_sensor_bias_n,
            yaw_torque_sensor_bias_nm: result.yaw_torque_sensor_bias_nm,
          },
          max_parameter_drift_percent: maxParameterDriftPercent,
          datasets: [{
            run_id: validationRunId.trim(),
            condition: {
              label: validationConditionLabel,
              battery_voltage_v: validationBatteryVoltage,
              motor_temperature_c: validationMotorTemperature,
              payload_mass_kg: validationPayloadMass,
              propeller_id: validationPropellerId,
            },
            data: {
              estimator,
              sample_time_s: validationSampleTime,
              max_motor_speed_rad_s: validationMaxMotorSpeed,
              motor_commands: validationDataset.commands,
              motor_speeds_rad_s: validationDataset.motorSpeeds,
              total_thrust_n: validationDataset.totalThrust,
              yaw_torque_nm: validationDataset.yawTorque,
            },
          }],
        }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(typeof body?.detail === "string" ? body.detail : "独立验证 API 返回 " + response.status);
      }
      const validated = body as ValidationResponse;
      const validatedWithProvenance: ValidationResponse = {
        ...validated,
        referenceDatasetVersionId: referenceDataset.id,
        validationDatasetVersionId: holdoutDataset.id,
      };
      setValidationHistory((previous) => [...previous, validatedWithProvenance].slice(-40));

      const holdoutResult = validated.results[0];
      let childVersionNotice = "";
      if (holdoutResult) {
        const drift = holdoutResult.parameter_drift_percent;
        const metrics = holdoutResult.reference_prediction_metrics;
        try {
          saveModelVersion({
            ...referenceModel,
            id: "QPV-" + Date.now().toString(36).toUpperCase() + "-" + holdoutDataset.contentHash.slice(0, 8).toUpperCase(),
            title: referenceModel.title + " · 独立验证",
            sourceRunId: holdoutResult.run_id,
            createdAt: new Date().toISOString(),
            source: "independent-bench-validation",
            dataSource: "bench-csv-holdout",
            estimator: holdoutResult.estimator,
            validationStatus: holdoutResult.assessment,
            parentModelIds: [referenceModel.id],
            datasetVersionIds: [...new Set([...(referenceModel.datasetVersionIds ?? []), holdoutDataset.id])],
            operatingConditions: {
              ...referenceModel.operatingConditions,
              validationCondition: holdoutResult.condition.label,
              validationBatteryVoltageV: holdoutResult.condition.battery_voltage_v,
              validationMotorTemperatureC: holdoutResult.condition.motor_temperature_c,
              validationPayloadMassKg: holdoutResult.condition.payload_mass_kg,
              validationPropellerId: holdoutResult.condition.propeller_id,
              validationSampleTime: holdoutDataset.sampleTime,
              validationSamples: holdoutDataset.intervalCount,
            },
            metrics: {
              ...referenceModel.metrics,
              validationMotorSpeedRmse: metrics.motor_speed.rmse,
              validationMotorSpeedR2: metrics.motor_speed.r2,
              validationThrustRmse: metrics.thrust.rmse,
              validationThrustR2: metrics.thrust.r2,
              validationYawTorqueRmse: metrics.yaw_torque.rmse,
              validationYawTorqueR2: metrics.yaw_torque.r2,
              ...(drift ? {
                maxMotorSpeedDriftPercent: drift.max_motor_speed_percent,
                thrustCoefficientDriftPercent: drift.thrust_coefficient_percent,
                torqueCoefficientDriftPercent: drift.torque_coefficient_percent,
                motorTimeConstantDriftPercent: drift.motor_time_constant_percent,
              } : {}),
            },
          });
          childVersionNotice = " 已生成独立验证子版本，父版本保持不变。";
        } catch (cause) {
          childVersionNotice = " 验证结果已保存，但验证子版本登记失败：" + (cause instanceof Error ? cause.message : "未知错误");
        }
      }
      setNotice("独立验证结果已记录；参考模型未被覆盖。" + childVersionNotice);
      setValidationDataset(null);
      setValidationDatasetVersionId("");
      setValidationFileName("");
      setValidationRunId("HOLDOUT-" + Date.now());
    } catch (cause) {
      setValidationError(cause instanceof Error ? cause.message : "独立模型验证失败。");
    } finally {
      setValidationBusy(false);
    }
  }

  async function runIdentification() {
    setBusy(true);
    setError("");
    setNotice("");
    setResult(null);
    setValidationError("");
    try {
      const generated = dataset ?? generateDataset();
      const source = dataset ? dataSource : "synthetic";
      const existingDataset = datasetVersionId ? findDatasetVersion(datasetVersionId) : undefined;
      const registeredDataset = existingDataset ?? await saveDatasetVersion({
        name: source === "synthetic" ? "合成四旋翼台架数据 · Seed " + config.seed : "导入台架数据",
        sourceKind: source === "synthetic" ? "synthetic" : "bench-csv",
        role: "calibration",
        sampleTime: config.sampleTime,
        timeStartS: 0,
        maxMotorSpeedRadS: config.maxMotorSpeed,
        generationConfig: source === "synthetic" ? {
          samples: config.samples,
          sampleTime: config.sampleTime,
          maxMotorSpeed: config.maxMotorSpeed,
          thrustCoefficient: config.thrustCoefficient,
          torqueCoefficient: config.torqueCoefficient,
          motorTimeConstant: config.motorTimeConstant,
          processNoiseRatio: config.processNoiseRatio,
          measurementNoiseRatio: config.measurementNoiseRatio,
          seed: config.seed,
        } : undefined,
        data: generated,
      });
      setDataset(generated);
      setDatasetVersionId(registeredDataset.id);
      const base = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1";
      const response = await fetch(base + "/identification/quadrotor-motors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          estimator,
          sample_time_s: config.sampleTime,
          max_motor_speed_rad_s: config.maxMotorSpeed,
          motor_commands: generated.commands,
          motor_speeds_rad_s: generated.motorSpeeds,
          total_thrust_n: generated.totalThrust,
          yaw_torque_nm: generated.yawTorque,
        }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(typeof body?.detail === "string" ? body.detail : "四旋翼参数辨识 API 返回 " + response.status);
      }
      setDataset(generated);
      setDataSource(source);
      setResult(body as IdentificationResult);
      setCalibrationRunId("CAL-" + Date.now());
      setValidationRunId("HOLDOUT-" + Date.now());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "四旋翼参数辨识失败");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setConfig(DEFAULT_CONFIG);
    setDataset(null);
    setDatasetVersionId("");
    setDataSource("synthetic");
    setEstimator("ols");
    setResult(null);
    setError("");
    setNotice("");
    setCalibrationRunId("CAL-" + Date.now());
    setValidationRunId("HOLDOUT-" + Date.now());
    setValidationDataset(null);
    setValidationDatasetVersionId("");
    setValidationFileName("");
    setValidationError("");
    setValidationSampleTime(DEFAULT_CONFIG.sampleTime);
    setValidationMaxMotorSpeed(DEFAULT_CONFIG.maxMotorSpeed);
    setValidationConditionLabel("独立台架批次");
    setValidationBatteryVoltage(16.0);
    setValidationMotorTemperature(25.0);
    setValidationPayloadMass(0.0);
    setValidationPropellerId("当前桨叶");
    setMaxParameterDriftPercent(10);
  }

  function saveParametersForPhysicsModel() {
    if (!result) return;
    const snapshot = {
      schemaVersion: 1,
      id: calibrationRunId,
      createdAt: new Date().toISOString(),
      source: dataSource === "synthetic" ? "synthetic-four-motor-identification" : "csv-bench-identification",
      dataSource,
      estimator: result.estimator,
      ivReliable: result.iv_reliable,
      ivParameters: result.iv_parameters,
      ivInstrumentStrength: result.iv_instrument_strength,
      validationStatus: dataSource === "synthetic" ? "synthetic-only" : "needs-independent-validation",
      operatingConditions: {
        sampleTime: config.sampleTime,
        samples: config.samples,
        maxMotorSpeed: config.maxMotorSpeed,
        processNoiseRatio: dataSource === "synthetic" ? config.processNoiseRatio : null,
        measurementNoiseRatio: dataSource === "synthetic" ? config.measurementNoiseRatio : null,
        seed: config.seed,
      },
      parameters: {
        thrustCoefficient: result.thrust_coefficient_n_per_rad_s2,
        torqueCoefficient: result.torque_coefficient_nm_per_rad_s2,
        motorTimeConstant: result.motor_time_constant_s,
      },
      parameterStd: result.parameter_std,
      metrics: {
        motorSpeedRmse: result.motor_speed_rmse_rad_s,
        thrustRmse: result.thrust_rmse_n,
        thrustR2: result.thrust_r2,
        yawTorqueRmse: result.yaw_torque_rmse_nm,
        yawTorqueR2: result.yaw_torque_r2,
      },
    };
    try {
      saveModelVersion({
        schemaVersion: 1,
        id: snapshot.id,
        kind: "quadrotor-propulsion",
        ...(datasetVersionId ? { datasetVersionIds: [datasetVersionId] } : {}),
        title: "四旋翼推进模型",
        sourceRunId: snapshot.id,
        createdAt: snapshot.createdAt,
        source: snapshot.source,
        dataSource: snapshot.dataSource,
        estimator: snapshot.estimator,
        validationStatus: snapshot.validationStatus,
        operatingConditions: snapshot.operatingConditions,
        parameters: snapshot.parameters,
        parameterStd: {
          thrustCoefficient: snapshot.parameterStd.thrust_coefficient_n_per_rad_s2,
          torqueCoefficient: snapshot.parameterStd.torque_coefficient_nm_per_rad_s2,
          motorTimeConstant: snapshot.parameterStd.motor_time_constant_s,
        },
        metrics: snapshot.metrics,
      });
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
        setNotice("辨识参数已保存到统一模型库。打开“物理模型中心”时，可将 kf、km、τm 载入六自由度仿真。");
      } catch {
        setNotice("模型版本已保存到统一模型库，但旧版兼容快照写入失败。");
      }
    } catch {
      setNotice("统一模型版本保存失败。请检查浏览器本地存储空间或确认该辨识批次尚未登记。");
    }
  }

  function exportCsv() {
    if (!dataset || !result) return;
    const rows = [[
      "time_s", "command_m1", "command_m2", "command_m3", "command_m4",
      "speed_m1_rad_s", "speed_m2_rad_s", "speed_m3_rad_s", "speed_m4_rad_s",
      "total_thrust_n", "predicted_total_thrust_n", "thrust_residual_n",
      "yaw_torque_nm", "predicted_yaw_torque_nm", "yaw_torque_residual_nm",
    ].join(",")];
    for (let index = 0; index < dataset.motorSpeeds.length; index += 1) {
      const command = index < dataset.commands.length ? dataset.commands[index] : [NaN, NaN, NaN, NaN];
      const values = [
        (index * config.sampleTime).toFixed(6),
        ...command.map((value) => Number.isFinite(value) ? value.toFixed(6) : ""),
        ...dataset.motorSpeeds[index].map((value) => value.toFixed(6)),
        dataset.totalThrust[index].toFixed(8),
        result.predicted_total_thrust_n[index].toFixed(8),
        result.thrust_residuals_n[index].toFixed(8),
        dataset.yawTorque[index].toFixed(9),
        result.predicted_yaw_torque_nm[index].toFixed(9),
        result.yaw_torque_residuals_nm[index].toFixed(9),
      ];
      rows.push(values.join(","));
    }
    const blob = new Blob(["\uFEFF" + rows.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "quadrotor-motor-identification.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const motorTraces: Data[] = dataset && result ? [0, 1, 2, 3].flatMap((motor) => {
    const time = result.predicted_motor_speeds_rad_s.map((_, index) => (index + 1) * config.sampleTime);
    return [
      {
        x: time,
        y: dataset.motorSpeeds.slice(1).map((sample) => sample[motor]),
        type: "scatter",
        mode: "lines",
        name: MOTOR_LABELS[motor] + " 测量",
        line: { width: 1.3, dash: "solid" },
      },
      {
        x: time,
        y: result.predicted_motor_speeds_rad_s.map((sample) => sample[motor]),
        type: "scatter",
        mode: "lines",
        name: MOTOR_LABELS[motor] + " 预测",
        line: { width: 1.7, dash: "dash" },
      },
    ];
  }) : [];

  const thrustTraces: Data[] = dataset && result ? [
    { x: dataset.totalThrust.map((_, index) => index * config.sampleTime), y: dataset.totalThrust, type: "scatter", mode: "lines", name: "测量总推力", line: { width: 1.5 } },
    { x: dataset.totalThrust.map((_, index) => index * config.sampleTime), y: result.predicted_total_thrust_n, type: "scatter", mode: "lines", name: "模型预测", line: { width: 1.8, dash: "dash" } },
  ] : [];

  const yawTraces: Data[] = dataset && result ? [
    { x: dataset.yawTorque.map((_, index) => index * config.sampleTime), y: dataset.yawTorque, type: "scatter", mode: "lines", name: "测量偏航反扭矩", line: { width: 1.5 } },
    { x: dataset.yawTorque.map((_, index) => index * config.sampleTime), y: result.predicted_yaw_torque_nm, type: "scatter", mode: "lines", name: "模型预测", line: { width: 1.8, dash: "dash" } },
  ] : [];

  return (
    <section className="panel quadrotor-identification-workbench">
      <div className="panel-heading">
        <div><div className="eyebrow">QUADROTOR PROPULSION / PARAMETER ESTIMATION</div><h2>四旋翼推进系统参数辨识</h2></div>
        <span className="tiny-tag">kf · km · τm</span>
      </div>
      <p className="panel-intro">使用四路电机指令、实测转速、总推力与偏航反扭矩，分别估计旋翼推力系数、电机反扭矩系数和电机一阶时间常数。当前实验生成带噪声的支持可复现的合成台架数据，也可导入同步采集的真实 CSV 台架记录。</p>

      <div className="quad-id-model-note">
        <div><strong>推力模型</strong><span>T = kf Σ Ωᵢ²</span></div>
        <div><strong>偏航反扭矩</strong><span>τz = −km Σ sᵢ Ωᵢ²</span></div>
        <div><strong>电机动态</strong><span>Ω̇ᵢ = (uᵢ Ωmax − Ωᵢ) / τm</span></div>
        <div><strong>转子符号</strong><span>s = [+1, −1, +1, −1]</span></div>
      </div>

      <div className="lab-panel quad-id-controls">
        <div className="lab-controls">
          <div className="lab-section-label">SYNTHETIC PLANT / GROUND TRUTH · CSV 模式不使用这些真值</div>
          <RangeControl id="quad-id-kf" label="仿真真实推力系数 kf" value={config.thrustCoefficient} min={4e-6} max={14e-6} step={0.25e-6} format={(value) => value.toExponential(3)} onChange={(value) => updateConfig("thrustCoefficient", value)} />
          <RangeControl id="quad-id-km" label="仿真真实反扭矩系数 km" value={config.torqueCoefficient} min={0.8e-7} max={3e-7} step={0.1e-7} format={(value) => value.toExponential(3)} onChange={(value) => updateConfig("torqueCoefficient", value)} />
          <RangeControl id="quad-id-tau" label="仿真真实电机时间常数 τm" value={config.motorTimeConstant} min={0.02} max={0.12} step={0.002} format={(value) => value.toFixed(3) + " s"} onChange={(value) => updateConfig("motorTimeConstant", value)} />
          <RangeControl id="quad-id-max-speed" label="最大电机角速度 Ωmax" value={config.maxMotorSpeed} min={100} max={3000} step={10} format={(value) => value.toFixed(0) + " rad/s"} onChange={(value) => updateConfig("maxMotorSpeed", value)} />

          <div className="lab-section-label quad-divider">EXCITATION & SAMPLING · 噪声控制仅用于合成数据</div>
          <div className="lab-field">
            <div className="control-row"><label htmlFor="quad-id-samples">辨识样本数</label><strong>{config.samples} 个间隔</strong></div>
            <input id="quad-id-samples" className="field-number" type="number" min={100} max={2000} step={1} value={config.samples} onChange={(event) => updateConfig("samples", Math.min(2000, Math.max(100, Number(event.target.value) || 100)))} />
          </div>
          <div className="lab-field">
            <div className="control-row"><label htmlFor="quad-id-dt">采样周期 Ts</label><strong>{config.sampleTime.toFixed(4)} s</strong></div>
            <input id="quad-id-dt" className="field-number" type="number" min={0.00001} max={0.1} step="any" value={config.sampleTime} onChange={(event) => updateConfig("sampleTime", Math.min(0.1, Math.max(0.00001, Number(event.target.value) || 0.00001)))} />
          </div>
          <div className="lab-field">
            <div className="control-row"><label htmlFor="quad-id-estimator">参数估计方法</label><strong>{estimator.toUpperCase()}</strong></div>
            <select id="quad-id-estimator" className="field-number" value={estimator} onChange={(event) => setEstimator(event.target.value as "ols" | "iv")}>
              <option value="ols">普通最小二乘 OLS</option>
              <option value="iv">工具变量法 2SLS / IV</option>
            </select>
          </div>
          <p className="small-hint">IV 使用外部电机指令生成的转速轨迹作为工具变量，降低 RPM 测量噪声进入回归量造成的偏差。要求激励指令外生且与测量严格同步；若第一阶段 F 统计量不足，IV 结果不会被授权用于参数载入。</p>
          <RangeControl id="quad-id-process-noise" label="过程噪声标准差" value={config.processNoiseRatio} min={0} max={0.003} step={0.0001} format={(value) => (value * 100).toFixed(2) + "% Ωmax"} onChange={(value) => updateConfig("processNoiseRatio", value)} />
          <RangeControl id="quad-id-measurement-noise" label="测量噪声标准差" value={config.measurementNoiseRatio} min={0} max={0.05} step={0.001} format={(value) => (value * 100).toFixed(2) + "% 满量程"} onChange={(value) => updateConfig("measurementNoiseRatio", value)} />
          <div className="lab-field">
            <div className="control-row"><label htmlFor="quad-id-seed">随机种子</label><strong>{config.seed}</strong></div>
            <input id="quad-id-seed" className="field-number" type="number" min={1} max={999999} value={config.seed} onChange={(event) => updateConfig("seed", Math.min(999999, Math.max(1, Number(event.target.value) || 1)))} />
          </div>
          <div className="quad-id-import-row">
            <label className="ghost-button quad-id-upload-button" htmlFor="quad-id-csv-file"><Upload size={13} />导入台架 CSV</label>
            <input id="quad-id-csv-file" type="file" accept=".csv,text/csv" className="quad-id-file-input" disabled={busy} onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              if (file) void importBenchCsv(file);
              event.currentTarget.value = "";
            }} />
            <span>{dataSource === "csv" ? "当前数据源：CSV 台架记录" : "当前数据源：可复现合成数据"}</span>
          </div>
          <p className="small-hint">CSV 表头要求：time_s、command_m1…m4、speed_m1_rad_s…m4、total_thrust_n、yaw_torque_nm。每行对应一个采样时刻；末行电机指令可留空。必须近似等间隔采样。</p>
          <div className="button-row">
            <button className="primary-button" onClick={runIdentification} disabled={busy}><Play size={15} />{busy ? "生成数据并辨识…" : "运行推进系统辨识"}</button>
            <button className="ghost-button" onClick={reset} disabled={busy}><RotateCcw size={14} />恢复默认参数</button>
          </div>
          <p className="small-hint">每个电机独立接受分段 PRBS 目标转速。过程噪声作用于真实电机转速状态；测量噪声分别作用于转速、推力台和扭矩台读数。相同参数与随机种子可复现实验。</p>
        </div>

        <div className="result-panel quad-id-result-panel">
          <div className="result-title">辨识结果 / 参数不确定度</div>
          {error ? <div className="error-message">{error}</div> : result ? (
            <>
              <div className="parameter-grid quad-id-parameter-grid">
                <div><span>估计 kf</span><b>{result.thrust_coefficient_n_per_rad_s2.toExponential(4)}</b><small>{dataSource === "synthetic" ? "真值 " + config.thrustCoefficient.toExponential(3) : "CSV 实测 · 真值未知"}</small><small>近似 ±1.96σ { (1.96 * result.parameter_std.thrust_coefficient_n_per_rad_s2).toExponential(2) }</small></div>
                <div><span>估计 km</span><b>{result.torque_coefficient_nm_per_rad_s2.toExponential(4)}</b><small>{dataSource === "synthetic" ? "真值 " + config.torqueCoefficient.toExponential(3) : "CSV 实测 · 真值未知"}</small><small>近似 ±1.96σ { (1.96 * result.parameter_std.torque_coefficient_nm_per_rad_s2).toExponential(2) }</small></div>
                <div><span>估计 τm</span><b>{result.motor_time_constant_s.toFixed(5)} s</b><small>{dataSource === "synthetic" ? "真值 " + config.motorTimeConstant.toFixed(3) + " s" : "CSV 实测 · 真值未知"}</small><small>近似 ±1.96σ {(1.96 * result.parameter_std.motor_time_constant_s).toFixed(5)} s</small></div>
              </div>
              <div className="quad-id-estimator-comparison">
                <div className="quad-id-comparison-heading">
                  <strong>OLS 与 IV 估计对照</strong>
                  <span className={result.iv_reliable ? "state-current" : "state-muted"}>{result.iv_reliable ? "IV 工具变量强度通过" : "IV 可信度不足"}</span>
                </div>
                <div className="quad-id-comparison-grid">
                  <div><span>方法</span><b>OLS</b><b>IV / 2SLS</b></div>
                  <div><span>kf (N·s²/rad²)</span><b>{result.ols_parameters.thrust_coefficient_n_per_rad_s2.toExponential(3)}</b><b>{result.iv_parameters?.thrust_coefficient_n_per_rad_s2.toExponential(3) ?? "不可用"}</b></div>
                  <div><span>km (N·m·s²/rad²)</span><b>{result.ols_parameters.torque_coefficient_nm_per_rad_s2.toExponential(3)}</b><b>{result.iv_parameters?.torque_coefficient_nm_per_rad_s2.toExponential(3) ?? "不可用"}</b></div>
                  <div><span>τm (s)</span><b>{result.ols_parameters.motor_time_constant_s.toFixed(5)}</b><b>{result.iv_parameters?.motor_time_constant_s.toFixed(5) ?? "不可用"}</b></div>
                </div>
                {result.iv_instrument_strength && (
                  <div className="quad-id-instrument-strength">
                    <span>第一阶段 F：电机 {result.iv_instrument_strength.motor_time_constant_first_stage_f.toFixed(1)} · 推力 {result.iv_instrument_strength.thrust_first_stage_f.toFixed(1)} · 偏航 {result.iv_instrument_strength.yaw_torque_first_stage_f.toFixed(1)}</span>
                    <span>瞬态预热剔除 {result.iv_instrument_strength.burn_in_samples} 个样本</span>
                  </div>
                )}
                {result.warnings.map((warning) => <p className="small-hint quad-id-warning" key={warning}>{warning}</p>)}
                <p className="small-hint">当前主结果：{result.estimator.toUpperCase()}。第一阶段 F ≥ 10 是常用弱工具变量筛查经验阈值，不代表模型正确或参数已通过真实飞行验证。</p>
              </div>
              <div className="quad-id-metrics">
                <div><span>电机响应 RMSE / R²</span><b>{result.motor_speed_rmse_rad_s.toFixed(3)} rad/s / {result.motor_speed_r2.toFixed(4)}</b></div>
                <div><span>推力 RMSE / R²</span><b>{result.thrust_rmse_n.toFixed(4)} N / {result.thrust_r2.toFixed(4)}</b></div>
                <div><span>偏航扭矩 RMSE / R²</span><b>{result.yaw_torque_rmse_nm.toExponential(2)} / {result.yaw_torque_r2.toFixed(4)}</b></div>
                <div><span>电机衰减因子 α</span><b>{result.motor_decay_factor.toFixed(6)}</b></div>
                <div><span>推力回归条件数</span><b>{result.thrust_condition_number.toFixed(2)}</b></div>
                <div><span>偏航回归条件数</span><b>{result.yaw_torque_condition_number.toFixed(2)}</b></div>
                <div><span>电机瞬态激励 RMS</span><b>{result.motor_excitation_rms_rad_s.toFixed(2)} rad/s</b></div>
                <div><span>推力台零偏 bT</span><b>{result.thrust_sensor_bias_n.toFixed(4)} N</b></div>
                <div><span>偏航扭矩台零偏 bτ</span><b>{result.yaw_torque_sensor_bias_nm.toExponential(3)} N·m</b></div>
              </div>
              <div className="result-actions quad-id-actions">
                <span className="tiny-tag">{dataSource === "synthetic" ? "合成台架数据 · 非实机认证" : "CSV 台架数据 · 待独立验证"}</span>
                {datasetVersionId && <a className="ghost-button" href={"/datasets?dataset=" + encodeURIComponent(datasetVersionId)}>数据集 {datasetVersionId}</a>}
                <button className="primary-button" onClick={saveParametersForPhysicsModel} disabled={result.estimator === "iv" && !result.iv_reliable}><Save size={13} />保存参数供物理模型载入</button>
                <button className="ghost-button" onClick={exportCsv}><Download size={13} />导出辨识数据 CSV</button>
              </div>
              {notice && <p className="small-hint quad-id-notice">{notice}</p>}
              <p className="small-hint">{result.message}</p>
            </>
          ) : (
            <div className="empty-result"><div className="empty-glyph">kf / km / τ</div><p>配置台架参数、激励与噪声后运行辨识。</p><span>估计值、标准差、拟合误差和激励条件数将在这里显示。</span></div>
          )}
        </div>
      </div>

      {result && dataSource === "csv" && (
        <section className="quad-id-validation-panel">
          <div className="workbench-section-heading">
            <div><div className="eyebrow">INDEPENDENT HOLDOUT / MODEL DRIFT</div><h3>独立数据集验证与工况漂移</h3></div>
            <span className="tiny-tag">冻结参考模型</span>
          </div>
          <p className="small-hint">参考批次 {calibrationRunId} 的参数保持冻结。请先保存参考参数为模型版本，再导入另一轮独立采集的 CSV；验证数据只用于计算预测误差，并单独重估参数以观察电压、温度、载荷和桨叶变化造成的漂移，不会回写参考模型。</p>
          <div className="quad-id-validation-grid">
            <div className="lab-field">
              <label htmlFor="quad-id-validation-file" className="ghost-button quad-id-upload-button"><Upload size={13} />导入独立验证 CSV</label>
              <input id="quad-id-validation-file" type="file" accept=".csv,text/csv" className="quad-id-file-input" disabled={validationBusy} onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file) void importValidationCsv(file);
                event.currentTarget.value = "";
              }} />
              <span className="small-hint">{validationFileName || "必须使用不同采集批次，不能重复使用校准数据"}</span>
            </div>
            <div className="lab-field"><label htmlFor="quad-id-validation-run">验证批次 ID</label><input id="quad-id-validation-run" className="field-number" value={validationRunId} onChange={(event) => setValidationRunId(event.target.value)} /></div>
            <div className="lab-field"><label htmlFor="quad-id-validation-label">工况名称</label><input id="quad-id-validation-label" className="field-number" value={validationConditionLabel} onChange={(event) => setValidationConditionLabel(event.target.value)} /></div>
            <div className="lab-field"><label htmlFor="quad-id-validation-maxrpm">该工况最大转速 Ωmax (rad/s)</label><input id="quad-id-validation-maxrpm" className="field-number" type="number" min={101} max={3000} value={validationMaxMotorSpeed} onChange={(event) => setValidationMaxMotorSpeed(Math.min(3000, Math.max(101, Number(event.target.value) || 900)))} /></div>
            <div className="lab-field"><label htmlFor="quad-id-validation-voltage">电池电压 (V)</label><input id="quad-id-validation-voltage" className="field-number" type="number" min={0.1} max={100} step={0.1} value={validationBatteryVoltage} onChange={(event) => setValidationBatteryVoltage(Number(event.target.value) || 0.1)} /></div>
            <div className="lab-field"><label htmlFor="quad-id-validation-temp">电机温度 (°C)</label><input id="quad-id-validation-temp" className="field-number" type="number" min={-50} max={200} step={1} value={validationMotorTemperature} onChange={(event) => setValidationMotorTemperature(Number(event.target.value) || 0)} /></div>
            <div className="lab-field"><label htmlFor="quad-id-validation-payload">载荷质量 (kg)</label><input id="quad-id-validation-payload" className="field-number" type="number" min={0} max={100} step={0.1} value={validationPayloadMass} onChange={(event) => setValidationPayloadMass(Math.max(0, Number(event.target.value) || 0))} /></div>
            <div className="lab-field"><label htmlFor="quad-id-validation-prop">桨叶型号 / ID</label><input id="quad-id-validation-prop" className="field-number" value={validationPropellerId} onChange={(event) => setValidationPropellerId(event.target.value)} /></div>
            <div className="lab-field"><label htmlFor="quad-id-validation-drift">参数漂移筛查阈值 (%)</label><input id="quad-id-validation-drift" className="field-number" type="number" min={0.1} max={100} step={0.5} value={maxParameterDriftPercent} onChange={(event) => setMaxParameterDriftPercent(Math.min(100, Math.max(0.1, Number(event.target.value) || 10)))} /></div>
          </div>
          <div className="small-hint">本次参考校准批次：{calibrationRunId} · 校准数据集：{datasetVersionId || "尚未登记"} · 验证数据集：{validationDatasetVersionId || "尚未登记"} · 已累计独立验证批次：{validationHistory.reduce((total, batch) => total + batch.results.length, 0)}</div>
          <div className="button-row">
            <button className="primary-button" onClick={runIndependentValidation} disabled={validationBusy || busy || !validationDataset}><Activity size={14} />{validationBusy ? "验证与漂移分析中…" : "运行独立模型验证"}</button>
            <span className="small-hint">{validationDataset ? validationDataset.commands.length + " 个独立控制间隔 · Ts " + validationSampleTime.toFixed(4) + " s" : "尚未导入验证数据"}</span>
          </div>
          {validationError && <div className="error-message">{validationError}</div>}
        </section>
      )}
      {validationHistory.length > 0 && (
        <section className="quad-id-validation-history">
          <div className="workbench-section-heading">
            <div><div className="eyebrow">HOLDOUT RESULTS / LOCAL HISTORY</div><h3>独立验证历史</h3></div>
            <div className="quad-id-validation-history-actions">
              <span className="tiny-tag">{validationHistory.reduce((total, batch) => total + batch.results.length, 0)} batches · local</span>
              <button className="ghost-button" onClick={() => setValidationHistory([])}>清空历史</button>
            </div>
          </div>
          {validationHistory.map((batch) => batch.results.map((item) => (
            <div className="quad-id-validation-result" key={batch.reference_run_id + ":" + item.run_id}>
              <div className="quad-id-validation-heading">
                <strong>{item.condition.label} · {item.run_id}</strong>
                <span className={item.assessment === "parameter_drift_exceeds_limit" ? "state-muted" : "state-current"}>
                  {item.assessment === "parameter_drift_exceeds_limit" ? "检测到参数漂移" : item.assessment === "parameter_estimate_unavailable" ? "参数重估不可用" : "参数漂移在筛查阈值内"}
                </span>
              </div>
              <div className="small-hint">参考校准批次：{batch.reference_run_id} · 漂移筛查阈值：{batch.max_parameter_drift_percent.toFixed(1)}%</div>
              {(batch.referenceDatasetVersionId || batch.validationDatasetVersionId) && <div className="small-hint">数据集版本：{batch.referenceDatasetVersionId && <a href={"/datasets?dataset=" + encodeURIComponent(batch.referenceDatasetVersionId)}>校准 {batch.referenceDatasetVersionId}</a>}{batch.referenceDatasetVersionId && batch.validationDatasetVersionId ? " · " : ""}{batch.validationDatasetVersionId && <a href={"/datasets?dataset=" + encodeURIComponent(batch.validationDatasetVersionId)}>独立验证 {batch.validationDatasetVersionId}</a>}</div>}
              <div className="small-hint">电池 {item.condition.battery_voltage_v ?? "—"} V · 电机温度 {item.condition.motor_temperature_c ?? "—"} °C · 载荷 {item.condition.payload_mass_kg ?? "—"} kg · 桨叶 {item.condition.propeller_id ?? "未记录"} · {item.estimator.toUpperCase()}</div>
              <div className="quad-id-validation-metrics">
                <div><span>电机转速 RMSE</span><b>{item.reference_prediction_metrics.motor_speed.rmse.toFixed(3)} rad/s</b></div>
                <div><span>推力 RMSE</span><b>{item.reference_prediction_metrics.thrust.rmse.toFixed(4)} N</b></div>
                <div><span>偏航扭矩 RMSE</span><b>{item.reference_prediction_metrics.yaw_torque.rmse.toExponential(3)} N·m</b></div>
              </div>
              {item.parameter_drift_percent && (
                <div className="quad-id-validation-drift">
                  <span>Ωmax 漂移 <b>{item.parameter_drift_percent.max_motor_speed_percent >= 0 ? "+" : ""}{item.parameter_drift_percent.max_motor_speed_percent.toFixed(2)}%</b></span>
                  <span>kf 漂移 <b>{item.parameter_drift_percent.thrust_coefficient_percent >= 0 ? "+" : ""}{item.parameter_drift_percent.thrust_coefficient_percent.toFixed(2)}%</b></span>
                  <span>km 漂移 <b>{item.parameter_drift_percent.torque_coefficient_percent >= 0 ? "+" : ""}{item.parameter_drift_percent.torque_coefficient_percent.toFixed(2)}%</b></span>
                  <span>τm 漂移 <b>{item.parameter_drift_percent.motor_time_constant_percent >= 0 ? "+" : ""}{item.parameter_drift_percent.motor_time_constant_percent.toFixed(2)}%</b></span>
                </div>
              )}
              {item.warnings.map((warning) => <p className="small-hint quad-id-warning" key={warning}>{warning}</p>)}
            </div>
          )))}
          <p className="small-hint">历史最多保留最近 40 条结果，存于当前浏览器本地，不上传云端。RMSE 是冻结参考模型在独立数据上的预测误差；参数漂移是该工况重新辨识值相对参考参数的变化。筛查阈值不能单独证明模型有效或可飞。</p>
        </section>
      )}
      {result && dataSource === "synthetic" && (
        <p className="small-hint quad-id-validation-note">当前参考模型来自合成数据，仅用于算法链路测试。要开展真实独立验证，请先导入校准台架 CSV 并完成辨识，再导入另一轮独立采集的验证 CSV。</p>
      )}

      {dataset && result && (
        <>
          <div className="workbench-section-heading quad-id-chart-heading">
            <div><div className="eyebrow">MEASURED DATA / IDENTIFIED MODEL</div><h3>实测数据与辨识模型对照</h3></div>
            <span className="tiny-tag">{result.samples} samples · Ts {config.sampleTime.toFixed(3)} s</span>
          </div>
          <div className="quad-id-chart-grid">
            <section className="chart-card">
              <div className="chart-card-heading"><strong>四电机转速响应</strong><span>Ωᵢ · rad/s</span></div>
              <Plot data={motorTraces} layout={{ ...chartBase, yaxis: { ...chartBase.yaxis, title: { text: "转速 (rad/s)" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
            </section>
            <section className="chart-card">
              <div className="chart-card-heading"><strong>总推力辨识</strong><span>T · N</span></div>
              <Plot data={thrustTraces} layout={{ ...chartBase, yaxis: { ...chartBase.yaxis, title: { text: "推力 (N)" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
            </section>
            <section className="chart-card">
              <div className="chart-card-heading"><strong>偏航反扭矩辨识</strong><span>τz · N·m</span></div>
              <Plot data={yawTraces} layout={{ ...chartBase, yaxis: { ...chartBase.yaxis, title: { text: "扭矩 (N·m)" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
            </section>
          </div>
          <div className="quad-id-residual-note"><Activity size={15} /><span>残差由实测输出减去辨识模型预测得到。若残差仍有明显结构，或条件数过高，说明激励覆盖不足、传感器偏置/延迟未建模，或一阶电机模型不适用。</span></div>
        </>
      )}
    </section>
  );
}
