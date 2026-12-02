# Delivery Roadmap

## Product interaction principles

- Every engineering page is an executable workspace, not a static article.
- Parameters, equations, numerical outputs, plots, and engineering explanations must stay linked.
- Every experiment exposes its assumptions, input data, reproducibility seed, diagnostics, and failure state.
- User data is never presented as cloud-saved until a real persistence service is connected; local browser history is labelled as local.
- Keep the UI responsive, keyboard-accessible, and usable without hiding important engineering details behind decorative controls.

## Phase 0 — Project foundation
- Next.js App Router, TypeScript, shared workspace shell.
- Learning roadmap, identification, discretization, MPC, formula index, model registry, and record pages.
- KaTeX equation rendering, Plotly charts, FastAPI numerical API, and GitHub Actions validation.

## Phase 1 — Interactive identification workbench (implemented)
- Reproducible PRBS, step, and multisine excitation.
- Separate process-noise and measurement-noise injection.
- ARX(1,1) least-squares estimation with fitted output and residual sequences.
- Parameter uncertainty approximation, regressor condition number, and residual autocorrelation.
- Linked input/output/prediction/residual charts, local run history, and CSV export.
- Physical propulsion identification: estimate `kf`, `km`, and `τm` from four-motor transient, RPM, thrust-stand, and torque-stand data; return uncertainty and residual diagnostics.
- Import synchronized bench CSV records using a documented column contract; export the same measured data and fit results for reproducibility.
- Store the latest identified propulsion parameters locally and explicitly load them into the six-degree-of-freedom simulator; synthetic and CSV-derived parameters remain clearly distinguished.
- OLS and command-instrumented 2SLS/IV for noisy RPM; IV motor-lag estimation, first-stage F diagnostics, OLS/IV comparison, and high-RPM-noise regression tests.
- Remaining: Chirp, spectral analysis, independent validation split, WLS/RLS, state-space estimation, inertia/drag identification, and a fuller errors-in-variables / joint maximum-likelihood model.

## Phase 2 — Interactive discretization laboratory (implemented)
- Editable continuous-time A/B matrices and sample time.
- ZOH matrix-exponential results with live Ad/Bd display.
- RK4 step-size control and numerical comparison against ZOH under matched input-hold assumptions.
- Continuous reference response, discrete response, and discretization-error plots.

## Phase 3 — Interactive MPC workbench (current)
- Live state/reference/weight/constraint controls.
- Condensed linear MPC QP with OSQP and visible solver diagnostics.
- Double-integrator position/velocity prediction with acceleration and velocity hard constraints.
- Execute-first-control interaction that advances one sample and resolves the remaining horizon.
- Six-degree-of-freedom quadrotor NMPC with RK4 multiple shooting, SLSQP/SQP, state/input constraints, feasibility diagnostics, and shifted warm start; SIL predicted-state stepping.
- Prediction horizon vs control horizon, first-input execution, and receding-horizon comparison.
- Constraint activity, infeasibility explanation, iteration-boundary soft deadline, explicit `control_authorized` contract, and no-command handoff to the existing flight-controller failsafe on timeout/infeasibility.

## Phase 4 — Models, experiments, and learning records
- Browser-local experiment history with search and CSV export; migrate to Supabase only after project provisioning.
- Browser-local model version save, search, pairwise parameter comparison, and JSON export.
- Immutable raw datasets and versioned derived datasets.
- Model registry with operating conditions, sample time, provenance, estimator, and validation metrics.
- Searchable experiment records, comparison, CSV/JSON export, and linked knowledge cards.
- Editable knowledge notebook with status, personal derivation notes, search, and browser-local persistence.
- Interactive learning roadmap with per-topic completion and phase progress.
- Searchable symbol/units dictionary with copy actions.

## Phase 5 — Engineering integration
- Six-degree-of-freedom nonlinear quadrotor rigid-body model with NED/FRD conventions.
- Save, reload, compare, and export reproducible simulation runs locally (CSV and full JSON).
- X-layout four-motor thrust/reaction-torque mapping and first-order motor response.
- Exact-time motor command step changes and constant NED external-force disturbance injection.
- Quaternion attitude integration, RK4 simulation, hover-feasibility diagnostics, and interactive 3D trajectory/state plots.
- Next increments: estimate mass/inertia/drag from synchronized flight logs; add rotor gyroscopic effects, actuator delay, ground effect, and independent model validation.
- FMS reference trajectory vs MPC local reference.
- Prediction horizon, sample rate, control rate, sensor delay, and compute budget.
- Host → SIL → target RTOS → hardware-in-the-loop → controlled flight validation.
- Model drift by load, voltage, temperature, and operating envelope.

## Acceptance principle

A module is complete only when the user can change its meaningful inputs, observe the numerical and visual consequences, reproduce the run, inspect diagnostics, and understand its engineering limitations. Numerical algorithms require automated tests before they are marked complete.

## Phase 3.5 — Unified closed-loop SIL workbench (in progress)

- One experiment session connects an identified propulsion parameter snapshot, nominal controller model, separately configurable SIL plant model, and repeated NMPC solves.
- Each cycle solves NMPC, executes only the first motor command in the six-degree-of-freedom RK4 plant, feeds the resulting plant state into the next solve, and shifts the remaining control sequence as a warm start.
- Plant mass, thrust coefficient, motor time constant, and external NED force can differ from the controller model to expose model mismatch and disturbance effects.
- Save session ID, source model ID, exact controller/plant parameters, constraints, weights, sample time, horizon, per-cycle states, motor commands, solver diagnostics, and final tracking error in browser-local storage.
- Replay and export a session as JSON/CSV. These records are local to the current browser and are not cloud-synchronized.
- This is software-in-the-loop evidence only. The controller and plant share the current RK4 dynamics implementation; it is not independent plant validation, HIL, or real-flight evidence.
