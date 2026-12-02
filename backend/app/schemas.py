from pydantic import BaseModel, Field, model_validator


class LeastSquaresRequest(BaseModel):
    input: list[float] = Field(min_length=3)
    output: list[float] = Field(min_length=4)
    model: str = "arx_1_1"

    @model_validator(mode="after")
    def validate_lengths(self):
        if len(self.output) != len(self.input) + 1:
            raise ValueError("output length must equal input length + 1")
        if self.model != "arx_1_1":
            raise ValueError("only arx_1_1 is supported in this starter")
        return self


class LeastSquaresResponse(BaseModel):
    a: float
    b: float
    c: float
    rmse: float
    r2: float
    samples: int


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
