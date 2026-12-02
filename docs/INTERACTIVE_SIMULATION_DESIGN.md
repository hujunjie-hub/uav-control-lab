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


## Phase 7 continuation — intermediate-state and whole-model visuals

- **Newton–Euler:** two frame-aware vector diagrams show NED force balance and FRD torque balance. The vectors and their component legends update with mass, attitude, angular velocity, inertia and applied force/moment.
- **Statistics / OLS:** the signal chart is paired with a separate residual sequence. A ±2σ̂ band is only a descriptive reference from the fitted residual variance; it is not presented as a guaranteed confidence interval.
- **ZOH:** sample time, initial position, initial velocity and held acceleration update the exact A_d/B_d matrices, one-step prediction, continuous analytic trajectory and discrete sample markers. The constant-input assumption is explicit.
- **Condensed QP:** two candidate-control sliders move a point over the quadratic objective contours. The plot displays the unconstrained optimum and gradient direction; it does not claim that the candidate or unconstrained optimum satisfies the MPC box constraints.
- **RK4:** k₁–k₄ state estimates, local slopes and the position–velocity phase-plane path update together with force, mass, drag, sample interval and substep count.
- **SQP:** every explicit iteration appends the calculated merit and maximum dynamics defect to a two-trace convergence plot. Parameter changes and reset rebuild the history from the new initial guess.
- **Closed-loop SIL:** physical parameters, timing, constraints, disturbances, mismatch and noise use sliders. Q/R weights use logarithmic sliders. A nominal-hover analytical preview reports hover speed, thrust-to-weight capability, motor lag and mismatch acceleration; the real closed-loop trajectory is still produced only by running SIL.
- **NMPC:** target geometry is paired with live vehicle-capability estimates derived from mass, thrust coefficient, maximum motor speed and tilt limit. These are analytical previews, not SQP trajectories.
- **Propulsion holdout validation:** operating-condition values use sliders; batch identifiers and names remain text inputs.

## Extended acceptance checks

- The Newton–Euler force and moment vector legends change when their contributing parameters move.
- OLS residual path, ZOH continuous/sample curves, QP contour candidate cost and RK4 phase-plane stages update without a separate run action.
- SQP convergence history grows only after a real teaching iteration and resets when its model parameters change.
- Closed-loop and NMPC analytical capability metrics change with the corresponding physical parameters before SIL/SQP is run.
- Logarithmic weight sliders preserve meaningful resolution at both small and large Q/R values.
- Browser tests exercise slider-to-formula, slider-to-plot, slider-to-vector, and preview invalidation behaviour.
