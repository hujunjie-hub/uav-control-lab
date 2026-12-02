import numpy as np
from fastapi import APIRouter, HTTPException

from app.schemas import LeastSquaresRequest, LeastSquaresResponse

router = APIRouter(prefix="/identification", tags=["system-identification"])


@router.post("/least-squares", response_model=LeastSquaresResponse)
def estimate_arx(request: LeastSquaresRequest) -> LeastSquaresResponse:
    """Estimate y[k+1] = a*y[k] + b*u[k] + c using numerically stable least squares."""
    y = np.asarray(request.output, dtype=float)
    u = np.asarray(request.input, dtype=float)
    if not np.all(np.isfinite(y)) or not np.all(np.isfinite(u)):
        raise HTTPException(status_code=422, detail="input and output must contain finite values")

    phi = np.column_stack((y[:-1], u, np.ones_like(u)))
    theta, _, rank, _ = np.linalg.lstsq(phi, y[1:], rcond=None)
    if rank < phi.shape[1]:
        raise HTTPException(status_code=422, detail="regressor matrix is rank deficient; excitation is insufficient")

    prediction = phi @ theta
    residual = y[1:] - prediction
    rmse = float(np.sqrt(np.mean(residual**2)))
    total = float(np.sum((y[1:] - np.mean(y[1:])) ** 2))
    r2 = float(1.0 - np.sum(residual**2) / total) if total > 1e-15 else 0.0
    return LeastSquaresResponse(
        a=float(theta[0]), b=float(theta[1]), c=float(theta[2]),
        rmse=rmse, r2=r2, samples=int(u.size)
    )
