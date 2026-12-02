import math

import numpy as np
from fastapi import APIRouter, HTTPException

from app.schemas import (
    LeastSquaresRequest,
    LeastSquaresResponse,
    ParameterStd,
    QuadrotorMotorIdentificationRequest,
    QuadrotorMotorIdentificationResponse,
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


@router.post(
    "/quadrotor-motors",
    response_model=QuadrotorMotorIdentificationResponse,
)
def identify_quadrotor_motor_parameters(
    request: QuadrotorMotorIdentificationRequest,
) -> QuadrotorMotorIdentificationResponse:
    """Estimate kf, km and motor lag from four-motor command and measurement records."""
    commands = np.asarray(request.motor_commands, dtype=float)
    speeds = np.asarray(request.motor_speeds_rad_s, dtype=float)
    measured_thrust = np.asarray(request.total_thrust_n, dtype=float)
    measured_yaw_torque = np.asarray(request.yaw_torque_nm, dtype=float)
    squared_speeds = np.square(speeds)

    thrust_fit = _fit_gain_and_bias(
        np.sum(squared_speeds, axis=1),
        measured_thrust,
        "thrust",
    )
    yaw_regressor = -squared_speeds @ ROTOR_SPIN_SIGNS
    yaw_fit = _fit_gain_and_bias(
        yaw_regressor,
        measured_yaw_torque,
        "yaw torque",
    )
    if thrust_fit["gain"] <= 0 or yaw_fit["gain"] <= 0:
        raise HTTPException(
            status_code=422,
            detail="identified thrust and reaction-torque coefficients must be positive; check sensor signs and excitation",
        )

    target_speeds = commands * request.max_motor_speed_rad_s
    deviation = speeds[:-1] - target_speeds
    next_deviation = speeds[1:] - target_speeds
    excitation_energy = float(np.sum(deviation**2))
    if excitation_energy < 1e-6:
        raise HTTPException(
            status_code=422,
            detail="motor transient excitation is insufficient to identify the time constant",
        )

    decay_factor = float(np.sum(deviation * next_deviation) / excitation_energy)
    if not 0.0 < decay_factor < 1.0:
        raise HTTPException(
            status_code=422,
            detail="motor response does not fit a stable first-order lag; inspect sampling, command timing and speed measurements",
        )
    time_constant = float(-request.sample_time_s / math.log(decay_factor))
    predicted_speeds = (
        decay_factor * speeds[:-1]
        + (1.0 - decay_factor) * target_speeds
    )
    speed_residuals = speeds[1:] - predicted_speeds
    speed_degrees_of_freedom = speed_residuals.size - 1
    decay_variance = float(
        np.sum(speed_residuals**2)
        / max(speed_degrees_of_freedom, 1)
        / excitation_energy
    )
    decay_std = math.sqrt(max(decay_variance, 0.0))
    time_constant_std = float(
        request.sample_time_s
        * decay_std
        / (decay_factor * math.log(decay_factor) ** 2)
    )
    speed_total = float(np.sum((speeds[1:] - np.mean(speeds[1:])) ** 2))
    speed_r2 = (
        float(1.0 - np.sum(speed_residuals**2) / speed_total)
        if speed_total > 1e-15
        else 0.0
    )

    return QuadrotorMotorIdentificationResponse(
        status="completed",
        samples=int(speeds.shape[0]),
        motor_transitions=int(commands.shape[0]),
        thrust_coefficient_n_per_rad_s2=thrust_fit["gain"],
        torque_coefficient_nm_per_rad_s2=yaw_fit["gain"],
        motor_time_constant_s=time_constant,
        motor_decay_factor=decay_factor,
        thrust_sensor_bias_n=thrust_fit["bias"],
        yaw_torque_sensor_bias_nm=yaw_fit["bias"],
        parameter_std=QuadrotorMotorParameterStd(
            thrust_coefficient_n_per_rad_s2=thrust_fit["gain_std"],
            torque_coefficient_nm_per_rad_s2=yaw_fit["gain_std"],
            motor_time_constant_s=time_constant_std,
        ),
        motor_speed_rmse_rad_s=float(np.sqrt(np.mean(speed_residuals**2))),
        motor_speed_r2=speed_r2,
        thrust_rmse_n=thrust_fit["rmse"],
        thrust_r2=thrust_fit["r2"],
        yaw_torque_rmse_nm=yaw_fit["rmse"],
        yaw_torque_r2=yaw_fit["r2"],
        thrust_condition_number=thrust_fit["condition_number"],
        yaw_torque_condition_number=yaw_fit["condition_number"],
        motor_excitation_rms_rad_s=float(np.sqrt(excitation_energy / deviation.size)),
        predicted_motor_speeds_rad_s=predicted_speeds.tolist(),
        motor_speed_residuals_rad_s=speed_residuals.tolist(),
        predicted_total_thrust_n=thrust_fit["predicted"].tolist(),
        thrust_residuals_n=thrust_fit["residual"].tolist(),
        predicted_yaw_torque_nm=yaw_fit["predicted"].tolist(),
        yaw_torque_residuals_nm=yaw_fit["residual"].tolist(),
        message=(
            "四旋翼推进系统参数辨识完成。kf/km 由转速平方与推力/偏航反扭矩回归得到；"
            "电机时间常数由一阶离散响应估计。标准差为局部最小二乘近似，"
            "不包含传感器标定、模型结构误差和相关噪声带来的全部不确定度。"
        ),
    )
