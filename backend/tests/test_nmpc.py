from types import SimpleNamespace

import numpy as np
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.routers import nmpc as nmpc_router
from app.schemas import QuadrotorNMPCRequest

from app.main import app

client = TestClient(app)


def default_nmpc_payload():
    return {
        "mass_kg": 1.5,
        "arm_length_m": 0.23,
        "inertia_kg_m2": [0.029, 0.029, 0.055],
        "thrust_coefficient_n_per_rad_s2": 8.5e-6,
        "torque_coefficient_nm_per_rad_s2": 1.6e-7,
        "max_motor_speed_rad_s": 900.0,
        "motor_time_constant_s": 0.04,
        "linear_drag_n_s_per_m": 0.12,
        "angular_damping_nm_s_per_rad": 0.002,
        "sample_time_s": 0.01,
        "horizon": 5,
        "initial_position_ned_m": [0.0, 0.0, 0.0],
        "initial_velocity_ned_m_s": [0.0, 0.0, 0.0],
        "initial_euler_deg": [0.0, 0.0, 0.0],
        "initial_body_rates_rad_s": [0.0, 0.0, 0.0],
        "target_position_ned_m": [0.0, 0.0, 0.0],
        "target_euler_deg": [0.0, 0.0, 0.0],
        "q_position": 20.0,
        "q_velocity": 4.0,
        "q_attitude": 12.0,
        "q_body_rates": 1.0,
        "r_motor": 0.5,
        "r_motor_delta": 2.0,
        "max_velocity_m_s": 5.0,
        "max_tilt_deg": 25.0,
        "max_body_rate_rad_s": 4.0,
        "time_limit_s": 5.0,
        "max_iterations": 20,
    }


def test_nmpc_rk4_transition_jacobians_match_central_difference():
    request = QuadrotorNMPCRequest(**default_nmpc_payload())
    hover_speed = np.sqrt(
        request.mass_kg * nmpc_router.GRAVITY_M_S2
        / (4.0 * request.thrust_coefficient_n_per_rad_s2)
    )
    physics = nmpc_router._make_physics_request(request)
    state = nmpc_router._initial_state(request, hover_speed)
    state[0:3] = [0.3, -0.2, 0.1]
    state[3:6] = [0.4, -0.3, 0.2]
    state[10:13] = [0.1, -0.05, 0.03]
    control = np.asarray([0.72, 0.74, 0.70, 0.73], dtype=float)

    state_jacobian, control_jacobian = nmpc_router._finite_difference_transition_jacobians(
        state,
        control,
        physics,
        request.sample_time_s,
    )
    assert state_jacobian is not None
    base_prediction = nmpc_router._rk4_step(
        state,
        control,
        physics,
        request.sample_time_s,
    )

    for index in range(nmpc_router.STATE_DIMENSION):
        step = 2e-5 * max(1.0, abs(float(state[index])))
        plus = state.copy()
        minus = state.copy()
        plus[index] += step
        minus[index] -= step
        central = (
            nmpc_router._rk4_step(plus, control, physics, request.sample_time_s)
            - nmpc_router._rk4_step(minus, control, physics, request.sample_time_s)
        ) / (2.0 * step)
        np.testing.assert_allclose(
            state_jacobian[:, index],
            central,
            rtol=5e-3,
            atol=5e-4,
        )

    for index in range(nmpc_router.CONTROL_DIMENSION):
        step = 2e-5
        plus = control.copy()
        minus = control.copy()
        plus[index] += step
        minus[index] -= step
        central = (
            nmpc_router._rk4_step(state, plus, physics, request.sample_time_s)
            - nmpc_router._rk4_step(state, minus, physics, request.sample_time_s)
        ) / (2.0 * step)
        np.testing.assert_allclose(
            control_jacobian[:, index],
            central,
            rtol=5e-3,
            atol=5e-4,
        )

    assert np.all(np.isfinite(base_prediction))


def test_warm_start_shift_drops_executed_action_and_holds_terminal_action():
    sequence = [
        [0.50, 0.51, 0.52, 0.53],
        [0.54, 0.55, 0.56, 0.57],
        [0.58, 0.59, 0.60, 0.61],
    ]
    original = [row.copy() for row in sequence]

    shifted = nmpc_router._shift_warm_start_sequence(sequence)

    assert shifted == [sequence[1], sequence[2], sequence[2]]
    assert sequence == original
    assert len(shifted) == len(sequence)
    assert nmpc_router._shift_warm_start_sequence([[0.7, 0.7, 0.7, 0.7]]) == [
        [0.7, 0.7, 0.7, 0.7]
    ]
    assert nmpc_router._shift_warm_start_sequence([]) == []


def test_quadrotor_nmpc_hover_equilibrium_returns_hover_commands():
    response = client.post("/api/v1/nmpc/quadrotor-position", json=default_nmpc_payload())

    assert response.status_code == 200
    body = response.json()
    assert body["feasible"] is True
    assert body["status"] in {"optimal", "feasible_suboptimal"}
    assert len(body["first_motor_commands"]) == 4
    assert max(abs(value - 0.731) for value in body["first_motor_commands"]) < 0.03
    assert body["dynamics_max_residual"] < 1e-3
    assert body["decision_bound_max_violation"] < 1e-4
    assert body["control_authorized"] is True
    assert len(body["predicted_positions_ned_m"]) == 5


def test_quadrotor_nmpc_accepts_shifted_warm_start_sequence():
    payload = default_nmpc_payload()
    payload["warm_start_motor_commands"] = [[0.731] * 4 for _ in range(payload["horizon"])]

    response = client.post("/api/v1/nmpc/quadrotor-position", json=payload)

    assert response.status_code == 200
    assert response.json()["warm_start_used"] is True


def test_quadrotor_nmpc_rejects_infeasible_hover_thrust():
    payload = default_nmpc_payload()
    payload["mass_kg"] = 10.0

    response = client.post("/api/v1/nmpc/quadrotor-position", json=payload)

    assert response.status_code == 422
    assert "insufficient for hover" in response.json()["detail"]


def test_quadrotor_nmpc_rejects_wrong_warm_start_horizon():
    payload = default_nmpc_payload()
    payload["warm_start_motor_commands"] = [[0.731] * 4 for _ in range(4)]

    response = client.post("/api/v1/nmpc/quadrotor-position", json=payload)

    assert response.status_code == 422


def test_quadrotor_nmpc_tracks_a_small_north_position_reference():
    payload = default_nmpc_payload()
    payload["sample_time_s"] = 0.02
    payload["horizon"] = 5
    payload["target_position_ned_m"] = [0.1, 0.0, 0.0]
    payload["q_position"] = 1000.0
    payload["q_velocity"] = 0.1
    payload["q_attitude"] = 1.0
    payload["r_motor"] = 0.01
    payload["r_motor_delta"] = 0.01
    payload["time_limit_s"] = 5.0
    payload["max_iterations"] = 20

    response = client.post("/api/v1/nmpc/quadrotor-position", json=payload)

    assert response.status_code == 200
    body = response.json()
    assert body["feasible"] is True
    assert body["first_motor_commands"] is not None
    assert body["predicted_positions_ned_m"][-1][0] > 0.0
    assert body["dynamics_max_residual"] < 1e-3
    assert body["decision_bound_max_violation"] < 1e-4
    assert body["control_authorized"] is True
    assert body["peak_tilt_deg"] <= payload["max_tilt_deg"] + 1e-2



def test_quadrotor_nmpc_deadline_never_authorizes_an_unverified_command(monkeypatch):
    ticks = iter([100.0, 100.1, 100.2])
    monkeypatch.setattr(nmpc_router, "time", SimpleNamespace(perf_counter=lambda: next(ticks, 100.2)))

    def force_deadline(fun, initial, callback, **kwargs):
        callback(initial)
        raise AssertionError("deadline callback should abort SLSQP")

    monkeypatch.setattr(nmpc_router, "minimize", force_deadline)
    payload = default_nmpc_payload()
    payload["time_limit_s"] = 0.005

    response = client.post("/api/v1/nmpc/quadrotor-position", json=payload)

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "time_limit_exceeded"
    assert body["feasible"] is False
    assert body["control_authorized"] is False
    assert body["first_motor_commands"] is None
    assert body["control_sequence"] == []
    assert body["solver_deadline_reached"] is True
    assert body["fallback_action"] == "stop_simulation_step; do_not_apply_invalid_control"



def test_quadrotor_sil_rollout_re_solves_with_disturbance_and_plant_mismatch():
    payload = {
        "controller": default_nmpc_payload(),
        "steps": 3,
        "disturbance_force_ned_n": [0.05, 0.0, 0.0],
        "plant_mass_scale": 1.02,
        "plant_inertia_scale": 1.03,
        "plant_thrust_coefficient_scale": 0.98,
        "plant_motor_time_constant_scale": 1.1,
        "sensor_noise_position_std_m": 0.001,
        "sensor_noise_velocity_std_m_s": 0.005,
        "sensor_noise_attitude_std_deg": 0.05,
        "sensor_noise_body_rate_std_rad_s": 0.002,
        "sensor_noise_motor_speed_std_rad_s": 0.5,
        "random_seed": 7,
    }

    response = client.post("/api/v1/nmpc/quadrotor-sil-rollout", json=payload)

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "completed"
    assert body["steps_requested"] == 3
    assert body["steps_completed"] == 3
    assert body["solver_failures"] == 0
    assert len(body["trace"]) == 3
    assert all(sample["control_authorized"] for sample in body["trace"])
    assert all(len(sample["first_motor_commands"]) == 4 for sample in body["trace"])
    assert all(len(sample["actual_body_rates_rad_s"]) == 3 for sample in body["trace"])
    assert all("decision_bound_max_violation" in sample for sample in body["trace"])
    assert all("objective" in sample for sample in body["trace"])
    assert np.all(np.isfinite(body["final_position_ned_m"]))
    assert np.all(np.isfinite(body["final_position_error_ned_m"]))



def test_quadrotor_sil_rollout_aborts_without_applying_command_on_solver_rejection(monkeypatch):
    def reject_solver(_request):
        raise HTTPException(status_code=422, detail="forced NMPC rejection")

    monkeypatch.setattr(nmpc_router, "solve_quadrotor_nmpc", reject_solver)
    payload = {
        "controller": default_nmpc_payload(),
        "steps": 2,
        "random_seed": 11,
    }

    response = client.post("/api/v1/nmpc/quadrotor-sil-rollout", json=payload)

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "aborted_solver"
    assert body["steps_completed"] == 0
    assert body["solver_failures"] == 1
    assert len(body["trace"]) == 1
    assert body["trace"][0]["control_authorized"] is False
    assert body["trace"][0]["first_motor_commands"] is None
    assert body["final_position_ned_m"] == [0.0, 0.0, 0.0]
