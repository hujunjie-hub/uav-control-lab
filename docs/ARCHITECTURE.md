# UAV Control Lab — Architecture

## Goal

A source-controlled learning and engineering workbench for quadrotor system identification, model discretization, linear MPC/NMPC, simulation, and flight-controller validation.

## Runtime boundaries

- **Next.js / TypeScript**: learning UI, equation rendering, experiment forms, plots, and record navigation.
- **FastAPI / Python**: numerical algorithms, identification, discretization, constrained QP optimization, and simulation.
- **Browser local storage (current)**: clearly labelled local experiment history, model-version drafts, learning progress, and knowledge notes.
- **PostgreSQL / Supabase (planned)**: durable cross-device learning progress, datasets, experiment metadata, model versions, and tuning runs.
- **GitHub**: source of truth for code, documentation, tests, and version history.

## Design rules

1. Separate continuous-time models from their discrete implementations.
2. Every model version records units, coordinate frames, operating conditions, sample time, data provenance, estimator, and validation metrics.
3. Keep raw data immutable; preprocessing creates a new derived dataset.
4. Experiments must be reproducible from configuration plus dataset/model version.
5. MPC solver output must be checked for status, feasibility, runtime, and fallback behavior before use.
6. Never equate Host/SIL success with real-flight validation.
7. Keep secrets out of source control; browser code may only receive public/publishable keys.

## Initial API

- `GET /api/v1/health`
- `POST /api/v1/identification/least-squares`
- `POST /api/v1/discretization/zoh`
- `POST /api/v1/mpc/linear-double-integrator` — condensed constrained QP solved by OSQP

## Planned data entities

- `learning_progress`
- `knowledge_cards`
- `questions`
- `datasets`
- `identification_runs`
- `model_versions`
- `simulation_runs`
- `mpc_tuning_runs`
- `review_tasks`

Database provisioning and authentication are intentionally deferred until the project owner confirms the target Supabase project and access model.
