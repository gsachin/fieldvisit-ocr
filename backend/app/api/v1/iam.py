from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.api import idempotency
from app.api.deps import ClientAuth, require_system_admin
from app.api_schemas.iam import (
    ApprovalCoverageOut,
    TeamAdminOut,
    TeamCreateRequest,
    TeamUpdateRequest,
    UserAdminOut,
    UserCreateRequest,
    UserUpdateRequest,
)
from app.db.session import get_db
from app.services import identity
from app.services import inventory as inventory_service

router = APIRouter(tags=["iam"])


@router.get("/users", response_model=list[UserAdminOut])
def list_users(
    auth: ClientAuth = Depends(require_system_admin),
    db: Session = Depends(get_db),
    q: str | None = Query(default=None, max_length=200),
    limit: int = Query(default=50, ge=1, le=200),
):
    return identity.list_users_admin(db, q=q, limit=limit)


@router.post("/users", response_model=UserAdminOut, status_code=201)
def create_user(
    payload: UserCreateRequest,
    request: Request,
    auth: ClientAuth = Depends(require_system_admin),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db, "users.admin_create", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    user = identity.create_user_admin(
        db,
        phone=payload.phone,
        name=payload.name,
        email=payload.email,
        employee_code=payload.employee_code,
        status=payload.status,
        roles=payload.roles,
        team_id=payload.team_id,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    # IU-007: assigning another active approver recovers orphaned proposals.
    inventory_service.resolve_no_approver_pending(
        db, actor=actor, request_id=getattr(request.state, "request_id", None)
    )
    db.commit()
    result = identity.admin_user(db, user)
    idempotency.save_result(
        db,
        "users.admin_create",
        key,
        body,
        201,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.patch("/users/{user_id}", response_model=UserAdminOut)
def update_user(
    user_id: uuid.UUID,
    payload: UserUpdateRequest,
    request: Request,
    auth: ClientAuth = Depends(require_system_admin),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    user = identity.update_user_admin(
        db,
        user_id,
        payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    # IU-007: activating/assigning an approver recovers orphaned proposals.
    inventory_service.resolve_no_approver_pending(
        db, actor=actor, request_id=getattr(request.state, "request_id", None)
    )
    db.commit()
    return identity.admin_user(db, user)


@router.get("/admin/approval-coverage", response_model=ApprovalCoverageOut)
def approval_coverage(
    _auth: ClientAuth = Depends(require_system_admin),
    db: Session = Depends(get_db),
):
    """IU-007: active normal/override approver coverage for setup readiness."""

    return identity.approval_coverage(db)


@router.get("/teams", response_model=list[TeamAdminOut])
def list_teams(
    auth: ClientAuth = Depends(require_system_admin),
    db: Session = Depends(get_db),
    limit: int = Query(default=200, ge=1, le=200),
):
    return identity.list_teams_admin(db, limit=limit)


@router.post("/teams", response_model=TeamAdminOut, status_code=201)
def create_team(
    payload: TeamCreateRequest,
    request: Request,
    auth: ClientAuth = Depends(require_system_admin),
    db: Session = Depends(get_db),
):
    settings = request.app.state.settings
    assert auth.user is not None
    actor = auth.user
    key = idempotency.idempotency_key(request)
    body = payload.model_dump(mode="json")
    replay = idempotency.get_replay(
        db, "teams.admin_create", key, body, settings.idempotency_ttl_hours, request=request
    )
    if replay is not None:
        return idempotency.replay_response(replay)

    team = identity.create_team_admin(
        db,
        name=payload.name,
        manager_user_id=payload.manager_user_id,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    result = identity.admin_team(db, team)
    idempotency.save_result(
        db,
        "teams.admin_create",
        key,
        body,
        201,
        result,
        settings.idempotency_ttl_hours,
    )
    db.commit()
    return result


@router.patch("/teams/{team_id}", response_model=TeamAdminOut)
def update_team(
    team_id: uuid.UUID,
    payload: TeamUpdateRequest,
    request: Request,
    auth: ClientAuth = Depends(require_system_admin),
    db: Session = Depends(get_db),
):
    assert auth.user is not None
    actor = auth.user
    team = identity.update_team_admin(
        db,
        team_id,
        payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
    )
    return identity.admin_team(db, team)
