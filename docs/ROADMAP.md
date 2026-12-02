# Delivery Roadmap

## Product interaction principles

- The product is a connected teaching and interactive-experiment platform, not a deployable flight-control product.
- Every topic connects prerequisite concepts, equations, variable definitions, derivations, numerical examples, visual explanations, and related experiments.
- Parameters, formulas, numerical outputs, plots, and explanations update together; every visible control must perform a meaningful action.
- Teach the algorithm's internal process: intermediate states, prediction sequences, active constraints, residuals, convergence, and failure causes must be inspectable.
- Every experiment exposes assumptions, data provenance, reproducibility seed, diagnostics, and failure state.
- Use progressive learning: intuition first, then derivation, numerical examples, and integrated experiments; explain common misconceptions.
- User data is never presented as cloud-saved until a real persistence service is connected; local browser history is labelled as local.
- Keep the UI responsive, keyboard-accessible, and usable without hiding important engineering details behind decorative controls.
- Hardware deployment, RTOS/firmware integration, HIL, and real-flight validation are explicitly out of scope.

## Phase 0 — Project foundation
- Next.js App Router, TypeScript, shared workspace shell.
- Ten-stage progressive curriculum, foundational theory, physical modelling, identification, discretization, optimization/MPC/NMPC, integrated SIL simulation, formula index, model registry, and learning records.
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
- Independent holdout validation across separately collected run IDs, with frozen-model prediction metrics, per-condition kf/km/τm drift estimates, and browser-local result history (implemented baseline).
- Remaining: Chirp, spectral analysis, WLS/RLS, state-space estimation, inertia/drag identification, block-bootstrap uncertainty, and a fuller errors-in-variables / joint maximum-likelihood model.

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
- Six-degree-of-freedom quadrotor NMPC with RK4 multiple shooting, SLSQP/SQP, state/input and decision-bound constraints, feasibility diagnostics, and shifted warm start.
- Closed-loop SIL rollout: re-solve at each sample from noisy state measurements; apply the first authorized input to a plant with mass/inertia/propulsion/drag mismatch and external NED disturbance; abort without applying an unauthorized input.
- Prediction horizon vs control horizon, first-input execution, receding-horizon comparison, and disturbed/noisy closed-loop SIL validation.
- Constraint activity, infeasibility explanation, iteration-boundary soft deadline, and explicit simulation-step permission: timeout/infeasibility stops the current simulated step without applying an invalid control input.
- Reproducible SLSQP teaching benchmark across prediction horizons, cold/warm initial guesses, feasibility rate, timeout rate, median/P95/P99 solver time, simulated sample-period deadline misses, and dynamics residuals. Compare CasADi/IPOPT or acados only as algorithmic alternatives under the same model/objective/constraints; no target-hardware acceptance is required.

## Phase 3.5 — Unified closed-loop SIL experiment workspace (implemented baseline)

- Connect propulsion-identification parameter snapshots to a nominal controller model and a separately configured SIL plant.
- Use the noisy closed-loop SIL rollout API: per-step NMPC solve, sensor-noise measurement, plant mismatch, NED disturbance, control-authorization check, and no-command abort on timeout/infeasibility.
- Persist reproducible experiment sessions with model provenance, exact parameter sets, random seed, per-cycle actual/measured states, motor commands, solver diagnostics, and final tracking error.
- Provide local replay, synchronized trajectory/position/control charts, and JSON/CSV export.
- Remaining: migrate model/session persistence to Supabase after project provisioning and access-policy review.

## Phase 3.6 — Unified model library and experiment timeline (implemented baseline)

- Migrate legacy ARX model records and propulsion-identification snapshots into one typed local model registry without changing their original IDs.
- Register new ARX, propulsion, and six-degree-of-freedom physics model versions with source, operating conditions, parameters, uncertainty, validation status, and parent-version lineage.
- Load a propulsion version or complete six-degree-of-freedom model into the closed-loop controller; save the current physical parameter set as a new immutable model version.
- Preserve active model identity and lineage in each SIL session snapshot.
- Add sample-by-sample timeline selection, synchronized state/solver diagnostics, and selected-point markers on the trajectory and response plots.
- Compare two SIL sessions on actual elapsed-time axes, overlay position, sensor measurement error, motor-command, solver-latency, dynamics-residual and decision-bound-violation traces, and report terminal error, P95 latency and solver failures (implemented baseline).
- Remaining: migrate model/session persistence to Supabase after project provisioning and access-policy review.

## Phase 3.7 — Immutable dataset versions and model provenance (implemented baseline)

- Register imported bench CSV as immutable source datasets with exact raw-file retention, source SHA-256, normalized-content SHA-256, sample period and original time origin.
- Register reproducible synthetic datasets with generation parameters and random seed before model fitting.
- Create cropped derived datasets with parent-version lineage; retain N control intervals and N+1 measurement endpoints without modifying the parent.
- Separate calibration and holdout dataset roles; reject identical normalized content across the two roles even when the file name or run ID changes.
- Attach source dataset IDs to propulsion model versions. Independent validation creates a child model version linked to the frozen reference model and holdout dataset; it never overwrites the reference model.
- Provide dataset search, preview, raw/normalized CSV and JSON export, and links to load calibration or holdout data into the identification lab.
- Remaining: add explicit time synchronization/resampling and richer preprocessing pipelines as separate derived transformations; migrate persistence to Supabase after project provisioning and access-policy review.

## Phase 4 — Models, experiments, and learning records
- Browser-local experiment history with search and CSV export; migrate to Supabase only after project provisioning.
- Browser-local model version save, search, pairwise parameter comparison, and JSON export.
- Immutable raw datasets and versioned derived datasets.
- Model registry with operating conditions, sample time, provenance, estimator, and validation metrics.
- Searchable experiment records, comparison, CSV/JSON export, and linked knowledge cards.
- Editable knowledge notebook with status, personal derivation notes, search, and browser-local persistence.
- Interactive learning roadmap with per-topic completion and phase progress.
- Searchable symbol/units dictionary with copy actions.

## Phase 5 — Knowledge continuity and teaching interaction (current priority)

- Maintain one source of truth for the ten-stage curriculum: mathematical tools → system description → physical modelling → dynamic response/linearization → system identification → discretization → constrained optimization → linear MPC → NMPC → closed-loop simulation.
- Make each learning page state its prerequisite, its own learning outcome, and the next concept that consumes that outcome.
- Keep system identification (estimating unknown parameters from data) distinct from discretization (converting a continuous model into a sampled update model).
- Standardize major lessons: problem → prerequisite → motivation → equation → symbol/unit/frame definitions → step-by-step derivation → numeric example → visual explanation → interactive experiment → engineering interpretation → next-step handoff.
- Link formula symbols directly to the variable dictionary and show where each quantity enters the model, objective, constraint, or solver; distinguish states, measurements, inputs, disturbances, and parameters.
- Add guided experiment presets for noise, model mismatch, sample time, prediction horizon, Q/R weights, and active/infeasible constraints.
- Synchronize parameter controls, formula values, plots, timeline selection, and diagnostic explanations.
- Add progressive hints, checkpoints, common-misconception explanations, and small knowledge checks without interrupting the experiment workflow.
- Audit every page for prerequisite gaps, duplicated or contradictory definitions, unexplained symbols, and concepts introduced before their foundations.
- Improve chart readability, responsive layouts, interaction feedback, and experiment replay before expanding feature count.

## Phase 6 — Advanced integrated simulation and teaching scenarios
- Six-degree-of-freedom nonlinear quadrotor rigid-body model with NED/FRD conventions.
- Save, reload, compare, and export reproducible simulation runs locally (CSV and full JSON).
- X-layout four-motor thrust/reaction-torque mapping and first-order motor response.
- Exact-time motor command step changes and constant NED external-force disturbance injection.
- Quaternion attitude integration, RK4 simulation, hover-feasibility diagnostics, and interactive 3D trajectory/state plots.
- Next increments: use synthetic or explicitly imported datasets to estimate mass/inertia/drag; add rotor gyroscopic effects, actuator delay, ground effect, and compare the assumptions and visible effects of each model extension.
- FMS reference trajectory vs MPC local reference.
- Prediction horizon, sample rate, control rate, sensor delay, and compute budget.
- Keep all controller and vehicle behaviour inside educational numerical models and software simulation; do not add target RTOS, firmware deployment, HIL, or real-flight validation.
- Extend the propulsion drift study to multi-run voltage, temperature, payload, and propeller sweeps; add uncertainty-aware thresholds and versioned condition-specific models.

## Acceptance principle

A module is complete only when the learner can explain the underlying idea, follow the derivation, identify every important variable, change meaningful inputs, observe synchronized numerical and visual consequences, reproduce the experiment, inspect diagnostics, and explain limitations. Numerical algorithms require automated tests before they are marked complete. Teaching clarity and interaction quality take priority over hardware integration.
