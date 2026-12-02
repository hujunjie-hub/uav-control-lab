#!/usr/bin/env python3
"""Reproducible SLSQP NMPC baseline benchmark.

Run from the backend directory:
    python scripts/benchmark_nmpc_slsqp.py --repeats 3 --horizons 4,8,12,15

The warm-start case repeats the same initial-value problem using the previous feasible
control sequence as its initial guess. It is not a closed-loop timing guarantee.
"""

from __future__ import annotations

import argparse
import csv
import json
import statistics
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np

BACKEND_ROOT = Path(__file__).resolve().parents[1]
REPOSITORY_ROOT = BACKEND_ROOT.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.routers.nmpc import solve_quadrotor_nmpc  # noqa: E402
from app.schemas import QuadrotorNMPCRequest  # noqa: E402


def parse_horizons(value: str) -> list[int]:
    horizons = [int(part.strip()) for part in value.split(",") if part.strip()]
    if not horizons or any(horizon < 4 or horizon > 15 for horizon in horizons):
        raise argparse.ArgumentTypeError("horizons must be comma-separated integers from 4 to 15")
    return sorted(set(horizons))


def summarize(records: list[dict[str, Any]]) -> dict[str, Any]:
    elapsed = [float(record["solver_time_ms"]) for record in records]
    feasible = [record for record in records if record["control_authorized"]]
    iterations = [int(record["iterations"]) for record in records]
    residuals = [
        float(record["dynamics_max_residual"])
        for record in feasible
        if record["dynamics_max_residual"] is not None
    ]
    wall_times = [float(record["wall_time_ms"]) for record in records]
    deadline_misses = [record for record in records if record.get("deadline_missed", False)]
    authorized_after_deadline = [
        record for record in deadline_misses if record["control_authorized"]
    ]
    return {
        "runs": len(records),
        "feasible_runs": len(feasible),
        "feasible_rate": len(feasible) / len(records) if records else 0.0,
        "timeout_runs": sum(bool(record["solver_deadline_reached"]) for record in records),
        "deadline_miss_runs": len(deadline_misses),
        "deadline_miss_rate": len(deadline_misses) / len(records) if records else 0.0,
        "authorized_after_deadline_runs": len(authorized_after_deadline),
        "median_solver_time_ms": statistics.median(elapsed) if elapsed else None,
        "p95_solver_time_ms": float(np.percentile(elapsed, 95)) if elapsed else None,
        "median_wall_time_ms": statistics.median(wall_times) if wall_times else None,
        "p95_wall_time_ms": float(np.percentile(wall_times, 95)) if wall_times else None,
        "median_iterations": statistics.median(iterations) if iterations else None,
        "max_feasible_dynamics_residual": max(residuals) if residuals else None,
    }


def effective_time_limit(requested_s: float, sample_time_s: float, enforce_sample_deadline: bool) -> float:
    return min(requested_s, sample_time_s) if enforce_sample_deadline else requested_s


def run_case(
    *,
    horizon: int,
    target_distance_m: float,
    repeats: int,
    sample_time_s: float,
    time_limit_s: float,
    max_iterations: int,
    use_warm_start: bool,
) -> list[dict[str, Any]]:
    records: list[dict[str, Any]] = []
    warm_start: list[list[float]] | None = None

    for repeat in range(repeats):
        request = QuadrotorNMPCRequest(
            horizon=horizon,
            sample_time_s=sample_time_s,
            time_limit_s=time_limit_s,
            max_iterations=max_iterations,
            target_position_ned_m=[target_distance_m, 0.0, 0.0],
            warm_start_motor_commands=warm_start if use_warm_start else None,
        )
        started = time.perf_counter()
        try:
            response = solve_quadrotor_nmpc(request)
            wall_time_ms = (time.perf_counter() - started) * 1000.0
            record = {
                "horizon": horizon,
                "target_distance_m": target_distance_m,
                "mode": "warm_same_problem" if use_warm_start else "cold",
                "repeat": repeat + 1,
                "control_period_ms": sample_time_s * 1000.0,
                "time_budget_ms": time_limit_s * 1000.0,
                "status": response.status,
                "control_authorized": response.control_authorized,
                "solver_deadline_reached": response.solver_deadline_reached,
                "solver_time_ms": response.solver_time_ms,
                "wall_time_ms": wall_time_ms,
                "iterations": response.iterations,
                "objective": response.objective,
                "dynamics_max_residual": response.dynamics_max_residual,
                "decision_bound_max_violation": response.decision_bound_max_violation,
                "active_constraints": response.active_constraints,
                "solver_message": response.solver_message,
                "deadline_missed": wall_time_ms > sample_time_s * 1000.0,
                "authorized_after_deadline": bool(
                    response.control_authorized and wall_time_ms > sample_time_s * 1000.0
                ),
            }
            if use_warm_start and response.control_authorized and response.control_sequence:
                warm_start = response.control_sequence
        except Exception as error:  # benchmark must preserve failed runs as data
            wall_time_ms = (time.perf_counter() - started) * 1000.0
            record = {
                "horizon": horizon,
                "target_distance_m": target_distance_m,
                "mode": "warm_same_problem" if use_warm_start else "cold",
                "repeat": repeat + 1,
                "control_period_ms": sample_time_s * 1000.0,
                "time_budget_ms": time_limit_s * 1000.0,
                "status": "request_or_solver_error",
                "control_authorized": False,
                "solver_deadline_reached": False,
                "solver_time_ms": wall_time_ms,
                "wall_time_ms": wall_time_ms,
                "iterations": 0,
                "objective": None,
                "dynamics_max_residual": None,
                "decision_bound_max_violation": None,
                "active_constraints": [],
                "solver_message": str(error),
                "deadline_missed": wall_time_ms > sample_time_s * 1000.0,
                "authorized_after_deadline": False,
            }
        records.append(record)

    return records


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repeats", type=int, default=3)
    parser.add_argument("--horizons", type=parse_horizons, default=parse_horizons("4,8,12,15"))
    parser.add_argument("--targets", type=str, default="0.5,1.0")
    parser.add_argument("--sample-time", type=float, default=0.01)
    parser.add_argument("--time-limit", type=float, default=1.0)
    parser.add_argument(
        "--enforce-sample-deadline",
        action="store_true",
        help="set the solver's soft deadline to the control sample period",
    )
    parser.add_argument("--max-iterations", type=int, default=20)
    parser.add_argument("--output-dir", type=Path, default=REPOSITORY_ROOT / "artifacts" / "nmpc-benchmarks")
    args = parser.parse_args()

    if args.repeats < 1 or args.repeats > 20:
        parser.error("--repeats must be between 1 and 20")
    if not 0.0 < args.sample_time <= 0.02:
        parser.error("--sample-time must be in (0, 0.02]")
    if not 0.001 < args.time_limit <= 5.0:
        parser.error("--time-limit must be in (0.001, 5]")
    if not 5 <= args.max_iterations <= 150:
        parser.error("--max-iterations must be between 5 and 150")

    try:
        targets = [float(part.strip()) for part in args.targets.split(",") if part.strip()]
    except ValueError as error:
        parser.error(f"invalid --targets: {error}")
    if not targets or any(not np.isfinite(target) or not 0.0 < target <= 5.0 for target in targets):
        parser.error("--targets must be comma-separated distances in (0, 5] metres")

    effective_time_limit_s = effective_time_limit(
        args.time_limit,
        args.sample_time,
        args.enforce_sample_deadline,
    )
    all_records: list[dict[str, Any]] = []
    summaries: list[dict[str, Any]] = []
    for horizon in args.horizons:
        for target in targets:
            for warm_start in (False, True):
                records = run_case(
                    horizon=horizon,
                    target_distance_m=target,
                    repeats=args.repeats,
                    sample_time_s=args.sample_time,
                    time_limit_s=effective_time_limit_s,
                    max_iterations=args.max_iterations,
                    use_warm_start=warm_start,
                )
                all_records.extend(records)
                summaries.append({
                    "horizon": horizon,
                    "target_distance_m": target,
                    "mode": "warm_same_problem" if warm_start else "cold",
                    **summarize(records),
                })

    args.output_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    json_path = args.output_dir / f"slsqp-baseline-{stamp}.json"
    csv_path = args.output_dir / f"slsqp-baseline-{stamp}.csv"
    report = {
        "created_at_utc": datetime.now(timezone.utc).isoformat(),
        "solver": "SciPy SLSQP / RK4 multiple shooting",
        "environment_note": "Record CPU, OS, Python, NumPy, and SciPy versions alongside comparisons.",
        "configuration": {
            "repeats": args.repeats,
            "horizons": args.horizons,
            "targets_m": targets,
            "sample_time_s": args.sample_time,
            "requested_time_limit_s": args.time_limit,
            "effective_time_limit_s": effective_time_limit_s,
            "enforce_sample_deadline": args.enforce_sample_deadline,
            "max_iterations": args.max_iterations,
        },
        "summary": summaries,
        "runs": all_records,
    }
    json_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    with csv_path.open("w", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(all_records[0].keys()))
        writer.writeheader()
        writer.writerows(all_records)

    print(json.dumps({
        "json": str(json_path),
        "csv": str(csv_path),
        "summary": summaries,
    }, indent=2))


if __name__ == "__main__":
    main()
