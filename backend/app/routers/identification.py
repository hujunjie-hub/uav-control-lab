import numpy as np
from fastapi import APIRouter, HTTPException

from app.schemas import LeastSquaresRequest, LeastSquaresResponse, ParameterStd

router = APIRouter(prefix="/identification", tags=["system-identification"])


@router.post("/least-squares", response_model=LeastSquaresResponse)
def estimate_arx(request: LeastSquaresRequest) -> LeastSquaresResponse:
    """Estimate y[k+1] = a*y[k] + b*u[k] + c with diagnostics."""
    y = np.asarray(request.output, dtype=float)
    u = np.asarray(request.input, dtype=float)
    if not np.all(np.isfinite(y)) or not np.all(np.isfinite(u)):
        raise HTTPException(status_code=422, detail="input and output must contain finite values")

    phi = np.column_stack((y[:-1], u, np.ones_like(u)))
    theta, _, rank, _ = np.linalg.lstsq(phi, y[1:], rcond=None)
    if rank < phi.shape[1]:
        raise HTTPException(
            status_code=422,
            detail="regressor matrix is rank deficient; excitation is insufficient",
        )

    prediction = phi @ theta
    residual = y[1:] - prediction
    samples = int(u.size)
    degrees_of_freedom = samples - phi.shape[1]
    rmse = float(np.sqrt(np.mean(residual**2)))
    total = float(np.sum((y[1:] - np.mean(y[1:])) ** 2))
    r2 = float(1.0 - np.sum(residual**2) / total) if total > 1e-15 else 0.0

    residual_variance = float(np.sum(residual**2) / degrees_of_freedom)
    covariance = residual_variance * np.linalg.pinv(phi.T @ phi)
    standard_deviation = np.sqrt(np.maximum(np.diag(covariance), 0.0))

    centered = residual - np.mean(residual)
    energy = float(centered @ centered)
    autocorrelation = []
    for lag in range(1, min(11, samples)):
        value = float(centered[:-lag] @ centered[lag:]) / energy if energy > 1e-15 else 0.0
        autocorrelation.append(value)

    return LeastSquaresResponse(
        a=float(theta[0]),
        b=float(theta[1]),
        c=float(theta[2]),
        rmse=rmse,
        r2=r2,
        samples=samples,
        predicted=prediction.tolist(),
        residual=residual.tolist(),
        parameter_std=ParameterStd(
            a=float(standard_deviation[0]),
            b=float(standard_deviation[1]),
            c=float(standard_deviation[2]),
        ),
        condition_number=float(np.linalg.cond(phi)),
        residual_autocorrelation=autocorrelation,
    )
