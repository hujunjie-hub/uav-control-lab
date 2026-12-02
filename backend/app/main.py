from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routers import discretization, identification, mpc, nmpc, quadrotor

app = FastAPI(
    title="UAV Control Lab API",
    version="0.1.0",
    description="Numerical endpoints for UAV system identification and MPC learning experiments.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

app.include_router(identification.router, prefix="/api/v1")
app.include_router(discretization.router, prefix="/api/v1")
app.include_router(mpc.router, prefix="/api/v1")
app.include_router(quadrotor.router, prefix="/api/v1")
app.include_router(nmpc.router, prefix="/api/v1")


@app.get("/api/v1/health")
def health():
    return {"status": "ok", "service": "uav-control-lab-api", "version": "0.1.0"}
