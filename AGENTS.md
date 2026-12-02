# Agent Instructions — UAV Control Lab

## Runtime baseline

- Python: 3.14.10 (`.python-version`); keep `backend/pyproject.toml` compatible with Python 3.14.
- FastAPI: 0.165.0 (exact pin in `backend/pyproject.toml`).
- Node.js: 26.13.1 (`.nvmrc`).
- Next.js: 16.4.6; React/React DOM: 19.3.1.
- TypeScript: 6.0.3 until the Next.js/ESLint toolchain fully supports TypeScript 7.
- Do not silently downgrade these versions; version changes must update README and lockfiles together.

- Keep the learning UI and numerical backend separated.
- Do not invent flight-test results. Label demo/synthetic data clearly.
- Every equation added to the learning content must define all symbols, units, frames, and continuous/discrete domains.
- Use standard stacked fractions and readable matrix layouts in KaTeX.
- For each major topic include: problem, motivation, equation, step-by-step derivation, numeric example, engineering mapping, and conclusion.
- Preserve raw experiment data. Derived/preprocessed datasets get new IDs.
- Every model version must record operating condition, sample time, data provenance, estimator, and validation metrics.
- For MPC, record solver status, feasibility, runtime, constraint activity, and fallback behavior. Benchmark alternative solvers on the same model, discretization, objective, constraints, sample time, and horizon; report distributions and feasibility, not a single best runtime.
- Quadrotor NMPC must use the same documented NED/FRD 17-state model as the simulator, include motor lag in the prediction, validate RK4 multiple-shooting residuals and state/input constraints, and never claim hard real-time or flight readiness for the SLSQP SIL baseline. Enforce a best-effort iteration-boundary deadline; on timeout/infeasibility return no motor command, set `control_authorized=false`, and explicitly delegate to an already validated flight-controller failsafe.
- Closed-loop SIL must re-solve from measured (possibly noisy) state every sample, apply only an explicitly authorized first input to the perturbed plant, and stop without applying a command on timeout/infeasibility.
- Distinguish Host, SIL, HIL, and real-flight evidence.
- Add tests for numerical algorithms and edge cases before marking them complete.
- Never expose secrets or service-role keys in client code or source control.


## Interaction-first product requirements

- Treat every engineering module as an interactive workbench, not a static article with decorative controls.
- Every visible control must perform a real action; do not ship dead, disabled, or placeholder buttons as completed features.
- Quadrotor dynamics must state frame conventions explicitly. This project baseline uses NED world / FRD body, body-to-NED quaternion attitude, and documented rotor numbering/signs.
- Propulsion identification must preserve synchronized command/RPM/thrust/torque samples, check persistent excitation, report residuals and uncertainty, and distinguish synthetic data from imported bench measurements. Compare OLS with command-instrumented 2SLS for noisy RPM; report first-stage F and instrument assumptions. Never treat F ≥ 10 as proof of instrument validity or IV as safe for closed-loop endogenous commands.
- Independent propulsion validation must use separately collected run IDs; score the frozen reference model before re-estimating each holdout condition. Record voltage, temperature, payload, propeller ID, estimator, and prediction residuals. Never describe a relabelled copy of calibration data as independent validation.
- Parameter changes must be traceable to the numerical result, plotted signals, equations, and engineering interpretation.
- Every experiment must expose assumptions, units, sample time, data provenance, reproducibility settings, solver status, and failure behavior where applicable.
- Provide loading, empty, validation, and error states for every asynchronous workflow.
- Keep controls keyboard-accessible, labelled, responsive, and usable on narrow screens.
- Clearly distinguish synthetic/demo data, browser-local data, cloud-persisted data, SIL/HIL evidence, and real-flight evidence.
- Never imply browser-local data is backed up or synchronized to the cloud.
- Prefer interactive plots, editable parameters, searchable registries, comparisons, and exportable results over static screenshots or fixed example tables.
