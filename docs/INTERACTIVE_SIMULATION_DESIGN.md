# Live-linked interactive simulation design

## Goal
Every simulation teaches causality: changing one parameter visibly updates all dependent quantities, equations, intermediate states, plots, and engineering interpretation.

## Interaction pattern
- Desktop: controls on the left, live visualization and derived metrics on the right. Mobile: stack controls above results.
- Show the current value and unit beside every slider. Provide reset and meaningful landmarks where useful.
- Use 2D curves for time response/error; use 3D surfaces and trajectories only when spatial geometry adds explanatory value.
- Label axes, units, coordinate frames, color semantics, and model assumptions.

## Update policy
1. Lightweight deterministic previews update immediately.
2. Small backend solves may debounce after a short quiet period and must discard stale responses.
3. Expensive nonlinear SQP, full six-DOF RK4, formal identification runs, and multi-step SIL remain explicit actions.
4. Never present an algebraic preview as an integrated trajectory, solver result, or hardware/flight result.

## Coverage
- Lagrange: objective surface, ellipse constraint, candidate point, gradients, projected multiplier, residual, extrema.
- Dynamics: first-/second-order response, gain/input/time constant/damping/natural frequency.
- Discretization: exact ZOH matrices and RK4 comparison with position/velocity errors.
- Identification: live dataset/noise and local ARX preview; FastAPI run remains explicit.
- Quadrotor: X motor map, per-motor and total thrust, body torque, thrust-to-weight and NED acceleration preview.
- MPC/NMPC/SIL: parameter-linked QP/target geometry; expensive solver and SIL actions remain explicit.

## Acceptance
- Every slider updates all dependent preview outputs without a separate run action unless documented as expensive.
- Changed parameters invalidate stale solver outputs.
- Reset restores the baseline and recomputes.
- Plots remain responsive on desktop and mobile.
- Failure/infeasibility is visible and never treated as an authorized control.


## Shared timeline interaction
- Use one selected index to drive every chart that describes the same time sample or prediction node.
- Show the selected time/index and engineering readouts at that exact sample; use a shared cursor line on 2D plots and a selected marker on 3D trajectories.
- Keep input and resulting state timing explicit: for identification, u[k] is applied at kTs and y[k+1] is observed at (k+1)Ts; for MPC/NMPC, show the control u[k] alongside the resulting predicted state x[k+1].
- Scrubbing is inspection only. It must not re-run solvers, mutate the physical model, or authorize a control output.
- Coverage: six-DOF physics, closed-loop SIL, system identification, ZOH/RK4, linear MPC, and quadrotor NMPC prediction.
