import numpy as np
import osqp
from fastapi import APIRouter, HTTPException
from scipy import sparse

from app.schemas import LinearMPCRequest, LinearMPCResponse

router = APIRouter(prefix="/mpc", tags=["model-predictive-control"])


def _prediction_matrices(A: np.ndarray, B: np.ndarray, horizon: int):
    state_dim = A.shape[0]
    input_dim = B.shape[1]
    powers = [np.eye(state_dim)]
    for _ in range(horizon):
        powers.append(A @ powers[-1])

    state_map = np.zeros((horizon * state_dim, state_dim))
    input_map = np.zeros((horizon * state_dim, horizon * input_dim))
    for step in range(1, horizon + 1):
        row = slice((step - 1) * state_dim, step * state_dim)
        state_map[row] = powers[step]
        for control_step in range(step):
            column = slice(control_step * input_dim, (control_step + 1) * input_dim)
            input_map[row, column] = powers[step - 1 - control_step] @ B
    return state_map, input_map


@router.post("/linear-double-integrator", response_model=LinearMPCResponse)
def solve_linear_mpc(request: LinearMPCRequest) -> LinearMPCResponse:
    """Solve a constrained double-integrator MPC QP with OSQP."""
    values = [
        request.initial_position,
        request.initial_velocity,
        request.target_position,
        request.sample_time,
        request.q_position,
        request.q_velocity,
        request.r_acceleration,
        request.max_acceleration,
        request.max_velocity,
        request.time_limit,
    ]
    if not np.all(np.isfinite(values)):
        raise HTTPException(status_code=422, detail="MPC parameters must be finite")

    dt = request.sample_time
    A = np.array([[1.0, dt], [0.0, 1.0]])
    B = np.array([[0.5 * dt**2], [dt]])
    initial = np.array([request.initial_position, request.initial_velocity])
    state_map, input_map = _prediction_matrices(A, B, request.horizon)

    state_weights = np.tile([request.q_position, request.q_velocity], request.horizon)
    state_weights[-2:] *= 5.0
    Q = np.diag(state_weights)
    R = np.eye(request.horizon) * request.r_acceleration
    offset = state_map @ initial - np.tile([request.target_position, 0.0], request.horizon)

    P = 2.0 * (input_map.T @ Q @ input_map + R)
    P = 0.5 * (P + P.T)
    q = 2.0 * input_map.T @ Q @ offset

    velocity_selector = np.zeros((request.horizon, 2 * request.horizon))
    velocity_selector[np.arange(request.horizon), 2 * np.arange(request.horizon) + 1] = 1.0
    velocity_offset = velocity_selector @ (state_map @ initial)
    velocity_map = velocity_selector @ input_map

    constraint_matrix = sparse.csc_matrix(
        np.vstack((np.eye(request.horizon), velocity_map))
    )
    lower = np.concatenate((
        np.full(request.horizon, -request.max_acceleration),
        -request.max_velocity - velocity_offset,
    ))
    upper = np.concatenate((
        np.full(request.horizon, request.max_acceleration),
        request.max_velocity - velocity_offset,
    ))

    try:
        solver = osqp.OSQP()
        solver.setup(
            P=sparse.triu(sparse.csc_matrix(P), format="csc"),
            q=q,
            A=constraint_matrix,
            l=lower,
            u=upper,
            verbose=False,
            polishing=True,
            eps_abs=1e-5,
            eps_rel=1e-5,
            max_iter=request.max_iterations,
            time_limit=request.time_limit,
        )
        solution = solver.solve(raise_error=False)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"OSQP failed to run: {exc}") from exc

    status = str(solution.info.status)
    solved = status.lower() in {"solved", "solved inaccurate"}
    runtime_ms = float(solution.info.run_time * 1000.0)
    iterations = int(solution.info.iter)

    if not solved or solution.x is None:
        return LinearMPCResponse(
            status=status,
            feasible=False,
            solver_time_ms=runtime_ms,
            iterations=iterations,
            objective=None,
            first_control=None,
            control_sequence=[],
            predicted_states=[],
            max_predicted_velocity=0.0,
            active_constraints=[],
            message="当前求解未得到可行解。请检查速度/加速度边界、预测步长与求解时间预算；不要执行未验证的控制序列。",
        )

    controls = np.asarray(solution.x, dtype=float)
    predicted = (state_map @ initial + input_map @ controls).reshape(request.horizon, 2)
    active = []
    if np.any(np.abs(controls) >= request.max_acceleration - 1e-3):
        active.append("加速度约束")
    if np.any(np.abs(predicted[:, 1]) >= request.max_velocity - 1e-3):
        active.append("速度约束")

    return LinearMPCResponse(
        status=status,
        feasible=True,
        solver_time_ms=runtime_ms,
        iterations=iterations,
        objective=float(solution.info.obj_val),
        first_control=float(controls[0]),
        control_sequence=controls.tolist(),
        predicted_states=predicted.tolist(),
        max_predicted_velocity=float(np.max(np.abs(predicted[:, 1]))),
        active_constraints=active,
        message="QP 求解成功。该序列用于仿真教学；滚动控制时只应用首个控制量，并在下一采样点重新求解。",
    )
