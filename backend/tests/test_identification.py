import numpy as np
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_arx_least_squares_recovers_noise_free_parameters():
    u = np.tile(np.array([-1.0, 1.0, 0.5, -0.5]), 20)
    y = [0.0]
    for value in u:
        y.append(0.9 * y[-1] + 0.2 * value + 0.03)
    response = client.post("/api/v1/identification/least-squares", json={"input": u.tolist(), "output": y})
    assert response.status_code == 200
    body = response.json()
    assert abs(body["a"] - 0.9) < 1e-8
    assert abs(body["b"] - 0.2) < 1e-8
    assert abs(body["c"] - 0.03) < 1e-8
    assert body["rmse"] < 1e-8
