export const DATASET_LIBRARY_STORAGE_KEY = "uav-control-lab:dataset-library:v1";
export const DATASET_LIBRARY_CHANGED_EVENT = "uav-control-lab:dataset-library-changed";

export type BenchDataset = {
  commands: number[][];
  motorSpeeds: number[][];
  totalThrust: number[];
  yawTorque: number[];
};

export type DatasetSourceKind = "synthetic" | "bench-csv";
export type DatasetRole = "calibration" | "validation" | "derived";

export type DatasetTransformation =
  | {
    type: "crop";
    startSample: number;
    endSampleExclusive: number;
    note: string;
  }
  | {
    type: "resample";
    sourceSampleTime: number;
    targetSampleTime: number;
    method: "fir-lowpass-linear-measurement-zoh-command";
    filterTaps: number;
    note: string;
  };

export type DatasetVersion = {
  schemaVersion: 1;
  id: string;
  name: string;
  sourceKind: DatasetSourceKind;
  role: DatasetRole;
  createdAt: string;
  sampleTime: number;
  timeStartS: number;
  intervalCount: number;
  measurementCount: number;
  maxMotorSpeedRadS: number;
  contentHash: string;
  sourceChecksum?: string;
  sourceFileName?: string;
  rawCsvText?: string;
  generationConfig?: Record<string, string | number | null>;
  parentDatasetIds?: string[];
  transformation?: DatasetTransformation;
  data: BenchDataset;
};

type DatasetLibraryDocument = {
  schemaVersion: 1;
  versions: DatasetVersion[];
};

export type CreateDatasetVersionInput = Omit<
  DatasetVersion,
  "schemaVersion" | "id" | "createdAt" | "contentHash" | "sourceChecksum" | "intervalCount" | "measurementCount"
> & {
  id?: string;
  createdAt?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isBenchDataset(value: unknown): value is BenchDataset {
  if (!isRecord(value)) return false;
  const { commands, motorSpeeds, totalThrust, yawTorque } = value;
  if (!Array.isArray(commands) || !Array.isArray(motorSpeeds) || !Array.isArray(totalThrust) || !Array.isArray(yawTorque)) return false;
  if (commands.length < 1 || motorSpeeds.length !== commands.length + 1) return false;
  if (totalThrust.length !== motorSpeeds.length || yawTorque.length !== motorSpeeds.length) return false;
  return commands.every((row) => Array.isArray(row) && row.length === 4 && row.every(isFiniteNumber))
    && motorSpeeds.every((row) => Array.isArray(row) && row.length === 4 && row.every(isFiniteNumber))
    && totalThrust.every(isFiniteNumber)
    && yawTorque.every(isFiniteNumber);
}

function normalizeVersion(value: unknown): DatasetVersion | null {
  if (!isRecord(value) || !isBenchDataset(value.data)) return null;
  if (
    typeof value.id !== "string" || !value.id.trim()
    || typeof value.name !== "string" || !value.name.trim()
    || (value.sourceKind !== "synthetic" && value.sourceKind !== "bench-csv")
    || (value.role !== "calibration" && value.role !== "validation" && value.role !== "derived")
    || !isFiniteNumber(value.sampleTime) || value.sampleTime <= 0 || value.sampleTime > 0.1
    || !isFiniteNumber(value.timeStartS)
    || !isFiniteNumber(value.maxMotorSpeedRadS) || value.maxMotorSpeedRadS <= 0
    || typeof value.contentHash !== "string" || !/^[a-f0-9]{64}$/.test(value.contentHash)
    || typeof value.createdAt !== "string" || !Number.isFinite(Date.parse(value.createdAt))
  ) return null;

  const parentDatasetIds = Array.isArray(value.parentDatasetIds)
    ? value.parentDatasetIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
    : undefined;
  let transformation: DatasetTransformation | undefined;
  if (
    isRecord(value.transformation)
    && value.transformation.type === "crop"
    && Number.isInteger(value.transformation.startSample)
    && Number.isInteger(value.transformation.endSampleExclusive)
  ) {
    transformation = {
      type: "crop",
      startSample: value.transformation.startSample as number,
      endSampleExclusive: value.transformation.endSampleExclusive as number,
      note: typeof value.transformation.note === "string" ? value.transformation.note : "",
    };
  } else if (
    isRecord(value.transformation)
    && value.transformation.type === "resample"
    && isFiniteNumber(value.transformation.sourceSampleTime)
    && isFiniteNumber(value.transformation.targetSampleTime)
    && value.transformation.method === "fir-lowpass-linear-measurement-zoh-command"
    && Number.isInteger(value.transformation.filterTaps)
  ) {
    transformation = {
      type: "resample",
      sourceSampleTime: value.transformation.sourceSampleTime,
      targetSampleTime: value.transformation.targetSampleTime,
      method: "fir-lowpass-linear-measurement-zoh-command",
      filterTaps: value.transformation.filterTaps as number,
      note: typeof value.transformation.note === "string" ? value.transformation.note : "",
    };
  }
  const generationConfig = isRecord(value.generationConfig)
    ? Object.fromEntries(Object.entries(value.generationConfig).filter(([, item]) =>
      item === null || typeof item === "string" || isFiniteNumber(item),
    )) as Record<string, string | number | null>
    : undefined;

  return {
    schemaVersion: 1,
    id: value.id,
    name: value.name,
    sourceKind: value.sourceKind,
    role: value.role,
    createdAt: value.createdAt,
    sampleTime: value.sampleTime,
    timeStartS: value.timeStartS,
    intervalCount: value.data.commands.length,
    measurementCount: value.data.motorSpeeds.length,
    maxMotorSpeedRadS: value.maxMotorSpeedRadS,
    contentHash: value.contentHash,
    ...(typeof value.sourceChecksum === "string" && /^[a-f0-9]{64}$/.test(value.sourceChecksum)
      ? { sourceChecksum: value.sourceChecksum } : {}),
    ...(typeof value.sourceFileName === "string" ? { sourceFileName: value.sourceFileName } : {}),
    ...(typeof value.rawCsvText === "string" ? { rawCsvText: value.rawCsvText } : {}),
    ...(generationConfig ? { generationConfig } : {}),
    ...(parentDatasetIds ? { parentDatasetIds } : {}),
    ...(transformation ? { transformation } : {}),
    data: value.data,
  };
}

function readDocument(): DatasetLibraryDocument {
  if (typeof window === "undefined") return { schemaVersion: 1, versions: [] };
  try {
    const raw = window.localStorage.getItem(DATASET_LIBRARY_STORAGE_KEY);
    if (!raw) return { schemaVersion: 1, versions: [] };
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || !Array.isArray(parsed.versions)) return { schemaVersion: 1, versions: [] };
    return {
      schemaVersion: 1,
      versions: parsed.versions.flatMap((item) => {
        const version = normalizeVersion(item);
        return version ? [version] : [];
      }),
    };
  } catch {
    return { schemaVersion: 1, versions: [] };
  }
}

function writeDocument(document: DatasetLibraryDocument) {
  if (typeof window === "undefined") throw new Error("当前环境不支持浏览器本地数据集存储。");
  try {
    window.localStorage.setItem(DATASET_LIBRARY_STORAGE_KEY, JSON.stringify(document));
  } catch {
    throw new Error("数据集保存失败：浏览器本地存储空间不足。请先导出重要数据集，再清理不需要的浏览器站点数据。");
  }
}

function notifyDatasetLibraryChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(DATASET_LIBRARY_CHANGED_EVENT));
  }
}

async function sha256(value: string): Promise<string> {
  if (typeof window === "undefined" || !window.crypto?.subtle) {
    throw new Error("当前浏览器不支持 SHA-256 数据校验，请使用最新版浏览器并通过 localhost 或 HTTPS 访问。");
  }
  const digest = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function validateDatasetInput(input: CreateDatasetVersionInput) {
  if (!input.name.trim()) throw new Error("数据集名称不能为空。");
  if (!isBenchDataset(input.data)) throw new Error("数据集结构无效：命令必须为 N×4，测量数据必须为 (N+1)×4。");
  if (!Number.isFinite(input.sampleTime) || input.sampleTime <= 0 || input.sampleTime > 0.1) {
    throw new Error("数据集采样周期必须位于 (0, 0.1] s。");
  }
  if (!Number.isFinite(input.timeStartS) || !Number.isFinite(input.maxMotorSpeedRadS) || input.maxMotorSpeedRadS <= 0) {
    throw new Error("数据集起始时间或最大电机转速无效。");
  }
  if (input.parentDatasetIds?.some((id) => !id.trim())) throw new Error("父数据集编号无效。");
  if (input.rawCsvText && input.rawCsvText.length > 1_000_000) {
    throw new Error("原始 CSV 超过 1 MB；请先按批次拆分，再分别登记数据集。");
  }
}

export function readDatasetVersions(): DatasetVersion[] {
  return readDocument().versions.sort((first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt));
}

export function findDatasetVersion(id: string): DatasetVersion | undefined {
  return readDatasetVersions().find((version) => version.id === id);
}

export async function saveDatasetVersion(input: CreateDatasetVersionInput): Promise<DatasetVersion> {
  validateDatasetInput(input);
  // Hash the measured arrays only: changing a filename, timestamp origin,
  // sample-time label, or Ωmax metadata must not turn reused measurements into
  // an apparently independent holdout dataset.
  const canonicalData = JSON.stringify(input.data);
  const contentHash = await sha256(canonicalData);
  const sourceChecksum = input.rawCsvText !== undefined ? await sha256(input.rawCsvText) : undefined;
  const matchingVersions = readDatasetVersions().filter((version) => version.contentHash === contentHash);
  const conflictingRole = matchingVersions.find((version) =>
    input.role !== "derived" && version.role !== input.role,
  );
  if (conflictingRole) {
    throw new Error("该数据内容已经登记为" + (conflictingRole.role === "calibration" ? "校准" : conflictingRole.role === "validation" ? "独立验证" : "派生") + "数据，不能通过更换批次编号重复使用。");
  }
  const exactSource = matchingVersions.find((version) =>
    version.role === input.role
    && version.sourceChecksum === sourceChecksum
    && JSON.stringify(version.parentDatasetIds ?? []) === JSON.stringify(input.parentDatasetIds ?? [])
    && JSON.stringify(version.transformation ?? null) === JSON.stringify(input.transformation ?? null)
  );
  if (exactSource) return exactSource;

  const createdAt = input.createdAt ?? new Date().toISOString();
  const id = input.id ?? "DS-" + Date.now().toString(36).toUpperCase() + "-" + contentHash.slice(0, 8).toUpperCase();
  if (readDatasetVersions().some((version) => version.id === id)) {
    throw new Error("数据集版本编号已存在；原始版本不可覆盖，请创建新的编号。");
  }
  const version: DatasetVersion = {
    ...input,
    schemaVersion: 1,
    id,
    createdAt,
    intervalCount: input.data.commands.length,
    measurementCount: input.data.motorSpeeds.length,
    contentHash,
    ...(sourceChecksum ? { sourceChecksum } : {}),
  };
  const document = readDocument();
  writeDocument({ schemaVersion: 1, versions: [version, ...document.versions] });
  notifyDatasetLibraryChanged();
  return version;
}

export async function createTrimmedDatasetVersion(
  parentId: string,
  startSample: number,
  endSampleExclusive: number,
  note: string,
): Promise<DatasetVersion> {
  const parent = findDatasetVersion(parentId);
  if (!parent) throw new Error("找不到要派生的数据集版本。");
  if (
    !Number.isInteger(startSample) || !Number.isInteger(endSampleExclusive)
    || startSample < 0 || endSampleExclusive > parent.intervalCount
    || endSampleExclusive - startSample < 8
  ) {
    throw new Error("裁剪范围无效；至少保留 8 个完整控制间隔，并且不能超出原始数据范围。");
  }
  if (startSample === 0 && endSampleExclusive === parent.intervalCount) {
    throw new Error("裁剪范围与原数据完全相同，无需创建派生版本。");
  }
  const data: BenchDataset = {
    commands: parent.data.commands.slice(startSample, endSampleExclusive).map((row) => [...row]),
    motorSpeeds: parent.data.motorSpeeds.slice(startSample, endSampleExclusive + 1).map((row) => [...row]),
    totalThrust: parent.data.totalThrust.slice(startSample, endSampleExclusive + 1),
    yawTorque: parent.data.yawTorque.slice(startSample, endSampleExclusive + 1),
  };
  return saveDatasetVersion({
    name: parent.name + " · 裁剪 " + startSample + "–" + endSampleExclusive,
    sourceKind: parent.sourceKind,
    role: "derived",
    sampleTime: parent.sampleTime,
    timeStartS: parent.timeStartS + startSample * parent.sampleTime,
    maxMotorSpeedRadS: parent.maxMotorSpeedRadS,
    sourceFileName: parent.sourceFileName,
    parentDatasetIds: [parent.id],
    transformation: {
      type: "crop",
      startSample,
      endSampleExclusive,
      note: note.trim(),
    },
    data,
  });
}

function lowPassFir(values: number[], cutoffCyclesPerSample: number, tapCount: number): number[] {
  const taps = Array.from({ length: tapCount }, (_, index) => {
    const center = (tapCount - 1) / 2;
    const offset = index - center;
    const argument = 2 * cutoffCyclesPerSample * offset;
    const sinc = Math.abs(argument) < 1e-12
      ? 1
      : Math.sin(Math.PI * argument) / (Math.PI * argument);
    const window = 0.54 - 0.46 * Math.cos((2 * Math.PI * index) / (tapCount - 1));
    return 2 * cutoffCyclesPerSample * sinc * window;
  });
  const normalization = taps.reduce((sum, tap) => sum + tap, 0);
  const normalizedTaps = taps.map((tap) => tap / normalization);
  const half = Math.floor(tapCount / 2);
  return values.map((_, index) => {
    let result = 0;
    for (let tap = 0; tap < tapCount; tap += 1) {
      let sourceIndex = index + tap - half;
      while (sourceIndex < 0 || sourceIndex >= values.length) {
        if (sourceIndex < 0) sourceIndex = -sourceIndex;
        if (sourceIndex >= values.length) sourceIndex = 2 * values.length - 2 - sourceIndex;
      }
      result += values[sourceIndex] * normalizedTaps[tap];
    }
    return result;
  });
}

export async function createResampledDatasetVersion(
  parentId: string,
  targetSampleTime: number,
  note: string,
): Promise<DatasetVersion> {
  const parent = findDatasetVersion(parentId);
  if (!parent) throw new Error("找不到要重采样的数据集版本。");
  if (parent.role === "validation") throw new Error("独立验证数据保持原始版本；请勿在此流程中将验证数据改造成校准派生数据。");
  if (!Number.isFinite(targetSampleTime) || targetSampleTime <= parent.sampleTime || targetSampleTime > 0.1) {
    throw new Error("当前只支持降采样：目标 Ts 必须大于原采样周期且不超过 0.1 s。");
  }
  const ratio = targetSampleTime / parent.sampleTime;
  if (ratio > 20) throw new Error("单次降采样倍率不能超过 20；请分阶段降采样并逐次检查结果。");
  const duration = parent.intervalCount * parent.sampleTime;
  const intervalCount = Math.floor(duration / targetSampleTime + 1e-9);
  if (intervalCount < 8) throw new Error("目标采样周期过大，重采样后不足 8 个控制间隔。");

  // A coarser grid must not skip an input transition. The input remains ZOH
  // within each target interval; reject the transform if that would erase a
  // command change that existed in the source record.
  for (let targetIndex = 0; targetIndex < intervalCount; targetIndex += 1) {
    const intervalStart = targetIndex * targetSampleTime;
    const intervalEnd = (targetIndex + 1) * targetSampleTime;
    const firstSourceInterval = Math.min(parent.intervalCount - 1, Math.floor(intervalStart / parent.sampleTime + 1e-9));
    const lastSourceInterval = Math.min(
      parent.intervalCount - 1,
      Math.max(firstSourceInterval, Math.ceil(intervalEnd / parent.sampleTime - 1e-9) - 1),
    );
    const referenceCommand = parent.data.commands[firstSourceInterval];
    for (let sourceIndex = firstSourceInterval + 1; sourceIndex <= lastSourceInterval; sourceIndex += 1) {
      if (parent.data.commands[sourceIndex].some((value, motor) => value !== referenceCommand[motor])) {
        throw new Error("电机指令在目标采样间隔内发生变化；降采样会丢失输入跃迁。请减小目标 Ts 或先按工况裁剪数据。");
      }
    }
  }

  const filterTaps = Math.min(321, Math.max(31, 2 * Math.ceil(8 * ratio) + 1));
  const cutoffCyclesPerSample = 0.45 / ratio;
  const filteredMotorSpeeds = [0, 1, 2, 3].map((motor) =>
    lowPassFir(parent.data.motorSpeeds.map((row) => row[motor]), cutoffCyclesPerSample, filterTaps),
  );
  const filteredThrust = lowPassFir(parent.data.totalThrust, cutoffCyclesPerSample, filterTaps);
  const filteredYawTorque = lowPassFir(parent.data.yawTorque, cutoffCyclesPerSample, filterTaps);
  const interpolate = (values: number[], timeFromStart: number) => {
    const position = Math.min(parent.measurementCount - 1, Math.max(0, timeFromStart / parent.sampleTime));
    const lower = Math.floor(position);
    const upper = Math.min(parent.measurementCount - 1, lower + 1);
    const fraction = position - lower;
    return values[lower] + (values[upper] - values[lower]) * fraction;
  };
  const motorSpeeds = Array.from({ length: intervalCount + 1 }, (_, index) =>
    [0, 1, 2, 3].map((motor) => interpolate(filteredMotorSpeeds[motor], index * targetSampleTime)),
  );
  const totalThrust = Array.from({ length: intervalCount + 1 }, (_, index) =>
    interpolate(filteredThrust, index * targetSampleTime),
  );
  const yawTorque = Array.from({ length: intervalCount + 1 }, (_, index) =>
    interpolate(filteredYawTorque, index * targetSampleTime),
  );
  const commands = Array.from({ length: intervalCount }, (_, index) => {
    const sourceInterval = Math.min(parent.intervalCount - 1, Math.floor(index * targetSampleTime / parent.sampleTime));
    return [...parent.data.commands[sourceInterval]];
  });

  return saveDatasetVersion({
    name: parent.name + " · 降采样 Ts " + targetSampleTime.toFixed(5) + " s",
    sourceKind: parent.sourceKind,
    role: "derived",
    sampleTime: targetSampleTime,
    timeStartS: parent.timeStartS,
    maxMotorSpeedRadS: parent.maxMotorSpeedRadS,
    sourceFileName: parent.sourceFileName,
    parentDatasetIds: [parent.id],
    transformation: {
      type: "resample",
      sourceSampleTime: parent.sampleTime,
      targetSampleTime,
      method: "fir-lowpass-linear-measurement-zoh-command",
      filterTaps,
      note: note.trim(),
    },
    data: { commands, motorSpeeds, totalThrust, yawTorque },
  });
}

export function datasetToCsv(version: DatasetVersion): string {
  const headers = [
    "time_s", "command_m1", "command_m2", "command_m3", "command_m4",
    "speed_m1_rad_s", "speed_m2_rad_s", "speed_m3_rad_s", "speed_m4_rad_s",
    "total_thrust_n", "yaw_torque_nm",
  ];
  const rows = [headers.join(",")];
  for (let index = 0; index < version.measurementCount; index += 1) {
    const command = version.data.commands[index] ?? [NaN, NaN, NaN, NaN];
    const values = [
      (version.timeStartS + index * version.sampleTime).toFixed(9),
      ...command.map((value) => Number.isFinite(value) ? value.toFixed(9) : ""),
      ...version.data.motorSpeeds[index].map((value) => value.toFixed(9)),
      version.data.totalThrust[index].toFixed(9),
      version.data.yawTorque[index].toFixed(9),
    ];
    rows.push(values.join(","));
  }
  return "\uFEFF" + rows.join("\n");
}
