# Agent Instructions — UAV Control Lab

## Runtime baseline

- Python: 3.14.10 (`.python-version`); keep `backend/pyproject.toml` compatible with Python 3.14.
- FastAPI: 0.165.0 (exact pin in `backend/pyproject.toml`).
- Node.js: 26.13.1 (`.nvmrc`).
- Next.js: 16.4.6; React/React DOM: 19.3.1.
- TypeScript: 6.0.3 until the Next.js/ESLint toolchain fully supports TypeScript 7.
- Do not silently downgrade these versions; version changes must update README and lockfiles together.

- Keep the learning UI and numerical backend separated.
- Product scope: build a coherent UAV-control knowledge and interactive-learning platform. Teaching clarity, mathematical explanation, connected concepts, and high-quality experiments take priority over hardware deployment.
- Do not invent flight-test results. Label demo/synthetic data clearly.
- Keep the ten-stage curriculum in `lib/learning-curriculum.ts` as the single source of truth. Dashboard and roadmap must consume it directly; navigation may group or rename entry points but must preserve the same sequence and routes.
- Every learning page must show its position in the curriculum, prerequisites, stage output, and the next learning step.
- Preserve the dependency order: mathematical language → system abstraction → physical model → dynamic response/linearization → identification → discretization → constrained optimization → linear MPC → NMPC → integrated simulation.
- Explain the distinction between physical modelling and parameter identification, between identification and discretization, and between KKT conditions, QP problem structure, and numerical solvers.
- Every equation added to the learning content must define all symbols, units, frames, and continuous/discrete domains.
- Use standard stacked fractions and readable matrix layouts in KaTeX.
- For each major topic include: problem, prerequisites, motivation, equation, step-by-step derivation, numeric example, visual explanation, meaningful interactive experiment, limitations, stage output, and next-step handoff.
- Preserve raw experiment data. Derived/preprocessed datasets get new IDs.
- Every model version must record operating condition, sample time, data provenance, estimator, and validation metrics.
- For MPC, record solver status, feasibility, runtime, constraint activity, and why a simulated step is accepted or stopped. Benchmark alternative solvers on the same model, discretization, objective, constraints, sample time, and horizon; report distributions and feasibility, not a single best runtime. Solver timing is for algorithm comparison, not target-hardware acceptance.
- Quadrotor NMPC must use the same documented NED/FRD 17-state model as the simulator, include motor lag in the prediction, and validate RK4 multiple-shooting residuals and state/input constraints. Never claim hard real-time, hardware readiness, or flight readiness. Enforce a best-effort iteration-boundary deadline; on timeout/infeasibility return no motor command and stop the current simulation step.
- Closed-loop SIL must re-solve from measured (possibly noisy) state every sample, apply only an explicitly authorized first input to the simulated plant, and stop without applying a command on timeout/infeasibility.
- Clearly label synthetic data, imported measured datasets, numerical solver output, and software simulation. Hardware deployment, firmware/RTOS integration, HIL, and real-flight validation are out of scope.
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
- Clearly distinguish synthetic/demo data, imported measured datasets, browser-local data, cloud-persisted data, and software-simulation results.
- Never imply browser-local data is backed up or synchronized to the cloud.
- Prefer interactive plots, editable parameters, formula/variable links, guided derivations, searchable registries, comparisons, and exportable results over static screenshots or fixed example tables.
- Major lessons should include the problem, motivation, equation, symbol/unit/frame definitions, step-by-step derivation, numeric example, visual explanation, interactive experiment, engineering interpretation, and conclusion.
- When a control changes a parameter, synchronize all dependent formula values, numerical outputs, plots, and explanations; do not leave controls disconnected from what they claim to teach.


## Live-linked visualization contract
- All major simulation workbenches use a consistent split control/visualization layout, numeric range sliders, visible units, and responsive mobile stacking.
- Lightweight deterministic previews update formulas, intermediate values, plots, and engineering metrics immediately as controls move.
- Backend QP previews may be debounced; stale responses must be discarded when parameters change.
- Expensive nonlinear SQP, full RK4 trajectories, identification API runs, and multi-step SIL remain explicit actions. Clearly distinguish previews from solver results and integrated trajectories.
- Every visualization must label axes, units, coordinate frames, assumptions, and omitted dynamics. A slider is incomplete if only its displayed number changes.


## Synchronized simulation playback
- Reuse components/simulation-timeline.tsx for time/sample/prediction scrubbing.
- One selected index must update all related 2D cursor lines, 3D selected-state markers, and numeric readouts.
- Keep control and state timestamps distinct where the model requires it (e.g. u[k] at kTs produces x[k+1] at (k+1)Ts).
- Scrubbing is read-only inspection; it must not execute a control, rerun an expensive solver, or change the simulated plant state.
