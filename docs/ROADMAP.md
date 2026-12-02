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
- Classical RK4 derivation from Taylor matching and Butcher order conditions; expose all four intermediate states/slopes and derive the 1:2:2:1 weights.
- Compare Euler, midpoint RK2, classical RK4, and a refined RK4 reference; measure observed global convergence order while varying substeps per control interval.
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
- Remaining: connect the session registry to the general experiment registry and migrate persistence to Supabase after project provisioning.

## Phase 3.6 — Paired closed-loop start modes and prediction-error diagnostics (implemented)

- [x] Add an explicit `use_warm_start` switch to the SIL rollout so Cold Start can regenerate its heuristic initial guess on every sample.
- [x] Record the first predicted position/velocity, actual post-actuation state, and their one-step error vectors at each authorized sample.
- [x] Report vector-norm prediction RMSE/max error, mean solver time/iterations, and actual Warm Start cycle count.
- [x] Add a paired benchmark endpoint that runs Cold Start and Warm Start sequentially with identical initial state, plant mismatch, disturbance, random seed, and sensor-noise stream.
- [x] Add UI controls for plant mass/inertia/thrust/torque/motor/drag mismatch and sensor-noise standard deviations; visualize predicted-vs-actual trajectory, prediction errors, solver time, and start-mode comparison.
- [x] Extend the repeatable closed-loop CLI benchmark to alternate Cold/Warm execution order and report separate per-mode summaries.

**Interpretation:** one-step prediction error compares the controller-model prediction from the noisy measured state with the perturbed plant after applying the same first control. It therefore includes measurement-noise contribution as well as model mismatch and disturbance; set sensor-noise standard deviations to zero when isolating the latter. A single paired run is an educational comparison, not a statistically robust performance claim.
## Phase 3.7 — SIL flight-dynamics RLS identification and safe model update (implemented)

- [x] Add a bounded multi-sine SIL excitation sequence covering collective thrust, roll, pitch, and yaw while keeping attitude excursions limited.
- [x] Add sample-by-sample recursive least squares (RLS) for mass/linear drag, diagonal inertia/shared angular damping, and first-order motor time constant.
- [x] Expose parameter convergence, standard-deviation estimates, fit quality, normalized condition numbers, excitation strength, and simulation truth for teaching comparison.
- [x] Make the calibration assumptions explicit: thrust coefficient, reaction-torque coefficient, arm length, and maximum motor speed are held fixed; unknown external force is excluded.
- [x] Gate model application on excitation, rank, conditioning, physical bounds, and fit quality.
- [x] Preserve absolute plant parameters when applying estimated controller parameters, so before/after closed-loop SIL comparisons use the same simulated plant.
- [x] Add API tests for parameter recovery, deterministic replay, calibration warnings, and absolute plant-parameter preservation.

**Interpretation:** translational flight data identify (k_f/m) and (d/m), not (k_f), mass, and drag independently. Mass and linear drag are separated only when (k_f) has already been calibrated. Inertia estimation similarly assumes a calibrated motor torque model. The SIL experiment is a teaching dataset generator, not a hardware or real-flight workflow.

## Phase 3.8 — Same-plant model-update comparison (implemented)

- [x] Capture the paired Cold/Warm Start baseline before applying identified parameters.
- [x] Re-run the paired benchmark after model update using the same random seed, sensor-noise settings, target, and absolute plant parameters.
- [x] Initialize each comparison from the physical plant's own hover motor speed, not the controller model's predicted hover speed.
- [x] Compare Warm Start one-step prediction RMSE, final tracking error, solver time, and SQP iterations before/after the update.
- [x] Keep the before/after comparison visible in the workbench and explicitly show when the update worsens performance.

**Interpretation:** the plant is frozen in absolute physical units while only the controller model changes. A lower one-step prediction error is evidence of better local model agreement; it does not by itself prove global stability or flight safety.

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

## Phase 5.1 — Derivation and traceability baseline (implemented)

- [x] Add the Newton–Euler derivation from NED force balance through FRD angular momentum transport and Euler rigid-body coupling.
- [x] Expose intermediate force rotation, gravity, disturbance, angular-momentum coupling, and angular acceleration in an editable workbench.
- [x] Expand noisy ARX identification from the stochastic state/measurement model through the regression matrix, normal equations, residual variance, and covariance assumptions.
- [x] Demonstrate why noisy measured regressors can violate OLS exogeneity; distinguish the role and assumptions of IV/2SLS.
- [x] Derive ZOH state transition and input integral, including the augmented matrix exponential and a double-integrator closed-form example.
- [x] Expand the condensed MPC objective into H and q under an explicit 1/2 quadratic convention; show state-constraint conversion.
- [x] Add live two-step QP coefficient, ZOH matrix, and noisy-identification workbenches.
- [x] Add formula trace links for core equations to prerequisites, variable anchors, implementation source, and related experiments.

## Phase 5.2 — RK4 derivation and NMPC integration (implemented)

- [x] Derive the classical four-stage Butcher tableau from Taylor-series order conditions; solve the weights and verify all fourth-order conditions.
- [x] Clarify that kᵢ are state derivatives, not increments; show why k₂ and k₃ share a midpoint time but use different predicted states.
- [x] Distinguish local truncation error O(h⁵) from global error O(h⁴), including the expected 16× error reduction when h is halved in the asymptotic regime.
- [x] Add a nonlinear translation workbench with live stage states/slopes, Euler/RK2/RK4 response curves, refined RK4 reference, and measured convergence order.
- [x] Trace RK4 equations to the variable dictionary, four-rotor model implementation, NMPC multiple-shooting constraints, and the related experiment.
- [x] Document the current NMPC integration choice (one RK4 step per control interval, M=1), zero-order-held motor command, and quaternion normalization.
- [x] Add a backend regression test for fourth-order convergence using the analytic first-order motor-lag solution.

## Phase 5.3 — Multiple shooting, SQP, and warm-start traceability (implemented)

- [x] Derive the multiple-shooting decision vector and distinguish free prediction nodes from the fixed measured initial state.
- [x] Derive each RK4 dynamics defect and its local Jacobian blocks: previous-state sensitivity, identity on the next node, and current-control sensitivity.
- [x] Explain the current backend's scale-aware forward finite differences and distinguish NMPC transition Jacobians from fixed linear MPC A_d/B_d matrices.
- [x] Derive the SQP local QP, its Hessian approximation, linearized equalities/inequalities, active-set KKT system, and accepted step.
- [x] Add an interactive two-step nonlinear SQP workbench with a bounded QP, active constraints, multipliers, merit-based step selection, and reset/iterate controls.
- [x] Trace the teaching model separately from the actual SciPy SLSQP implementation; document that SLSQP does not expose its per-iteration QP/Hessian trace through the current API.
- [x] Explain the actual SIL warm-start policy: shift the previous control sequence, repeat the terminal action, and regenerate state guesses from the latest measured state.
- [x] Refactor finite-difference transition sensitivities into a testable helper and compare them against independent central differences.
- [x] Add regression coverage for warm-start sequence shifting without mutating the previous solution.
- [x] Add formula links to the decision vector, dynamics defect, transition Jacobians, finite-difference steps, SQP step/Hessian/multipliers, and warm-start sequence.

## Phase 5.4 — One source of truth for page learning context (implemented)

- [x] Make `lib/learning-curriculum.ts` the single source for stage prerequisites, purpose, topics, outcomes, handoff, and destination.
- [x] Replace manually duplicated learning-context text on foundations, physical modelling, dynamics, identification, discretization, MPC/NMPC, and closed-loop pages with stage-ID bindings.
- [x] Derive page range, prerequisites, stage outputs, next concept, and destination from the selected curriculum stages.
- [x] Support multi-stage pages (00–01 and 06–08) without maintaining a second summary by hand.
- [x] Define the final stage's continuation to experiment records in the curriculum data.
- [x] Fail visibly during rendering if a page references an unknown or empty stage selection.

**Result:** editing the curriculum stage metadata now updates both the learning roadmap and the corresponding page-level learning context. The next audit will verify that lesson sections and formula definitions follow the same dependency order, not only the page headers.

## Phase 5.5 — Core equation-to-variable trace coverage (implemented)

- [x] Add a shared equation-trace registry so page formulas reference one canonical set of prerequisite, variable, implementation, and experiment links.
- [x] Add missing dictionary entries for output maps, disturbances, time constants, gains, damping, linearization points, optimization variables/constraints, actuator parameters, and RK4/NMPC notation.
- [x] Trace every core formula in foundations, dynamics, identification, discretization, MPC/NMPC, and the formula index.
- [x] Trace all 57 displayed derivation-lesson equations, including intermediate steps in Newton–Euler, OLS/IV, ZOH, H/q, RK4 order conditions, and SQP.
- [x] Validate that all trace variable IDs exist exactly once in the dictionary and every registered trace key is used.
- [x] Add a repository validation script and run it as part of the frontend lint/CI step.

**Coverage at this checkpoint:** 102 core-page and derivation-lesson formulas are linked to their knowledge dependencies; 60 shared trace definitions resolve to 82 unique dictionary entries. This is coverage of the audited teaching pages, not a claim that every equation in every simulator/workbench has been audited.

## Phase 5.6 — Explicit curriculum dependency graph (implemented)

- [x] Add machine-readable `prerequisiteStageIds` to every curriculum stage.
- [x] Represent the real dependencies, including non-adjacent links such as identification → discretization and optimization → MPC.
- [x] Render prerequisite stages as direct links in both the learning roadmap and page-level learning context.
- [x] For multi-stage pages, calculate the union of external prerequisites and exclude dependencies already covered inside the page.
- [x] Extend the CI knowledge validator to reject unknown, duplicate, forward, self-referential, or cyclic prerequisite edges.

**Interpretation:** the course is still presented in a progressive order, but the dependency graph is no longer assumed to be a simple chain. For example, NMPC explicitly consumes physical modelling, numerical integration, and linear MPC rather than only the immediately preceding chapter.

## Phase 5.7 — Progressive knowledge checkpoints (implemented)

- [x] Add one concept checkpoint to each of the ten curriculum stages.
- [x] Keep question, answer options, correct index, hint, and explanation in the curriculum source.
- [x] Render stage-specific checkpoints at the end of each learning page; multi-stage pages expose each included stage's checkpoint.
- [x] Support answer selection, hint reveal, answer checking, explanation feedback, and retry without interrupting the main experiment flow.
- [x] Keep checkpoint results local to the current page session; do not imply persistent mastery or certification.
- [x] Validate checkpoint coverage, option counts, answer indices, and page/stage alignment in CI.

**Teaching rule:** a correct option is not enough. Every checkpoint explains why the answer follows from the model assumptions and why common alternatives are incorrect.

## Phase 5.8 — Trace-link integrity across inline derivations (implemented)

- [x] Extend CI validation beyond the shared registry to inspect inline trace metadata in derivation lessons.
- [x] Check that every inline `/reference#variable-…` link resolves to a real dictionary entry.
- [x] Check that all 102 core formulas still have trace metadata and all curriculum stages retain aligned checkpoints.
- [x] Keep trace validation in the existing frontend lint step so broken knowledge links fail the same CI run as type and lint errors.



## Phase 5.9 — Interactive workbench symbol consistency (implemented)

- [x] Audit all six derivation workbenches for reused symbols with different meanings.
- [x] Separate motor decay αₘ from SQP line-search αⱼ; rename the scalar NMPC teaching-model drag factor to cₙₗ.
- [x] Give the initial multiple-shooting defect its own δ₀ definition, distinct from state perturbation δx.
- [x] Add variable-dictionary links to the controls of all six workbenches.
- [x] Add missing definitions for Euler angles and process/measurement noise standard deviations.
- [x] Extend CI to validate every workbench variable link against the dictionary.

## Remaining Phase 5 audit

- [ ] Continue chapter-by-chapter equation coverage beyond the six priority derivations; do not mark a chapter complete until every major symbol, assumption, and domain is defined.
- [ ] Compare repeated definitions across pages and backend schemas; keep one authoritative convention for units, frames, state order, and noise assumptions.
- [ ] Add derivation checkpoints and misconception prompts at the points where learners commonly jump from one equation to the next.
- [ ] Link the general experiment registry to derivation-specific run configurations and replay.
- [x] Add automated front-end interaction tests for the six derivation workbenches; run them in CI against the production Next.js server.

## Phase 5.8 — Browser-level teaching interaction tests (implemented)

- [x] Exercise the Newton–Euler, statistics/OLS, ZOH, QP H/q, RK4 and NMPC/SQP workbenches in a real Chromium browser.
- [x] Verify a learner input change causes the corresponding numerical output to change, rather than only changing the slider label.
- [x] Verify the stage knowledge checkpoint accepts a correct answer and exposes its explanation.
- [x] Run the browser tests after the production build in GitHub Actions; preserve traces on failure.

The browser runner is installed as a CI-only development tool so the application dependency lock remains unchanged. For local runs, install `@playwright/test` without saving it, install Chromium, then run `npm run test:e2e`.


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

## Phase 7 — Live-linked visual simulation system (implemented baseline)

- [x] Establish a shared split-panel layout and range-slider visual language across existing workbenches.
- [x] Add a 3D Lagrange geometry experiment with objective switching, a movable feasible point, gradient vectors, multiplier projection, and boundary extrema.
- [x] Add live first-/second-order time-response curves with steady-state, overshoot, and time-scale metrics.
- [x] Convert the linear ZOH/RK4 comparison to deterministic client-side live recomputation using the closed-form ZOH matrices for this linear model; report position and velocity errors separately with their own units.
- [x] Add an immediate local ARX least-squares preview for excitation/noise changes while preserving the explicit FastAPI run and saved-run workflow.
- [x] Add a deterministic propulsion-bench signal preview for motor RPM, thrust, and yaw torque; keep OLS/IV estimation and independent holdout validation explicit.
- [x] Debounce linear MPC QP recomputation after slider changes.
- [x] Add instantaneous thrust/torque/acceleration previews to the quadrotor model and live target-geometry views to NMPC and closed-loop SIL.
- [x] Add NED/FRD vector diagrams, OLS residual traces, continuous-versus-sampled ZOH plots, QP objective contours, RK4 phase-plane stages and SQP iteration convergence traces.
- [x] Convert closed-loop, NMPC SIL and propulsion holdout operating-condition controls to range sliders; use logarithmic sliders for wide-range Q/R weights.
- [x] Add live vehicle-capability and mismatch previews to NMPC and closed-loop SIL without implying that a solver or SIL run has occurred.
- [ ] Run the expanded browser interaction suite for slider-to-formula, slider-to-plot, slider-to-vector and solver-preview invalidation paths.
- [ ] Add visual regression coverage for desktop split layout, narrow-screen stacking, and 3D chart resize behaviour.

**Interaction rule:** inexpensive mathematical previews update immediately; expensive nonlinear optimization and multi-step SIL are explicitly run and are never simulated by decorative animation. See [INTERACTIVE_SIMULATION_DESIGN.md](INTERACTIVE_SIMULATION_DESIGN.md).
