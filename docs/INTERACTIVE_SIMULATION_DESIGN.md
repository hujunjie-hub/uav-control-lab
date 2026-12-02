# Live-linked interactive simulation design

## Product intent

Every simulation should teach causality: changing one physical or mathematical parameter must visibly change the quantities that depend on it. Controls, equations, intermediate values, plots, and engineering interpretation are one connected workbench.

## Shared interaction layout

- Desktop: parameter/control region on the left; live visualization and derived metrics on the right.
- Mobile: stack controls above visualization without hiding any variable or result.
- Use one consistent range-slider treatment, show the current numeric value and unit beside each control, and keep reset/landmark actions close to the controls.
- The visualization should occupy the majority of the workbench width. Use 2D curves for time responses and residuals; use 3D surfaces/trajectories only when geometry or spatial state adds explanatory value.
- Axis labels, units, coordinate frames, and color semantics must be explicit. Plot colors are semantic: blue for objective/estimate signals, green for constraint/reference signals, amber for targets or warnings.

## Update semantics

1. **Immediate deterministic preview:** lightweight client-side equations and numerical experiments recompute from current state on every slider change. Examples: first/second-order response, closed-form ZOH matrices, RK4 step integration, local ARX least-squares preview, Lagrange geometry, and instantaneous quadrotor force/torque.
2. **Debounced solver preview:** a backend-backed but comparatively small solve such as the linear MPC QP may re-run after a short debounce (currently 420 ms) when the configuration changes. Cancel stale requests and discard stale responses.
3. **Explicit expensive simulation:** nonlinear SQP, full six-degree-of-freedom RK4, parameter-identification API runs, and multi-step closed-loop SIL remain explicit actions. While the user drags controls, update a clearly labelled geometric or analytical preview, but do not automatically launch expensive work for every pointer event.
4. **No false equivalence:** a static/instantaneous preview is not an integrated trajectory; a local preview is not a backend solver result; a solver-feasible prediction is not a hardware/flight result. Labels must state what is computed and what is omitted.

## Current coverage

- **Constrained optimization:** LagrangeGeometryWorkbench visualizes the objective surface, equality-constraint boundary, current feasible point, gradient directions, projected multiplier, alignment residual, and sampled boundary extrema.
- **System dynamics:** DynamicResponseWorkbench compares first- and second-order step responses and links gain, input, time constant, damping ratio, and natural frequency to the curve and metrics.
- **Discretization:** DiscretizationLab recalculates the exact ZOH matrices for the selected linear second-order model and the RK4 response while parameters move; position error (m) and velocity error (m/s) are plotted and reported separately.
- **System identification:** IdentificationLab creates a deterministic live dataset preview, solves the local ARX least-squares normal equations, and updates excitation/output/prediction/residual plots. QuadrotorMotorIdentificationLab also regenerates synthetic motor RPM/thrust/yaw-torque signals live, or previews imported CSV data without altering it. OLS/IV fitting and independent holdout validation remain explicit FastAPI actions.
- **Linear MPC:** MpcWorkbench re-solves the QP after a 420 ms quiet period; stepping still applies only an explicitly authorized first control.
- **Quadrotor physics:** QuadrotorWorkbench shows a live X-layout motor diagram, target-speed-derived thrust, body torque, thrust-to-weight ratio, and initial NED acceleration. This preview omits motor lag and time integration; the full trajectory remains the backend RK4 run.
- **NMPC and closed-loop SIL:** target coordinates drive a live 3D current-to-target geometry view. SQP and SIL remain explicit operations with feasibility, residual, deadline, and control-authorization diagnostics.

## Acceptance checks

- Dragging each visible slider updates the displayed value and all dependent preview outputs without a separate Run click, except where the control is explicitly documented as an expensive solver/SIL action.
- A parameter change invalidates stale solver results; no old prediction is shown as if it corresponded to the new configuration.
- The UI distinguishes live preview, backend solve, integrated simulation, and saved run data.
- Reset restores the documented baseline and recomputes the preview.
- Desktop split layout and mobile stacking remain usable; charts resize without clipping labels or controls.
- Every chart has meaningful axes, units, legend labels, and coordinate-frame semantics.
- Solver and simulation failures remain visible; failed/infeasible outputs are never presented as authorized controls.
