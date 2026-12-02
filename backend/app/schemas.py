from pydantic import BaseModel, Field, model_validator


class LeastSquaresRequest(BaseModel):
    input: list[float] = Field(min_length=4, max_length=5000)
    output: list[float] = Field(min_length=5, max_length=5001)
    model: str = "arx_1_1"

    @model_validator(mode="after")
    def validate_lengths(self):
        if len(self.output) != len(self.input) + 1:
            raise ValueError("output length must equal input length + 1")
        if self.model != "arx_1_1":
            raise ValueError("only arx_1_1 is supported in this starter")
        return self


class ParameterStd(BaseModel):
    a: float
    b: float
    c: float


class LeastSquaresResponse(BaseModel):
    a: float
    b: float
    c: float
    rmse: float
    r2: float
    samples: int
    predicted: list[float]
    residual: list[float]
    parameter_std: ParameterStd
    condition_number: float
    residual_autocorrelation: list[float]


class ZOHRequest(BaseModel):
    A: list[list[float]]
    B: list[list[float]]
    sample_time: float = Field(gt=0, le=1.0)

    @model_validator(mode="after")
    def validate_dimensions(self):
        n = len(self.A)
        if n == 0 or any(len(row) != n for row in self.A):
            raise ValueError("A must be a non-empty square matrix")
        if len(self.B) != n or not self.B[0] or any(len(row) != len(self.B[0]) for row in self.B):
            raise ValueError("B must have the same row count as A and a consistent column count")
        return self


class ZOHResponse(BaseModel):
    Ad: list[list[float]]
    Bd: list[list[float]]
    sample_time: float


class LinearMPCRequest(BaseModel):
    initial_position: float
    initial_velocity: float
    target_position: float
    sample_time: float = Field(gt=0, le=0.2)
    horizon: int = Field(ge=5, le=80)
    q_position: float = Field(gt=0, le=10000)
    q_velocity: float = Field(ge=0, le=10000)
    r_acceleration: float = Field(gt=0, le=10000)
    max_acceleration: float = Field(gt=0, le=20)
    max_velocity: float = Field(gt=0, le=100)
    time_limit: float = Field(default=0.05, gt=0, le=1.0)
    max_iterations: int = Field(default=4000, ge=100, le=20000)


class LinearMPCResponse(BaseModel):
    status: str
    feasible: bool
    solver_time_ms: float
    iterations: int
    objective: float | None
    first_control: float | None
    control_sequence: list[float]
    predicted_states: list[list[float]]
    max_predicted_velocity: float
    active_constraints: list[str]
    message: str
