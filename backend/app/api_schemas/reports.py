from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class VisitReportRow(BaseModel):
    ticket_id: UUID
    ticket_code: str
    status: str
    approval_state: str
    centre_id: UUID
    centre_name: str | None = None
    district: str | None = None
    engineer_id: UUID
    engineer_name: str | None = None
    service_type: str | None = None
    model_id: UUID | None = None
    model_name: str | None = None
    equipment_serial: str | None = None
    created_at: datetime
    completed_at: datetime | None = None
    verification: str


class ReportScopeInfo(BaseModel):
    """MDA-284: effective actor scope returned with reports and exports."""

    code: str
    label: str


class VisitReportPage(BaseModel):
    items: list[VisitReportRow] = Field(default_factory=list)
    next_cursor: str | None = None
    # G13/RM-079/RM-082: filtered + scoped totals (all pages, not just this page).
    total_count: int = 0
    status_counts: dict[str, int] = Field(default_factory=dict)
    # MDA-284: additive optional metadata; always populated by the route.
    scope: ReportScopeInfo | None = None


class MaterialReportRow(BaseModel):
    transaction_id: UUID
    ticket_id: UUID | None = None
    ticket_code: str | None = None
    material_id: UUID
    material_code: str
    material_name: str
    transaction_type: str
    quantity: float
    unit: str
    status: str
    centre_id: UUID | None = None
    centre_name: str | None = None
    engineer_id: UUID
    engineer_name: str | None = None
    created_at: datetime
    approved_at: datetime | None = None
    # MDA-247: ledger trace fields for cycle-count variance adjustments.
    reason: str | None = None
    count_session_id: UUID | None = None
    count_code: str | None = None


class MaterialQuantityTotal(BaseModel):
    unit: str
    transaction_type: str
    quantity: float


class MaterialReportPage(BaseModel):
    items: list[MaterialReportRow] = Field(default_factory=list)
    next_cursor: str | None = None
    # G13/RM-079/RM-082: totals grouped by unit and transaction type; unlike
    # units are never summed together.
    total_count: int = 0
    quantity_totals: list[MaterialQuantityTotal] = Field(default_factory=list)
    # MDA-284: additive optional metadata; always populated by the route.
    scope: ReportScopeInfo | None = None


class TeamReportPerson(BaseModel):
    user_id: UUID
    name: str
    status: str
    roles: list[str] = Field(default_factory=list)


class TeamReportReportee(TeamReportPerson):
    other_team_names: list[str] = Field(default_factory=list)


class TeamReportRow(BaseModel):
    team_id: UUID
    team_name: str
    created_at: datetime | None = None
    manager: TeamReportPerson | None = None
    reportees: list[TeamReportReportee] = Field(default_factory=list)
    reportee_count: int = 0
    warnings: list[str] = Field(default_factory=list)


class TeamReportSummary(BaseModel):
    team_count: int = 0
    managed_count: int = 0
    unmanaged_count: int = 0
    # Reportee memberships (a person in two teams counts twice).
    reportee_count: int = 0
    # Distinct reportee users across the returned filter set.
    unique_reportee_count: int = 0
    warning_count: int = 0


class TeamReportPage(BaseModel):
    items: list[TeamReportRow] = Field(default_factory=list)
    next_cursor: str | None = None
    total_count: int = 0
    summary: TeamReportSummary = Field(default_factory=TeamReportSummary)
    scope: ReportScopeInfo | None = None


class ReportCentreOption(BaseModel):
    id: UUID
    centre_code: str | None = None
    centre_name: str
    district: str | None = None


class ReportEngineerOption(BaseModel):
    id: UUID
    name: str
    employee_code: str | None = None


class ReportMaterialOption(BaseModel):
    id: UUID
    code: str
    name: str
    unit: str
    active: bool = True


class ReportModelOption(BaseModel):
    id: UUID
    product_code: str
    name: str
    active: bool = True


class ReportServiceTypeOption(BaseModel):
    id: UUID
    code: str
    label: str
    active: bool = True


class ReportFilterOptions(BaseModel):
    centres: list[ReportCentreOption] = Field(default_factory=list)
    engineers: list[ReportEngineerOption] = Field(default_factory=list)
    materials: list[ReportMaterialOption] = Field(default_factory=list)
    models: list[ReportModelOption] = Field(default_factory=list)
    service_types: list[ReportServiceTypeOption] = Field(default_factory=list)
