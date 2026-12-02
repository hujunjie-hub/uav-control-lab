# UAV Control Lab — Architecture

## Goal

A source-controlled teaching and interactive-experiment platform that connects mathematical foundations, system abstraction, quadrotor physical modelling, dynamic response, system identification, discretization, constrained optimization, linear MPC/NMPC, and closed-loop simulation into one coherent learning path.

## Runtime boundaries

- **Next.js / TypeScript**: learning UI, equation rendering, experiment forms, plots, and record navigation.
- **FastAPI / Python**: educational numerical algorithms, identification, discretization, constrained QP optimization, and nonlinear quadrotor simulation.
- **Browser local storage (current)**: clearly labelled local experiment history, model-version drafts, quadrotor simulation snapshots, learning progress, and knowledge notes.
- **PostgreSQL / Supabase (planned)**: durable cross-device learning progress, datasets, experiment metadata, model versions, and tuning runs.
- **GitHub**: source of truth for code, documentation, tests, and version history.

## Design rules

1. Separate continuous-time models from their discrete implementations.
2. Every model version records units, coordinate frames, operating conditions, sample time, data provenance, estimator, and validation metrics.
3. Keep raw data immutable; preprocessing creates a new derived dataset.
4. Experiments must be reproducible from configuration plus dataset/model version.
5. MPC solver output must expose status, feasibility, runtime, active constraints, and the reason a simulated step is accepted or stopped.
6. Host/SIL outputs are teaching and numerical-simulation evidence only; this platform does not implement hardware deployment or hardware-in-the-loop workflows.
7. Solver timing is for algorithm comparison and illustrating computational trade-offs, not a target-hardware real-time guarantee.
8. Keep secrets out of source control; browser code may only receive public/publishable keys.

## Initial API

- `GET /api/v1/health`
- `POST /api/v1/identification/least-squares`
- `POST /api/v1/discretization/zoh`
- `POST /api/v1/mpc/linear-double-integrator` — condensed constrained QP solved by OSQP
- `POST /api/v1/quadrotor/simulate` — six-degree-of-freedom rigid-body dynamics, X-layout motor allocation, first-order motor lag, quaternion attitude integration, and RK4
- `POST /api/v1/identification/quadrotor-motors` — estimate `kf`, `km`, and `τm` using OLS or command-instrumented two-stage least squares (2SLS/IV), with first-stage F diagnostics and OLS/IV comparison
- `POST /api/v1/identification/quadrotor-motors/validate` — evaluate frozen reference parameters on distinct run IDs, report one-step motor and thrust/torque prediction errors using frozen Ωmax/kf/km/τm, and independently re-estimate each operating condition to quantify Ωmax/kf/km/τm drift
- `POST /api/v1/nmpc/quadrotor-position` — 17-state nonlinear position NMPC using RK4 multiple shooting, four normalized motor commands, velocity/tilt/body-rate and decision-bound constraints, SLSQP/SQP, and shifted warm starts
- `POST /api/v1/nmpc/quadrotor-sil-rollout` — repeated receding-horizon NMPC against a perturbed plant, with external NED force, mass/inertia/propulsion/drag mismatch, deterministic sensor noise, and per-step no-command abort on solver failure

## Quadrotor propulsion identification

- Motor response uses the exact zero-order-held first-order model: `Ω[k+1] = α Ω[k] + (1-α) u[k] Ωmax`, `α = exp(-Ts/τm)`.
- Thrust regression is `T = kf Σ Ωᵢ² + bT`; yaw reaction-torque regression follows the simulator rotor signs: `τz = -km Σ sᵢ Ωᵢ² + bτ`, `s=[+1,-1,+1,-1]`.
- OLS estimates sensor zero offsets as nuisance intercepts. The optional 2SLS/IV estimator instruments noisy RPM regressors with command-derived first-order motor-speed trajectories; motor lag is itself estimated by IV using lagged exogenous command changes. Both methods return residuals, R², parameter uncertainty approximations, and conditioning diagnostics.
- IV first-stage F ≥ 10 is a screening heuristic, not proof of valid instruments. IV assumes externally prescribed commands are exogenous to measurement/process disturbances, all channels are synchronized, and the first-order motor model is adequate. Closed-loop commands correlated with unmeasured disturbances can invalidate these instruments.
- IV uncertainty is conditional on generated instruments and does not fully include motor-lag estimation uncertainty, sensor calibration, or model-structure error. Validate on a separate run and operating condition before using parameters in a flight model.
- Synthetic process/measurement noise is for algorithm verification only. The workbench can also import synchronized, uniformly sampled CSV bench records using its documented column contract. Real use requires calibrated RPM, thrust and torque sensors; ordinary least squares does not remove errors-in-variables bias from noisy RPM.
- Independent validation keeps the reference calibration run ID separate from every holdout run ID. The frozen model is scored before each holdout is separately re-estimated; voltage, motor temperature, payload, propeller ID, and notes are recorded per condition. The drift percentage is a screening metric, not an automatic model update.
- The identification workbench accumulates the latest 40 holdout summaries in browser local storage. Raw validation CSV files are not persisted by this history; users retain their source files separately. History can be explicitly cleared.
- CSV column names, units, sample timing, rotor signs, and collection requirements are specified in [QUADROTOR_BENCH_CSV.md](QUADROTOR_BENCH_CSV.md).
- Identified parameters are stored in browser-local storage and must be explicitly loaded into the physics simulator. CSV-derived parameters remain marked as requiring independent validation; synthetic truth must never be presented as a measured estimate.

## Quadrotor NMPC

- State: NED position/velocity, scalar-first body-to-NED quaternion, FRD body rates, and four motor angular speeds (17 states).
- Input: four normalized target rotor-speed commands; actuator lag and motor thrust/reaction torque are inside the RK4 prediction model.
- Transcription: multiple shooting; all predicted state nodes and motor inputs are decision variables, with RK4 dynamics equality constraints between nodes.
- Solver: SciPy SLSQP (SQP) baseline. The API checks dynamics residuals, velocity norm, tilt, body-rate and motor bounds. An iteration-boundary callback stops SLSQP after the configured soft deadline; any deadline overrun or infeasible result sets `control_authorized=false` and returns no motor command for the current simulation step.
- Warm start accepts a shifted motor-command sequence. The deadline is best-effort because SLSQP cannot be interrupted inside an iteration; it is a solver-behaviour teaching mechanism, not a hard-real-time guarantee. Any timeout or failed feasibility check stops the current simulated step without applying an invalid command.
- `backend/scripts/benchmark_nmpc_slsqp.py` records static cold/warm initial-guess timing; its warm-start case repeats the same problem and is not closed-loop evidence. `backend/scripts/benchmark_nmpc_closed_loop.py` measures actual sample-by-sample SIL re-solves with state feedback, shifted warm starts, and per-cycle deadline/authorization records. Both scripts record control-period deadline misses; the closed-loop report also captures CPU/OS/Python/NumPy/SciPy environment metadata. The optional `--enforce-sample-deadline` mode sets the simulated soft deadline to the sample period so learners can observe deadline misses and the effect of horizon/solver settings. NMPC soft deadlines may be as low as 1 ms; SLSQP checks only at iteration boundaries and is not hard real-time. Benchmark environment metadata is for reproducibility, not target-hardware acceptance.
- Closed-loop SIL re-solves at each sample using noisy measurements, then applies only the authorized first input to a plant with separately scaled physical parameters and an external disturbance. It reports actual/measured trajectories and aborts before applying an unauthorized input. SIL is an educational software simulation; connecting it to physical controllers or actuators is outside this project's scope.

## Quadrotor physics conventions

- World frame: NED (north, east, down); body frame: FRD (forward, right, down).
- Attitude: body-to-NED unit quaternion internally; ZYX Euler angles are display outputs only.
- Motor order: front-right, rear-right, rear-left, front-left; commands are normalized target rotor-speed ratios, not PWM.
- Model scope: rigid body, quadratic thrust/drag, first-order motor speed, linear translational drag, and angular damping. Rotor gyroscopic effects, ground effect, blade flapping, collision, and propeller aerodynamic coupling are not modeled.
- The simulator supports a timed motor-command step and a constant external force in NED; it is a learning/SIL foundation and is not a deployable flight-control model.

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

## Unified closed-loop session workspace

- The /workspace route links the saved propulsion-identification snapshot, nominal controller model, noisy SIL rollout endpoint, and local experiment session registry.
- The controller uses nominal parameters. The SIL rollout applies separate plant mass, inertia, thrust coefficient, motor time constant, external NED force, and configurable sensor noise.
- Every cycle re-solves NMPC from noisy measured state, checks control authorization, applies only an authorized first motor command, and shifts the remaining sequence as a warm start. A failed or timed-out solve records a sample but does not apply a command.
- Session records preserve source model/version, exact controller and plant parameters, noise seed, constraints, weights, sample time, horizon, per-cycle actual/measured states, motor commands, solver diagnostics, and final tracking error.
- Browser-local session history supports replay and CSV/JSON export. It is not cloud-synchronized.
- SIL shares the current RK4 model implementation between controller and plant with parameter mismatch; it is not independent validation of the model structure or of physical flight performance.

## Unified model library and experiment timeline

- `lib/model-registry.ts` is the browser-local version registry for ARX identification models, quadrotor propulsion snapshots, and full six-degree-of-freedom physics models.
- Each version records sample time and operating conditions, source/data provenance, estimator, parameters, uncertainty where available, validation status and metrics, plus parent-model lineage.
- The registry imports legacy `model-versions:v1` and `quadrotor-identified-parameters:v1` records on read, preserving original IDs and source metadata. Deletions are tracked so legacy records are not silently restored.
- Identification and propulsion workflows write new model versions to the shared registry. The closed-loop workspace can load propulsion parameters or a complete six-degree-of-freedom model and save the current controller model as a child version.
- Each closed-loop session snapshots the active model identity and lineage; later model changes do not rewrite past experiment sessions.
- The experiment timeline selects a stored sample index and synchronizes displayed state, solver diagnostics, selected point in the 3D path, and selected time markers in response charts. It replays recorded samples and does not rerun the solver.
- Model versions and SIL sessions remain browser-local. Cross-device synchronization and multi-user concurrency require a separately provisioned persistence service.

## Cross-session SIL comparison

- The closed-loop workspace compares two saved sessions by elapsed time from each run's own start, not by sample index.
- Actual N/E/D position, measured-minus-actual position error, four motor-command channels, NMPC solver latency, dynamics residual, and decision-bound violation are overlaid on elapsed-time axes. Sessions with different sample periods retain their original sample timestamps; the comparison does not invent interpolated measurements.
- The metric table compares final target error, mean and P95 solver latency, solver failures, maximum dynamics residual, and maximum decision-bound violation. Target coordinates and reached-target status remain visible so different goals are not mistaken for directly equivalent trials.
- This is a comparison of recorded SIL runs, not a statistical validation report or evidence of real-flight performance.
## Unified experiment registry

- The /experiments route reads ARX identification runs and closed-loop SIL sessions from their existing browser-local stores; it does not duplicate or rewrite raw session records.
- The registry supports type and excitation filters, shared text search, ARX CSV export, and full SIL JSON export.
- Saving an ARX run or SIL session dispatches a same-tab registry event. Cross-tab changes are observed through the browser storage event.
- A SIL record links directly to `/workspace?session=<id>`; the workspace loads that exact stored session and removes the query parameter after restoring the replay state.
- The registry remains local-only. Cloud persistence and cross-device access require the separately provisioned Supabase schema and policies.

## Dataset version registry and model provenance

- `lib/dataset-registry.ts` stores immutable browser-local dataset versions. A version records normalized numeric arrays, source kind, role (calibration / validation / derived), sample period, original time origin, maximum motor speed, creation time, and SHA-256 content identity.
- Imported bench CSV versions retain the exact original file text and a separate source-file SHA-256. Synthetic versions retain the generation configuration and random seed. Storage quota failures are surfaced instead of silently dropping the source data.
- A crop operation creates a new derived version with its parent dataset ID and half-open control-interval range `[start, end)`. It preserves N command intervals and the corresponding N+1 measurement endpoints; the parent is never edited.
- Calibration and holdout datasets have distinct roles. The registry rejects identical normalized data content across these roles, so a renamed or reformatted copy cannot be passed off as independent validation.
- Propulsion model versions carry `datasetVersionIds`. Independent validation creates a child model version linked to both the frozen reference model and holdout dataset; the original model parameters remain immutable.
- The `/datasets` route provides search, checksum inspection, preview, raw/normalized CSV and JSON export, derived crop creation, and deep links back to calibration or holdout loading in the identification lab.
- Persistence remains browser-local. Supabase schema, authorization and cross-device synchronization remain a separate future step.