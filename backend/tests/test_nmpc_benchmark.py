import argparse
from types import SimpleNamespace

import pytest

import scripts.benchmark_nmpc_slsqp as benchmark
from scripts.benchmark_nmpc_slsqp import effective_time_limit, parse_horizons, summarize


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



def test_sample_deadline_can_be_enforced_without_changing_requested_budget():
    assert effective_time_limit(1.0, 0.005, True) == 0.005
    assert effective_time_limit(0.02, 0.01, True) == 0.01
    assert effective_time_limit(1.0, 0.01, False) == 1.0


def test_benchmark_marks_a_feasible_result_that_missed_the_control_period(monkeypatch):
    response = SimpleNamespace(
        status="optimal",
        control_authorized=True,
        solver_deadline_reached=False,
        solver_time_ms=18.0,
        iterations=12,
        objective=1.2,
        dynamics_max_residual=1e-5,
        decision_bound_max_violation=0.0,
        active_constraints=[],
        solver_message="success",
        control_sequence=[],
    )
    monkeypatch.setattr(benchmark, "solve_quadrotor_nmpc", lambda _request: response)
    ticks = iter([100.0, 100.018])
    monkeypatch.setattr(
        benchmark,
        "time",
        SimpleNamespace(perf_counter=lambda: next(ticks)),
    )

    record = benchmark.run_case(
        horizon=4,
        target_distance_m=0.5,
        repeats=1,
        sample_time_s=0.01,
        time_limit_s=1.0,
        max_iterations=20,
        use_warm_start=False,
    )[0]

    assert record["control_authorized"] is True
    assert record["control_period_ms"] == 10.0
    assert record["deadline_missed"] is True
    assert record["authorized_after_deadline"] is True
