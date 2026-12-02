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

## Recursive flight-dynamics parameter identification

The SIL identification experiment uses a bounded excitation log and a forgetting-factor RLS estimator. It estimates only parameters that are identifiable under explicit calibration assumptions.

### Translation: mass and linear drag

With NED gravity, body-to-NED rotation (R_{nb}), total rotor speed-square sum (S_\omega=\sum_i\omega_i^2), and zero unknown external force:

\[
\dot v_n=g_n-\frac{k_f}{m}S_\omega R_{nb}e_3-\frac{d_v}{m}v_n
\]

Define (\theta_t=[10^6 k_f/m,\ d_v/m]^T) and the per-axis regressor:

\[
\phi_{t,j}=
\begin{bmatrix}
10^{-6}S_\omega(R_{nb}e_3)_j & (v_n)_j
\end{bmatrix}^T,
\qquad
y_{t,j}=(g_n-\dot v_n)_j
\]

Then (y_{t,j}=\phi_{t,j}^T\theta_t). Given a calibrated (k_f):

\[
\hat m=\frac{10^6 k_f}{\hat\theta_{t,1}},
\qquad
\hat d_v=\hat m\hat\theta_{t,2}
\]

Without a known thrust coefficient, motion-only translation identifies (k_f/m) and (d_v/m), not (k_f), (m), and (d_v) independently.

### Rotation: diagonal inertia and shared angular damping

The rigid-body equation is:

\[
\tau=I\dot\omega+\omega\times(I\omega)+d_\omega\omega
\]

For (I=\operatorname{diag}(I_x,I_y,I_z)), each axis becomes a row of one linear regression:

\[
\begin{aligned}
\tau_x&=I_x\dot p-I_yqr+I_zqr+d_\omega p\\
\tau_y&=I_xrp+I_y\dot q-I_zrp+d_\omega q\\
\tau_z&=-I_xpq+I_ypq+I_z\dot r+d_\omega r
\end{aligned}
\]

The motor torque vector is computed from measured rotor speeds using the calibrated (k_f), (k_m), and arm length. Therefore inertia and damping estimates inherit any error in those calibration values.

### Motor lag

For a zero-order-held normalized motor command (u_k), target speed (\Omega_k=u_k\Omega_{max}), and first-order motor lag:

\[
\omega_{k+1}-\Omega_k
=\alpha(\omega_k-\Omega_k),
\qquad
\hat\tau_m=-\frac{T_s}{\ln\hat\alpha}
\]

### RLS update

For each scalar observation (y_k=\phi_k^T\theta+\epsilon_k):

\[
\begin{aligned}
K_k&=\frac{P_{k-1}\phi_k}{\lambda+\phi_k^TP_{k-1}\phi_k}\\
\hat\theta_k&=\hat\theta_{k-1}+K_k(y_k-\phi_k^T\hat\theta_{k-1})\\
P_k&=\lambda^{-1}(P_{k-1}-K_k\phi_k^TP_{k-1})
\end{aligned}
\]

The teaching experiment uses a fixed forgetting factor and Savitzky–Golay filtered derivatives. The UI plots convergence and compares estimates with the known SIL plant truth. Applying estimates updates only the controller model; absolute plant parameters remain frozen. The paired before/after benchmark also resets the plant to the same physical hover speed, so a change in controller mass does not silently change the plant's initial motor speed.

## Page-level learning continuity

Page learning context is derived from `lib/learning-curriculum.ts`, not duplicated in route components. Each route binds one or more ordered stage IDs. The shared component derives the prerequisite from the first stage, outcomes from all selected stages, and the handoff/next destination from the final stage. The learning roadmap reads the same stage records.

This removes a common source of curriculum drift: a page title or next-step link changing while the roadmap still describes the previous dependency.

## Equation trace contract

A major equation should expose:

1. **Prerequisites** — links to the exact concept or earlier derivation that supplies the mathematics.
2. **Variables** — links to the central dictionary entry, including units, coordinate frame, and continuous/discrete domain.
3. **Model source** — the implementation that consumes or computes the quantity.
4. **Experiment** — an interactive workbench where changing relevant parameters updates intermediate values and explanations.

The MathBlock trace metadata renders these links. Dictionary row IDs use the variable-<id> convention.

## Coverage status

The six derivation workbenches now expose direct variable-dictionary links for their controls and key numerical quantities. CI validates these links alongside inline derivation traces. The notation audit separates motor decay αₘ from SQP line-search αⱼ and keeps the scalar teaching-model drag cₙₗ distinct from physical quadrotor drag coefficients. The current implementation links the core equations in foundations, dynamics, identification, discretization, MPC/NMPC, the formula index, and all 57 derivation-lesson formulas. A shared trace registry and a CI validation script check registry keys, inline derivation links, and variable dictionary IDs. The same validator checks curriculum dependency edges and stage checkpoint alignment. This is a focused first-pass audit, not proof that every equation in every simulator and workbench has been audited. Remaining work:

- audit all major equations in foundations, dynamics, propulsion identification, RK4 implementation edge cases, MPC, NMPC, and closed-loop simulation;
- reconcile repeated symbol definitions against backend request/response schemas;
- audit remaining formulas in the interactive workbenches and integrated simulation for explicit variable/frame/unit definitions;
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
