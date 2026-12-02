# Derivation and equation traceability

## Purpose

This document defines how a learner moves from a displayed equation to its prerequisites, symbols, model implementation, and an experiment that exposes the equation's intermediate calculations.

The platform remains a teaching and software-simulation environment. Hardware deployment, RTOS, HIL, and real-flight validation are excluded.

## Shared conventions

- World frame: NED (north, east, down); body frame: FRD (forward, right, down).
- Attitude: scalar-first quaternion representing body-to-NED rotation.
- Translational force balance is expressed in NED. Body thrust is along body negative z because FRD z is positive down.
- Angular velocity and torque are expressed in FRD. The rigid-body equation is **I ω̇ + ω × (Iω) = τ**.
- Continuous-time models use t; sampled quantities use k; the sample interval is Tₛ.
- Process noise enters state evolution; measurement noise enters sensor observations.
- For condensed MPC, the objective uses the explicit convention **J = ½ UᵀHU + qᵀU**. Under this convention, **H = B̄ᵀQ̄B̄ + R̄** and **q = B̄ᵀQ̄(Āx₀ − Xᵣ)**. The backend's OSQP input is scaled as P=2H and q_OSQP=2q to represent the corresponding unhalved quadratic cost; scaling both terms by the same positive constant leaves the optimizer unchanged.

## Priority derivations

| Topic | Derivation chain | Interactive evidence | Implementation reference |
|---|---|---|---|
| Newton–Euler | NED force balance → body-to-world thrust rotation → acceleration; angular momentum → transport theorem → gyroscopic coupling → angular acceleration | Change mass, thrust, attitude, disturbance, inertia, body rates, and moments; inspect every intermediate vector | backend/app/routers/quadrotor.py |
| Statistical identification | State/measurement noise → regression matrix → least-squares objective → normal equations → residual variance → covariance assumptions → errors-in-variables / IV | Change sample count, process noise, measurement noise, and seed; inspect data, ΦᵀΦ, ΦᵀY, estimates, residuals, and uncertainty | backend/app/routers/identification.py |
| ZOH | LTI differential equation → variation-of-constants solution → input integral → variable substitution → augmented matrix exponential | Change sample time; inspect A_d, B_d, and the augmented exponential for a double integrator | backend/app/routers/discretization.py |
| MPC H/q | Stacked prediction → quadratic tracking cost → substitution → quadratic expansion → QP coefficients → inequality conversion | Change sample time, initial state, reference, and Q/R; inspect Ā, B̄, H, and q | backend/app/routers/mpc.py |
| RK4 | Taylor matching → explicit stage structure → Butcher order conditions → solve b=[1,2,2,1]/6 → local/global error | Inspect k₁–k₄ predicted states and slopes; vary Tₛ and substeps; compare Euler/RK2/RK4 and observed convergence order | backend/app/routers/quadrotor.py; backend/app/routers/nmpc.py |
| NMPC multiple shooting / SQP | Stack future states and controls → RK4 defect constraints → transition Jacobians → local QP → KKT active set → SQP step/line search → shifted warm start | Inspect decision-vector dimensions, node defects, block-sparse Jacobian, QP step/multipliers, and shifted controls; compare the teaching QP with the real SLSQP interface | backend/app/routers/nmpc.py; components/nmpc-sqp-workbench.tsx |

## Closed-loop one-step prediction error

At sample k, the optimizer receives the noisy measured state and predicts the first future node. The plant then receives the same first motor command but evolves with its separately configured parameters and disturbance:

- Predicted position: the first state node returned by the nominal NMPC model.
- Actual position: the perturbed plant state after applying the authorized first motor command.
- Prediction error: actual position minus predicted position.
- Position RMSE: sqrt(mean(||e_p||_2^2)) across completed authorized samples; maximum error is max(||e_p||_2).

The prediction begins from the noisy measured state, while the plant integration begins from its true internal state. Therefore this closed-loop prediction error includes sensor-noise effects, model mismatch, external disturbance, and the optimizer's remaining dynamics-constraint residual. Set sensor-noise standard deviations to zero and verify a small dynamics residual to isolate the model/plant mismatch contribution. Do not confuse this one-step prediction error with position tracking error relative to the target.

## Equation trace contract

A major equation should expose:

1. **Prerequisites** — links to the exact concept or earlier derivation that supplies the mathematics.
2. **Variables** — links to the central dictionary entry, including units, coordinate frame, and continuous/discrete domain.
3. **Model source** — the implementation that consumes or computes the quantity.
4. **Experiment** — an interactive workbench where changing relevant parameters updates intermediate values and explanations.

The MathBlock trace metadata renders these links. Dictionary row IDs use the variable-<id> convention.

## Coverage status

The current implementation covers six priority derivation chains and their key equations. This is a focused baseline, not proof that every formula in every chapter has been audited. Remaining work:

- audit all major equations in foundations, dynamics, propulsion identification, RK4 implementation edge cases, MPC, NMPC, and closed-loop simulation;
- reconcile repeated symbol definitions against backend request/response schemas;
- add explicit variable/frame/unit definitions wherever a formula is currently only accompanied by prose;
- add learner checkpoints for derivation transitions and common misconceptions;
- add automated interaction tests for the new workbenches.

## Numerical interpretation safeguards

- The Newton–Euler workbench is a local numeric teaching calculation, not a substitute for the full 17-state simulator. It omits translational drag by holding the displayed velocity at zero and includes the simulator's simplified angular damping coefficient.
- The ARX workbench uses synthetic, seeded data. Its covariance expression is shown with its classical assumptions; measured output in the regressor can violate exogeneity and introduce errors-in-variables bias.
- The ZOH example is exact for the displayed LTI double integrator under a constant input during each sample interval. It is not a claim that all sampled physical systems are exact under arbitrary intra-sample input variation.
- The RK4 workbench uses a one-dimensional nonlinear translation model with regularized quadratic drag. Its reference is a refined RK4 numerical solution, not an analytical truth; convergence order is meaningful only in the asymptotic region.
- The quadrotor implementation applies classical RK4 and normalizes the quaternion after each step; this projection is an engineering invariant correction outside the four RK stages.
- The NMPC/SQP workbench uses a two-step scalar nonlinear model, a positive diagonal Hessian approximation, and an enumerated box-constraint active set; it teaches the SQP subproblem and is not a replica of SciPy SLSQP internals.
- The NMPC backend computes the objective gradient and state-constraint Jacobian explicitly, while RK4 transition sensitivities use scale-aware forward finite differences; tests compare these sensitivities with independent central differences.
- Receding-horizon warm start shifts the previous control sequence and regenerates state-node guesses from the new measured initial state.
- The QP workbench uses a two-step double-integrator example, equal stage weights, and an explicit ½ objective convention. The current backend additionally weights the terminal state by 5; the workbench shows the coefficient construction rather than claiming identical numeric coefficients. It also displays the corresponding OSQP P=2H and q=2q scaling.
- All synthetic and numerical outputs remain teaching evidence; they are not measured aircraft data or hardware acceptance results.
