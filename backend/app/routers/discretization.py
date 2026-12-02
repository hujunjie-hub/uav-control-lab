import numpy as np
from scipy.linalg import expm
from fastapi import APIRouter, HTTPException

from app.schemas import ZOHRequest, ZOHResponse

router = APIRouter(prefix="/discretization", tags=["discretization"])


@router.post("/zoh", response_model=ZOHResponse)
def discretize_zoh(request: ZOHRequest) -> ZOHResponse:
    """Exact sampled-data discretization for a linear model with zero-order-held input."""
    A = np.asarray(request.A, dtype=float)
    B = np.asarray(request.B, dtype=float)
    if not np.all(np.isfinite(A)) or not np.all(np.isfinite(B)):
        raise HTTPException(status_code=422, detail="A and B must contain finite values")
    n, m = B.shape
    augmented = np.zeros((n + m, n + m), dtype=float)
    augmented[:n, :n] = A
    augmented[:n, n:] = B
    transition = expm(augmented * request.sample_time)
    Ad = transition[:n, :n]
    Bd = transition[:n, n:]
    return ZOHResponse(Ad=Ad.tolist(), Bd=Bd.tolist(), sample_time=request.sample_time)
