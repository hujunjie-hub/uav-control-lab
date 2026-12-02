# Delivery Roadmap

## Phase 0 — Project foundation (this starter)
- Next.js App Router, TypeScript, shared workspace shell.
- Learning roadmap, identification, discretization, MPC, formula index, model registry, and record pages.
- KaTeX equation rendering and Plotly response chart.
- FastAPI API skeleton with ARX(1,1) least-squares and exact ZOH endpoints.
- Basic backend tests and architecture documentation.

## Phase 1 — Mathematical learning content
- Full derivations: physical model → state space → discretization → identification → KKT/QP → MPC/NMPC.
- Consistent symbol dictionary with units, coordinate frames, and continuous/discrete domain.
- Every concept follows: problem, motivation, equation, derivation, numeric example, engineering mapping, conclusion.

## Phase 2 — Identification workbench
- PRBS, chirp, multisine and safe excitation profiles.
- Measurement/process noise models and reproducible random seeds.
- LS, weighted LS, RLS, ARX/state-space identification.
- Residual whiteness, confidence, validation split, and model comparison.

## Phase 3 — Simulation and MPC
- ZOH/RK4 comparison and discretization error.
- Linear MPC QP using OSQP.
- NMPC with CasADi, RK4 multiple-shooting transcription, warm start.
- Infeasibility diagnosis, soft constraints, solver time budget, and safe fallback.

## Phase 4 — Engineering integration
- FMS reference trajectory vs MPC local reference.
- Prediction horizon, sample rate, control rate, sensor delay, and compute budget.
- Host → SIL → target RTOS → hardware-in-the-loop → controlled flight validation.
- Model drift by load, voltage, temperature, and operating envelope.

## Acceptance principle
A module is complete only when its theory, implementation, numerical test, failure behavior, and engineering limitations are documented and verified.
