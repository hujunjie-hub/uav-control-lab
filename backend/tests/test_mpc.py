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
