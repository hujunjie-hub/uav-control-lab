import math

import numpy as np
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def make_motor_dataset(seed=42, noise_ratio=0.0, rpm_measurement_noise_ratio=None, kf=8.5e-6, km=1.6e-7, tau=0.04, max_speed=900.0):
    rng = np.random.default_rng(seed)
    transitions = 400
    sample_time = 0.01
    commands = np.zeros((transitions, 4))
    levels = np.array([0.35, 0.5, 0.65, 0.8, 0.95])
    for index in range(transitions):
        if index % 4 == 0:
            commands[index] = rng.choice(levels, size=4)
        else:
            commands[index] = commands[index - 1]

    alpha = math.exp(-sample_time / tau)
    true_speeds = np.zeros((transitions + 1, 4))
    true_speeds[0] = 657.0
    for index in range(transitions):
        true_speeds[index + 1] = (
            alpha * true_speeds[index]
            + (1.0 - alpha) * commands[index] * max_speed
            + rng.normal(0.0, noise_ratio * max_speed, size=4)
        )
    measured_speeds = np.clip(
        true_speeds + rng.normal(0.0, (noise_ratio if rpm_measurement_noise_ratio is None else rpm_measurement_noise_ratio) * max_speed, true_speeds.shape),
        0.0,
        max_speed,
    )
    thrust = kf * np.sum(true_speeds**2, axis=1)
    yaw_torque = -km * (true_speeds**2 @ np.array([1.0, -1.0, 1.0, -1.0]))
    thrust += rng.normal(0.0, noise_ratio * 4.0 * kf * max_speed**2, transitions + 1)
    yaw_torque += rng.normal(0.0, noise_ratio * 4.0 * km * max_speed**2, transitions + 1)
    return {
        "sample_time_s": sample_time,
        "max_motor_speed_rad_s": max_speed,
        "motor_commands": commands.tolist(),
        "motor_speeds_rad_s": measured_speeds.tolist(),
        "total_thrust_n": thrust.tolist(),
        "yaw_torque_nm": yaw_torque.tolist(),
    }


def test_quadrotor_motor_identification_recovers_noise_free_physical_parameters():
    payload = make_motor_dataset()
    response = client.post("/api/v1/identification/quadrotor-motors", json=payload)

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "completed"
    assert abs(body["thrust_coefficient_n_per_rad_s2"] - 8.5e-6) < 1e-12
    assert abs(body["torque_coefficient_nm_per_rad_s2"] - 1.6e-7) < 1e-13
    assert abs(body["motor_time_constant_s"] - 0.04) < 1e-8
    assert body["thrust_rmse_n"] < 1e-9
    assert body["yaw_torque_rmse_nm"] < 1e-10
    assert len(body["predicted_motor_speeds_rad_s"]) == 400
    assert len(body["predicted_total_thrust_n"]) == 401


def test_quadrotor_motor_identification_remains_stable_with_process_and_sensor_noise():
    payload = make_motor_dataset(noise_ratio=0.0005)
    response = client.post("/api/v1/identification/quadrotor-motors", json=payload)

    assert response.status_code == 200
    body = response.json()
    assert abs(body["thrust_coefficient_n_per_rad_s2"] / 8.5e-6 - 1.0) < 0.01
    assert abs(body["torque_coefficient_nm_per_rad_s2"] / 1.6e-7 - 1.0) < 0.01
    assert abs(body["motor_time_constant_s"] - 0.04) < 0.002
    assert body["parameter_std"]["thrust_coefficient_n_per_rad_s2"] >= 0
    assert body["parameter_std"]["torque_coefficient_nm_per_rad_s2"] >= 0
    assert body["parameter_std"]["motor_time_constant_s"] >= 0
    assert np.isfinite(body["motor_speed_rmse_rad_s"])
    assert np.isfinite(body["thrust_condition_number"])
    assert np.isfinite(body["yaw_torque_condition_number"])


def test_quadrotor_motor_identification_rejects_constant_no_transient_data():
    payload = make_motor_dataset()
    payload["motor_commands"] = [[payload["motor_speeds_rad_s"][0][i] / 900.0 for i in range(4)]] * 400
    payload["motor_speeds_rad_s"] = [payload["motor_speeds_rad_s"][0]] * 401

    response = client.post("/api/v1/identification/quadrotor-motors", json=payload)

    assert response.status_code == 422
    assert "excitation is insufficient" in response.json()["detail"]


def test_quadrotor_motor_identification_rejects_inconsistent_sample_lengths():
    payload = make_motor_dataset()
    payload["yaw_torque_nm"].pop()

    response = client.post("/api/v1/identification/quadrotor-motors", json=payload)

    assert response.status_code == 422


def test_quadrotor_motor_identification_rejects_missing_yaw_differential_excitation():
    payload = make_motor_dataset()
    shared_commands = [0.35, 0.5, 0.65, 0.8, 0.95]
    for index in range(len(payload["motor_commands"])):
        value = shared_commands[(index // 4) % len(shared_commands)]
        payload["motor_commands"][index] = [value] * 4
    scalar_speeds = np.linspace(400.0, 800.0, 401)
    payload["motor_speeds_rad_s"] = [[value] * 4 for value in scalar_speeds]
    payload["total_thrust_n"] = (8.5e-6 * 4.0 * scalar_speeds**2).tolist()
    payload["yaw_torque_nm"] = [0.0] * 401

    response = client.post("/api/v1/identification/quadrotor-motors", json=payload)

    assert response.status_code == 422
    assert "yaw torque excitation is insufficient" in response.json()["detail"]


def test_quadrotor_motor_identification_rejects_wrong_yaw_sensor_sign():
    payload = make_motor_dataset()
    payload["yaw_torque_nm"] = [-value for value in payload["yaw_torque_nm"]]

    response = client.post("/api/v1/identification/quadrotor-motors", json=payload)

    assert response.status_code == 422
    assert "must be positive" in response.json()["detail"]


def test_quadrotor_motor_identification_rejects_non_normalized_commands():
    payload = make_motor_dataset()
    payload["motor_commands"][0][0] = 1.1

    response = client.post("/api/v1/identification/quadrotor-motors", json=payload)

    assert response.status_code == 422



def test_quadrotor_motor_iv_reduces_errors_in_variables_bias_with_noisy_rpm():
    payload = make_motor_dataset(
        noise_ratio=0.0005,
        rpm_measurement_noise_ratio=0.03,
    )
    ols_response = client.post(
        "/api/v1/identification/quadrotor-motors",
        json=payload,
    )
    payload["estimator"] = "iv"
    iv_response = client.post(
        "/api/v1/identification/quadrotor-motors",
        json=payload,
    )

    assert ols_response.status_code == 200
    assert iv_response.status_code == 200
    ols = ols_response.json()
    iv = iv_response.json()
    assert iv["estimator"] == "iv"
    assert iv["iv_reliable"] is True
    assert iv["iv_parameters"] is not None
    assert iv["iv_instrument_strength"]["motor_time_constant_first_stage_f"] >= 10
    assert iv["iv_instrument_strength"]["thrust_first_stage_f"] >= 10
    assert iv["iv_instrument_strength"]["yaw_torque_first_stage_f"] >= 10

    for parameter in (
        "thrust_coefficient_n_per_rad_s2",
        "torque_coefficient_nm_per_rad_s2",
        "motor_time_constant_s",
    ):
        true_value = {
            "thrust_coefficient_n_per_rad_s2": 8.5e-6,
            "torque_coefficient_nm_per_rad_s2": 1.6e-7,
            "motor_time_constant_s": 0.04,
        }[parameter]
        ols_error = abs(ols["ols_parameters"][parameter] / true_value - 1.0)
        iv_error = abs(iv["iv_parameters"][parameter] / true_value - 1.0)
        assert iv_error < ols_error
        assert abs(iv[parameter] - iv["iv_parameters"][parameter]) < 1e-15


def test_quadrotor_motor_identification_reports_iv_comparison_when_ols_selected():
    payload = make_motor_dataset(noise_ratio=0.001)
    response = client.post(
        "/api/v1/identification/quadrotor-motors",
        json=payload,
    )

    assert response.status_code == 200
    body = response.json()
    assert body["estimator"] == "ols"
    assert body["ols_parameters"]["thrust_coefficient_n_per_rad_s2"] == body["thrust_coefficient_n_per_rad_s2"]
    assert body["iv_parameters"] is not None
    assert body["iv_instrument_strength"]["burn_in_samples"] > 0



def make_validation_payload(datasets, max_parameter_drift_percent=10.0):
    return {
        "reference_run_id": "CAL-REFERENCE-001",
        "reference_parameters": {
            "thrust_coefficient_n_per_rad_s2": 8.5e-6,
            "torque_coefficient_nm_per_rad_s2": 1.6e-7,
            "motor_time_constant_s": 0.04,
            "max_motor_speed_rad_s": 900.0,
            "thrust_sensor_bias_n": 0.0,
            "yaw_torque_sensor_bias_nm": 0.0,
        },
        "datasets": datasets,
        "max_parameter_drift_percent": max_parameter_drift_percent,
    }


def validation_dataset(run_id, data, label="nominal", voltage=16.0, temperature=25.0, payload=0.0):
    return {
        "run_id": run_id,
        "condition": {
            "label": label,
            "battery_voltage_v": voltage,
            "motor_temperature_c": temperature,
            "payload_mass_kg": payload,
            "propeller_id": "test-5x3",
        },
        "data": data,
    }


def test_quadrotor_motor_validation_uses_independent_holdout_run_without_refitting_reference():
    holdout = make_motor_dataset(seed=202, noise_ratio=0.0)
    payload = make_validation_payload([
        validation_dataset("HOLDOUT-202", holdout),
    ])

    response = client.post(
        "/api/v1/identification/quadrotor-motors/validate",
        json=payload,
    )

    assert response.status_code == 200
    body = response.json()
    result = body["results"][0]
    assert body["reference_run_id"] == "CAL-REFERENCE-001"
    assert result["assessment"] == "parameter_drift_within_limit"
    assert result["estimated_parameters"] is not None
    assert abs(result["parameter_drift_percent"]["thrust_coefficient_percent"]) < 1e-6
    assert abs(result["parameter_drift_percent"]["torque_coefficient_percent"]) < 1e-6
    assert abs(result["parameter_drift_percent"]["motor_time_constant_percent"]) < 1e-6
    assert result["reference_prediction_metrics"]["motor_speed"]["rmse"] < 1e-8
    assert result["reference_prediction_metrics"]["thrust"]["rmse"] < 1e-8
    assert result["reference_prediction_metrics"]["yaw_torque"]["rmse"] < 1e-9


def test_quadrotor_motor_validation_detects_parameter_drift_across_operating_conditions():
    changed_condition = make_motor_dataset(
        seed=303,
        noise_ratio=0.0,
        kf=8.5e-6 * 1.15,
        km=1.6e-7 * 0.86,
        tau=0.04 * 1.20,
        max_speed=810.0,
    )
    payload = make_validation_payload([
        validation_dataset(
            "HOT-HIGH-PAYLOAD-303",
            changed_condition,
            label="hot / high payload",
            voltage=14.2,
            temperature=78.0,
            payload=1.8,
        ),
    ])

    response = client.post(
        "/api/v1/identification/quadrotor-motors/validate",
        json=payload,
    )

    assert response.status_code == 200
    result = response.json()["results"][0]
    assert result["assessment"] == "parameter_drift_exceeds_limit"
    assert abs(result["parameter_drift_percent"]["max_motor_speed_percent"] + 10.0) < 1e-5
    assert abs(result["parameter_drift_percent"]["thrust_coefficient_percent"] - 15.0) < 1e-5
    assert abs(result["parameter_drift_percent"]["torque_coefficient_percent"] + 14.0) < 1e-5
    assert abs(result["parameter_drift_percent"]["motor_time_constant_percent"] - 20.0) < 1e-5
    assert result["reference_prediction_metrics"]["thrust"]["rmse"] > 0
    assert result["warnings"]


def test_quadrotor_motor_validation_rejects_reusing_reference_run_id():
    payload = make_validation_payload([
        validation_dataset("CAL-REFERENCE-001", make_motor_dataset(seed=404)),
    ])

    response = client.post(
        "/api/v1/identification/quadrotor-motors/validate",
        json=payload,
    )

    assert response.status_code == 422
    assert "independent of the reference" in str(response.json()["detail"])


def test_quadrotor_motor_validation_rejects_duplicate_holdout_run_ids():
    data = make_motor_dataset(seed=505)
    payload = make_validation_payload([
        validation_dataset("HOLDOUT-DUPLICATE", data),
        validation_dataset("HOLDOUT-DUPLICATE", make_motor_dataset(seed=506)),
    ])

    response = client.post(
        "/api/v1/identification/quadrotor-motors/validate",
        json=payload,
    )

    assert response.status_code == 422
    assert "unique run ID" in str(response.json()["detail"])
