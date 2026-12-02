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
