import math
import time

import numpy as np
from fastapi import APIRouter, HTTPException
from scipy.optimize import Bounds, OptimizeResult, minimize

from app.routers.quadrotor import (
    GRAVITY_M_S2,
    _euler_from_quaternion,
    _quaternion_from_euler,
    _rk4_step,
)
from app.schemas import (
    QuadrotorNMPCRequest,
    QuadrotorNMPCResponse,
    QuadrotorSILBenchmarkResponse,
    QuadrotorSILRolloutRequest,
    QuadrotorSILRolloutResponse,
    QuadrotorSILSample,
    QuadrotorSimulationRequest,
)

router = APIRouter(prefix="/nmpc", tags=["nonlinear-model-predictive-control"])
STATE_DIMENSION = 17
CONTROL_DIMENSION = 4


class _SolveDeadlineExceeded(Exception):
    """Internal signal used to stop SLSQP at an iteration boundary."""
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


STATE_JACOBIAN_RELATIVE_STEP = 1e-5
CONTROL_JACOBIAN_STEP = 1e-5


def _finite_difference_transition_jacobians(
    previous_state: np.ndarray,
    control: np.ndarray,
    physics: QuadrotorSimulationRequest,
    sample_time: float,
    *,
    include_state_jacobian: bool = True,
) -> tuple[np.ndarray | None, np.ndarray]:
    """Approximate RK4 transition sensitivities with scale-aware forward differences."""
    base_prediction = _rk4_step(previous_state, control, physics, sample_time)
    state_jacobian = None
    if include_state_jacobian:
        state_jacobian = np.empty((STATE_DIMENSION, STATE_DIMENSION), dtype=float)
        for state_index in range(STATE_DIMENSION):
            step = STATE_JACOBIAN_RELATIVE_STEP * max(
                1.0,
                abs(float(previous_state[state_index])),
            )
            perturbed_state = previous_state.copy()
            perturbed_state[state_index] += step
            state_jacobian[:, state_index] = (
                _rk4_step(perturbed_state, control, physics, sample_time)
                - base_prediction
            ) / step

    control_jacobian = np.empty((STATE_DIMENSION, CONTROL_DIMENSION), dtype=float)
    for control_index in range(CONTROL_DIMENSION):
        perturbed_control = control.copy()
        perturbed_control[control_index] += CONTROL_JACOBIAN_STEP
        control_jacobian[:, control_index] = (
            _rk4_step(previous_state, perturbed_control, physics, sample_time)
            - base_prediction
        ) / CONTROL_JACOBIAN_STEP
    return state_jacobian, control_jacobian


def _shift_warm_start_sequence(
    control_sequence: list[list[float]],
) -> list[list[float]]:
    """Drop the executed first action and hold the final action to preserve horizon length."""
    if not control_sequence:
        return []
    shifted = control_sequence[1:] + [control_sequence[-1]]
    return [row.copy() for row in shifted]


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

    initial_position = np.asarray(request.initial_position_ned_m, dtype=float)
    target_position = np.asarray(request.target_position_ned_m, dtype=float)
    target_attitude = np.radians(np.asarray(request.target_euler_deg, dtype=float))
    position_delta = target_position - initial_position

    warm_start_used = request.warm_start_motor_commands is not None
    if warm_start_used:
        controls_guess = np.asarray(request.warm_start_motor_commands, dtype=float)
    else:
        pitch_delta = float(np.clip(
            0.8 * position_delta[0] - 0.15 * initial_state[3],
            -0.12,
            0.12,
        ))
        roll_delta = float(np.clip(
            0.8 * position_delta[1] - 0.15 * initial_state[4],
            -0.12,
            0.12,
        ))
        collective_delta = float(np.clip(
            -0.8 * position_delta[2] - 0.15 * initial_state[5],
            -0.12,
            0.12,
        ))
        first_guess = np.clip(
            hover_command + collective_delta
            + np.array([
                -pitch_delta - roll_delta,
                pitch_delta - roll_delta,
                pitch_delta + roll_delta,
                -pitch_delta + roll_delta,
            ]),
            0.0,
            1.0,
        )
        controls_guess = np.asarray([
            hover_command + (first_guess - hover_command) * math.exp(-index / (horizon * 0.7))
            for index in range(horizon)
        ])

    states_guess = np.zeros((horizon, STATE_DIMENSION), dtype=float)
    previous_state = initial_state
    for index in range(horizon):
        previous_state = _rk4_step(previous_state, controls_guess[index], physics, sample_time)
        states_guess[index] = previous_state

    target_quaternion = _quaternion_from_euler(*target_attitude)
    target_conjugate = target_quaternion.copy()
    target_conjugate[1:] *= -1.0
    quaternion_error_matrix = np.array([
        [target_conjugate[0], -target_conjugate[1], -target_conjugate[2], -target_conjugate[3]],
        [target_conjugate[1], target_conjugate[0], -target_conjugate[3], target_conjugate[2]],
        [target_conjugate[2], target_conjugate[3], target_conjugate[0], -target_conjugate[1]],
        [target_conjugate[3], -target_conjugate[2], target_conjugate[1], target_conjugate[0]],
    ])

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
            position_error = state[0:3] - reference_position
            velocity_error = state[3:6] - reference_velocity
            quaternion_error = (quaternion_error_matrix @ state[6:10])[1:4]
            rates = state[10:13]
            control_error = controls[index] - hover_command
            control_delta = controls[index] - previous_control
            cost += request.q_position * float(position_error @ position_error)
            cost += request.q_velocity * float(velocity_error @ velocity_error)
            cost += request.q_attitude * float(quaternion_error @ quaternion_error)
            cost += request.q_body_rates * float(rates @ rates)
            cost += request.r_motor * float(control_error @ control_error)
            cost += request.r_motor_delta * float(control_delta @ control_delta)
            previous_control = controls[index]
        terminal = states[-1]
        terminal_quaternion_error = (quaternion_error_matrix @ terminal[6:10])[1:4]
        terminal_position_error = terminal[0:3] - target_position
        terminal_velocity = terminal[3:6]
        cost += 10.0 * request.q_position * float(terminal_position_error @ terminal_position_error)
        cost += 5.0 * request.q_velocity * float(terminal_velocity @ terminal_velocity)
        cost += 5.0 * request.q_attitude * float(terminal_quaternion_error @ terminal_quaternion_error)
        return 100.0 * cost

    def objective_jacobian(decision: np.ndarray) -> np.ndarray:
        states, controls = _unpack(decision, horizon)
        gradient = np.zeros_like(decision)
        state_gradient = gradient[:horizon * STATE_DIMENSION].reshape(horizon, STATE_DIMENSION)
        control_gradient = gradient[horizon * STATE_DIMENSION:].reshape(horizon, CONTROL_DIMENSION)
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
            state_gradient[index, 0:3] = 2.0 * request.q_position * (state[0:3] - reference_position)
            state_gradient[index, 3:6] = 2.0 * request.q_velocity * (state[3:6] - reference_velocity)
            quaternion_error = quaternion_error_matrix @ state[6:10]
            state_gradient[index, 6:10] = (
                2.0 * request.q_attitude
                * (quaternion_error_matrix.T @ np.array([0.0, *quaternion_error[1:4]]))
            )
            state_gradient[index, 10:13] = 2.0 * request.q_body_rates * state[10:13]
            control_delta = controls[index] - previous_control
            control_gradient[index] += 2.0 * request.r_motor * (controls[index] - hover_command)
            control_gradient[index] += 2.0 * request.r_motor_delta * control_delta
            if index > 0:
                control_gradient[index - 1] -= 2.0 * request.r_motor_delta * control_delta
            previous_control = controls[index]

        terminal = states[-1]
        terminal_error = quaternion_error_matrix @ terminal[6:10]
        state_gradient[-1, 0:3] += 20.0 * request.q_position * (terminal[0:3] - target_position)
        state_gradient[-1, 3:6] += 10.0 * request.q_velocity * terminal[3:6]
        state_gradient[-1, 6:10] += (
            10.0 * request.q_attitude
            * (quaternion_error_matrix.T @ np.array([0.0, *terminal_error[1:4]]))
        )
        control_gradient *= CONTROL_VARIABLE_SCALE
        return 100.0 * gradient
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
        max_tilt_cosine = math.cos(math.radians(request.max_tilt_deg))
        for state in states:
            velocity = state[3:6]
            rates = state[10:13]
            body_z_down = 1.0 - 2.0 * (state[7] ** 2 + state[8] ** 2)
            margins.extend([
                request.max_velocity_m_s**2 - float(velocity @ velocity),
                body_z_down - max_tilt_cosine,
                request.max_body_rate_rad_s**2 - float(rates @ rates),
            ])
        return np.asarray(margins, dtype=float)

    def state_constraints_jacobian(decision: np.ndarray) -> np.ndarray:
        states, _ = _unpack(decision, horizon)
        jacobian = np.zeros(
            (horizon * 3, horizon * STATE_DIMENSION + horizon * CONTROL_DIMENSION),
            dtype=float,
        )
        for index, state in enumerate(states):
            columns = slice(index * STATE_DIMENSION, (index + 1) * STATE_DIMENSION)
            row = index * 3
            jacobian[row, columns.start + 3:columns.start + 6] = -2.0 * state[3:6]
            jacobian[row + 1, columns.start + 7] = -4.0 * state[7]
            jacobian[row + 1, columns.start + 8] = -4.0 * state[8]
            jacobian[row + 2, columns.start + 10:columns.start + 13] = -2.0 * state[10:13]
        return jacobian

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
            state_jacobian, control_jacobian = _finite_difference_transition_jacobians(
                previous_state,
                control,
                physics,
                sample_time,
                include_state_jacobian=index > 0,
            )

            row = slice(index * STATE_DIMENSION, (index + 1) * STATE_DIMENSION)
            current_state_columns = slice(index * STATE_DIMENSION, (index + 1) * STATE_DIMENSION)
            jacobian[row, current_state_columns] = identity
            if index > 0:
                assert state_jacobian is not None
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

    deadline = start_time + request.time_limit_s
    last_iterate = initial_decision.copy()
    callback_iterations = 0
    deadline_reached = False

    def deadline_callback(decision: np.ndarray) -> None:
        nonlocal last_iterate, callback_iterations
        last_iterate = np.asarray(decision, dtype=float).copy()
        callback_iterations += 1
        if time.perf_counter() >= deadline:
            raise _SolveDeadlineExceeded

    try:
        solution = minimize(
            objective,
            initial_decision,
            jac=objective_jacobian,
            method="SLSQP",
            bounds=Bounds(lower_bounds, upper_bounds),
            constraints=[
                {"type": "eq", "fun": dynamics_constraints, "jac": dynamics_jacobian},
                {"type": "ineq", "fun": state_constraints, "jac": state_constraints_jacobian},
            ],
            callback=deadline_callback,
            options={"maxiter": request.max_iterations, "ftol": 1e-7, "eps": 1e-5, "disp": False},
        )
    except _SolveDeadlineExceeded:
        deadline_reached = True
        solution = OptimizeResult(
            x=last_iterate,
            fun=objective(last_iterate),
            success=False,
            nit=callback_iterations,
            message="NMPC time budget exceeded at an SQP iteration boundary",
        )
    except (FloatingPointError, ValueError, OverflowError, np.linalg.LinAlgError) as error:
        raise HTTPException(status_code=422, detail=f"NMPC numerical failure: {error}") from error

    solver_time_ms = (time.perf_counter() - start_time) * 1000.0
    solution_vector = np.asarray(solution.x, dtype=float)
    states, controls = _unpack(solution_vector, horizon)
    dynamics_residual = float(np.max(np.abs(dynamics_constraints(solution_vector))))
    constraint_margins = state_constraints(solution_vector)
    if np.all(np.isfinite(solution_vector)):
        decision_bound_violation = float(max(
            0.0,
            np.max(lower_bounds - solution_vector),
            np.max(solution_vector - upper_bounds),
        ))
    else:
        decision_bound_violation = math.inf
    feasible = bool(
        np.all(np.isfinite(solution_vector))
        and dynamics_residual <= 1e-3
        and float(np.min(constraint_margins)) >= -1e-3
        and decision_bound_violation <= 1e-4
    )
    if deadline_reached or solver_time_ms > request.time_limit_s * 1000.0:
        deadline_reached = True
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
    predicted_tilt = np.degrees(np.arccos(np.clip(1.0 - 2.0 * (states[:, 7] ** 2 + states[:, 8] ** 2), -1.0, 1.0)))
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
        control_authorized=feasible,
        fallback_action="none" if feasible else "stop_simulation_step; do_not_apply_invalid_control",
        solver_deadline_reached=deadline_reached,
        solver_message=str(getattr(solution, "message", "")),
        solver_name="SciPy SLSQP (SQP) / RK4 multiple shooting",
        solver_time_ms=solver_time_ms,
        iterations=int(getattr(solution, "nit", 0)),
        objective=float(solution.fun) / 100.0 if math.isfinite(float(solution.fun)) else None,
        warm_start_used=warm_start_used,
        dynamics_max_residual=dynamics_residual,
        decision_bound_max_violation=decision_bound_violation,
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
            else "求解超过时间预算或未找到满足约束的可行解；control_authorized=false，不返回电机指令，当前仿真步停止且不应用无效控制量。"
        ),
    )




@router.post(
    "/quadrotor-sil-benchmark",
    response_model=QuadrotorSILBenchmarkResponse,
)
def benchmark_quadrotor_sil_start_modes(
    request: QuadrotorSILRolloutRequest,
) -> QuadrotorSILBenchmarkResponse:
    """Compare cold and receding-horizon warm starts on paired deterministic SIL scenarios."""
    common_controller = request.controller.model_copy(update={
        "warm_start_motor_commands": None,
    })
    cold_request = request.model_copy(update={
        "controller": common_controller,
        "use_warm_start": False,
    })
    warm_request = request.model_copy(update={
        "controller": common_controller,
        "use_warm_start": True,
    })

    # Sequential execution avoids measuring two simultaneous solves under CPU contention.
    # Identical seeds and plant parameters provide the same initial state and sensor-noise stream.
    cold = run_quadrotor_sil_rollout(cold_request)
    warm = run_quadrotor_sil_rollout(warm_request)

    def reduction_percent(cold_value: float, warm_value: float) -> float | None:
        if cold_value <= 0.0:
            return None
        return (cold_value - warm_value) / cold_value * 100.0

    return QuadrotorSILBenchmarkResponse(
        cold_start=cold,
        warm_start=warm,
        summary={
            "cold_mean_solver_time_ms": cold.mean_solver_time_ms,
            "warm_mean_solver_time_ms": warm.mean_solver_time_ms,
            "cold_mean_solver_iterations": cold.mean_solver_iterations,
            "warm_mean_solver_iterations": warm.mean_solver_iterations,
            "solver_time_reduction_percent": reduction_percent(
                cold.mean_solver_time_ms,
                warm.mean_solver_time_ms,
            ),
            "iteration_reduction_percent": reduction_percent(
                cold.mean_solver_iterations,
                warm.mean_solver_iterations,
            ),
            "cold_position_prediction_rmse_m": cold.position_prediction_rmse_m,
            "warm_position_prediction_rmse_m": warm.position_prediction_rmse_m,
            "cold_final_position_error_norm_m": float(np.linalg.norm(cold.final_position_error_ned_m)),
            "warm_final_position_error_norm_m": float(np.linalg.norm(warm.final_position_error_ned_m)),
            "cold_steps_completed": cold.steps_completed,
            "warm_steps_completed": warm.steps_completed,
            "note": (
                "冷启动每个采样点都重新生成启发式控制初值；Warm Start 从第二个采样点开始移位上一轮控制序列。"
                "两组使用相同初始状态、参数偏差、扰动、随机种子和测量噪声流；这是一次配对教学实验，"
                "单次耗时受运行环境影响，性能结论应结合重复基准。"
            ),
        },
    )
@router.post(
    "/quadrotor-sil-rollout",
    response_model=QuadrotorSILRolloutResponse,
)
def run_quadrotor_sil_rollout(
    request: QuadrotorSILRolloutRequest,
) -> QuadrotorSILRolloutResponse:
    """Run receding-horizon NMPC against a mismatched plant with sensor noise and disturbances."""
    controller = request.controller
    sample_time = controller.sample_time_s
    hover_speed = math.sqrt(
        controller.mass_kg * GRAVITY_M_S2
        / (4.0 * controller.thrust_coefficient_n_per_rad_s2)
    )
    plant_state = _initial_state(controller, hover_speed)
    nominal_physics = _make_physics_request(controller)
    disturbance = np.asarray(request.disturbance_force_ned_n, dtype=float)
    plant_physics = nominal_physics.model_copy(update={
        "mass_kg": (
            request.plant_mass_kg_override
            if request.plant_mass_kg_override is not None
            else controller.mass_kg * request.plant_mass_scale
        ),
        "inertia_kg_m2": (
            request.plant_inertia_kg_m2_override
            if request.plant_inertia_kg_m2_override is not None
            else [
                value * request.plant_inertia_scale
                for value in controller.inertia_kg_m2
            ]
        ),
        "thrust_coefficient_n_per_rad_s2": (
            request.plant_thrust_coefficient_n_per_rad_s2_override
            if request.plant_thrust_coefficient_n_per_rad_s2_override is not None
            else controller.thrust_coefficient_n_per_rad_s2
            * request.plant_thrust_coefficient_scale
        ),
        "torque_coefficient_nm_per_rad_s2": (
            request.plant_torque_coefficient_nm_per_rad_s2_override
            if request.plant_torque_coefficient_nm_per_rad_s2_override is not None
            else controller.torque_coefficient_nm_per_rad_s2
            * request.plant_torque_coefficient_scale
        ),
        "motor_time_constant_s": (
            request.plant_motor_time_constant_s_override
            if request.plant_motor_time_constant_s_override is not None
            else controller.motor_time_constant_s
            * request.plant_motor_time_constant_scale
        ),
        "linear_drag_n_s_per_m": (
            request.plant_linear_drag_n_s_per_m_override
            if request.plant_linear_drag_n_s_per_m_override is not None
            else controller.linear_drag_n_s_per_m
            * request.plant_linear_drag_scale
        ),
        "angular_damping_nm_s_per_rad": (
            request.plant_angular_damping_nm_s_per_rad_override
            if request.plant_angular_damping_nm_s_per_rad_override is not None
            else controller.angular_damping_nm_s_per_rad
            * request.plant_angular_damping_scale
        ),
        "external_force_ned_n": (
            np.asarray(controller.external_force_ned_n, dtype=float) + disturbance
        ).tolist(),
        "duration_s": sample_time,
    })

    rng = np.random.default_rng(request.random_seed)
    warm_start = controller.warm_start_motor_commands if request.use_warm_start else None
    trace: list[QuadrotorSILSample] = []
    steps_completed = 0
    solver_failures = 0
    total_solver_time_ms = 0.0
    target_position = np.asarray(controller.target_position_ned_m, dtype=float)

    for index in range(request.steps):
        measured_state = plant_state.copy()
        measured_state[0:3] += rng.normal(
            0.0,
            request.sensor_noise_position_std_m,
            size=3,
        )
        measured_state[3:6] += rng.normal(
            0.0,
            request.sensor_noise_velocity_std_m_s,
            size=3,
        )
        measured_euler_deg = (
            _euler_from_quaternion(plant_state[6:10])
            + rng.normal(0.0, request.sensor_noise_attitude_std_deg, size=3)
        )
        measured_state[6:10] = _quaternion_from_euler(
            *np.radians(measured_euler_deg)
        )
        measured_state[10:13] += rng.normal(
            0.0,
            request.sensor_noise_body_rate_std_rad_s,
            size=3,
        )
        measured_state[13:17] = np.clip(
            measured_state[13:17] + rng.normal(
                0.0,
                request.sensor_noise_motor_speed_std_rad_s,
                size=4,
            ),
            0.0,
            controller.max_motor_speed_rad_s * 1.2,
        )

        controller_request = controller.model_copy(update={
            "initial_position_ned_m": measured_state[0:3].tolist(),
            "initial_velocity_ned_m_s": measured_state[3:6].tolist(),
            "initial_euler_deg": measured_euler_deg.tolist(),
            "initial_body_rates_rad_s": measured_state[10:13].tolist(),
            "initial_motor_speed_rad_s": measured_state[13:17].tolist(),
            "warm_start_motor_commands": warm_start,
        })

        solve_start = time.perf_counter()
        try:
            result = solve_quadrotor_nmpc(controller_request)
        except HTTPException as error:
            elapsed_ms = (time.perf_counter() - solve_start) * 1000.0
            total_solver_time_ms += elapsed_ms
            solver_failures += 1
            trace.append(QuadrotorSILSample(
                step=index,
                time_s=index * sample_time,
                actual_position_ned_m=plant_state[0:3].tolist(),
                measured_position_ned_m=measured_state[0:3].tolist(),
                actual_velocity_ned_m_s=plant_state[3:6].tolist(),
                actual_attitude_euler_deg=_euler_from_quaternion(plant_state[6:10]),
                actual_body_rates_rad_s=plant_state[10:13].tolist(),
                actual_motor_speeds_rad_s=plant_state[13:17].tolist(),
                first_motor_commands=None,
                predicted_position_ned_m=None,
                position_prediction_error_ned_m=None,
                predicted_velocity_ned_m_s=None,
                velocity_prediction_error_ned_m_s=None,
                solver_status=f"request_rejected_{error.status_code}",
                solver_time_ms=elapsed_ms,
                iterations=0,
                warm_start_used=warm_start is not None,
                objective=None,
                dynamics_max_residual=0.0,
                decision_bound_max_violation=0.0,
                active_constraints=[],
                control_authorized=False,
            ))
            break

        total_solver_time_ms += result.solver_time_ms
        if not result.control_authorized or result.first_motor_commands is None:
            solver_failures += 1
            trace.append(QuadrotorSILSample(
                step=index,
                time_s=index * sample_time,
                actual_position_ned_m=plant_state[0:3].tolist(),
                measured_position_ned_m=measured_state[0:3].tolist(),
                actual_velocity_ned_m_s=plant_state[3:6].tolist(),
                actual_attitude_euler_deg=_euler_from_quaternion(plant_state[6:10]),
                actual_body_rates_rad_s=plant_state[10:13].tolist(),
                actual_motor_speeds_rad_s=plant_state[13:17].tolist(),
                first_motor_commands=None,
                predicted_position_ned_m=None,
                position_prediction_error_ned_m=None,
                predicted_velocity_ned_m_s=None,
                velocity_prediction_error_ned_m_s=None,
                solver_status=result.status,
                solver_time_ms=result.solver_time_ms,
                iterations=result.iterations,
                warm_start_used=result.warm_start_used,
                objective=result.objective,
                dynamics_max_residual=result.dynamics_max_residual,
                decision_bound_max_violation=result.decision_bound_max_violation,
                active_constraints=result.active_constraints,
                control_authorized=False,
            ))
            break

        predicted_position = np.asarray(result.predicted_positions_ned_m[0], dtype=float)
        predicted_velocity = np.asarray(result.predicted_velocities_ned_m_s[0], dtype=float)
        plant_state = _rk4_step(
            plant_state,
            np.asarray(result.first_motor_commands, dtype=float),
            plant_physics,
            sample_time,
        )
        position_prediction_error = plant_state[0:3] - predicted_position
        velocity_prediction_error = plant_state[3:6] - predicted_velocity
        steps_completed += 1
        trace.append(QuadrotorSILSample(
            step=steps_completed,
            time_s=steps_completed * sample_time,
            actual_position_ned_m=plant_state[0:3].tolist(),
            measured_position_ned_m=measured_state[0:3].tolist(),
            actual_velocity_ned_m_s=plant_state[3:6].tolist(),
            actual_attitude_euler_deg=_euler_from_quaternion(plant_state[6:10]),
            actual_body_rates_rad_s=plant_state[10:13].tolist(),
            actual_motor_speeds_rad_s=plant_state[13:17].tolist(),
            first_motor_commands=result.first_motor_commands,
            predicted_position_ned_m=predicted_position.tolist(),
            position_prediction_error_ned_m=position_prediction_error.tolist(),
            predicted_velocity_ned_m_s=predicted_velocity.tolist(),
            velocity_prediction_error_ned_m_s=velocity_prediction_error.tolist(),
            solver_status=result.status,
            solver_time_ms=result.solver_time_ms,
            iterations=result.iterations,
            warm_start_used=result.warm_start_used,
            objective=result.objective,
            dynamics_max_residual=result.dynamics_max_residual,
            decision_bound_max_violation=result.decision_bound_max_violation,
            active_constraints=result.active_constraints,
            control_authorized=True,
        ))

        if request.use_warm_start and result.control_sequence:
            warm_start = _shift_warm_start_sequence(result.control_sequence)
        elif not request.use_warm_start:
            warm_start = None

    final_error = plant_state[0:3] - target_position
    completed = steps_completed == request.steps
    position_errors = np.asarray([
        sample.position_prediction_error_ned_m
        for sample in trace
        if sample.position_prediction_error_ned_m is not None
    ], dtype=float)
    velocity_errors = np.asarray([
        sample.velocity_prediction_error_ned_m_s
        for sample in trace
        if sample.velocity_prediction_error_ned_m_s is not None
    ], dtype=float)
    solver_times = [sample.solver_time_ms for sample in trace]
    solver_iterations = [sample.iterations for sample in trace]
    position_error_norms = (
        np.linalg.norm(position_errors, axis=1) if position_errors.size else np.asarray([])
    )
    return QuadrotorSILRolloutResponse(
        status="completed" if completed else "aborted_solver",
        steps_requested=request.steps,
        steps_completed=steps_completed,
        solver_failures=solver_failures,
        total_solver_time_ms=total_solver_time_ms,
        final_position_ned_m=plant_state[0:3].tolist(),
        final_velocity_ned_m_s=plant_state[3:6].tolist(),
        final_position_error_ned_m=final_error.tolist(),
        mean_solver_time_ms=float(np.mean(solver_times)) if solver_times else 0.0,
        mean_solver_iterations=float(np.mean(solver_iterations)) if solver_iterations else 0.0,
        warm_start_cycles=sum(sample.warm_start_used for sample in trace),
        position_prediction_rmse_m=(
            float(np.sqrt(np.mean(np.sum(position_errors ** 2, axis=1)))) if position_errors.size else None
        ),
        position_prediction_max_error_m=(
            float(np.max(position_error_norms)) if position_error_norms.size else None
        ),
        velocity_prediction_rmse_m_s=(
            float(np.sqrt(np.mean(np.sum(velocity_errors ** 2, axis=1)))) if velocity_errors.size else None
        ),
        trace=trace,
        message=(
            "闭环 SIL 滚动仿真完成：每个采样点使用带噪声的测量状态重新求解，"
            "将首个控制量施加到存在参数偏差和外部扰动的被控对象。结果仅用于软件在环分析，"
            "该结果仅用于教学仿真与算法对比，不代表实际系统性能。"
            if completed
            else "闭环 SIL 已中止：NMPC 求解失败、超时或请求被拒绝；失败步没有施加未经授权的电机指令。"
        ),
    )
