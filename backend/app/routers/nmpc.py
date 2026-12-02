import math
import time

import numpy as np
from fastapi import APIRouter, HTTPException
from scipy.optimize import Bounds, minimize

from app.routers.quadrotor import (
    GRAVITY_M_S2,
    _euler_from_quaternion,
    _quaternion_from_euler,
    _rk4_step,
)
from app.schemas import (
    QuadrotorNMPCRequest,
    QuadrotorNMPCResponse,
    QuadrotorSimulationRequest,
)

router = APIRouter(prefix="/nmpc", tags=["nonlinear-model-predictive-control"])
STATE_DIMENSION = 17
CONTROL_DIMENSION = 4
CONTROL_VARIABLE_SCALE = 100.0


def _initial_state(request: QuadrotorNMPCRequest, hover_speed: float) -> np.ndarray:
    state = np.zeros(STATE_DIMENSION, dtype=float)
    state[0:3] = request.initial_position_ned_m
    state[3:6] = request.initial_velocity_ned_m_s
    state[6:10] = _quaternion_from_euler(*np.radians(request.initial_euler_deg))
    state[10:13] = request.initial_body_rates_rad_s
    state[13:17] = (
        request.initial_motor_speed_rad_s
        if request.initial_motor_speed_rad_s is not None
        else [hover_speed] * 4
    )
    return state


def _make_physics_request(request: QuadrotorNMPCRequest) -> QuadrotorSimulationRequest:
    return QuadrotorSimulationRequest(
        mass_kg=request.mass_kg,
        arm_length_m=request.arm_length_m,
        inertia_kg_m2=request.inertia_kg_m2,
        thrust_coefficient_n_per_rad_s2=request.thrust_coefficient_n_per_rad_s2,
        torque_coefficient_nm_per_rad_s2=request.torque_coefficient_nm_per_rad_s2,
        max_motor_speed_rad_s=request.max_motor_speed_rad_s,
        motor_time_constant_s=request.motor_time_constant_s,
        linear_drag_n_s_per_m=request.linear_drag_n_s_per_m,
        angular_damping_nm_s_per_rad=request.angular_damping_nm_s_per_rad,
        sample_time_s=request.sample_time_s,
        duration_s=request.horizon * request.sample_time_s,
        external_force_ned_n=request.external_force_ned_n,
    )


def _unpack(decision: np.ndarray, horizon: int) -> tuple[np.ndarray, np.ndarray]:
    state_end = horizon * STATE_DIMENSION
    states = decision[:state_end].reshape(horizon, STATE_DIMENSION)
    controls = decision[state_end:].reshape(horizon, CONTROL_DIMENSION) * CONTROL_VARIABLE_SCALE
    return states, controls


@router.post("/quadrotor-position", response_model=QuadrotorNMPCResponse)
def solve_quadrotor_nmpc(request: QuadrotorNMPCRequest) -> QuadrotorNMPCResponse:
    """Solve a nonlinear quadrotor position NMPC problem with RK4 multiple shooting and SLSQP."""
    start_time = time.perf_counter()
    hover_speed = math.sqrt(
        request.mass_kg * GRAVITY_M_S2
        / (4.0 * request.thrust_coefficient_n_per_rad_s2)
    )
    hover_command = hover_speed / request.max_motor_speed_rad_s
    if hover_command > 1.0:
        raise HTTPException(
            status_code=422,
            detail="maximum motor thrust is insufficient for hover; NMPC cannot produce a feasible position controller",
        )
    if math.hypot(request.target_euler_deg[0], request.target_euler_deg[1]) > request.max_tilt_deg:
        raise HTTPException(
            status_code=422,
            detail="target roll/pitch exceeds the configured tilt constraint",
        )

    horizon = request.horizon
    sample_time = request.sample_time_s
    physics = _make_physics_request(request)
    initial_state = _initial_state(request, hover_speed)
    if (
        np.linalg.norm(initial_state[3:6]) > request.max_velocity_m_s
        or np.linalg.norm(initial_state[10:13]) > request.max_body_rate_rad_s
        or math.hypot(*request.initial_euler_deg[:2]) > request.max_tilt_deg
    ):
        raise HTTPException(
            status_code=422,
            detail="initial state violates velocity, body-rate or tilt constraints",
        )

    warm_start_used = request.warm_start_motor_commands is not None
    if warm_start_used:
        controls_guess = np.asarray(request.warm_start_motor_commands, dtype=float)
    else:
        controls_guess = np.full((horizon, CONTROL_DIMENSION), hover_command, dtype=float)

    states_guess = np.zeros((horizon, STATE_DIMENSION), dtype=float)
    previous_state = initial_state
    for index in range(horizon):
        previous_state = _rk4_step(previous_state, controls_guess[index], physics, sample_time)
        states_guess[index] = previous_state

    initial_position = np.asarray(request.initial_position_ned_m, dtype=float)
    target_position = np.asarray(request.target_position_ned_m, dtype=float)
    target_attitude = np.radians(np.asarray(request.target_euler_deg, dtype=float))
    position_delta = target_position - initial_position

    def objective(decision: np.ndarray) -> float:
        states, controls = _unpack(decision, horizon)
        cost = 0.0
        previous_control = np.full(4, hover_command, dtype=float)
        for index in range(horizon):
            fraction = (index + 1) / horizon
            smooth_fraction = 3.0 * fraction**2 - 2.0 * fraction**3
            reference_position = initial_position + smooth_fraction * position_delta
            reference_velocity = (
                position_delta
                * (6.0 * fraction * (1.0 - fraction) / (horizon * sample_time))
            )
            state = states[index]
            attitude = np.radians(_euler_from_quaternion(state[6:10]))
            position_error = state[0:3] - reference_position
            velocity_error = state[3:6] - reference_velocity
            attitude_error = attitude - target_attitude
            rates = state[10:13]
            control_error = controls[index] - hover_command
            control_delta = controls[index] - previous_control
            cost += request.q_position * float(position_error @ position_error)
            cost += request.q_velocity * float(velocity_error @ velocity_error)
            cost += request.q_attitude * float(attitude_error @ attitude_error)
            cost += request.q_body_rates * float(rates @ rates)
            cost += request.r_motor * float(control_error @ control_error)
            cost += request.r_motor_delta * float(control_delta @ control_delta)
            previous_control = controls[index]
        terminal = states[-1]
        terminal_attitude = np.radians(_euler_from_quaternion(terminal[6:10]))
        terminal_position_error = terminal[0:3] - target_position
        terminal_velocity = terminal[3:6]
        terminal_attitude_error = terminal_attitude - target_attitude
        cost += 10.0 * request.q_position * float(terminal_position_error @ terminal_position_error)
        cost += 5.0 * request.q_velocity * float(terminal_velocity @ terminal_velocity)
        cost += 5.0 * request.q_attitude * float(terminal_attitude_error @ terminal_attitude_error)
        return 100.0 * cost

    def dynamics_constraints(decision: np.ndarray) -> np.ndarray:
        states, controls = _unpack(decision, horizon)
        residuals = np.empty((horizon, STATE_DIMENSION), dtype=float)
        previous_state = initial_state
        for index in range(horizon):
            predicted = _rk4_step(previous_state, controls[index], physics, sample_time)
            residuals[index] = states[index] - predicted
            previous_state = states[index]
        return residuals.ravel()

    def state_constraints(decision: np.ndarray) -> np.ndarray:
        states, _ = _unpack(decision, horizon)
        margins = []
        max_tilt_rad = math.radians(request.max_tilt_deg)
        for state in states:
            velocity = state[3:6]
            rates = state[10:13]
            euler = np.radians(_euler_from_quaternion(state[6:10]))
            margins.extend([
                request.max_velocity_m_s**2 - float(velocity @ velocity),
                max_tilt_rad**2 - float(euler[0] ** 2 + euler[1] ** 2),
                request.max_body_rate_rad_s**2 - float(rates @ rates),
            ])
        return np.asarray(margins, dtype=float)

    def dynamics_jacobian(decision: np.ndarray) -> np.ndarray:
        states, controls = _unpack(decision, horizon)
        jacobian = np.zeros(
            (horizon * STATE_DIMENSION, horizon * STATE_DIMENSION + horizon * CONTROL_DIMENSION),
            dtype=float,
        )
        identity = np.eye(STATE_DIMENSION)
        for index in range(horizon):
            previous_state = initial_state if index == 0 else states[index - 1]
            control = controls[index]
            base_prediction = _rk4_step(previous_state, control, physics, sample_time)
            control_jacobian = np.empty((STATE_DIMENSION, CONTROL_DIMENSION), dtype=float)
            for control_index in range(CONTROL_DIMENSION):
                step = 1e-5
                perturbed_control = control.copy()
                perturbed_control[control_index] += step
                control_jacobian[:, control_index] = (
                    _rk4_step(previous_state, perturbed_control, physics, sample_time)
                    - base_prediction
                ) / step

            row = slice(index * STATE_DIMENSION, (index + 1) * STATE_DIMENSION)
            current_state_columns = slice(index * STATE_DIMENSION, (index + 1) * STATE_DIMENSION)
            jacobian[row, current_state_columns] = identity
            if index > 0:
                state_jacobian = np.empty((STATE_DIMENSION, STATE_DIMENSION), dtype=float)
                for state_index in range(STATE_DIMENSION):
                    step = 1e-5 * max(1.0, abs(float(previous_state[state_index])))
                    perturbed_state = previous_state.copy()
                    perturbed_state[state_index] += step
                    state_jacobian[:, state_index] = (
                        _rk4_step(perturbed_state, control, physics, sample_time)
                        - base_prediction
                    ) / step
                previous_state_columns = slice(
                    (index - 1) * STATE_DIMENSION,
                    index * STATE_DIMENSION,
                )
                jacobian[row, previous_state_columns] = -state_jacobian
            control_columns = slice(
                horizon * STATE_DIMENSION + index * CONTROL_DIMENSION,
                horizon * STATE_DIMENSION + (index + 1) * CONTROL_DIMENSION,
            )
            jacobian[row, control_columns] = -CONTROL_VARIABLE_SCALE * control_jacobian
        return jacobian

    lower_state = np.tile(
        np.array(
            [-100.0] * 3 + [-request.max_velocity_m_s] * 3
            + [-1.0] * 4 + [-request.max_body_rate_rad_s] * 3 + [0.0] * 4
        ),
        horizon,
    )
    upper_state = np.tile(
        np.array(
            [100.0] * 3 + [request.max_velocity_m_s] * 3
            + [1.0] * 4 + [request.max_body_rate_rad_s] * 3
            + [request.max_motor_speed_rad_s] * 4
        ),
        horizon,
    )
    lower_bounds = np.concatenate((lower_state, np.zeros(horizon * CONTROL_DIMENSION)))
    upper_bounds = np.concatenate((upper_state, np.full(horizon * CONTROL_DIMENSION, 1.0 / CONTROL_VARIABLE_SCALE)))
    initial_decision = np.concatenate((states_guess.ravel(), (controls_guess / CONTROL_VARIABLE_SCALE).ravel()))

    try:
        solution = minimize(
            objective,
            initial_decision,
            method="SLSQP",
            bounds=Bounds(lower_bounds, upper_bounds),
            constraints=[
                {"type": "eq", "fun": dynamics_constraints, "jac": dynamics_jacobian},
                {"type": "ineq", "fun": state_constraints},
            ],
            options={"maxiter": request.max_iterations, "ftol": 1e-8, "eps": 1e-5, "disp": False},
        )
    except (FloatingPointError, ValueError, OverflowError) as error:
        raise HTTPException(status_code=422, detail=f"NMPC numerical failure: {error}") from error

    solver_time_ms = (time.perf_counter() - start_time) * 1000.0
    solution_vector = np.asarray(solution.x, dtype=float)
    states, controls = _unpack(solution_vector, horizon)
    dynamics_residual = float(np.max(np.abs(dynamics_constraints(solution_vector))))
    constraint_margins = state_constraints(solution_vector)
    feasible = bool(
        np.all(np.isfinite(solution_vector))
        and dynamics_residual <= 1e-3
        and float(np.min(constraint_margins)) >= -1e-3
    )
    if solver_time_ms > request.time_limit_s * 1000.0:
        status = "time_limit_exceeded"
        feasible = False
    elif solution.success and feasible:
        status = "optimal"
    elif feasible:
        status = "feasible_suboptimal"
    else:
        status = "infeasible"

    predicted_euler = np.asarray([
        _euler_from_quaternion(state[6:10]) for state in states
    ])
    predicted_velocity = states[:, 3:6]
    predicted_tilt = np.hypot(predicted_euler[:, 0], predicted_euler[:, 1])
    max_predicted_velocity = float(np.max(np.linalg.norm(predicted_velocity, axis=1)))
    peak_tilt = float(np.max(predicted_tilt))
    active_constraints = []
    if np.any(request.max_velocity_m_s - np.linalg.norm(predicted_velocity, axis=1) < 0.02):
        active_constraints.append("velocity_norm")
    if np.any(request.max_tilt_deg - predicted_tilt < 0.5):
        active_constraints.append("tilt")
    if np.any(np.linalg.norm(states[:, 10:13], axis=1) > request.max_body_rate_rad_s - 0.02):
        active_constraints.append("body_rate")
    if np.any(controls < 1e-3):
        active_constraints.append("motor_lower_bound")
    if np.any(controls > 1.0 - 1e-3):
        active_constraints.append("motor_upper_bound")

    return QuadrotorNMPCResponse(
        status=status,
        feasible=feasible,
        solver_name="SciPy SLSQP (SQP) / RK4 multiple shooting",
        solver_time_ms=solver_time_ms,
        iterations=int(getattr(solution, "nit", 0)),
        objective=float(solution.fun) / 100.0 if math.isfinite(float(solution.fun)) else None,
        warm_start_used=warm_start_used,
        dynamics_max_residual=dynamics_residual,
        max_predicted_velocity_m_s=max_predicted_velocity,
        peak_tilt_deg=peak_tilt,
        first_motor_commands=controls[0].tolist() if feasible else None,
        control_sequence=controls.tolist() if feasible else [],
        predicted_positions_ned_m=states[:, 0:3].tolist(),
        predicted_velocities_ned_m_s=states[:, 3:6].tolist(),
        predicted_attitude_euler_deg=predicted_euler.tolist(),
        predicted_body_rates_rad_s=states[:, 10:13].tolist(),
        predicted_motor_speeds_rad_s=states[:, 13:17].tolist(),
        active_constraints=active_constraints,
        message=(
            "NMPC 求解收敛；返回满足动力学与状态约束的首个四电机转速指令。"
            if status == "optimal"
            else "已找到满足约束的可行解，但尚未达到最优收敛标准。"
            if status == "feasible_suboptimal"
            else "求解超过时间预算或未找到满足约束的可行解；本次不返回可执行首控制量。"
        ),
    )
