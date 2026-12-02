import math

import numpy as np
from fastapi import APIRouter, HTTPException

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
