from __future__ import annotations

from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ResolveRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    phone: str = Field(min_length=7, max_length=24)


class RegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    phone: str = Field(min_length=7, max_length=24)
    name: str = Field(min_length=2, max_length=200)
    employee_code: str | None = Field(default=None, max_length=50)


class TeamOut(BaseModel):
    id: UUID
    name: str


class UserOut(BaseModel):
    id: UUID
    name: str
    phone: str
    status: str
    roles: list[str] = Field(default_factory=list)
    team: TeamOut | None = None


class ResolveResponse(BaseModel):
    registered: bool
    user: UserOut | None = None
    allowed_actions: list[str] = Field(default_factory=list)
