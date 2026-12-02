#!/usr/bin/env python3
"""Closed-loop NMPC timing benchmark using the six-degree-of-freedom SIL rollout.

Run from the backend directory:
    python scripts/benchmark_nmpc_closed_loop.py --sample-time 0.01 --horizons 4,8,12
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import platform
import statistics
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import scipy

BACKEND_ROOT = Path(__file__).resolve().parents[1]
REPOSITORY_ROOT = BACKEND_ROOT.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.routers.nmpc import run_quadrotor_sil_rollout  # noqa: E402
from app.schemas import QuadrotorNMPCRequest, QuadrotorSILRolloutRequest  # noqa: E402


def parse_horizons(value: str) -> list[int]:
    horizons = [int(part.strip()) for part in value.split(",") if part.strip()]
    if not horizons or any(horizon < 4 or horizon > 15 for horizon in horizons):
        raise argparse.ArgumentTypeError("horizons must be comma-separated integers from 4 to 15")
    return sorted(set(horizons))


def effective_time_limit(requested_s: float, sample_time_s: float, strict: bool) -> float:
    return min(requested_s, sample_time_s) if strict else requested_s


def collect_environment() -> dict[str, Any]:
    return {
        "platform": platform.platform(),
        "machine": platform.machine(),
        "processor": platform.processor() or "unreported",
        "cpu_count": os.cpu_count(),
        "python_version": platform.python_version(),
        "numpy_version": np.__version__,
        "scipy_version": scipy.__version__,
    }


def run_case(
    *,
    horizon: int,
    target_distance_m: float,
    sample_time_s: float,
    time_limit_s: float,
    max_iterations: int,
    steps: int,
    random_seed: int,
    use_warm_start: bool = True,
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    mode = "warm_start" if use_warm_start else "cold_start"
    controller = QuadrotorNMPCRequest(
        horizon=horizon,
        sample_time_s=sample_time_s,
        time_limit_s=time_limit_s,
        max_iterations=max_iterations,
        target_position_ned_m=[target_distance_m, 0.0, 0.0],
        warm_start_motor_commands=None,
    )
    request = QuadrotorSILRolloutRequest(
        controller=controller,
        steps=steps,
        random_seed=random_seed,
        use_warm_start=use_warm_start,
    )

    started = time.perf_counter()
    try:
        response = run_quadrotor_sil_rollout(request)
        wall_time_ms = (time.perf_counter() - started) * 1000.0
        cycle_records = []
        for sample in response.trace:
            missed = sample.solver_time_ms > sample_time_s * 1000.0
            cycle_records.append({
                "horizon": horizon,
                "mode": mode,
                "target_distance_m": target_distance_m,
                "sample_time_s": sample_time_s,
                "control_period_ms": sample_time_s * 1000.0,
                "time_budget_ms": time_limit_s * 1000.0,
                "random_seed": random_seed,
                "step": sample.step,
                "time_s": sample.time_s,
                "solver_status": sample.solver_status,
                "solver_time_ms": sample.solver_time_ms,
                "iterations": getattr(sample, "iterations", 0),
                "warm_start_used": getattr(sample, "warm_start_used", False),
                "deadline_missed": missed,
                "control_authorized": sample.control_authorized,
                "authorized_after_deadline": bool(sample.control_authorized and missed),
                "dynamics_max_residual": sample.dynamics_max_residual,
                "decision_bound_max_violation": sample.decision_bound_max_violation,
                "actual_position_ned_m": sample.actual_position_ned_m,
                "measured_position_ned_m": sample.measured_position_ned_m,
                "predicted_position_ned_m": getattr(sample, "predicted_position_ned_m", None),
                "position_prediction_error_ned_m": getattr(sample, "position_prediction_error_ned_m", None),
                "predicted_velocity_ned_m_s": getattr(sample, "predicted_velocity_ned_m_s", None),
                "velocity_prediction_error_ned_m_s": getattr(sample, "velocity_prediction_error_ned_m_s", None),
                "first_motor_commands": sample.first_motor_commands,
            })
        run_record = {
            "horizon": horizon,
            "mode": mode,
            "target_distance_m": target_distance_m,
            "sample_time_s": sample_time_s,
            "time_budget_s": time_limit_s,
            "random_seed": random_seed,
            "status": response.status,
            "steps_requested": response.steps_requested,
            "steps_completed": response.steps_completed,
            "solver_failures": response.solver_failures,
            "total_solver_time_ms": response.total_solver_time_ms,
            "rollout_wall_time_ms": wall_time_ms,
            "mean_solver_time_ms": getattr(response, "mean_solver_time_ms", None),
            "mean_solver_iterations": getattr(response, "mean_solver_iterations", None),
            "warm_start_cycles": getattr(response, "warm_start_cycles", 0),
            "position_prediction_rmse_m": getattr(response, "position_prediction_rmse_m", None),
            "position_prediction_max_error_m": getattr(response, "position_prediction_max_error_m", None),
            "final_position_error_ned_m": response.final_position_error_ned_m,
            "message": response.message,
        }
        return run_record, cycle_records
    except Exception as error:  # preserve failed attempts as benchmark data
        wall_time_ms = (time.perf_counter() - started) * 1000.0
        run_record = {
            "horizon": horizon,
            "mode": mode,
            "target_distance_m": target_distance_m,
            "sample_time_s": sample_time_s,
            "time_budget_s": time_limit_s,
            "random_seed": random_seed,
            "status": "request_or_rollout_error",
            "steps_requested": steps,
            "steps_completed": 0,
            "solver_failures": 1,
            "total_solver_time_ms": wall_time_ms,
            "rollout_wall_time_ms": wall_time_ms,
            "mean_solver_time_ms": None,
            "mean_solver_iterations": None,
            "warm_start_cycles": 0,
            "position_prediction_rmse_m": None,
            "position_prediction_max_error_m": None,
            "final_position_error_ned_m": None,
            "message": str(error),
        }
        return run_record, [{
            "horizon": horizon,
            "mode": mode,
            "target_distance_m": target_distance_m,
            "sample_time_s": sample_time_s,
            "control_period_ms": sample_time_s * 1000.0,
            "time_budget_ms": time_limit_s * 1000.0,
            "random_seed": random_seed,
            "step": 0,
            "time_s": 0.0,
            "solver_status": "request_or_rollout_error",
            "solver_time_ms": wall_time_ms,
            "iterations": 0,
            "warm_start_used": False,
            "deadline_missed": wall_time_ms > sample_time_s * 1000.0,
            "control_authorized": False,
            "authorized_after_deadline": False,
            "dynamics_max_residual": None,
            "decision_bound_max_violation": None,
            "actual_position_ned_m": None,
            "measured_position_ned_m": None,
            "predicted_position_ned_m": None,
            "position_prediction_error_ned_m": None,
            "predicted_velocity_ned_m_s": None,
            "velocity_prediction_error_ned_m_s": None,
            "first_motor_commands": None,
        }]


def summarize_cycles(records: list[dict[str, Any]]) -> dict[str, Any]:
    times = [float(record["solver_time_ms"]) for record in records]
    authorized = [record for record in records if record["control_authorized"]]
    misses = [record for record in records if record["deadline_missed"]]
    residuals = [
        float(record["dynamics_max_residual"])
        for record in authorized
        if record["dynamics_max_residual"] is not None
    ]
    iterations = [int(record.get("iterations", 0)) for record in authorized]
    prediction_errors = [
        np.asarray(record["position_prediction_error_ned_m"], dtype=float)
        for record in authorized
        if record.get("position_prediction_error_ned_m") is not None
    ]
    prediction_error_norms = (
        np.linalg.norm(np.asarray(prediction_errors), axis=1)
        if prediction_errors else np.asarray([])
    )
    return {
        "cycles_attempted": len(records),
        "authorized_cycles": len(authorized),
        "authorization_rate": len(authorized) / len(records) if records else 0.0,
        "deadline_miss_cycles": len(misses),
        "deadline_miss_rate": len(misses) / len(records) if records else 0.0,
        "authorized_after_deadline_cycles": sum(
            bool(record["authorized_after_deadline"]) for record in records
        ),
        "median_solver_time_ms": statistics.median(times) if times else None,
        "p95_solver_time_ms": float(np.percentile(times, 95)) if times else None,
        "p99_solver_time_ms": float(np.percentile(times, 99)) if times else None,
        "max_solver_time_ms": max(times) if times else None,
        "mean_iterations": statistics.mean(iterations) if iterations else None,
        "warm_start_cycles": sum(bool(record.get("warm_start_used", False)) for record in records),
        "position_prediction_rmse_m": (
            float(np.sqrt(np.mean(prediction_error_norms ** 2)))
            if prediction_error_norms.size else None
        ),
        "position_prediction_max_error_m": (
            float(np.max(prediction_error_norms))
            if prediction_error_norms.size else None
        ),
        "max_authorized_dynamics_residual": max(residuals) if residuals else None,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repeats", type=int, default=3)
    parser.add_argument("--horizons", type=parse_horizons, default=parse_horizons("4,8,12"))
    parser.add_argument("--target-distance", type=float, default=0.5)
    parser.add_argument("--sample-time", type=float, default=0.01)
    parser.add_argument("--time-limit", type=float, default=1.0)
    parser.add_argument("--enforce-sample-deadline", action="store_true")
    parser.add_argument("--max-iterations", type=int, default=20)
    parser.add_argument("--steps", type=int, default=5)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=REPOSITORY_ROOT / "artifacts" / "nmpc-benchmarks",
    )
    args = parser.parse_args()

    if not 1 <= args.repeats <= 20:
        parser.error("--repeats must be between 1 and 20")
    if not 0.0 < args.sample_time <= 0.02:
        parser.error("--sample-time must be in (0, 0.02]")
    if not 0.001 < args.time_limit <= 5.0:
        parser.error("--time-limit must be in (0.001, 5]")
    if not 5 <= args.max_iterations <= 150:
        parser.error("--max-iterations must be between 5 and 150")
    if not 1 <= args.steps <= 10:
        parser.error("--steps must be between 1 and 10")
    if not 0.0 < args.target_distance <= 5.0:
        parser.error("--target-distance must be in (0, 5] metres")
    if not 1 <= args.seed <= 999999 or args.seed + args.repeats - 1 > 999999:
        parser.error("--seed plus repeat count must remain between 1 and 999999")

    effective_limit = effective_time_limit(
        args.time_limit,
        args.sample_time,
        args.enforce_sample_deadline,
    )
    run_records: list[dict[str, Any]] = []
    cycle_records: list[dict[str, Any]] = []
    summaries: list[dict[str, Any]] = []

    for horizon in args.horizons:
        for repeat in range(args.repeats):
            # Alternate execution order to reduce systematic cache/order bias.
            modes = [("cold_start", False), ("warm_start", True)]
            if repeat % 2:
                modes.reverse()
            for mode, use_warm_start in modes:
                run_record, records = run_case(
                    horizon=horizon,
                    target_distance_m=args.target_distance,
                    sample_time_s=args.sample_time,
                    time_limit_s=effective_limit,
                    max_iterations=args.max_iterations,
                    steps=args.steps,
                    random_seed=args.seed + repeat,
                    use_warm_start=use_warm_start,
                )
                run_record["repeat"] = repeat + 1
                run_records.append(run_record)
                cycle_records.extend(records)

        for mode in ("cold_start", "warm_start"):
            mode_cycles = [
                record for record in cycle_records
                if record["horizon"] == horizon and record["mode"] == mode
            ]
            mode_runs = [
                record for record in run_records
                if record["horizon"] == horizon and record["mode"] == mode
            ]
            rollout_times = [float(record["rollout_wall_time_ms"]) for record in mode_runs]
            summaries.append({
                "horizon": horizon,
                "mode": mode,
                "target_distance_m": args.target_distance,
                **summarize_cycles(mode_cycles),
                "completed_rollouts": sum(record["status"] == "completed" for record in mode_runs),
                "aborted_rollouts": sum(record["status"] != "completed" for record in mode_runs),
                "solver_failures": sum(int(record["solver_failures"]) for record in mode_runs),
                "median_rollout_wall_time_ms": (
                    statistics.median(rollout_times) if rollout_times else None
                ),
                "p95_rollout_wall_time_ms": (
                    float(np.percentile(rollout_times, 95)) if rollout_times else None
                ),
            })

    args.output_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    json_path = args.output_dir / f"nmpc-closed-loop-{stamp}.json"
    csv_path = args.output_dir / f"nmpc-closed-loop-{stamp}.csv"
    report = {
        "created_at_utc": datetime.now(timezone.utc).isoformat(),
        "benchmark": "paired cold-start vs warm-start closed-loop NMPC / perturbed six-degree-of-freedom SIL",
        "environment": collect_environment(),
        "configuration": {
            "repeats": args.repeats,
            "horizons": args.horizons,
            "target_distance_m": args.target_distance,
            "sample_time_s": args.sample_time,
            "requested_time_limit_s": args.time_limit,
            "effective_time_limit_s": effective_limit,
            "enforce_sample_deadline": args.enforce_sample_deadline,
            "max_iterations": args.max_iterations,
            "steps_per_rollout": args.steps,
            "modes": ["cold_start", "warm_start"],
            "paired_random_seed_per_repeat": True,
            "seed": args.seed,
        },
        "summary": summaries,
        "rollouts": run_records,
        "cycles": cycle_records,
    }
    json_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    with csv_path.open("w", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(cycle_records[0].keys()))
        writer.writeheader()
        for record in cycle_records:
            flattened = {
                key: json.dumps(value) if isinstance(value, (list, dict)) else value
                for key, value in record.items()
            }
            writer.writerow(flattened)

    print(json.dumps({
        "json": str(json_path),
        "csv": str(csv_path),
        "summary": summaries,
    }, indent=2))


if __name__ == "__main__":
    main()
