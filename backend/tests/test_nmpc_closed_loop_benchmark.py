from types import SimpleNamespace

import pytest
import numpy as np

import scripts.benchmark_nmpc_closed_loop as benchmark
from scripts.benchmark_nmpc_closed_loop import effective_time_limit, summarize_cycles


def test_closed_loop_benchmark_applies_strict_sample_period_budget():
    assert effective_time_limit(1.0, 0.005, True) == 0.005
    assert effective_time_limit(0.02, 0.01, True) == 0.01
    assert effective_time_limit(1.0, 0.01, False) == 1.0


def test_closed_loop_summary_includes_prediction_error_and_warm_start_usage():
    summary = summarize_cycles([
        {
            "solver_time_ms": 8.0,
            "control_authorized": True,
            "deadline_missed": False,
            "authorized_after_deadline": False,
            "dynamics_max_residual": 1e-5,
            "iterations": 8,
            "warm_start_used": False,
            "position_prediction_error_ned_m": [0.03, 0.04, 0.0],
        },
        {
            "solver_time_ms": 6.0,
            "control_authorized": True,
            "deadline_missed": False,
            "authorized_after_deadline": False,
            "dynamics_max_residual": 2e-5,
            "iterations": 5,
            "warm_start_used": True,
            "position_prediction_error_ned_m": [0.0, 0.0, 0.1],
        },
    ])

    assert summary["mean_iterations"] == pytest.approx(6.5)
    assert summary["warm_start_cycles"] == 1
    assert summary["position_prediction_rmse_m"] == pytest.approx(np.sqrt((0.05 ** 2 + 0.1 ** 2) / 2))
    assert summary["position_prediction_max_error_m"] == pytest.approx(0.1)


def test_closed_loop_run_case_passes_cold_or_warm_mode_to_sil(monkeypatch):
    requests = []
    response = SimpleNamespace(
        trace=[],
        status="completed",
        steps_requested=2,
        steps_completed=2,
        solver_failures=0,
        total_solver_time_ms=0.0,
        final_position_error_ned_m=[0.0, 0.0, 0.0],
        message="completed",
    )
    monkeypatch.setattr(
        benchmark,
        "run_quadrotor_sil_rollout",
        lambda request: (requests.append(request) or response),
    )

    run, cycles = benchmark.run_case(
        horizon=4,
        target_distance_m=0.5,
        sample_time_s=0.01,
        time_limit_s=1.0,
        max_iterations=20,
        steps=2,
        random_seed=42,
        use_warm_start=False,
    )

    assert requests[0].use_warm_start is False
    assert run["mode"] == "cold_start"
    assert cycles == []


def test_closed_loop_summary_reports_late_authorized_cycles_and_tail_latency():
    summary = summarize_cycles([
        {
            "solver_time_ms": 8.0,
            "control_authorized": True,
            "deadline_missed": False,
            "authorized_after_deadline": False,
            "dynamics_max_residual": 1e-5,
        },
        {
            "solver_time_ms": 14.0,
            "control_authorized": True,
            "deadline_missed": True,
            "authorized_after_deadline": True,
            "dynamics_max_residual": 2e-5,
        },
        {
            "solver_time_ms": 22.0,
            "control_authorized": False,
            "deadline_missed": True,
            "authorized_after_deadline": False,
            "dynamics_max_residual": None,
        },
    ])

    assert summary["cycles_attempted"] == 3
    assert summary["authorized_cycles"] == 2
    assert summary["authorization_rate"] == pytest.approx(2 / 3)
    assert summary["deadline_miss_cycles"] == 2
    assert summary["deadline_miss_rate"] == pytest.approx(2 / 3)
    assert summary["authorized_after_deadline_cycles"] == 1
    assert summary["median_solver_time_ms"] == 14.0
    assert summary["p95_solver_time_ms"] == pytest.approx(21.2)
    assert summary["max_solver_time_ms"] == 22.0
    assert summary["max_authorized_dynamics_residual"] == 2e-5



def test_closed_loop_benchmark_preserves_each_sil_cycle(monkeypatch):
    samples = [
        SimpleNamespace(
            step=1,
            time_s=0.01,
            solver_status="optimal",
            solver_time_ms=8.0,
            control_authorized=True,
            dynamics_max_residual=1e-5,
            decision_bound_max_violation=0.0,
            actual_position_ned_m=[0.01, 0.0, 0.0],
            measured_position_ned_m=[0.011, 0.0, 0.0],
            first_motor_commands=[0.731] * 4,
        ),
        SimpleNamespace(
            step=2,
            time_s=0.02,
            solver_status="optimal",
            solver_time_ms=13.0,
            control_authorized=True,
            dynamics_max_residual=2e-5,
            decision_bound_max_violation=0.0,
            actual_position_ned_m=[0.02, 0.0, 0.0],
            measured_position_ned_m=[0.021, 0.0, 0.0],
            first_motor_commands=[0.732] * 4,
        ),
    ]
    response = SimpleNamespace(
        trace=samples,
        status="completed",
        steps_requested=2,
        steps_completed=2,
        solver_failures=0,
        total_solver_time_ms=21.0,
        final_position_error_ned_m=[0.48, 0.0, 0.0],
        message="completed",
    )
    monkeypatch.setattr(benchmark, "run_quadrotor_sil_rollout", lambda _request: response)

    run, cycles = benchmark.run_case(
        horizon=4,
        target_distance_m=0.5,
        sample_time_s=0.01,
        time_limit_s=1.0,
        max_iterations=20,
        steps=2,
        random_seed=42,
    )

    assert run["status"] == "completed"
    assert run["steps_completed"] == 2
    assert len(cycles) == 2
    assert cycles[0]["deadline_missed"] is False
    assert cycles[1]["deadline_missed"] is True
    assert cycles[1]["authorized_after_deadline"] is True
