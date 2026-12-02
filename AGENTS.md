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

- Every simulation workbench follows the same visual hierarchy: parameter controls on the left, the live model/plot and derived metrics on the right; stack the two regions on narrow screens.
- A slider must update every dependent value, formula, plot, and explanation during the same interaction. A control is not complete if it only changes its displayed number.
- Use client-side deterministic calculations for lightweight mathematical experiments. Use a short debounce for responsive backend-backed previews such as the linear MPC QP.
- Expensive nonlinear optimization and multi-step SIL remain explicit actions. While parameters are being dragged, show a clearly labelled live geometric/analytical preview; never imply that a solver has run or that a preview is an authorized control output.
- Distinguish instantaneous/steady-state previews from integrated trajectories. Label assumptions such as omitted motor lag, omitted noise, or simplified dynamics beside the visualization.
- Prefer a meaningful 2D/3D plot, vector diagram, constraint boundary, or time-response curve over decorative illustrations. Every axis, unit, coordinate frame, and gradient/vector meaning must be visible.
- Provide direct reset and extrema/landmark navigation where it helps learners inspect the parameter space.


## Range-control and causal-visualization rules

- Continuous physical parameters, reference coordinates, noise levels, constraints, sampling intervals and optimizer tuning values should use range sliders with the current numeric value and unit visible beside the track.
- Use logarithmic slider mapping for positive weights or coefficients that span several orders of magnitude; keep identifiers, seeds, names and imported-file metadata as direct inputs.
- Every slider must drive the dependent formula, intermediate values, plot/vector diagram and engineering interpretation from the same state. Updating only the displayed number is not an acceptable implementation.
- Where quantities have different physical units (for example position and velocity error), show separate curves and metrics rather than combining them into a dimensionally ambiguous norm.
- A live analytic preview must identify its assumptions and must not be labelled as an integrated trajectory, solver result or authorized control. Expensive SQP, identification API and SIL runs remain explicit actions.
- Numerical workbenches should provide meaningful geometry: NED/FRD vector diagrams, residual traces, continuous-versus-sampled trajectories, QP contours, RK4 phase-plane stages or solver convergence traces as appropriate.
