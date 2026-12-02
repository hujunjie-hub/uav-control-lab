import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_arx_least_squares_recovers_noise_free_parameters():
    u = np.tile(np.array([-1.0, 1.0, 0.5, -0.5]), 20)
    y = [0.0]
    for value in u:
        y.append(0.9 * y[-1] + 0.2 * value + 0.03)
    response = client.post(
        "/api/v1/identification/least-squares",
        json={"input": u.tolist(), "output": y},
    )
    assert response.status_code == 200
    body = response.json()
    assert abs(body["a"] - 0.9) < 1e-8
    assert abs(body["b"] - 0.2) < 1e-8
    assert abs(body["c"] - 0.03) < 1e-8
    assert body["rmse"] < 1e-8
    assert len(body["predicted"]) == len(u)
    assert len(body["residual"]) == len(u)
    assert len(body["residual_autocorrelation"]) == 10
    assert body["parameter_std"]["a"] >= 0
    assert np.isfinite(body["condition_number"])


def test_arx_returns_diagnostics_for_noisy_measurements():
    rng = np.random.default_rng(42)
    u = np.tile(np.array([-1.0, 1.0, 0.5, -0.5]), 75)
    state = [0.0]
    measured = [0.0]
    for value in u:
        state.append(0.9 * state[-1] + 0.2 * value + 0.03 + rng.normal(0, 0.02))
        measured.append(state[-1] + rng.normal(0, 0.04))

    response = client.post(
        "/api/v1/identification/least-squares",
        json={"input": u.tolist(), "output": measured},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["samples"] == len(u)
    assert len(body["predicted"]) == len(u)
    assert len(body["residual"]) == len(u)
    assert np.isfinite(body["rmse"])
    assert np.isfinite(body["parameter_std"]["a"])


def test_arx_rejects_rank_deficient_excitation():
    response = client.post(
        "/api/v1/identification/least-squares",
        json={"input": [1.0] * 4, "output": [0.0, 1.0, 2.0, 3.0, 4.0]},
    )
    assert response.status_code == 422
    assert "rank deficient" in response.json()["detail"]


def test_quadrotor_flight_dynamics_sil_rls_recovers_mismatched_plant_parameters():
    response = client.post(
        "/api/v1/identification/quadrotor-flight-dynamics-sil",
        json={
            "controller": {
                "sample_time_s": 0.01,
                "mass_kg": 1.5,
                "inertia_kg_m2": [0.029, 0.029, 0.055],
                "thrust_coefficient_n_per_rad_s2": 8.5e-6,
                "torque_coefficient_nm_per_rad_s2": 1.6e-7,
                "motor_time_constant_s": 0.04,
                "linear_drag_n_s_per_m": 0.12,
                "angular_damping_nm_s_per_rad": 0.002,
            },
            "samples": 400,
            "plant_mass_scale": 1.05,
            "plant_inertia_scale": 1.05,
            "plant_thrust_coefficient_scale": 1.0,
            "plant_torque_coefficient_scale": 1.0,
            "plant_motor_time_constant_scale": 1.1,
            "plant_linear_drag_scale": 1.1,
            "plant_angular_damping_scale": 1.1,
            "sensor_noise_velocity_std_m_s": 0.0,
            "sensor_noise_attitude_std_deg": 0.0,
            "sensor_noise_body_rate_std_rad_s": 0.0,
            "sensor_noise_motor_speed_std_rad_s": 0.0,
            "random_seed": 42,
        },
    )

    assert response.status_code == 200, response.text
    body = response.json()
    estimate = body["estimated_parameters"]
    truth = body["truth_parameters"]
    assert body["identifiable"] is True
    assert body["safe_to_apply"] is True
    assert abs(estimate["mass_kg"] / truth["mass_kg"] - 1.0) < 0.01
    assert np.asarray(estimate["inertia_kg_m2"]) == pytest.approx(
        truth["inertia_kg_m2"], rel=0.08
    )
    assert estimate["linear_drag_n_s_per_m"] == pytest.approx(
        truth["linear_drag_n_s_per_m"], rel=0.08
    )
    assert estimate["angular_damping_nm_s_per_rad"] == pytest.approx(
        truth["angular_damping_nm_s_per_rad"], rel=0.25
    )
    assert estimate["motor_time_constant_s"] == pytest.approx(
        truth["motor_time_constant_s"], rel=0.04
    )
    assert body["diagnostics"]["translational_r2"] > 0.98
    assert body["diagnostics"]["angular_r2"] > 0.95
    assert body["diagnostics"]["motor_speed_r2"] > 0.95
    assert len(body["convergence"]) >= 10
    assert len(body["trace"]) >= 20
    assert body["parameter_std"]["mass_kg"] >= 0.0


def test_quadrotor_flight_dynamics_sil_is_reproducible_and_warns_on_uncalibrated_propulsion():
    payload = {
        "controller": {},
        "samples": 200,
        "plant_thrust_coefficient_scale": 0.9,
        "plant_torque_coefficient_scale": 1.1,
        "random_seed": 77,
    }
    first = client.post(
        "/api/v1/identification/quadrotor-flight-dynamics-sil",
        json=payload,
    )
    second = client.post(
        "/api/v1/identification/quadrotor-flight-dynamics-sil",
        json=payload,
    )

    assert first.status_code == 200, first.text
    assert second.status_code == 200, second.text
    first_body = first.json()
    second_body = second.json()
    assert first_body["estimated_parameters"] == second_body["estimated_parameters"]
    assert first_body["truth_parameters"] == second_body["truth_parameters"]
    assert first_body["safe_to_apply"] is False
    assert any("kf" in warning and "km" in warning for warning in first_body["warnings"])


def test_quadrotor_flight_dynamics_sil_rejects_invalid_absolute_plant_override():
    response = client.post(
        "/api/v1/identification/quadrotor-flight-dynamics-sil",
        json={
            "controller": {},
            "samples": 200,
            "plant_inertia_kg_m2_override": [0.03, -0.02, 0.05],
        },
    )
    assert response.status_code == 422


def test_quadrotor_flight_dynamics_rls_handles_default_nmpc_sample_time_and_sensor_noise():
    response = client.post(
        "/api/v1/identification/quadrotor-flight-dynamics-sil",
        json={
            "controller": {"sample_time_s": 0.02},
            "samples": 400,
            "plant_thrust_coefficient_scale": 1.0,
            "plant_torque_coefficient_scale": 1.0,
            "sensor_noise_velocity_std_m_s": 0.0005,
            "sensor_noise_attitude_std_deg": 0.02,
            "sensor_noise_body_rate_std_rad_s": 0.0005,
            "sensor_noise_motor_speed_std_rad_s": 0.1,
            "random_seed": 42,
        },
    )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["safe_to_apply"] is True
    estimate = body["estimated_parameters"]
    truth = body["truth_parameters"]
    assert estimate["mass_kg"] == pytest.approx(truth["mass_kg"], rel=0.02)
    assert estimate["inertia_kg_m2"] == pytest.approx(truth["inertia_kg_m2"], rel=0.08)
    assert estimate["linear_drag_n_s_per_m"] == pytest.approx(
        truth["linear_drag_n_s_per_m"], rel=0.1
    )
    assert estimate["angular_damping_nm_s_per_rad"] == pytest.approx(
        truth["angular_damping_nm_s_per_rad"], rel=0.3
    )
    assert estimate["motor_time_constant_s"] == pytest.approx(
        truth["motor_time_constant_s"], rel=0.05
    )
