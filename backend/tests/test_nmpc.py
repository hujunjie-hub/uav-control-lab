import math
from types import SimpleNamespace

import numpy as np
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.routers import nmpc as nmpc_router
from app.schemas import QuadrotorNMPCRequest, QuadrotorSILRolloutRequest, QuadrotorSILRolloutResponse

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
    assert body["warm_start_cycles"] >= 1
    assert body["position_prediction_rmse_m"] is not None
    assert body["velocity_prediction_rmse_m_s"] is not None
    assert all(sample["predicted_position_ned_m"] is not None for sample in body["trace"])
    assert all(sample["position_prediction_error_ned_m"] is not None for sample in body["trace"])
    assert body["mean_solver_iterations"] > 0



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


def test_quadrotor_sil_rollout_can_force_cold_start_and_records_one_step_prediction_error(monkeypatch):
    observed_warm_starts = []

    def fake_solver(request):
        observed_warm_starts.append(request.warm_start_motor_commands)
        predicted_position = np.asarray(request.initial_position_ned_m, dtype=float) + [0.01, 0.0, 0.0]
        predicted_velocity = np.asarray(request.initial_velocity_ned_m_s, dtype=float)
        return SimpleNamespace(
            control_authorized=True,
            first_motor_commands=[0.731] * 4,
            control_sequence=[[0.731] * 4 for _ in range(request.horizon)],
            predicted_positions_ned_m=[predicted_position.tolist()] * request.horizon,
            predicted_velocities_ned_m_s=[predicted_velocity.tolist()] * request.horizon,
            status="optimal",
            solver_time_ms=2.0,
            iterations=4,
            warm_start_used=request.warm_start_motor_commands is not None,
            objective=1.0,
            dynamics_max_residual=1e-8,
            decision_bound_max_violation=0.0,
            active_constraints=[],
        )

    monkeypatch.setattr(nmpc_router, "solve_quadrotor_nmpc", fake_solver)
    payload = {
        "controller": default_nmpc_payload(),
        "steps": 3,
        "use_warm_start": False,
        "plant_mass_scale": 1.0,
        "plant_inertia_scale": 1.0,
        "plant_thrust_coefficient_scale": 1.0,
        "plant_motor_time_constant_scale": 1.0,
        "plant_linear_drag_scale": 1.0,
        "sensor_noise_position_std_m": 0.0,
        "sensor_noise_velocity_std_m_s": 0.0,
        "sensor_noise_attitude_std_deg": 0.0,
        "sensor_noise_body_rate_std_rad_s": 0.0,
        "sensor_noise_motor_speed_std_rad_s": 0.0,
        "random_seed": 19,
    }

    response = client.post("/api/v1/nmpc/quadrotor-sil-rollout", json=payload)

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "completed"
    assert observed_warm_starts == [None, None, None]
    assert body["warm_start_cycles"] == 0
    assert all(not sample["warm_start_used"] for sample in body["trace"])
    assert all(sample["iterations"] == 4 for sample in body["trace"])
    for sample in body["trace"]:
        expected = np.asarray(sample["actual_position_ned_m"]) - np.asarray(sample["predicted_position_ned_m"])
        assert sample["position_prediction_error_ned_m"] == pytest.approx(expected.tolist())
    assert body["position_prediction_rmse_m"] is not None


def test_quadrotor_sil_benchmark_runs_paired_cold_and_warm_modes_with_same_seed(monkeypatch):
    requests = []

    def fake_rollout(request):
        requests.append(request)
        return QuadrotorSILRolloutResponse(
            status="completed",
            steps_requested=2,
            steps_completed=2,
            solver_failures=0,
            total_solver_time_ms=20.0 if not request.use_warm_start else 12.0,
            final_position_ned_m=[0.1, 0.0, 0.0],
            final_velocity_ned_m_s=[0.0, 0.0, 0.0],
            final_position_error_ned_m=[0.4, 0.0, 0.0],
            mean_solver_time_ms=10.0 if not request.use_warm_start else 6.0,
            mean_solver_iterations=8.0 if not request.use_warm_start else 5.0,
            warm_start_cycles=0 if not request.use_warm_start else 1,
            position_prediction_rmse_m=0.02 if not request.use_warm_start else 0.025,
            position_prediction_max_error_m=0.03 if not request.use_warm_start else 0.04,
            velocity_prediction_rmse_m_s=0.01,
            trace=[],
            message="paired test",
        )

    monkeypatch.setattr(nmpc_router, "run_quadrotor_sil_rollout", fake_rollout)
    payload = {
        "controller": default_nmpc_payload(),
        "steps": 2,
        "random_seed": 23,
        "disturbance_force_ned_n": [0.1, -0.05, 0.0],
    }

    response = client.post("/api/v1/nmpc/quadrotor-sil-benchmark", json=payload)

    assert response.status_code == 200
    body = response.json()
    assert [request.use_warm_start for request in requests] == [False, True]
    assert all(request.random_seed == 23 for request in requests)
    assert all(request.controller.warm_start_motor_commands is None for request in requests)
    assert requests[0].disturbance_force_ned_n == requests[1].disturbance_force_ned_n
    assert body["summary"]["solver_time_reduction_percent"] == pytest.approx(40.0)
    assert body["summary"]["iteration_reduction_percent"] == pytest.approx(37.5)
    assert body["summary"]["cold_position_prediction_rmse_m"] == pytest.approx(0.02)
    assert body["summary"]["warm_position_prediction_rmse_m"] == pytest.approx(0.025)


def test_quadrotor_sil_benchmark_runs_real_paired_rollouts():
    controller = default_nmpc_payload()
    controller["horizon"] = 4
    controller["max_iterations"] = 10
    payload = {
        "controller": controller,
        "steps": 2,
        "disturbance_force_ned_n": [0.0, 0.0, 0.0],
        "plant_mass_scale": 1.0,
        "plant_inertia_scale": 1.0,
        "plant_thrust_coefficient_scale": 1.0,
        "plant_torque_coefficient_scale": 1.0,
        "plant_motor_time_constant_scale": 1.0,
        "plant_linear_drag_scale": 1.0,
        "plant_angular_damping_scale": 1.0,
        "sensor_noise_position_std_m": 0.0,
        "sensor_noise_velocity_std_m_s": 0.0,
        "sensor_noise_attitude_std_deg": 0.0,
        "sensor_noise_body_rate_std_rad_s": 0.0,
        "sensor_noise_motor_speed_std_rad_s": 0.0,
        "random_seed": 31,
    }

    response = client.post("/api/v1/nmpc/quadrotor-sil-benchmark", json=payload)

    assert response.status_code == 200
    body = response.json()
    assert body["cold_start"]["status"] == "completed"
    assert body["warm_start"]["status"] == "completed"
    assert body["cold_start"]["warm_start_cycles"] == 0
    assert body["warm_start"]["warm_start_cycles"] == 1
    assert body["cold_start"]["steps_completed"] == 2
    assert body["warm_start"]["steps_completed"] == 2
    assert body["warm_start"]["trace"][0]["warm_start_used"] is False
    assert body["warm_start"]["trace"][1]["warm_start_used"] is True
    assert all(sample["position_prediction_error_ned_m"] is not None for sample in body["cold_start"]["trace"])
    assert all(sample["position_prediction_error_ned_m"] is not None for sample in body["warm_start"]["trace"])
    assert body["cold_start"]["position_prediction_max_error_m"] < 1e-2
    assert body["warm_start"]["position_prediction_max_error_m"] < 1e-2


def test_sil_rollout_preserves_absolute_plant_parameters_after_controller_model_update(monkeypatch):
    captured = {}
    initial_motor_speeds = []

    def fake_solver(request):
        initial_motor_speeds.append(request.initial_motor_speed_rad_s)
        return SimpleNamespace(
            control_authorized=True,
            first_motor_commands=[0.731] * 4,
            control_sequence=[[0.731] * 4 for _ in range(request.horizon)],
            predicted_positions_ned_m=[[0.0, 0.0, 0.0] for _ in range(request.horizon)],
            predicted_velocities_ned_m_s=[[0.0, 0.0, 0.0] for _ in range(request.horizon)],
            status="optimal",
            solver_time_ms=1.0,
            iterations=1,
            warm_start_used=False,
            objective=0.0,
            dynamics_max_residual=0.0,
            decision_bound_max_violation=0.0,
            active_constraints=[],
        )

    def fake_rk4(state, motor_commands, physics, step):
        captured.update({
            "mass_kg": physics.mass_kg,
            "inertia_kg_m2": physics.inertia_kg_m2,
            "thrust_coefficient": physics.thrust_coefficient_n_per_rad_s2,
            "torque_coefficient": physics.torque_coefficient_nm_per_rad_s2,
            "motor_time_constant": physics.motor_time_constant_s,
            "linear_drag": physics.linear_drag_n_s_per_m,
            "angular_damping": physics.angular_damping_nm_s_per_rad,
        })
        return state.copy()

    monkeypatch.setattr(nmpc_router, "solve_quadrotor_nmpc", fake_solver)
    monkeypatch.setattr(nmpc_router, "_rk4_step", fake_rk4)
    controller = QuadrotorNMPCRequest(**default_nmpc_payload())
    request = QuadrotorSILRolloutRequest(
        controller=controller,
        steps=1,
        plant_mass_kg_override=1.63,
        plant_inertia_kg_m2_override=[0.031, 0.032, 0.059],
        plant_thrust_coefficient_n_per_rad_s2_override=8.2e-6,
        plant_torque_coefficient_nm_per_rad_s2_override=1.55e-7,
        plant_motor_time_constant_s_override=0.047,
        plant_linear_drag_n_s_per_m_override=0.14,
        plant_angular_damping_nm_s_per_rad_override=0.0024,
        sensor_noise_motor_speed_std_rad_s=0.0,
    )

    response = nmpc_router.run_quadrotor_sil_rollout(request)

    assert response.steps_completed == 1
    expected_plant_hover_speed = math.sqrt(1.63 * 9.80665 / (4.0 * 8.2e-6))
    assert initial_motor_speeds[0] == pytest.approx([expected_plant_hover_speed] * 4)
    assert captured == {
        "mass_kg": 1.63,
        "inertia_kg_m2": [0.031, 0.032, 0.059],
        "thrust_coefficient": 8.2e-6,
        "torque_coefficient": 1.55e-7,
        "motor_time_constant": 0.047,
        "linear_drag": 0.14,
        "angular_damping": 0.0024,
    }
