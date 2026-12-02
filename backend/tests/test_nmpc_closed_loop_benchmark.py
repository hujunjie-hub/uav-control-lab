import pytest

from scripts.benchmark_nmpc_closed_loop import (
    effective_time_limit,
    summarize_cycles,
)


def test_closed_loop_benchmark_applies_strict_sample_period_budget():
    assert effective_time_limit(1.0, 0.005, True) == 0.005
    assert effective_time_limit(0.02, 0.01, True) == 0.01
    assert effective_time_limit(1.0, 0.01, False) == 1.0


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
