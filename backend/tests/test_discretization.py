import numpy as np
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_zoh_scalar_integrator():
    response = client.post("/api/v1/discretization/zoh", json={"A": [[0.0]], "B": [[1.0]], "sample_time": 0.1})
    assert response.status_code == 200
    body = response.json()
    assert np.allclose(body["Ad"], [[1.0]])
    assert np.allclose(body["Bd"], [[0.1]])


def test_zoh_second_order_damped_model_returns_valid_transition_matrices():
    response = client.post(
        "/api/v1/discretization/zoh",
        json={
            "A": [[0.0, 1.0], [0.0, -0.35]],
            "B": [[0.0], [1.0 / 1.2]],
            "sample_time": 0.02,
        },
    )
    assert response.status_code == 200
    body = response.json()
    ad = np.asarray(body["Ad"])
    bd = np.asarray(body["Bd"])
    assert ad.shape == (2, 2)
    assert bd.shape == (2, 1)
    assert 0.0 < ad[1, 1] < 1.0
    assert bd[0, 0] > 0.0
    assert bd[1, 0] > 0.0
