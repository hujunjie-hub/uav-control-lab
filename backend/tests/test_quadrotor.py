import math

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def default_payload():
    hover_command = math.sqrt(1.5 * 9.80665 / (4 * 8.5e-6)) / 900.0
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
        "duration_s": 2.0,
        "motor_commands": [hover_command] * 4,
    }


def test_quadrotor_hover_is_equilibrium_with_hover_motor_command():
    response = client.post("/api/v1/quadrotor/simulate", json=default_payload())

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "completed"
    assert body["integration_method"] == "RK4"
    assert body["coordinate_convention"] == "NED world / FRD body"
    assert body["hover_feasible"] is True
    assert abs(body["thrust_to_weight_ratio"] - 1.0) > 0.0
    assert len(body["trace"]) == 201
    assert body["integration_steps"] == 200
    assert max(abs(value) for value in body["final_position_ned_m"]) < 1e-8
    assert max(abs(value) for value in body["final_velocity_ned_m_s"]) < 1e-8
    assert max(abs(value) for value in body["final_attitude_euler_deg"]) < 1e-8


def test_x_layout_motor_differential_produces_expected_roll_direction():
    payload = default_payload()
    payload["duration_s"] = 0.5
    hover = payload["motor_commands"][0]
    payload["motor_commands"] = [min(1.0, hover + 0.05), min(1.0, hover + 0.05),
                                 max(0.0, hover - 0.05), max(0.0, hover - 0.05)]

    response = client.post("/api/v1/quadrotor/simulate", json=payload)

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "completed"
    assert body["final_attitude_euler_deg"][0] < -0.1
    assert body["peak_tilt_deg"] > 0.1


def test_initial_pitch_rotates_body_thrust_into_negative_north_acceleration():
    payload = default_payload()
    payload["duration_s"] = 0.5
    payload["initial_euler_deg"] = [0.0, 10.0, 0.0]

    response = client.post("/api/v1/quadrotor/simulate", json=payload)

    assert response.status_code == 200
    assert response.json()["final_position_ned_m"][0] < 0.0


def test_quadrotor_rejects_motor_commands_outside_normalized_range():
    payload = default_payload()
    payload["motor_commands"] = [0.7, 0.7, 1.1, 0.7]

    response = client.post("/api/v1/quadrotor/simulate", json=payload)

    assert response.status_code == 422


def test_quadrotor_reports_when_maximum_thrust_cannot_hover():
    payload = default_payload()
    payload["mass_kg"] = 10.0

    response = client.post("/api/v1/quadrotor/simulate", json=payload)

    assert response.status_code == 200
    body = response.json()
    assert body["hover_feasible"] is False
    assert body["hover_motor_command"] > 1.0
    assert body["thrust_to_weight_ratio"] < 1.0


def test_opposite_rotor_spin_groups_generate_yaw_reaction_torque():
    payload = default_payload()
    payload["duration_s"] = 0.5
    hover = payload["motor_commands"][0]
    payload["motor_commands"] = [min(1.0, hover + 0.05), max(0.0, hover - 0.05),
                                 min(1.0, hover + 0.05), max(0.0, hover - 0.05)]

    response = client.post("/api/v1/quadrotor/simulate", json=payload)

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "completed"
    assert body["final_attitude_euler_deg"][2] < -0.1


def test_motor_command_change_occurs_at_exact_requested_time():
    payload = default_payload()
    payload["duration_s"] = 0.5
    payload["motor_command_change_time_s"] = 0.253
    hover = payload["motor_commands"][0]
    payload["motor_commands"] = [min(1.0, hover + 0.05), min(1.0, hover + 0.05),
                                 max(0.0, hover - 0.05), max(0.0, hover - 0.05)]

    response = client.post("/api/v1/quadrotor/simulate", json=payload)

    assert response.status_code == 200
    body = response.json()
    change_sample = next(sample for sample in body["trace"] if abs(sample["time_s"] - 0.253) < 1e-9)
    assert max(abs(value) for value in change_sample["attitude_euler_deg"]) < 1e-8
    assert body["final_attitude_euler_deg"][0] < -0.05
    assert body["motor_command_change_time_s"] == 0.253


def test_constant_external_north_force_accelerates_northward():
    payload = default_payload()
    payload["duration_s"] = 0.5
    payload["external_force_ned_n"] = [1.0, 0.0, 0.0]

    response = client.post("/api/v1/quadrotor/simulate", json=payload)

    assert response.status_code == 200
    body = response.json()
    assert body["final_position_ned_m"][0] > 0.0
    assert body["external_force_ned_n"] == [1.0, 0.0, 0.0]


def test_motor_command_change_time_cannot_exceed_duration():
    payload = default_payload()
    payload["motor_command_change_time_s"] = 2.5

    response = client.post("/api/v1/quadrotor/simulate", json=payload)

    assert response.status_code == 422


def test_simulator_accepts_explicit_initial_motor_speeds_for_receding_horizon_sil():
    payload = default_payload()
    payload["sample_time_s"] = 0.01
    payload["duration_s"] = 0.01
    payload["initial_motor_speed_rad_s"] = [320.0, 330.0, 340.0, 350.0]

    response = client.post("/api/v1/quadrotor/simulate", json=payload)

    assert response.status_code == 200
    body = response.json()
    assert body["integration_steps"] == 1
    assert body["trace"][0]["motor_speed_rad_s"] == [320.0, 330.0, 340.0, 350.0]
    assert body["trace"][1]["motor_speed_rad_s"][0] > 320.0
    assert len(body["trace"]) == 2


def test_simulator_rejects_invalid_explicit_initial_motor_speeds():
    payload = default_payload()
    payload["initial_motor_speed_rad_s"] = [320.0, -1.0, 340.0, 350.0]

    response = client.post("/api/v1/quadrotor/simulate", json=payload)

    assert response.status_code == 422


def test_rk4_motor_lag_error_reduces_at_fourth_order_when_step_halves():
    def integration_error(sample_time: float) -> float:
        payload = default_payload()
        payload.update({
            "sample_time_s": sample_time,
            "duration_s": 0.2,
            "motor_time_constant_s": 0.04,
            "motor_commands": [0.8] * 4,
            "initial_motor_speed_rad_s": [300.0] * 4,
        })
        response = client.post("/api/v1/quadrotor/simulate", json=payload)

        assert response.status_code == 200
        assert response.json()["status"] == "completed"
        final_speed = response.json()["trace"][-1]["motor_speed_rad_s"][0]
        target_speed = 0.8 * payload["max_motor_speed_rad_s"]
        exact_speed = target_speed + (300.0 - target_speed) * math.exp(
            -payload["duration_s"] / payload["motor_time_constant_s"]
        )
        return abs(final_speed - exact_speed)

    coarse_error = integration_error(0.01)
    fine_error = integration_error(0.005)

    assert 0.0 < fine_error < coarse_error
    observed_order = math.log2(coarse_error / fine_error)
    assert 3.8 < observed_order < 4.4
