import math

import numpy as np
from scipy.signal import savgol_filter
from fastapi import APIRouter, HTTPException

from app.routers.quadrotor import (
    GRAVITY_M_S2,
    SQRT_HALF,
    _euler_from_quaternion,
    _quaternion_from_euler,
    _rotation_body_to_ned,
    _rk4_step,
)
from app.schemas import (
    LeastSquaresRequest,
    LeastSquaresResponse,
    ParameterStd,
    QuadrotorMotorIdentificationRequest,
    QuadrotorMotorIdentificationResponse,
    QuadrotorMotorParameterEstimate,
    QuadrotorMotorMetricSummary,
    QuadrotorMotorParameterDrift,
    QuadrotorMotorValidationDatasetResult,
    QuadrotorMotorValidationMetrics,
    QuadrotorMotorValidationRequest,
    QuadrotorMotorValidationResponse,
    QuadrotorMotorParameterStd,
    QuadrotorSimulationRequest,
    QuadrotorFlightDynamicsIdentificationRequest,
    QuadrotorFlightDynamicsIdentificationResponse,
    QuadrotorFlightDynamicsEstimate,
    QuadrotorFlightDynamicsTruth,
    QuadrotorFlightDynamicsParameterStd,
    QuadrotorFlightDynamicsDiagnostics,
    QuadrotorFlightDynamicsConvergence,
    QuadrotorFlightDynamicsTraceSample,
)

router = APIRouter(prefix="/identification", tags=["system-identification"])


@router.post("/least-squares", response_model=LeastSquaresResponse)
def estimate_arx(request: LeastSquaresRequest) -> LeastSquaresResponse:
    """Estimate y[k+1] = a*y[k] + b*u[k] + c with diagnostics."""
    y = np.asarray(request.output, dtype=float)
    u = np.asarray(request.input, dtype=float)
    if not np.all(np.isfinite(y)) or not np.all(np.isfinite(u)):
        raise HTTPException(status_code=422, detail="input and output must contain finite values")

    phi = np.column_stack((y[:-1], u, np.ones_like(u)))
    theta, _, rank, _ = np.linalg.lstsq(phi, y[1:], rcond=None)
    if rank < phi.shape[1]:
        raise HTTPException(
            status_code=422,
            detail="regressor matrix is rank deficient; excitation is insufficient",
        )

    prediction = phi @ theta
    residual = y[1:] - prediction
    samples = int(u.size)
    degrees_of_freedom = samples - phi.shape[1]
    rmse = float(np.sqrt(np.mean(residual**2)))
    total = float(np.sum((y[1:] - np.mean(y[1:])) ** 2))
    r2 = float(1.0 - np.sum(residual**2) / total) if total > 1e-15 else 0.0

    residual_variance = float(np.sum(residual**2) / degrees_of_freedom)
    covariance = residual_variance * np.linalg.pinv(phi.T @ phi)
    standard_deviation = np.sqrt(np.maximum(np.diag(covariance), 0.0))

    centered = residual - np.mean(residual)
    energy = float(centered @ centered)
    autocorrelation = []
    for lag in range(1, min(11, samples)):
        value = float(centered[:-lag] @ centered[lag:]) / energy if energy > 1e-15 else 0.0
        autocorrelation.append(value)

    return LeastSquaresResponse(
        a=float(theta[0]),
        b=float(theta[1]),
        c=float(theta[2]),
        rmse=rmse,
        r2=r2,
        samples=samples,
        predicted=prediction.tolist(),
        residual=residual.tolist(),
        parameter_std=ParameterStd(
            a=float(standard_deviation[0]),
            b=float(standard_deviation[1]),
            c=float(standard_deviation[2]),
        ),
        condition_number=float(np.linalg.cond(phi)),
        residual_autocorrelation=autocorrelation,
    )


ROTOR_SPIN_SIGNS = np.array([1.0, -1.0, 1.0, -1.0])


def _fit_gain_and_bias(regressor: np.ndarray, measured: np.ndarray, label: str):
    design = np.column_stack((regressor, np.ones_like(regressor)))
    parameters, _, rank, _ = np.linalg.lstsq(design, measured, rcond=None)
    if rank < 2:
        raise HTTPException(
            status_code=422,
            detail=f"{label} excitation is insufficient; vary the corresponding motor combination",
        )
    residual = measured - design @ parameters
    degrees_of_freedom = measured.size - 2
    variance = float(residual @ residual / degrees_of_freedom)
    covariance = variance * np.linalg.pinv(design.T @ design)
    column_norms = np.maximum(np.linalg.norm(design, axis=0), 1e-15)
    condition_number = float(np.linalg.cond(design / column_norms))
    total = float(np.sum((measured - np.mean(measured)) ** 2))
    r2 = float(1.0 - (residual @ residual) / total) if total > 1e-15 else 0.0
    return {
        "gain": float(parameters[0]),
        "bias": float(parameters[1]),
        "predicted": (design @ parameters),
        "residual": residual,
        "rmse": float(np.sqrt(np.mean(residual**2))),
        "r2": r2,
        "gain_std": float(np.sqrt(max(float(covariance[0, 0]), 0.0))),
        "condition_number": condition_number,
    }


def _fit_gain_and_bias_iv(
    regressor: np.ndarray,
    instruments: np.ndarray,
    measured: np.ndarray,
    label: str,
):
    """Heteroskedasticity-robust 2SLS for one endogenous regressor plus intercept."""
    endogenous = np.asarray(regressor, dtype=float).reshape(-1)
    observed = np.asarray(measured, dtype=float).reshape(-1)
    instrument_values = np.asarray(instruments, dtype=float)
    if instrument_values.ndim == 1:
        instrument_values = instrument_values[:, None]
    if (
        endogenous.size != observed.size
        or instrument_values.shape[0] != observed.size
        or not np.all(np.isfinite(endogenous))
        or not np.all(np.isfinite(observed))
        or not np.all(np.isfinite(instrument_values))
    ):
        raise ValueError(f"{label} IV data are inconsistent or non-finite")

    sample_count, instrument_count = instrument_values.shape
    if sample_count <= instrument_count + 2:
        raise ValueError(f"{label} IV sample count is insufficient")
    design = np.column_stack((endogenous, np.ones(sample_count)))
    instrument_design = np.column_stack((instrument_values, np.ones(sample_count)))
    if np.linalg.matrix_rank(instrument_design) < instrument_design.shape[1]:
        raise ValueError(f"{label} IV instruments are rank deficient")

    instrument_cross = instrument_design.T @ instrument_design
    instrument_inverse = np.linalg.pinv(instrument_cross)
    design_instrument = design.T @ instrument_design
    bread = np.linalg.pinv(
        design_instrument @ instrument_inverse @ design_instrument.T
    )
    parameters = (
        bread
        @ design_instrument
        @ instrument_inverse
        @ instrument_design.T
        @ observed
    )
    residual = observed - design @ parameters

    first_stage_parameters, _, _, _ = np.linalg.lstsq(
        instrument_design,
        endogenous,
        rcond=None,
    )
    first_stage_residual = endogenous - instrument_design @ first_stage_parameters
    total = float(np.sum((endogenous - np.mean(endogenous)) ** 2))
    first_stage_r2 = (
        float(1.0 - np.sum(first_stage_residual**2) / total)
        if total > 1e-15
        else 0.0
    )
    first_stage_r2 = float(np.clip(first_stage_r2, 0.0, 1.0))
    denominator_df = sample_count - instrument_count - 1
    if first_stage_r2 >= 1.0 - 1e-12:
        first_stage_f = 1e12
    else:
        first_stage_f = (
            (first_stage_r2 / instrument_count)
            / max((1.0 - first_stage_r2) / denominator_df, 1e-15)
        )

    # HC0 sandwich covariance for 2SLS; it is conditional on the supplied instruments.
    weighted_instrument_covariance = instrument_design.T @ (
        instrument_design * np.square(residual)[:, None]
    )
    middle = (
        design_instrument
        @ instrument_inverse
        @ weighted_instrument_covariance
        @ instrument_inverse
        @ design_instrument.T
    )
    covariance = bread @ middle @ bread
    column_norms = np.maximum(np.linalg.norm(instrument_design, axis=0), 1e-15)
    condition_number = float(np.linalg.cond(instrument_design / column_norms))
    observed_total = float(np.sum((observed - np.mean(observed)) ** 2))
    r2 = (
        float(1.0 - np.sum(residual**2) / observed_total)
        if observed_total > 1e-15
        else 0.0
    )
    return {
        "gain": float(parameters[0]),
        "bias": float(parameters[1]),
        "predicted": design @ parameters,
        "residual": residual,
        "rmse": float(np.sqrt(np.mean(residual**2))),
        "r2": r2,
        "gain_std": float(np.sqrt(max(float(covariance[0, 0]), 0.0))),
        "condition_number": condition_number,
        "first_stage_f": float(first_stage_f),
    }


def _evaluate_gain_and_bias(
    regressor: np.ndarray,
    measured: np.ndarray,
    gain: float,
    bias: float,
    condition_number: float,
):
    design = np.column_stack((regressor, np.ones_like(regressor)))
    predicted = design @ np.array([gain, bias], dtype=float)
    residual = measured - predicted
    total = float(np.sum((measured - np.mean(measured)) ** 2))
    return {
        "gain": float(gain),
        "bias": float(bias),
        "predicted": predicted,
        "residual": residual,
        "rmse": float(np.sqrt(np.mean(residual**2))),
        "r2": float(1.0 - np.sum(residual**2) / total) if total > 1e-15 else 0.0,
        "condition_number": float(condition_number),
    }


@router.post(
    "/quadrotor-motors",
    response_model=QuadrotorMotorIdentificationResponse,
)
def identify_quadrotor_motor_parameters(
    request: QuadrotorMotorIdentificationRequest,
) -> QuadrotorMotorIdentificationResponse:
    """Estimate propulsion parameters with OLS and command-instrumented 2SLS."""
    commands = np.asarray(request.motor_commands, dtype=float)
    speeds = np.asarray(request.motor_speeds_rad_s, dtype=float)
    measured_thrust = np.asarray(request.total_thrust_n, dtype=float)
    measured_yaw_torque = np.asarray(request.yaw_torque_nm, dtype=float)
    squared_speeds = np.square(speeds)
    target_speeds = commands * request.max_motor_speed_rad_s

    # Baseline OLS: RPM sensor noise is present in the regressors and can attenuate gains.
    thrust_ols = _fit_gain_and_bias(
        np.sum(squared_speeds, axis=1),
        measured_thrust,
        "thrust",
    )
    yaw_regressor = -squared_speeds @ ROTOR_SPIN_SIGNS
    yaw_ols = _fit_gain_and_bias(yaw_regressor, measured_yaw_torque, "yaw torque")
    if thrust_ols["gain"] <= 0.0 or yaw_ols["gain"] <= 0.0:
        raise HTTPException(
            status_code=422,
            detail="identified thrust and reaction-torque coefficients must be positive; check sensor signs and excitation",
        )

    deviation = speeds[:-1] - target_speeds
    next_deviation = speeds[1:] - target_speeds
    excitation_energy = float(np.sum(deviation**2))
    if excitation_energy < 1e-6:
        raise HTTPException(
            status_code=422,
            detail="motor transient excitation is insufficient to identify the time constant",
        )
    decay_factor_ols = float(np.sum(deviation * next_deviation) / excitation_energy)
    if not 0.0 < decay_factor_ols < 1.0:
        raise HTTPException(
            status_code=422,
            detail="motor response does not fit a stable first-order lag; inspect sampling, command timing and speed measurements",
        )
    time_constant_ols = float(-request.sample_time_s / math.log(decay_factor_ols))
    predicted_speeds_ols = (
        decay_factor_ols * speeds[:-1]
        + (1.0 - decay_factor_ols) * target_speeds
    )
    speed_residuals_ols = speeds[1:] - predicted_speeds_ols
    speed_degrees_of_freedom = speed_residuals_ols.size - 1
    decay_variance = float(
        np.sum(speed_residuals_ols**2)
        / max(speed_degrees_of_freedom, 1)
        / excitation_energy
    )
    decay_std_ols = math.sqrt(max(decay_variance, 0.0))
    time_constant_std_ols = float(
        request.sample_time_s
        * decay_std_ols
        / (decay_factor_ols * math.log(decay_factor_ols) ** 2)
    )

    iv_parameters = None
    iv_strength = None
    iv_reliable = False
    warnings: list[str] = []
    thrust_iv = None
    yaw_iv = None
    motor_iv = None
    decay_factor_iv = None
    time_constant_iv = None
    time_constant_std_iv = None

    try:
        # IV for motor lag: previous command changes instrument the noisy current RPM.
        # Two command lags provide relevance while remaining independent of tachometer noise
        # when the excitation is externally prescribed rather than generated by feedback.
        transition_indices = np.arange(2, commands.shape[0])
        motor_x = (
            speeds[transition_indices] - target_speeds[transition_indices]
        ).reshape(-1)
        motor_y = (
            speeds[transition_indices + 1] - target_speeds[transition_indices]
        ).reshape(-1)
        motor_z = np.column_stack((
            (target_speeds[transition_indices - 1] - target_speeds[transition_indices]).reshape(-1),
            (target_speeds[transition_indices - 2] - target_speeds[transition_indices]).reshape(-1),
        ))
        motor_iv = _fit_gain_and_bias_iv(motor_x, motor_z, motor_y, "motor time constant")
        decay_factor_iv = motor_iv["gain"]
        if not 0.0 < decay_factor_iv < 1.0:
            raise ValueError("motor time-constant IV estimate is outside the stable first-order range")
        time_constant_iv = float(-request.sample_time_s / math.log(decay_factor_iv))
        time_constant_std_iv = float(
            request.sample_time_s
            * motor_iv["gain_std"]
            / (decay_factor_iv * math.log(decay_factor_iv) ** 2)
        )

        # Generate an RPM trajectory from commands and the IV-estimated lag. This is
        # an external, command-derived instrument for measured RPM squared in kf/km.
        instrument_speeds = np.empty_like(speeds)
        instrument_speeds[0] = target_speeds[0]
        for index in range(commands.shape[0]):
            instrument_speeds[index + 1] = (
                decay_factor_iv * instrument_speeds[index]
                + (1.0 - decay_factor_iv) * target_speeds[index]
            )
        burn_in = min(
            max(1, int(math.ceil(5.0 * time_constant_iv / request.sample_time_s))),
            max(1, commands.shape[0] // 4),
        )
        fit_start = burn_in + 1
        if speeds.shape[0] - fit_start < 5:
            raise ValueError("too few post-transient samples remain for thrust and yaw IV")
        fit_slice = slice(fit_start, None)
        measured_thrust_regressor = np.sum(squared_speeds[fit_slice], axis=1)
        instrument_thrust_regressor = np.sum(
            np.square(instrument_speeds[fit_slice]),
            axis=1,
        )
        measured_yaw_regressor = -squared_speeds[fit_slice] @ ROTOR_SPIN_SIGNS
        instrument_yaw_regressor = (
            -np.square(instrument_speeds[fit_slice]) @ ROTOR_SPIN_SIGNS
        )
        thrust_iv = _fit_gain_and_bias_iv(
            measured_thrust_regressor,
            instrument_thrust_regressor,
            measured_thrust[fit_slice],
            "thrust",
        )
        yaw_iv = _fit_gain_and_bias_iv(
            measured_yaw_regressor,
            instrument_yaw_regressor,
            measured_yaw_torque[fit_slice],
            "yaw torque",
        )
        iv_parameters = {
            "thrust_coefficient_n_per_rad_s2": thrust_iv["gain"],
            "torque_coefficient_nm_per_rad_s2": yaw_iv["gain"],
            "motor_time_constant_s": time_constant_iv,
        }
        iv_strength = {
            "motor_time_constant_first_stage_f": motor_iv["first_stage_f"],
            "thrust_first_stage_f": thrust_iv["first_stage_f"],
            "yaw_torque_first_stage_f": yaw_iv["first_stage_f"],
            "burn_in_samples": burn_in,
        }
        iv_reliable = bool(
            min(
                motor_iv["first_stage_f"],
                thrust_iv["first_stage_f"],
                yaw_iv["first_stage_f"],
            ) >= 10.0
            and thrust_iv["gain"] > 0.0
            and yaw_iv["gain"] > 0.0
        )
        if not iv_reliable:
            warnings.append(
                "IV 工具变量偏弱（至少一个第一阶段 F 统计量低于 10）或参数符号不符合物理约束；"
                "不要将 IV 结果直接用于飞行模型。请增加独立电机激励并检查同步采样。"
            )
    except (ValueError, FloatingPointError, np.linalg.LinAlgError) as error:
        warnings.append(f"IV 估计未能形成可靠结果：{error}")
        iv_parameters = None
        iv_strength = None
        iv_reliable = False

    if request.estimator == "iv" and not iv_reliable:
        raise HTTPException(
            status_code=422,
            detail="IV 估计未通过工具变量强度或物理一致性检查；请增加独立激励、检查时间同步，或先查看 OLS 基线。"
            + (" " + warnings[0] if warnings else ""),
        )

    if request.estimator == "iv":
        assert iv_parameters is not None and iv_strength is not None
        selected_thrust = _evaluate_gain_and_bias(
            np.sum(squared_speeds, axis=1),
            measured_thrust,
            thrust_iv["gain"],
            thrust_iv["bias"],
            thrust_iv["condition_number"],
        )
        selected_yaw = _evaluate_gain_and_bias(
            yaw_regressor,
            measured_yaw_torque,
            yaw_iv["gain"],
            yaw_iv["bias"],
            yaw_iv["condition_number"],
        )
        selected_decay = float(decay_factor_iv)
        selected_time_constant = float(time_constant_iv)
        selected_parameter_std = {
            "thrust": thrust_iv["gain_std"],
            "yaw": yaw_iv["gain_std"],
            "tau": float(time_constant_std_iv),
        }
    else:
        selected_thrust = thrust_ols
        selected_yaw = yaw_ols
        selected_decay = decay_factor_ols
        selected_time_constant = time_constant_ols
        selected_parameter_std = {
            "thrust": thrust_ols["gain_std"],
            "yaw": yaw_ols["gain_std"],
            "tau": time_constant_std_ols,
        }
    predicted_speeds = (
        selected_decay * speeds[:-1]
        + (1.0 - selected_decay) * target_speeds
    )
    speed_residuals = speeds[1:] - predicted_speeds
    speed_total = float(np.sum((speeds[1:] - np.mean(speeds[1:])) ** 2))
    speed_r2 = (
        float(1.0 - np.sum(speed_residuals**2) / speed_total)
        if speed_total > 1e-15
        else 0.0
    )

    return QuadrotorMotorIdentificationResponse(
        status="completed",
        estimator=request.estimator,
        ols_parameters={
            "thrust_coefficient_n_per_rad_s2": thrust_ols["gain"],
            "torque_coefficient_nm_per_rad_s2": yaw_ols["gain"],
            "motor_time_constant_s": time_constant_ols,
        },
        iv_parameters=iv_parameters,
        iv_instrument_strength=iv_strength,
        iv_reliable=iv_reliable,
        warnings=warnings,
        samples=int(speeds.shape[0]),
        motor_transitions=int(commands.shape[0]),
        thrust_coefficient_n_per_rad_s2=selected_thrust["gain"],
        torque_coefficient_nm_per_rad_s2=selected_yaw["gain"],
        motor_time_constant_s=selected_time_constant,
        motor_decay_factor=selected_decay,
        thrust_sensor_bias_n=selected_thrust["bias"],
        yaw_torque_sensor_bias_nm=selected_yaw["bias"],
        parameter_std=QuadrotorMotorParameterStd(
            thrust_coefficient_n_per_rad_s2=selected_parameter_std["thrust"],
            torque_coefficient_nm_per_rad_s2=selected_parameter_std["yaw"],
            motor_time_constant_s=selected_parameter_std["tau"],
        ),
        motor_speed_rmse_rad_s=float(np.sqrt(np.mean(speed_residuals**2))),
        motor_speed_r2=speed_r2,
        thrust_rmse_n=selected_thrust["rmse"],
        thrust_r2=selected_thrust["r2"],
        yaw_torque_rmse_nm=selected_yaw["rmse"],
        yaw_torque_r2=selected_yaw["r2"],
        thrust_condition_number=selected_thrust["condition_number"],
        yaw_torque_condition_number=selected_yaw["condition_number"],
        motor_excitation_rms_rad_s=float(np.sqrt(excitation_energy / deviation.size)),
        predicted_motor_speeds_rad_s=predicted_speeds.tolist(),
        motor_speed_residuals_rad_s=speed_residuals.tolist(),
        predicted_total_thrust_n=selected_thrust["predicted"].tolist(),
        thrust_residuals_n=selected_thrust["residual"].tolist(),
        predicted_yaw_torque_nm=selected_yaw["predicted"].tolist(),
        yaw_torque_residuals_nm=selected_yaw["residual"].tolist(),
        message=(
            f"四旋翼推进系统参数辨识完成，当前采用 {request.estimator.upper()}。"
            "OLS 将实测 RPM 作为回归量；IV 使用外部电机指令生成的转速轨迹作为工具变量，"
            "降低 RPM 测量噪声造成的误差变量偏差。IV 的有效性依赖激励指令外生、时间同步和一阶电机模型假设。"
            "标准差为局部近似，未包含工具变量生成误差、传感器标定误差和模型结构误差的全部不确定度。"
        ),
    )


def _validation_metric_summary(actual: np.ndarray, predicted: np.ndarray) -> QuadrotorMotorMetricSummary:
    observed = np.asarray(actual, dtype=float).reshape(-1)
    estimate = np.asarray(predicted, dtype=float).reshape(-1)
    residual = observed - estimate
    total = float(np.sum((observed - np.mean(observed)) ** 2))
    r2 = float(1.0 - np.sum(residual**2) / total) if total > 1e-15 else 0.0
    return QuadrotorMotorMetricSummary(
        rmse=float(np.sqrt(np.mean(residual**2))),
        mae=float(np.mean(np.abs(residual))),
        mean_error=float(np.mean(residual)),
        r2=r2,
        samples=int(observed.size),
    )


@router.post(
    "/quadrotor-motors/validate",
    response_model=QuadrotorMotorValidationResponse,
)
def validate_quadrotor_motor_model(
    request: QuadrotorMotorValidationRequest,
) -> QuadrotorMotorValidationResponse:
    """Evaluate a frozen calibration model on separate runs and quantify condition drift."""
    reference = request.reference_parameters
    results: list[QuadrotorMotorValidationDatasetResult] = []

    for dataset in request.datasets:
        data = dataset.data
        commands = np.asarray(data.motor_commands, dtype=float)
        speeds = np.asarray(data.motor_speeds_rad_s, dtype=float)
        squared_speeds = np.square(speeds)
        target_speeds = commands * reference.max_motor_speed_rad_s

        # One-step-ahead motor prediction starts from the measured state at each interval.
        alpha = math.exp(-data.sample_time_s / reference.motor_time_constant_s)
        predicted_speeds = (
            alpha * speeds[:-1] + (1.0 - alpha) * target_speeds
        )
        predicted_thrust = (
            reference.thrust_coefficient_n_per_rad_s2
            * np.sum(squared_speeds, axis=1)
            + reference.thrust_sensor_bias_n
        )
        predicted_yaw_torque = (
            -reference.torque_coefficient_nm_per_rad_s2
            * (squared_speeds @ ROTOR_SPIN_SIGNS)
            + reference.yaw_torque_sensor_bias_nm
        )
        metrics = QuadrotorMotorValidationMetrics(
            motor_speed=_validation_metric_summary(speeds[1:], predicted_speeds),
            thrust=_validation_metric_summary(
                np.asarray(data.total_thrust_n, dtype=float),
                predicted_thrust,
            ),
            yaw_torque=_validation_metric_summary(
                np.asarray(data.yaw_torque_nm, dtype=float),
                predicted_yaw_torque,
            ),
        )

        estimated_parameters = None
        drift = None
        estimation_error = None
        warnings: list[str] = []
        try:
            estimate = identify_quadrotor_motor_parameters(data)
            estimated_parameters = QuadrotorMotorParameterEstimate(
                thrust_coefficient_n_per_rad_s2=estimate.thrust_coefficient_n_per_rad_s2,
                torque_coefficient_nm_per_rad_s2=estimate.torque_coefficient_nm_per_rad_s2,
                motor_time_constant_s=estimate.motor_time_constant_s,
            )
            drift = QuadrotorMotorParameterDrift(
                max_motor_speed_percent=100.0 * (
                    data.max_motor_speed_rad_s / reference.max_motor_speed_rad_s - 1.0
                ),
                thrust_coefficient_percent=100.0 * (
                    estimated_parameters.thrust_coefficient_n_per_rad_s2
                    / reference.thrust_coefficient_n_per_rad_s2 - 1.0
                ),
                torque_coefficient_percent=100.0 * (
                    estimated_parameters.torque_coefficient_nm_per_rad_s2
                    / reference.torque_coefficient_nm_per_rad_s2 - 1.0
                ),
                motor_time_constant_percent=100.0 * (
                    estimated_parameters.motor_time_constant_s
                    / reference.motor_time_constant_s - 1.0
                ),
            )
            if data.estimator == "iv" and not estimate.iv_reliable:
                warnings.append(
                    "该工况 IV 工具变量未通过强度/物理一致性检查；参数漂移结果不可用于模型更新。"
                )
        except HTTPException as error:
            estimation_error = str(error.detail)
            warnings.append(
                "固定参考模型的预测误差仍已计算，但该工况无法可靠重新辨识参数。"
            )

        if drift is None:
            assessment = "parameter_estimate_unavailable"
        else:
            maximum_drift = max(
                abs(drift.max_motor_speed_percent),
                abs(drift.thrust_coefficient_percent),
                abs(drift.torque_coefficient_percent),
                abs(drift.motor_time_constant_percent),
            )
            assessment = (
                "parameter_drift_exceeds_limit"
                if maximum_drift > request.max_parameter_drift_percent
                else "parameter_drift_within_limit"
            )
            if assessment == "parameter_drift_exceeds_limit":
                warnings.append(
                    f"至少一个推进参数相对参考模型漂移超过 "
                    f"{request.max_parameter_drift_percent:.1f}%；请检查电压、温度、载荷、桨叶和传感器标定。"
                )

        results.append(QuadrotorMotorValidationDatasetResult(
            run_id=dataset.run_id,
            condition=dataset.condition,
            estimator=data.estimator,
            assessment=assessment,
            reference_prediction_metrics=metrics,
            estimated_parameters=estimated_parameters,
            parameter_drift_percent=drift,
            warnings=warnings,
            estimation_error=estimation_error,
        ))

    return QuadrotorMotorValidationResponse(
        status="evaluated",
        reference_run_id=request.reference_run_id,
        max_parameter_drift_percent=request.max_parameter_drift_percent,
        results=results,
        message=(
            "已使用独立 run_id 数据评估冻结参考参数，并在每个工况单独重新辨识以估计参数漂移。"
            "参考模型预测指标不参与参数拟合；漂移阈值仅用于筛查，不构成飞行适航或模型有效性证明。"
            "电机速度采用测量当前状态的一步预测，推力/扭矩预测使用该验证批次的实测 RPM。"
        ),
    )


def _rls_update(
    parameters: np.ndarray,
    covariance: np.ndarray,
    feature: np.ndarray,
    target: float,
    forgetting_factor: float,
) -> tuple[np.ndarray, np.ndarray]:
    projected = covariance @ feature
    denominator = forgetting_factor + float(feature @ projected)
    if not math.isfinite(denominator) or denominator <= 1e-15:
        return parameters, covariance
    gain = projected / denominator
    residual = target - float(feature @ parameters)
    next_parameters = parameters + gain * residual
    next_covariance = (
        covariance - np.outer(gain, feature) @ covariance
    ) / forgetting_factor
    next_covariance = 0.5 * (next_covariance + next_covariance.T)
    return next_parameters, next_covariance


def _regression_condition_number(design: np.ndarray) -> float:
    column_norms = np.linalg.norm(design, axis=0)
    if np.any(column_norms < 1e-12):
        return 1e12
    condition = float(np.linalg.cond(design / column_norms))
    return condition if math.isfinite(condition) else 1e12


def _regression_r2(actual: np.ndarray, predicted: np.ndarray) -> float:
    residual = actual - predicted
    total = float(np.sum((actual - np.mean(actual)) ** 2))
    return float(1.0 - np.sum(residual**2) / total) if total > 1e-15 else 0.0


def _regression_parameter_std(
    design: np.ndarray,
    residual: np.ndarray,
) -> np.ndarray:
    degrees_of_freedom = max(design.shape[0] - design.shape[1], 1)
    variance = float(residual @ residual / degrees_of_freedom)
    covariance = variance * np.linalg.pinv(design.T @ design)
    return np.sqrt(np.maximum(np.diag(covariance), 0.0))


@router.post(
    "/quadrotor-flight-dynamics-sil",
    response_model=QuadrotorFlightDynamicsIdentificationResponse,
)
def identify_quadrotor_flight_dynamics_sil(
    request: QuadrotorFlightDynamicsIdentificationRequest,
) -> QuadrotorFlightDynamicsIdentificationResponse:
    """Generate a bounded SIL excitation log and identify flight-dynamics parameters with RLS."""
    controller = request.controller
    sample_time = controller.sample_time_s
    calibrated_thrust = controller.thrust_coefficient_n_per_rad_s2
    calibrated_torque = controller.torque_coefficient_nm_per_rad_s2

    plant_mass = request.plant_mass_kg_override or (
        controller.mass_kg * request.plant_mass_scale
    )
    plant_inertia = (
        request.plant_inertia_kg_m2_override
        if request.plant_inertia_kg_m2_override is not None
        else [
            value * request.plant_inertia_scale
            for value in controller.inertia_kg_m2
        ]
    )
    plant_thrust = request.plant_thrust_coefficient_n_per_rad_s2_override or (
        calibrated_thrust * request.plant_thrust_coefficient_scale
    )
    plant_torque = request.plant_torque_coefficient_nm_per_rad_s2_override or (
        calibrated_torque * request.plant_torque_coefficient_scale
    )
    plant_motor_tau = request.plant_motor_time_constant_s_override or (
        controller.motor_time_constant_s * request.plant_motor_time_constant_scale
    )
    plant_drag = (
        request.plant_linear_drag_n_s_per_m_override
        if request.plant_linear_drag_n_s_per_m_override is not None
        else controller.linear_drag_n_s_per_m * request.plant_linear_drag_scale
    )
    plant_angular_damping = (
        request.plant_angular_damping_nm_s_per_rad_override
        if request.plant_angular_damping_nm_s_per_rad_override is not None
        else controller.angular_damping_nm_s_per_rad * request.plant_angular_damping_scale
    )

    hover_speed = math.sqrt(
        plant_mass * GRAVITY_M_S2 / (4.0 * plant_thrust)
    )
    if hover_speed >= controller.max_motor_speed_rad_s * 0.88:
        raise HTTPException(
            status_code=422,
            detail="当前被控对象悬停转速过于接近电机上限，无法保留足够的辨识激励余量。",
        )

    physics = QuadrotorSimulationRequest(
        mass_kg=plant_mass,
        arm_length_m=controller.arm_length_m,
        inertia_kg_m2=plant_inertia,
        thrust_coefficient_n_per_rad_s2=plant_thrust,
        torque_coefficient_nm_per_rad_s2=plant_torque,
        max_motor_speed_rad_s=controller.max_motor_speed_rad_s,
        motor_time_constant_s=plant_motor_tau,
        linear_drag_n_s_per_m=plant_drag,
        angular_damping_nm_s_per_rad=plant_angular_damping,
        sample_time_s=sample_time,
        duration_s=sample_time,
        motor_commands=[hover_speed / controller.max_motor_speed_rad_s] * 4,
        external_force_ned_n=[0.0, 0.0, 0.0],
    )

    state = np.zeros(17, dtype=float)
    state[6:10] = [1.0, 0.0, 0.0, 0.0]
    state[13:17] = [hover_speed] * 4
    states = [state.copy()]
    commands: list[np.ndarray] = []
    base_command = hover_speed / controller.max_motor_speed_rad_s

    for index in range(request.samples):
        time_s = index * sample_time
        collective = (
            0.006 * math.sin(2.0 * math.pi * 0.35 * time_s)
            + 0.004 * math.sin(2.0 * math.pi * 0.91 * time_s + 0.3)
        )
        roll_excitation = (
            0.004 * math.sin(2.0 * math.pi * 0.55 * time_s + 0.2)
            + 0.002 * math.sin(2.0 * math.pi * 1.25 * time_s)
        )
        pitch_excitation = (
            0.004 * math.sin(2.0 * math.pi * 0.67 * time_s + 0.9)
            + 0.002 * math.sin(2.0 * math.pi * 1.1 * time_s)
        )
        yaw_excitation = (
            0.009 * math.sin(2.0 * math.pi * 0.43 * time_s + 0.7)
            + 0.004 * math.sin(2.0 * math.pi * 1.3 * time_s)
        )
        roll, pitch, yaw = np.radians(_euler_from_quaternion(state[6:10]))
        p, q, r = state[10:13]

        # Small stabilizing feedback keeps the educational excitation bounded.
        roll_input = roll_excitation - 0.02 * p - 0.02 * roll
        pitch_input = pitch_excitation + 0.02 * q + 0.02 * pitch
        yaw_input = yaw_excitation - 0.02 * r - 0.02 * yaw
        motor_commands = np.clip(
            [
                base_command + collective - roll_input - pitch_input - yaw_input,
                base_command + collective - roll_input + pitch_input + yaw_input,
                base_command + collective + roll_input + pitch_input - yaw_input,
                base_command + collective + roll_input - pitch_input + yaw_input,
            ],
            0.0,
            1.0,
        )
        commands.append(motor_commands)
        state = _rk4_step(
            state,
            motor_commands,
            physics,
            sample_time,
        )
        states.append(state.copy())

    state_array = np.asarray(states, dtype=float)
    command_array = np.asarray(commands, dtype=float)
    rng = np.random.default_rng(request.random_seed)
    measured_velocity = (
        state_array[:, 3:6]
        + rng.normal(0.0, request.sensor_noise_velocity_std_m_s, size=(request.samples + 1, 3))
    )
    true_euler = np.asarray([
        _euler_from_quaternion(value[6:10])
        for value in state_array
    ])
    measured_euler = (
        true_euler
        + rng.normal(0.0, request.sensor_noise_attitude_std_deg, size=(request.samples + 1, 3))
    )
    measured_rates = (
        state_array[:, 10:13]
        + rng.normal(0.0, request.sensor_noise_body_rate_std_rad_s, size=(request.samples + 1, 3))
    )
    measured_motor_speeds = np.clip(
        state_array[:, 13:17]
        + rng.normal(0.0, request.sensor_noise_motor_speed_std_rad_s, size=(request.samples + 1, 4)),
        0.0,
        controller.max_motor_speed_rad_s * 1.2,
    )

    window_length = 21
    acceleration = savgol_filter(
        measured_velocity,
        window_length=window_length,
        polyorder=3,
        deriv=1,
        delta=sample_time,
        axis=0,
        mode="interp",
    )
    angular_acceleration = savgol_filter(
        measured_rates,
        window_length=window_length,
        polyorder=3,
        deriv=1,
        delta=sample_time,
        axis=0,
        mode="interp",
    )

    translation_parameters = np.zeros(2, dtype=float)
    translation_covariance = np.eye(2, dtype=float) * 1000.0
    angular_parameters = np.zeros(4, dtype=float)
    angular_covariance = np.eye(4, dtype=float) * 1000.0
    motor_parameters = np.zeros(1, dtype=float)
    motor_covariance = np.eye(1, dtype=float) * 100.0
    forgetting_factor = 0.999

    translation_design_rows: list[np.ndarray] = []
    translation_targets: list[float] = []
    angular_design_rows: list[np.ndarray] = []
    angular_targets: list[float] = []
    motor_design_rows: list[np.ndarray] = []
    motor_targets: list[float] = []
    convergence: list[QuadrotorFlightDynamicsConvergence] = []
    margin = window_length // 2
    valid_indices = list(range(margin, request.samples + 1 - margin))
    convergence_stride = max(1, len(valid_indices) // 24)
    arm = controller.arm_length_m * SQRT_HALF
    gravity_vector = np.array([0.0, 0.0, GRAVITY_M_S2], dtype=float)

    def append_convergence(sample_count: int, time_s: float) -> None:
        thrust_ratio = float(translation_parameters[0])
        alpha = float(motor_parameters[0])
        mass_estimate = (
            calibrated_thrust * 1e6 / thrust_ratio
            if thrust_ratio > 1e-12
            else None
        )
        inertia_estimate = angular_parameters[:3].tolist()
        tau_estimate = (
            -sample_time / math.log(alpha)
            if 0.0 < alpha < 1.0
            else None
        )
        convergence.append(QuadrotorFlightDynamicsConvergence(
            sample_count=sample_count,
            time_s=time_s,
            mass_kg=mass_estimate,
            inertia_kg_m2=inertia_estimate,
            linear_drag_n_s_per_m=(
                mass_estimate * float(translation_parameters[1])
                if mass_estimate is not None
                else None
            ),
            angular_damping_nm_s_per_rad=float(angular_parameters[3]),
            motor_time_constant_s=tau_estimate,
        ))

    for sample_index, index in enumerate(valid_indices):
        measured_quaternion = _quaternion_from_euler(
            *np.radians(measured_euler[index])
        )
        rotation = _rotation_body_to_ned(measured_quaternion)
        squared_speed_sum = float(np.sum(measured_motor_speeds[index] ** 2))
        translation_features = np.column_stack((
            np.full(3, squared_speed_sum / 1e6) * rotation[:, 2],
            measured_velocity[index],
        ))
        translation_target = gravity_vector - acceleration[index]
        for feature, target in zip(translation_features, translation_target):
            translation_parameters, translation_covariance = _rls_update(
                translation_parameters,
                translation_covariance,
                feature,
                float(target),
                forgetting_factor,
            )
            translation_design_rows.append(feature)
            translation_targets.append(float(target))

        p, q, r = measured_rates[index]
        alpha_p, alpha_q, alpha_r = angular_acceleration[index]
        squared_speeds = measured_motor_speeds[index] ** 2
        motor_thrusts = calibrated_thrust * squared_speeds
        motor_torques = np.array([
            arm * (-motor_thrusts[0] - motor_thrusts[1] + motor_thrusts[2] + motor_thrusts[3]),
            arm * (motor_thrusts[0] - motor_thrusts[1] - motor_thrusts[2] + motor_thrusts[3]),
            -calibrated_torque * float(np.dot(ROTOR_SPIN_SIGNS, squared_speeds)),
        ])
        angular_features = np.array([
            [alpha_p, -q * r, q * r, p],
            [r * p, alpha_q, -r * p, q],
            [-p * q, p * q, alpha_r, r],
        ])
        for feature, target in zip(angular_features, motor_torques):
            angular_parameters, angular_covariance = _rls_update(
                angular_parameters,
                angular_covariance,
                feature,
                float(target),
                forgetting_factor,
            )
            angular_design_rows.append(feature)
            angular_targets.append(float(target))

        target_motor_speeds = command_array[index] * controller.max_motor_speed_rad_s
        for motor_index in range(4):
            current_error = (
                measured_motor_speeds[index, motor_index]
                - target_motor_speeds[motor_index]
            ) / 10.0
            next_error = (
                measured_motor_speeds[index + 1, motor_index]
                - target_motor_speeds[motor_index]
            ) / 10.0
            feature = np.array([current_error], dtype=float)
            motor_parameters, motor_covariance = _rls_update(
                motor_parameters,
                motor_covariance,
                feature,
                float(next_error),
                forgetting_factor,
            )
            motor_design_rows.append(feature)
            motor_targets.append(float(next_error))

        if (
            sample_index % convergence_stride == 0
            or sample_index == len(valid_indices) - 1
        ):
            append_convergence(
                sample_count=index + 1,
                time_s=index * sample_time,
            )

    translation_design = np.asarray(translation_design_rows, dtype=float)
    translation_target_array = np.asarray(translation_targets, dtype=float)
    angular_design = np.asarray(angular_design_rows, dtype=float)
    angular_target_array = np.asarray(angular_targets, dtype=float)
    motor_design = np.asarray(motor_design_rows, dtype=float)
    motor_target_array = np.asarray(motor_targets, dtype=float)

    translation_prediction = translation_design @ translation_parameters
    translation_residual = translation_target_array - translation_prediction
    angular_prediction = angular_design @ angular_parameters
    angular_residual = angular_target_array - angular_prediction
    motor_prediction = motor_design @ motor_parameters
    motor_residual = motor_target_array - motor_prediction

    thrust_ratio = float(translation_parameters[0])
    drag_ratio = float(translation_parameters[1])
    alpha = float(motor_parameters[0])
    estimates_valid = (
        thrust_ratio > 1e-12
        and 0.0 < alpha < 1.0
        and np.all(np.isfinite(angular_parameters))
    )
    mass_estimate = calibrated_thrust * 1e6 / thrust_ratio if thrust_ratio > 1e-12 else float("nan")
    inertia_estimate = angular_parameters[:3]
    drag_estimate = mass_estimate * drag_ratio
    tau_estimate = -sample_time / math.log(alpha) if 0.0 < alpha < 1.0 else float("nan")
    angular_damping_estimate = float(angular_parameters[3])

    translation_condition = _regression_condition_number(translation_design)
    angular_condition = _regression_condition_number(angular_design)
    motor_condition = _regression_condition_number(motor_design)
    translation_rank = int(np.linalg.matrix_rank(translation_design))
    angular_rank = int(np.linalg.matrix_rank(angular_design))
    motor_excitation_rms = float(np.sqrt(np.mean(np.square(
        measured_motor_speeds[:-1] - command_array * controller.max_motor_speed_rad_s
    ))))
    translation_rmse = float(np.sqrt(np.mean(translation_residual**2)))
    angular_rmse = float(np.sqrt(np.mean(angular_residual**2)))
    motor_rmse = float(np.sqrt(np.mean(motor_residual**2)))
    translation_r2 = _regression_r2(translation_target_array, translation_prediction)
    angular_r2 = _regression_r2(angular_target_array, angular_prediction)
    motor_r2 = _regression_r2(motor_target_array, motor_prediction)

    translation_std = _regression_parameter_std(
        translation_design,
        translation_residual,
    )
    angular_std = _regression_parameter_std(angular_design, angular_residual)
    motor_std = _regression_parameter_std(motor_design, motor_residual)
    mass_std = (
        abs(mass_estimate * translation_std[0] / thrust_ratio)
        if thrust_ratio > 1e-12
        else float("inf")
    )
    drag_std = math.sqrt(
        (drag_ratio * mass_std) ** 2
        + (mass_estimate * translation_std[1]) ** 2
    ) if math.isfinite(mass_std) else float("inf")
    tau_std = (
        sample_time * motor_std[0]
        / (alpha * math.log(alpha) ** 2)
        if 0.0 < alpha < 1.0
        else float("inf")
    )

    identifiable = (
        translation_rank == 2
        and angular_rank == 4
        and math.isfinite(translation_condition)
        and translation_condition < 1e6
        and math.isfinite(angular_condition)
        and angular_condition < 1e6
        and math.isfinite(motor_condition)
        and motor_condition < 1e6
        and motor_excitation_rms > 0.5
    )
    physical_bounds_valid = (
        0.2 < mass_estimate < 20.0
        and np.all(inertia_estimate > 0.0)
        and np.all(inertia_estimate < 2.0)
        and 0.0 <= drag_estimate <= 10.0
        and 0.0 <= angular_damping_estimate <= 1.0
        and 0.001 < tau_estimate <= 1.0
    )
    calibration_consistent = (
        abs(plant_thrust / calibrated_thrust - 1.0) <= 0.01
        and abs(plant_torque / calibrated_torque - 1.0) <= 0.01
    )
    safe_to_apply = bool(
        identifiable
        and calibration_consistent
        and estimates_valid
        and physical_bounds_valid
        and translation_r2 > 0.6
        and angular_r2 > 0.5
        and motor_r2 > 0.7
    )

    warnings: list[str] = []
    if not calibration_consistent:
        warnings.append(
            "推进系统标定与当前被控对象不一致：先将推力系数 kf 和反扭矩系数 km 校准到同一工况，"
            "再运行飞行动力学辨识。质量/惯量结果即使数值看似合理，也不允许直接应用。"
        )
    if not identifiable:
        warnings.append(
            "回归矩阵秩、条件数或电机激励强度未通过可辨识性检查；请增加样本或改善激励后重试。"
        )
    if not physical_bounds_valid:
        warnings.append(
            "至少一个估计参数超出物理范围；该结果不能应用到 NMPC 模型。"
        )
    if translation_r2 <= 0.6 or angular_r2 <= 0.5 or motor_r2 <= 0.7:
        warnings.append(
            "至少一个模型拟合优度不足；检查传感器噪声、激励幅值和参数标定假设。"
        )
    if not safe_to_apply:
        warnings.append(
            "参数更新已锁定：只有可辨识性、物理范围和拟合质量同时通过，才允许将估计值应用到控制模型。"
        )

    estimated_parameters = None
    parameter_std = None
    if estimates_valid and np.all(np.isfinite([
        mass_estimate,
        *inertia_estimate,
        drag_estimate,
        angular_damping_estimate,
        tau_estimate,
    ])):
        estimated_parameters = QuadrotorFlightDynamicsEstimate(
            mass_kg=float(mass_estimate),
            inertia_kg_m2=inertia_estimate.tolist(),
            linear_drag_n_s_per_m=float(drag_estimate),
            angular_damping_nm_s_per_rad=angular_damping_estimate,
            motor_time_constant_s=float(tau_estimate),
        )
        standard_deviations = [
            mass_std,
            *angular_std.tolist(),
            drag_std,
            tau_std,
        ]
        if np.all(np.isfinite(standard_deviations)):
            parameter_std = QuadrotorFlightDynamicsParameterStd(
                mass_kg=float(mass_std),
                inertia_kg_m2=angular_std[:3].tolist(),
                linear_drag_n_s_per_m=float(drag_std),
                angular_damping_nm_s_per_rad=float(angular_std[3]),
                motor_time_constant_s=float(tau_std),
            )

    trace_stride = max(1, request.samples // 40)
    trace_indices = list(range(0, request.samples + 1, trace_stride))
    if trace_indices[-1] != request.samples:
        trace_indices.append(request.samples)
    trace = [
        QuadrotorFlightDynamicsTraceSample(
            time_s=index * sample_time,
            position_ned_m=state_array[index, 0:3].tolist(),
            attitude_euler_deg=true_euler[index].tolist(),
            body_rates_rad_s=state_array[index, 10:13].tolist(),
            motor_commands=(
                command_array[min(index, request.samples - 1)].tolist()
                if index < request.samples
                else command_array[-1].tolist()
            ),
        )
        for index in trace_indices
    ]
    maximum_tilt = float(np.max(np.linalg.norm(true_euler[:, 0:2], axis=1)))
    truth = QuadrotorFlightDynamicsTruth(
        mass_kg=plant_mass,
        inertia_kg_m2=plant_inertia,
        thrust_coefficient_n_per_rad_s2=plant_thrust,
        torque_coefficient_nm_per_rad_s2=plant_torque,
        motor_time_constant_s=plant_motor_tau,
        linear_drag_n_s_per_m=plant_drag,
        angular_damping_nm_s_per_rad=plant_angular_damping,
    )
    diagnostics = QuadrotorFlightDynamicsDiagnostics(
        translational_rmse_m_s2=translation_rmse,
        translational_r2=translation_r2,
        translational_condition_number=translation_condition,
        angular_torque_rmse_nm=angular_rmse,
        angular_r2=angular_r2,
        angular_condition_number=angular_condition,
        motor_speed_rmse_rad_s=motor_rmse * 10.0,
        motor_speed_r2=motor_r2,
        motor_condition_number=motor_condition,
        motor_excitation_rms_rad_s=motor_excitation_rms,
        maximum_tilt_deg=maximum_tilt,
    )
    return QuadrotorFlightDynamicsIdentificationResponse(
        status="completed",
        identifiable=identifiable,
        safe_to_apply=safe_to_apply,
        samples=request.samples,
        sample_time_s=sample_time,
        estimated_parameters=estimated_parameters,
        truth_parameters=truth,
        parameter_std=parameter_std,
        diagnostics=diagnostics,
        convergence=convergence,
        trace=trace,
        calibration_note=(
            "本实验将 kf、km、机臂长度和最大电机转速视为已标定常量；"
            "运动数据只能识别 kf/m、d/m 等组合，只有在推力系数已知时才能分别求出质量和线性阻尼。"
            "惯量/角阻尼估计同样依赖已知电机力矩模型。仿真外力设为零。"
        ),
        warnings=warnings,
        message=(
            "已使用多正弦集体/滚转/俯仰/偏航激励生成六自由度 SIL 数据，并通过递归最小二乘逐样本更新参数。"
            "结果仅用于教学实验；仿真真值用于对照，不代表真实飞行测量。"
        ),
    )
