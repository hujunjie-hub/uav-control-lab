import argparse

import pytest

from scripts.benchmark_nmpc_slsqp import parse_horizons, summarize


def test_parse_horizons_sorts_and_deduplicates_values():
    assert parse_horizons("12,4,8,8") == [4, 8, 12]


def test_parse_horizons_rejects_out_of_range_values():
    with pytest.raises(argparse.ArgumentTypeError):
        parse_horizons("3,16")


def test_benchmark_summary_preserves_feasibility_and_tail_latency():
    summary = summarize([
        {
            "solver_time_ms": 10.0,
            "control_authorized": True,
            "iterations": 5,
            "solver_deadline_reached": False,
            "dynamics_max_residual": 1e-5,
            "wall_time_ms": 12.0,
            "deadline_missed": True,
        },
        {
            "solver_time_ms": 20.0,
            "control_authorized": False,
            "iterations": 7,
            "solver_deadline_reached": True,
            "dynamics_max_residual": None,
            "wall_time_ms": 20.0,
            "deadline_missed": True,
        },
        {
            "solver_time_ms": 30.0,
            "control_authorized": True,
            "iterations": 6,
            "solver_deadline_reached": False,
            "dynamics_max_residual": 2e-5,
            "wall_time_ms": 8.0,
            "deadline_missed": False,
        },
    ])

    assert summary["runs"] == 3
    assert summary["feasible_runs"] == 2
    assert summary["feasible_rate"] == pytest.approx(2 / 3)
    assert summary["timeout_runs"] == 1
    assert summary["deadline_miss_runs"] == 2
    assert summary["deadline_miss_rate"] == pytest.approx(2 / 3)
    assert summary["authorized_after_deadline_runs"] == 1
    assert summary["median_wall_time_ms"] == 12.0
    assert summary["median_solver_time_ms"] == 20.0
    assert summary["median_iterations"] == 6
    assert summary["max_feasible_dynamics_residual"] == 2e-5
