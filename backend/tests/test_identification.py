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
import numpy as np
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_linear_mpc_solves_bounded_double_integrator():
    response = client.post(
        "/api/v1/mpc/linear-double-integrator",
        json={
            "initial_position": 0.0,
            "initial_velocity": 0.0,
            "target_position": 5.0,
            "sample_time": 0.1,
            "horizon": 25,
            "q_position": 20.0,
            "q_velocity": 2.0,
            "r_acceleration": 0.2,
            "max_acceleration": 2.0,
            "max_velocity": 3.0,
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["feasible"] is True
    assert body["status"].lower() in {"solved", "solved inaccurate"}
    assert body["first_control"] is not None
    assert abs(body["first_control"]) <= 2.0 + 1e-4
    assert len(body["control_sequence"]) == 25
    assert len(body["predicted_states"]) == 25
    assert body["predicted_states"][-1][0] > 0.0
    assert body["max_predicted_velocity"] <= 3.0 + 1e-3
    assert body["solver_time_ms"] >= 0.0


def test_linear_mpc_reports_infeasible_velocity_envelope():
    response = client.post(
        "/api/v1/mpc/linear-double-integrator",
        json={
            "initial_position": 0.0,
            "initial_velocity": 8.0,
            "target_position": 0.0,
            "sample_time": 0.1,
            "horizon": 5,
            "q_position": 10.0,
            "q_velocity": 1.0,
            "r_acceleration": 0.1,
            "max_acceleration": 0.5,
            "max_velocity": 1.0,
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["feasible"] is False
    assert body["first_control"] is None
    assert body["control_sequence"] == []
