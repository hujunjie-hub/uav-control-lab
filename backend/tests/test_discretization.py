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
