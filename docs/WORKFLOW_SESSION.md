# Closed-Loop Experiment Sessions

## Purpose

The engineering workbench connects three existing executable modules:

1. Quadrotor propulsion identification at /identification
2. Six-degree-of-freedom physics simulation at /models
3. Quadrotor nonlinear MPC at /mpc

Create a session on /workbench before running these modules. New saved artifacts are then attached to the active session.

## Session lifecycle

- **Active**: new artifacts are attached to this session.
- **Paused**: another session became active; the session can be resumed.
- **Completed**: the session was explicitly completed and is read-only.

Creating a new session pauses the previous active session. Resuming a paused session pauses the currently active one. Completing a session clears the active-session pointer but preserves its artifacts.

## Local storage contract

| Key | Content |
|---|---|
| uav-control-lab:experiment-sessions:v1 | Session metadata and artifact references |
| uav-control-lab:active-experiment-session:v1 | Current session ID |
| uav-control-lab:workflow-activity:v1 | Latest 100 compact workflow events |
| uav-control-lab:propulsion-model-versions:v1 | Versioned propulsion identification snapshots |
| uav-control-lab:active-propulsion-model-id:v1 | Selected propulsion model version |
| uav-control-lab:quadrotor-identified-parameters:v1 | Compatibility snapshot consumed by existing simulator and NMPC import buttons |

The workflow store can read the legacy single-snapshot propulsion key when no version list exists. Saving a new identification result registers a new version and keeps the compatibility snapshot available.

## Artifact lineage

- **Identification**: stores model ID, validation label, kf, km, τm, and fit summaries.
- **Model activation/loading**: records which propulsion version was selected or loaded by a downstream module.
- **Simulation**: records the saved six-degree-of-freedom run ID, integration method, duration, sample period, peak speed/tilt, hover feasibility, and model version ID. Full traces remain in the existing simulation history/export.
- **NMPC**: records the solver outcome, runtime, iterations, objective, dynamics residual, active-constraint count, horizon, and model version ID.

A session stores references and compact summaries, not duplicate raw datasets or full simulation traces.

## Provenance and limitations

- Synthetic propulsion parameters remain labelled **synthetic-only**.
- CSV bench parameters remain labelled **needs-independent-validation**.
- A model version is not automatically flight-ready when activated or loaded.
- Session metadata and activity logs are browser-local. Clearing site data can remove them; they are not backed up or synchronized to another device.
- Browser-local sessions are an orchestration milestone, not yet a transactional experiment database. Immutable raw datasets, durable lineage, user authentication, and Supabase persistence remain future work.

## Recommended operating sequence

1. Open /workbench and create a named experiment session.
2. Run propulsion identification and save the result as a model version.
3. Return to /workbench and confirm the version and provenance label.
4. Select the desired model version as current.
5. Open /models, load the identified parameters, run the six-degree-of-freedom simulation, and save the run.
6. Open /mpc, load the same propulsion parameters, solve NMPC, and inspect feasibility and solver diagnostics.
7. Return to /workbench to review the linked artifacts and activity timeline.
8. Complete the session when the experiment is finished.
