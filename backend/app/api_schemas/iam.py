from __future__ import annotations

from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

UserStatusValue = Literal["active", "suspended", "pending_verification"]


class TeamRef(BaseModel):
    id: UUID
    name: str


class UserAdminOut(BaseModel):
    id: UUID
    phone: str
    name: str
    email: str | None = None
    employee_code: str | None = None
    status: str
    roles: list[str] = Field(default_factory=list)
    team: TeamRef | None = None
    is_break_glass: bool = False


class UserCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    phone: str = Field(min_length=7, max_length=24)
    name: str = Field(min_length=2, max_length=200)
    email: str | None = Field(default=None, max_length=320)
    employee_code: str | None = Field(default=None, max_length=50)
    status: UserStatusValue = "active"
    roles: list[str] = Field(default_factory=list, max_length=10)
    team_id: UUID | None = None


class UserUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=2, max_length=200)
    email: str | None = Field(default=None, max_length=320)
    employee_code: str | None = Field(default=None, max_length=50)
    status: UserStatusValue | None = None
    roles: list[str] | None = Field(default=None, max_length=10)
    team_id: UUID | None = None


class TeamAdminOut(BaseModel):
    id: UUID
    name: str
    manager_user_id: UUID | None = None
    manager_name: str | None = None
    member_count: int = 0


class TeamCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=2, max_length=120)
    manager_user_id: UUID | None = None


class TeamUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=2, max_length=120)
    manager_user_id: UUID | None = None


class CoverageApproverOut(BaseModel):
    id: UUID
    name: str
    roles: list[str] = Field(default_factory=list)


class ApprovalCoverageOut(BaseModel):
    """IU-007: global active-approver coverage for safe second-person approval."""

    minimum_required: int = 2
    normal_approver_count: int
    override_approver_count: int
    normal_covered: bool
    override_covered: bool
    needs_attention: bool
    active_approvers: list[CoverageApproverOut] = Field(default_factory=list)
