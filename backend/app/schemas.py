import math

from typing import Literal

from pydantic import BaseModel, Field, model_validator


class LeastSquaresRequest(BaseModel):
    input: list[float] = Field(min_length=4, max_length=5000)
    output: list[float] = Field(min_length=5, max_length=5001)
    model: str = "arx_1_1"

    @model_validator(mode="after")
    def validate_lengths(self):
        if len(self.output) != len(self.input) + 1:
            raise ValueError("output length must equal input length + 1")
        if self.model != "arx_1_1":
            raise ValueError("only arx_1_1 is supported in this starter")
        return self


class ParameterStd(BaseModel):
    a: float
    b: float
    c: float


class LeastSquaresResponse(BaseModel):
    a: float
    b: float
    c: float
    rmse: float
    r2: float
    samples: int
    predicted: list[float]
    residual: list[float]
    parameter_std: ParameterStd
    condition_number: float
    residual_autocorrelation: list[float]


class ZOHRequest(BaseModel):
    A: list[list[float]]
    B: list[list[float]]
    sample_time: float = Field(gt=0, le=1.0)

    @model_validator(mode="after")
    def validate_dimensions(self):
        n = len(self.A)
        if n == 0 or any(len(row) != n for row in self.A):
            raise ValueError("A must be a non-empty square matrix")
        if len(self.B) != n or not self.B[0] or any(len(row) != len(self.B[0]) for row in self.B):
            raise ValueError("B must have the same row count as A and a consistent column count")
        return self


class ZOHResponse(BaseModel):
    Ad: list[list[float]]
    Bd: list[list[float]]
    sample_time: float


class LinearMPCRequest(BaseModel):
    initial_position: float
    initial_velocity: float
    target_position: float
    sample_time: float = Field(gt=0, le=0.2)
    horizon: int = Field(ge=5, le=80)
    q_position: float = Field(gt=0, le=10000)
    q_velocity: float = Field(ge=0, le=10000)
    r_acceleration: float = Field(gt=0, le=10000)
    max_acceleration: float = Field(gt=0, le=20)
    max_velocity: float = Field(gt=0, le=100)
    time_limit: float = Field(default=0.05, gt=0, le=1.0)
    max_iterations: int = Field(default=4000, ge=100, le=20000)


class LinearMPCResponse(BaseModel):
    status: str
    feasible: bool
    solver_time_ms: float
    iterations: int
    objective: float | None
    first_control: float | None
    control_sequence: list[float]
    predicted_states: list[list[float]]
    max_predicted_velocity: float
    active_constraints: list[str]
    message: str


class QuadrotorSimulationRequest(BaseModel):
    mass_kg: float = Field(default=1.5, gt=0.2, le=20)
    arm_length_m: float = Field(default=0.23, gt=0.05, le=0.8)
    inertia_kg_m2: list[float] = Field(default_factory=lambda: [0.029, 0.029, 0.055], min_length=3, max_length=3)
    thrust_coefficient_n_per_rad_s2: float = Field(default=8.5e-6, gt=0, le=1e-3)
    torque_coefficient_nm_per_rad_s2: float = Field(default=1.6e-7, gt=0, le=1e-3)
    max_motor_speed_rad_s: float = Field(default=900.0, gt=100, le=3000)
    motor_time_constant_s: float = Field(default=0.04, gt=0.001, le=1)
    linear_drag_n_s_per_m: float = Field(default=0.12, ge=0, le=10)
    angular_damping_nm_s_per_rad: float = Field(default=0.002, ge=0, le=1)
    sample_time_s: float = Field(default=0.02, gt=0, le=0.02)
    duration_s: float = Field(default=4.0, gt=0, le=10)
    motor_commands: list[float] = Field(default_factory=lambda: [0.731, 0.731, 0.731, 0.731], min_length=4, max_length=4)
    motor_command_change_time_s: float = Field(default=0.0, ge=0, le=10)
    external_force_ned_n: list[float] = Field(default_factory=lambda: [0.0, 0.0, 0.0], min_length=3, max_length=3)
    initial_position_ned_m: list[float] = Field(default_factory=lambda: [0.0, 0.0, 0.0], min_length=3, max_length=3)
    initial_velocity_ned_m_s: list[float] = Field(default_factory=lambda: [0.0, 0.0, 0.0], min_length=3, max_length=3)
    initial_euler_deg: list[float] = Field(default_factory=lambda: [0.0, 0.0, 0.0], min_length=3, max_length=3)
    initial_body_rates_rad_s: list[float] = Field(default_factory=lambda: [0.0, 0.0, 0.0], min_length=3, max_length=3)
    initial_motor_speed_rad_s: list[float] | None = Field(default=None, min_length=4, max_length=4)

    @model_validator(mode="after")
    def validate_physical_parameters(self):
        vectors = [
            self.inertia_kg_m2,
            self.motor_commands,
            self.external_force_ned_n,
            self.initial_position_ned_m,
            self.initial_velocity_ned_m_s,
            self.initial_euler_deg,
            self.initial_body_rates_rad_s,
        ]
        if self.initial_motor_speed_rad_s is not None:
            vectors.append(self.initial_motor_speed_rad_s)
        scalars = [
            self.mass_kg,
            self.arm_length_m,
            self.thrust_coefficient_n_per_rad_s2,
            self.torque_coefficient_nm_per_rad_s2,
            self.max_motor_speed_rad_s,
            self.motor_time_constant_s,
            self.linear_drag_n_s_per_m,
            self.angular_damping_nm_s_per_rad,
            self.sample_time_s,
            self.duration_s,
            self.motor_command_change_time_s,
        ]
        if not all(math.isfinite(value) for value in scalars):
            raise ValueError("all physical parameters must be finite")
        if any(not math.isfinite(value) for vector in vectors for value in vector):
            raise ValueError("all vector values must be finite")
        if any(value <= 0 for value in self.inertia_kg_m2):
            raise ValueError("all principal moments of inertia must be positive")
        if any(value < 0 or value > 1 for value in self.motor_commands):
            raise ValueError("motor commands must be between 0 and 1")
        if self.initial_motor_speed_rad_s is not None and any(
            value < 0 or value > self.max_motor_speed_rad_s * 1.2
            for value in self.initial_motor_speed_rad_s
        ):
            raise ValueError("initial motor speeds are outside the physical range")
        if self.motor_command_change_time_s > self.duration_s:
            raise ValueError("motor command change time must not exceed simulation duration")
        if self.duration_s / self.sample_time_s > 4999:
            raise ValueError("duration / sample_time must not exceed 5000 integration steps")
        return self


class QuadrotorSample(BaseModel):
    time_s: float
    position_ned_m: list[float]
    velocity_ned_m_s: list[float]
    attitude_euler_deg: list[float]
    body_rates_rad_s: list[float]
    motor_speed_rad_s: list[float]
    motor_thrust_n: list[float]
    total_thrust_n: float
    body_torque_nm: list[float]


class QuadrotorSimulationResponse(BaseModel):
    status: str
    integration_method: str
    coordinate_convention: str
    integration_steps: int
    duration_s: float
    sample_time_s: float
    motor_command_change_time_s: float
    external_force_ned_n: list[float]
    hover_motor_command: float
    hover_feasible: bool
    thrust_to_weight_ratio: float
    peak_speed_m_s: float
    peak_tilt_deg: float
    final_position_ned_m: list[float]
    final_velocity_ned_m_s: list[float]
    final_attitude_euler_deg: list[float]
    final_body_rates_rad_s: list[float]
    trace: list[QuadrotorSample]
    assumptions: list[str]
    message: str


class QuadrotorMotorIdentificationRequest(BaseModel):
    estimator: Literal["ols", "iv"] = "ols"
    sample_time_s: float = Field(gt=0, le=0.1)
    max_motor_speed_rad_s: float = Field(gt=100, le=3000)
    motor_commands: list[list[float]] = Field(min_length=8, max_length=2000)
    motor_speeds_rad_s: list[list[float]] = Field(min_length=9, max_length=2001)
    total_thrust_n: list[float] = Field(min_length=9, max_length=2001)
    yaw_torque_nm: list[float] = Field(min_length=9, max_length=2001)

    @model_validator(mode="after")
    def validate_measurements(self):
        transitions = len(self.motor_commands)
        if len(self.motor_speeds_rad_s) != transitions + 1:
            raise ValueError("motor speed samples must equal command samples + 1")
        if len(self.total_thrust_n) != transitions + 1:
            raise ValueError("thrust samples must equal command samples + 1")
        if len(self.yaw_torque_nm) != transitions + 1:
            raise ValueError("yaw torque samples must equal command samples + 1")
        if any(len(row) != 4 for row in self.motor_commands):
            raise ValueError("each motor command sample must contain four motors")
        if any(len(row) != 4 for row in self.motor_speeds_rad_s):
            raise ValueError("each motor speed sample must contain four motors")

        scalars = [
            self.sample_time_s,
            self.max_motor_speed_rad_s,
            *self.total_thrust_n,
            *self.yaw_torque_nm,
            *(value for row in self.motor_commands for value in row),
            *(value for row in self.motor_speeds_rad_s for value in row),
        ]
        if not all(math.isfinite(value) for value in scalars):
            raise ValueError("all identification data must be finite")
        if any(value < 0 or value > 1 for row in self.motor_commands for value in row):
            raise ValueError("normalized motor commands must be between 0 and 1")
        if any(
            value < 0 or value > self.max_motor_speed_rad_s * 1.2
            for row in self.motor_speeds_rad_s
            for value in row
        ):
            raise ValueError("measured motor speeds are outside the physical range")
        return self


class QuadrotorMotorParameterStd(BaseModel):
    thrust_coefficient_n_per_rad_s2: float
    torque_coefficient_nm_per_rad_s2: float
    motor_time_constant_s: float


class QuadrotorMotorParameterEstimate(BaseModel):
    thrust_coefficient_n_per_rad_s2: float
    torque_coefficient_nm_per_rad_s2: float
    motor_time_constant_s: float


class QuadrotorMotorInstrumentStrength(BaseModel):
    motor_time_constant_first_stage_f: float
    thrust_first_stage_f: float
    yaw_torque_first_stage_f: float
    burn_in_samples: int


class QuadrotorMotorIdentificationResponse(BaseModel):
    status: str
    estimator: Literal["ols", "iv"]
    ols_parameters: QuadrotorMotorParameterEstimate
    iv_parameters: QuadrotorMotorParameterEstimate | None
    iv_instrument_strength: QuadrotorMotorInstrumentStrength | None
    iv_reliable: bool
    warnings: list[str]
    samples: int
    motor_transitions: int
    thrust_coefficient_n_per_rad_s2: float
    torque_coefficient_nm_per_rad_s2: float
    motor_time_constant_s: float
    motor_decay_factor: float
    thrust_sensor_bias_n: float
    yaw_torque_sensor_bias_nm: float
    parameter_std: QuadrotorMotorParameterStd
    motor_speed_rmse_rad_s: float
    motor_speed_r2: float
    thrust_rmse_n: float
    thrust_r2: float
    yaw_torque_rmse_nm: float
    yaw_torque_r2: float
    thrust_condition_number: float
    yaw_torque_condition_number: float
    motor_excitation_rms_rad_s: float
    predicted_motor_speeds_rad_s: list[list[float]]
    motor_speed_residuals_rad_s: list[list[float]]
    predicted_total_thrust_n: list[float]
    thrust_residuals_n: list[float]
    predicted_yaw_torque_nm: list[float]
    yaw_torque_residuals_nm: list[float]
    message: str


class QuadrotorNMPCRequest(BaseModel):
    mass_kg: float = Field(default=1.5, gt=0.2, le=20)
    arm_length_m: float = Field(default=0.23, gt=0.05, le=0.8)
    inertia_kg_m2: list[float] = Field(default_factory=lambda: [0.029, 0.029, 0.055], min_length=3, max_length=3)
    thrust_coefficient_n_per_rad_s2: float = Field(default=8.5e-6, gt=0, le=1e-3)
    torque_coefficient_nm_per_rad_s2: float = Field(default=1.6e-7, gt=0, le=1e-3)
    max_motor_speed_rad_s: float = Field(default=900.0, gt=100, le=3000)
    motor_time_constant_s: float = Field(default=0.04, gt=0.001, le=1)
    linear_drag_n_s_per_m: float = Field(default=0.12, ge=0, le=10)
    angular_damping_nm_s_per_rad: float = Field(default=0.002, ge=0, le=1)
    sample_time_s: float = Field(default=0.01, gt=0, le=0.02)
    horizon: int = Field(default=10, ge=4, le=15)
    initial_position_ned_m: list[float] = Field(default_factory=lambda: [0.0, 0.0, 0.0], min_length=3, max_length=3)
    initial_velocity_ned_m_s: list[float] = Field(default_factory=lambda: [0.0, 0.0, 0.0], min_length=3, max_length=3)
    initial_euler_deg: list[float] = Field(default_factory=lambda: [0.0, 0.0, 0.0], min_length=3, max_length=3)
    initial_body_rates_rad_s: list[float] = Field(default_factory=lambda: [0.0, 0.0, 0.0], min_length=3, max_length=3)
    initial_motor_speed_rad_s: list[float] | None = Field(default=None, min_length=4, max_length=4)
    target_position_ned_m: list[float] = Field(default_factory=lambda: [1.0, 0.0, 0.0], min_length=3, max_length=3)
    target_euler_deg: list[float] = Field(default_factory=lambda: [0.0, 0.0, 0.0], min_length=3, max_length=3)
    external_force_ned_n: list[float] = Field(default_factory=lambda: [0.0, 0.0, 0.0], min_length=3, max_length=3)
    q_position: float = Field(default=100.0, gt=0, le=10000)
    q_velocity: float = Field(default=1.0, ge=0, le=10000)
    q_attitude: float = Field(default=4.0, gt=0, le=10000)
    q_body_rates: float = Field(default=0.5, ge=0, le=10000)
    r_motor: float = Field(default=0.05, gt=0, le=10000)
    r_motor_delta: float = Field(default=0.2, ge=0, le=10000)
    max_velocity_m_s: float = Field(default=5.0, gt=0.1, le=50)
    max_tilt_deg: float = Field(default=25.0, ge=5, le=60)
    max_body_rate_rad_s: float = Field(default=4.0, gt=0.1, le=20)
    time_limit_s: float = Field(default=5.0, gt=0.001, le=5)
    max_iterations: int = Field(default=20, ge=5, le=150)
    warm_start_motor_commands: list[list[float]] | None = None

    @model_validator(mode="after")
    def validate_nmpc_inputs(self):
        vectors = [
            self.inertia_kg_m2,
            self.initial_position_ned_m,
            self.initial_velocity_ned_m_s,
            self.initial_euler_deg,
            self.initial_body_rates_rad_s,
            self.target_position_ned_m,
            self.target_euler_deg,
            self.external_force_ned_n,
        ]
        if self.initial_motor_speed_rad_s is not None:
            vectors.append(self.initial_motor_speed_rad_s)
        scalars = [
            self.mass_kg, self.arm_length_m, self.thrust_coefficient_n_per_rad_s2,
            self.torque_coefficient_nm_per_rad_s2, self.max_motor_speed_rad_s,
            self.motor_time_constant_s, self.linear_drag_n_s_per_m,
            self.angular_damping_nm_s_per_rad, self.sample_time_s, self.q_position,
            self.q_velocity, self.q_attitude, self.q_body_rates, self.r_motor,
            self.r_motor_delta, self.max_velocity_m_s, self.max_tilt_deg,
            self.max_body_rate_rad_s, self.time_limit_s,
        ]
        if not all(math.isfinite(value) for value in scalars):
            raise ValueError("all NMPC parameters must be finite")
        if any(not math.isfinite(value) for vector in vectors for value in vector):
            raise ValueError("all NMPC vector values must be finite")
        if any(value <= 0 for value in self.inertia_kg_m2):
            raise ValueError("all principal moments of inertia must be positive")
        if self.initial_motor_speed_rad_s is not None and any(
            value < 0 or value > self.max_motor_speed_rad_s * 1.2
            for value in self.initial_motor_speed_rad_s
        ):
            raise ValueError("initial motor speeds are outside the physical range")
        if any(abs(value) > 100 for value in self.initial_position_ned_m + self.target_position_ned_m):
            raise ValueError("initial and target positions must be within 100 m of the local origin")
        if self.warm_start_motor_commands is not None:
            if len(self.warm_start_motor_commands) != self.horizon:
                raise ValueError("warm start must contain exactly horizon rows")
            if any(len(row) != 4 for row in self.warm_start_motor_commands):
                raise ValueError("each warm-start row must contain four motor commands")
            if any(
                not math.isfinite(value) or value < 0 or value > 1
                for row in self.warm_start_motor_commands
                for value in row
            ):
                raise ValueError("warm-start motor commands must be finite and between 0 and 1")
        return self


class QuadrotorNMPCResponse(BaseModel):
    status: str
    feasible: bool
    control_authorized: bool
    fallback_action: str
    solver_deadline_reached: bool
    solver_message: str
    solver_name: str
    solver_time_ms: float
    iterations: int
    objective: float | None
    warm_start_used: bool
    dynamics_max_residual: float
    decision_bound_max_violation: float
    max_predicted_velocity_m_s: float
    peak_tilt_deg: float
    first_motor_commands: list[float] | None
    control_sequence: list[list[float]]
    predicted_positions_ned_m: list[list[float]]
    predicted_velocities_ned_m_s: list[list[float]]
    predicted_attitude_euler_deg: list[list[float]]
    predicted_body_rates_rad_s: list[list[float]]
    predicted_motor_speeds_rad_s: list[list[float]]
    active_constraints: list[str]
    message: str


class QuadrotorSILRolloutRequest(BaseModel):
    controller: QuadrotorNMPCRequest
    steps: int = Field(default=5, ge=1, le=10)
    use_warm_start: bool = True
    disturbance_force_ned_n: list[float] = Field(
        default_factory=lambda: [0.0, 0.0, 0.0],
        min_length=3,
        max_length=3,
    )
    plant_mass_scale: float = Field(default=1.05, ge=0.5, le=1.5)
    plant_inertia_scale: float = Field(default=1.05, ge=0.5, le=1.5)
    plant_thrust_coefficient_scale: float = Field(default=0.95, ge=0.5, le=1.5)
    plant_torque_coefficient_scale: float = Field(default=1.0, ge=0.5, le=1.5)
    plant_motor_time_constant_scale: float = Field(default=1.1, ge=0.5, le=2.0)
    plant_linear_drag_scale: float = Field(default=1.1, ge=0.5, le=2.0)
    plant_angular_damping_scale: float = Field(default=1.0, ge=0.5, le=2.0)
    plant_mass_kg_override: float | None = Field(default=None, gt=0.2, le=20)
    plant_inertia_kg_m2_override: list[float] | None = Field(default=None, min_length=3, max_length=3)
    plant_thrust_coefficient_n_per_rad_s2_override: float | None = Field(default=None, gt=0, le=1e-3)
    plant_torque_coefficient_nm_per_rad_s2_override: float | None = Field(default=None, gt=0, le=1e-3)
    plant_motor_time_constant_s_override: float | None = Field(default=None, gt=0.001, le=1)
    plant_linear_drag_n_s_per_m_override: float | None = Field(default=None, ge=0, le=10)
    plant_angular_damping_nm_s_per_rad_override: float | None = Field(default=None, ge=0, le=1)
    sensor_noise_position_std_m: float = Field(default=0.002, ge=0, le=0.1)
    sensor_noise_velocity_std_m_s: float = Field(default=0.01, ge=0, le=1)
    sensor_noise_attitude_std_deg: float = Field(default=0.1, ge=0, le=5)
    sensor_noise_body_rate_std_rad_s: float = Field(default=0.005, ge=0, le=1)
    sensor_noise_motor_speed_std_rad_s: float = Field(default=1.0, ge=0, le=100)
    random_seed: int = Field(default=42, ge=1, le=999999)

    @model_validator(mode="after")
    def validate_sil_rollout(self):
        if any(not math.isfinite(value) for value in self.disturbance_force_ned_n):
            raise ValueError("SIL disturbance force must contain finite values")
        if any(abs(value) > 20.0 for value in self.disturbance_force_ned_n):
            raise ValueError("SIL disturbance force components must be within 20 N")
        if self.plant_inertia_kg_m2_override is not None and (
            not all(math.isfinite(value) and value > 0 for value in self.plant_inertia_kg_m2_override)
        ):
            raise ValueError("plant inertia override must contain three finite positive values")
        return self


class QuadrotorSILSample(BaseModel):
    step: int
    time_s: float
    actual_position_ned_m: list[float]
    measured_position_ned_m: list[float]
    actual_velocity_ned_m_s: list[float]
    actual_attitude_euler_deg: list[float]
    actual_body_rates_rad_s: list[float]
    actual_motor_speeds_rad_s: list[float]
    first_motor_commands: list[float] | None
    predicted_position_ned_m: list[float] | None
    position_prediction_error_ned_m: list[float] | None
    predicted_velocity_ned_m_s: list[float] | None
    velocity_prediction_error_ned_m_s: list[float] | None
    solver_status: str
    solver_time_ms: float
    iterations: int
    warm_start_used: bool
    objective: float | None
    dynamics_max_residual: float
    decision_bound_max_violation: float
    active_constraints: list[str]
    control_authorized: bool


class QuadrotorSILRolloutResponse(BaseModel):
    status: str
    steps_requested: int
    steps_completed: int
    solver_failures: int
    total_solver_time_ms: float
    final_position_ned_m: list[float]
    final_velocity_ned_m_s: list[float]
    final_position_error_ned_m: list[float]
    mean_solver_time_ms: float
    mean_solver_iterations: float
    warm_start_cycles: int
    position_prediction_rmse_m: float | None
    position_prediction_max_error_m: float | None
    velocity_prediction_rmse_m_s: float | None
    trace: list[QuadrotorSILSample]
    message: str


class QuadrotorSILBenchmarkSummary(BaseModel):
    cold_mean_solver_time_ms: float
    warm_mean_solver_time_ms: float
    cold_mean_solver_iterations: float
    warm_mean_solver_iterations: float
    solver_time_reduction_percent: float | None
    iteration_reduction_percent: float | None
    cold_position_prediction_rmse_m: float | None
    warm_position_prediction_rmse_m: float | None
    cold_final_position_error_norm_m: float
    warm_final_position_error_norm_m: float
    cold_steps_completed: int
    warm_steps_completed: int
    note: str


class QuadrotorSILBenchmarkResponse(BaseModel):
    cold_start: QuadrotorSILRolloutResponse
    warm_start: QuadrotorSILRolloutResponse
    summary: QuadrotorSILBenchmarkSummary


class QuadrotorMotorReferenceParameters(BaseModel):
    thrust_coefficient_n_per_rad_s2: float = Field(gt=0)
    torque_coefficient_nm_per_rad_s2: float = Field(gt=0)
    motor_time_constant_s: float = Field(gt=0, le=2.0)
    max_motor_speed_rad_s: float = Field(gt=100, le=3000)
    thrust_sensor_bias_n: float = 0.0
    yaw_torque_sensor_bias_nm: float = 0.0

    @model_validator(mode="after")
    def validate_finite_parameters(self):
        values = [
            self.thrust_coefficient_n_per_rad_s2,
            self.torque_coefficient_nm_per_rad_s2,
            self.motor_time_constant_s,
            self.max_motor_speed_rad_s,
            self.thrust_sensor_bias_n,
            self.yaw_torque_sensor_bias_nm,
        ]
        if not all(math.isfinite(value) for value in values):
            raise ValueError("reference propulsion parameters must be finite")
        return self


class QuadrotorMotorOperatingCondition(BaseModel):
    label: str = Field(min_length=1, max_length=80)
    battery_voltage_v: float | None = Field(default=None, gt=0, le=100)
    motor_temperature_c: float | None = Field(default=None, ge=-50, le=200)
    payload_mass_kg: float | None = Field(default=None, ge=0, le=100)
    propeller_id: str | None = Field(default=None, max_length=100)
    notes: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def validate_finite_condition(self):
        values = [
            value for value in (
                self.battery_voltage_v,
                self.motor_temperature_c,
                self.payload_mass_kg,
            ) if value is not None
        ]
        if not self.label.strip() or not all(math.isfinite(value) for value in values):
            raise ValueError("operating condition label and numeric metadata must be valid and finite")
        return self


class QuadrotorMotorValidationDataset(BaseModel):
    run_id: str = Field(min_length=1, max_length=128)
    condition: QuadrotorMotorOperatingCondition
    data: QuadrotorMotorIdentificationRequest


class QuadrotorMotorValidationRequest(BaseModel):
    reference_run_id: str = Field(min_length=1, max_length=128)
    reference_parameters: QuadrotorMotorReferenceParameters
    datasets: list[QuadrotorMotorValidationDataset] = Field(min_length=1, max_length=8)
    max_parameter_drift_percent: float = Field(default=10.0, gt=0, le=100)

    @model_validator(mode="after")
    def validate_independent_runs(self):
        reference_id = self.reference_run_id.strip()
        run_ids = [dataset.run_id.strip() for dataset in self.datasets]
        if not reference_id or any(not run_id for run_id in run_ids):
            raise ValueError("reference and validation run IDs must not be blank")
        if reference_id in run_ids:
            raise ValueError("validation run IDs must be independent of the reference calibration run")
        if len(set(run_ids)) != len(run_ids):
            raise ValueError("each validation dataset must have a unique run ID")
        return self


class QuadrotorMotorMetricSummary(BaseModel):
    rmse: float
    mae: float
    mean_error: float
    r2: float
    samples: int


class QuadrotorMotorValidationMetrics(BaseModel):
    motor_speed: QuadrotorMotorMetricSummary
    thrust: QuadrotorMotorMetricSummary
    yaw_torque: QuadrotorMotorMetricSummary


class QuadrotorMotorParameterDrift(BaseModel):
    max_motor_speed_percent: float
    thrust_coefficient_percent: float
    torque_coefficient_percent: float
    motor_time_constant_percent: float


class QuadrotorMotorValidationDatasetResult(BaseModel):
    run_id: str
    condition: QuadrotorMotorOperatingCondition
    estimator: Literal["ols", "iv"]
    assessment: Literal[
        "parameter_drift_within_limit",
        "parameter_drift_exceeds_limit",
        "parameter_estimate_unavailable",
    ]
    reference_prediction_metrics: QuadrotorMotorValidationMetrics
    estimated_parameters: QuadrotorMotorParameterEstimate | None
    parameter_drift_percent: QuadrotorMotorParameterDrift | None
    warnings: list[str]
    estimation_error: str | None


class QuadrotorMotorValidationResponse(BaseModel):
    status: str
    reference_run_id: str
    max_parameter_drift_percent: float
    results: list[QuadrotorMotorValidationDatasetResult]
    message: str


class QuadrotorFlightDynamicsIdentificationRequest(BaseModel):
    controller: QuadrotorNMPCRequest
    samples: int = Field(default=400, ge=100, le=2000)
    random_seed: int = Field(default=42, ge=1, le=999999)
    plant_mass_scale: float = Field(default=1.05, ge=0.5, le=1.5)
    plant_inertia_scale: float = Field(default=1.05, ge=0.5, le=1.5)
    plant_thrust_coefficient_scale: float = Field(default=1.0, ge=0.5, le=1.5)
    plant_torque_coefficient_scale: float = Field(default=1.0, ge=0.5, le=1.5)
    plant_motor_time_constant_scale: float = Field(default=1.1, ge=0.5, le=2.0)
    plant_linear_drag_scale: float = Field(default=1.1, ge=0.5, le=2.0)
    plant_angular_damping_scale: float = Field(default=1.1, ge=0.5, le=2.0)
    plant_mass_kg_override: float | None = Field(default=None, gt=0.2, le=20)
    plant_inertia_kg_m2_override: list[float] | None = Field(default=None, min_length=3, max_length=3)
    plant_thrust_coefficient_n_per_rad_s2_override: float | None = Field(default=None, gt=0, le=1e-3)
    plant_torque_coefficient_nm_per_rad_s2_override: float | None = Field(default=None, gt=0, le=1e-3)
    plant_motor_time_constant_s_override: float | None = Field(default=None, gt=0.001, le=1)
    plant_linear_drag_n_s_per_m_override: float | None = Field(default=None, ge=0, le=10)
    plant_angular_damping_nm_s_per_rad_override: float | None = Field(default=None, ge=0, le=1)
    sensor_noise_velocity_std_m_s: float = Field(default=0.0005, ge=0, le=0.05)
    sensor_noise_attitude_std_deg: float = Field(default=0.02, ge=0, le=1)
    sensor_noise_body_rate_std_rad_s: float = Field(default=0.0005, ge=0, le=0.05)
    sensor_noise_motor_speed_std_rad_s: float = Field(default=0.1, ge=0, le=5)

    @model_validator(mode="after")
    def validate_flight_identification(self):
        if self.plant_inertia_kg_m2_override is not None and any(
            not math.isfinite(value) or value <= 0
            for value in self.plant_inertia_kg_m2_override
        ):
            raise ValueError("plant inertia override must contain three finite positive values")
        return self


class QuadrotorFlightDynamicsEstimate(BaseModel):
    mass_kg: float
    inertia_kg_m2: list[float]
    linear_drag_n_s_per_m: float
    angular_damping_nm_s_per_rad: float
    motor_time_constant_s: float


class QuadrotorFlightDynamicsTruth(BaseModel):
    mass_kg: float
    inertia_kg_m2: list[float]
    thrust_coefficient_n_per_rad_s2: float
    torque_coefficient_nm_per_rad_s2: float
    motor_time_constant_s: float
    linear_drag_n_s_per_m: float
    angular_damping_nm_s_per_rad: float


class QuadrotorFlightDynamicsParameterStd(BaseModel):
    mass_kg: float
    inertia_kg_m2: list[float]
    linear_drag_n_s_per_m: float
    angular_damping_nm_s_per_rad: float
    motor_time_constant_s: float


class QuadrotorFlightDynamicsDiagnostics(BaseModel):
    translational_rmse_m_s2: float
    translational_r2: float
    translational_condition_number: float
    angular_torque_rmse_nm: float
    angular_r2: float
    angular_condition_number: float
    motor_speed_rmse_rad_s: float
    motor_speed_r2: float
    motor_condition_number: float
    motor_excitation_rms_rad_s: float
    maximum_tilt_deg: float


class QuadrotorFlightDynamicsConvergence(BaseModel):
    sample_count: int
    time_s: float
    mass_kg: float | None
    inertia_kg_m2: list[float] | None
    linear_drag_n_s_per_m: float | None
    angular_damping_nm_s_per_rad: float | None
    motor_time_constant_s: float | None


class QuadrotorFlightDynamicsTraceSample(BaseModel):
    time_s: float
    position_ned_m: list[float]
    attitude_euler_deg: list[float]
    body_rates_rad_s: list[float]
    motor_commands: list[float]


class QuadrotorFlightDynamicsIdentificationResponse(BaseModel):
    status: str
    identifiable: bool
    safe_to_apply: bool
    samples: int
    sample_time_s: float
    estimated_parameters: QuadrotorFlightDynamicsEstimate | None
    truth_parameters: QuadrotorFlightDynamicsTruth
    parameter_std: QuadrotorFlightDynamicsParameterStd | None
    diagnostics: QuadrotorFlightDynamicsDiagnostics
    convergence: list[QuadrotorFlightDynamicsConvergence]
    trace: list[QuadrotorFlightDynamicsTraceSample]
    calibration_note: str
    warnings: list[str]
    message: str
