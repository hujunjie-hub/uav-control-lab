import math

import numpy as np
from fastapi import APIRouter, HTTPException

from app.schemas import (
    QuadrotorSample,
    QuadrotorSimulationRequest,
    QuadrotorSimulationResponse,
)

router = APIRouter(prefix="/quadrotor", tags=["quadrotor-physics"])

GRAVITY_M_S2 = 9.80665
SQRT_HALF = math.sqrt(0.5)
# X-layout order: front-right, rear-right, rear-left, front-left.
# Positive spin signs define the reaction-torque convention used by this model.
ROTOR_SPIN_SIGNS = np.array([1.0, -1.0, 1.0, -1.0])


def _normalize_quaternion(quaternion: np.ndarray) -> np.ndarray:
    norm = float(np.linalg.norm(quaternion))
    if norm < 1e-12:
        raise ValueError("quaternion norm collapsed")
    return quaternion / norm


def _quaternion_from_euler(roll: float, pitch: float, yaw: float) -> np.ndarray:
    cr, sr = math.cos(roll / 2), math.sin(roll / 2)
    cp, sp = math.cos(pitch / 2), math.sin(pitch / 2)
    cy, sy = math.cos(yaw / 2), math.sin(yaw / 2)
    return np.array([
        cr * cp * cy + sr * sp * sy,
        sr * cp * cy - cr * sp * sy,
        cr * sp * cy + sr * cp * sy,
        cr * cp * sy - sr * sp * cy,
    ], dtype=float)


def _rotation_body_to_ned(quaternion: np.ndarray) -> np.ndarray:
    w, x, y, z = _normalize_quaternion(quaternion)
    return np.array([
        [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
        [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
        [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
    ])


def _euler_from_quaternion(quaternion: np.ndarray) -> np.ndarray:
    w, x, y, z = _normalize_quaternion(quaternion)
    roll = math.atan2(2 * (w * x + y * z), 1 - 2 * (x * x + y * y))
    pitch_sine = float(np.clip(2 * (w * y - z * x), -1.0, 1.0))
    pitch = math.asin(pitch_sine)
    yaw = math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z))
    return np.degrees([roll, pitch, yaw])


def _motor_forces(
    motor_speeds: np.ndarray,
    request: QuadrotorSimulationRequest,
) -> tuple[np.ndarray, float, np.ndarray]:
    squared_speeds = np.square(motor_speeds)
    motor_thrusts = request.thrust_coefficient_n_per_rad_s2 * squared_speeds
    arm = request.arm_length_m * SQRT_HALF
    torque = np.array([
        arm * (-motor_thrusts[0] - motor_thrusts[1] + motor_thrusts[2] + motor_thrusts[3]),
        arm * (motor_thrusts[0] - motor_thrusts[1] - motor_thrusts[2] + motor_thrusts[3]),
        -request.torque_coefficient_nm_per_rad_s2
        * float(np.dot(ROTOR_SPIN_SIGNS, squared_speeds)),
    ])
    return motor_thrusts, float(np.sum(motor_thrusts)), torque


def _state_derivative(
    state: np.ndarray,
    motor_commands: np.ndarray,
    request: QuadrotorSimulationRequest,
) -> np.ndarray:
    velocity_ned = state[3:6]
    quaternion = _normalize_quaternion(state[6:10])
    body_rates = state[10:13]
    motor_speeds = state[13:17]

    rotation = _rotation_body_to_ned(quaternion)
    _, total_thrust, body_torque = _motor_forces(motor_speeds, request)
    inertia = np.asarray(request.inertia_kg_m2, dtype=float)

    position_dot = velocity_ned
    velocity_dot = (
        np.array([0.0, 0.0, GRAVITY_M_S2])
        - (total_thrust / request.mass_kg) * rotation[:, 2]
        - (request.linear_drag_n_s_per_m / request.mass_kg) * velocity_ned
        + np.asarray(request.external_force_ned_n, dtype=float) / request.mass_kg
    )

    p, q, r = body_rates
    w, x, y, z = quaternion
    quaternion_dot = 0.5 * np.array([
        -(x * p + y * q + z * r),
        w * p + y * r - z * q,
        w * q + z * p - x * r,
        w * r + x * q - y * p,
    ])

    angular_acceleration = (
        body_torque
        - np.cross(body_rates, inertia * body_rates)
        - request.angular_damping_nm_s_per_rad * body_rates
    ) / inertia
    motor_speed_dot = (
        motor_commands * request.max_motor_speed_rad_s - motor_speeds
    ) / request.motor_time_constant_s

    return np.concatenate((
        position_dot,
        velocity_dot,
        quaternion_dot,
        angular_acceleration,
        motor_speed_dot,
    ))


def _rk4_step(
    state: np.ndarray,
    motor_commands: np.ndarray,
    request: QuadrotorSimulationRequest,
    step: float,
) -> np.ndarray:
    k1 = _state_derivative(state, motor_commands, request)
    k2 = _state_derivative(state + 0.5 * step * k1, motor_commands, request)
    k3 = _state_derivative(state + 0.5 * step * k2, motor_commands, request)
    k4 = _state_derivative(state + step * k3, motor_commands, request)
    next_state = state + (step / 6.0) * (k1 + 2 * k2 + 2 * k3 + k4)
    next_state[6:10] = _normalize_quaternion(next_state[6:10])
    return next_state


def _sample(
    state: np.ndarray,
    time_s: float,
    request: QuadrotorSimulationRequest,
) -> QuadrotorSample:
    motor_thrusts, total_thrust, body_torque = _motor_forces(state[13:17], request)
    return QuadrotorSample(
        time_s=float(time_s),
        position_ned_m=state[0:3].tolist(),
        velocity_ned_m_s=state[3:6].tolist(),
        attitude_euler_deg=_euler_from_quaternion(state[6:10]).tolist(),
        body_rates_rad_s=state[10:13].tolist(),
        motor_speed_rad_s=state[13:17].tolist(),
        motor_thrust_n=motor_thrusts.tolist(),
        total_thrust_n=total_thrust,
        body_torque_nm=body_torque.tolist(),
    )


@router.post("/simulate", response_model=QuadrotorSimulationResponse)
def simulate_quadrotor(
    request: QuadrotorSimulationRequest,
) -> QuadrotorSimulationResponse:
    """Integrate a rigid-body quadrotor with first-order motor dynamics using RK4."""
    hover_speed = math.sqrt(
        request.mass_kg * GRAVITY_M_S2
        / (4 * request.thrust_coefficient_n_per_rad_s2)
    )
    hover_command = hover_speed / request.max_motor_speed_rad_s
    thrust_to_weight = (
        4 * request.thrust_coefficient_n_per_rad_s2
        * request.max_motor_speed_rad_s**2
        / (request.mass_kg * GRAVITY_M_S2)
    )
    initial_motor_speed = (
        np.asarray(request.initial_motor_speed_rad_s, dtype=float)
        if request.initial_motor_speed_rad_s is not None
        else np.full(4, min(hover_speed, request.max_motor_speed_rad_s), dtype=float)
    )

    initial_euler = np.radians(np.asarray(request.initial_euler_deg, dtype=float))
    state = np.zeros(17, dtype=float)
    state[0:3] = request.initial_position_ned_m
    state[3:6] = request.initial_velocity_ned_m_s
    state[6:10] = _quaternion_from_euler(*initial_euler)
    state[10:13] = request.initial_body_rates_rad_s
    state[13:17] = initial_motor_speed

    target_commands = np.asarray(request.motor_commands, dtype=float)
    hover_commands = np.full(4, min(hover_command, 1.0), dtype=float)
    change_time = request.motor_command_change_time_s
    current_commands = target_commands if change_time <= 1e-12 else hover_commands
    trace = [_sample(state, 0.0, request)]
    peak_speed = float(np.linalg.norm(state[3:6]))
    peak_tilt = 0.0
    elapsed = 0.0
    completed_steps = 0
    status = "completed"

    while elapsed < request.duration_s - 1e-12:
        if elapsed >= change_time - 1e-12:
            current_commands = target_commands
            next_boundary = request.duration_s
        else:
            next_boundary = min(request.duration_s, change_time)

        step = min(request.sample_time_s, next_boundary - elapsed)
        if step <= 1e-12:
            current_commands = target_commands
            continue
        try:
            state = _rk4_step(state, current_commands, request, step)
        except (FloatingPointError, ValueError, OverflowError):
            status = "numerical_divergence"
            break
        elapsed += step
        completed_steps += 1

        if not np.all(np.isfinite(state)):
            status = "numerical_divergence"
            break

        speed = float(np.linalg.norm(state[3:6]))
        rotation = _rotation_body_to_ned(state[6:10])
        tilt = math.degrees(math.acos(float(np.clip(rotation[2, 2], -1.0, 1.0))))
        peak_speed = max(peak_speed, speed)
        peak_tilt = max(peak_tilt, tilt)
        trace.append(_sample(state, elapsed, request))

    final = trace[-1]
    assumptions = [
        "世界坐标系采用 NED（北、东、地），机体坐标系采用 FRD（前、右、下）。",
        "姿态内部使用单位四元数积分，输出滚转/俯仰/偏航欧拉角（ZYX 顺序，单位为度）。",
        "四电机采用 X 型布局，顺序为前右、后右、后左、前左；推力与转速平方成正比。",
        "旋翼自转符号为 [+,-,+,-]，反扭矩符号为 [-,+,-,+]。",
        "电机转速采用一阶惯性模型；电机指令是 0 到 1 的归一化目标转速，不是 PWM 或真实 ESC 协议。",
        "电机指令从理论悬停转速开始，可在指定时刻切换到目标指令；环境外力以恒定 NED 力向量施加。",
        "刚体惯量恒定；包含简化线性平动阻尼与角速度阻尼，不包含旋翼陀螺力矩、地面效应、桨叶挥舞、气动耦合和碰撞。",
        "这是工程学习与算法验证模型，不是经过实机辨识和安全认证的飞行控制模型。",
    ]
    message = (
        "RK4 仿真完成。电机先保持理论悬停指令，再于设定时刻切换到目标指令；可观察电机滞后、力矩响应与外力扰动。"
        if status == "completed"
        else "数值积分出现发散，已返回发散前最后一个有效状态；请降低姿态/角速度或收敛电机差动幅度。"
    )

    return QuadrotorSimulationResponse(
        status=status,
        integration_method="RK4",
        coordinate_convention="NED world / FRD body",
        integration_steps=completed_steps,
        duration_s=float(final.time_s),
        sample_time_s=request.sample_time_s,
        motor_command_change_time_s=request.motor_command_change_time_s,
        external_force_ned_n=request.external_force_ned_n,
        hover_motor_command=hover_command,
        hover_feasible=hover_command <= 1.0,
        thrust_to_weight_ratio=thrust_to_weight,
        peak_speed_m_s=peak_speed,
        peak_tilt_deg=peak_tilt,
        final_position_ned_m=final.position_ned_m,
        final_velocity_ned_m_s=final.velocity_ned_m_s,
        final_attitude_euler_deg=final.attitude_euler_deg,
        final_body_rates_rad_s=final.body_rates_rad_s,
        trace=trace,
        assumptions=assumptions,
        message=message,
    )
