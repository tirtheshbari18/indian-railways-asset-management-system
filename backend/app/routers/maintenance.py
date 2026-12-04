"""Preventive maintenance schedules and calendar endpoints."""

import uuid
from datetime import date, datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user, require_roles
from app.models.asset import Asset
from app.models.maintenance import MaintenanceSchedule
from app.models.user import User
from app.models.work_order import WorkOrder
from app.schemas import (
    MaintenanceScheduleCreate,
    MaintenanceScheduleOut,
    MaintenanceScheduleUpdate,
    WorkOrderOut,
)
from app.services.audit_service import log_audit
from app.services.notification_service import create_notification

router = APIRouter(prefix="/maintenance-schedules", tags=["Preventive Maintenance"])


def _to_out(schedule: MaintenanceSchedule, today: date) -> MaintenanceScheduleOut:
    item = MaintenanceScheduleOut.model_validate(schedule)
    item.is_overdue = bool(schedule.is_active and schedule.next_due_date < today)
    return item


@router.get("", response_model=List[MaintenanceScheduleOut])
def list_schedules(
    asset_id: Optional[int] = Query(default=None),
    overdue_only: bool = Query(default=False),
    active_only: bool = Query(default=False),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    today = date.today()
    query = db.query(MaintenanceSchedule)
    if asset_id:
        query = query.filter(MaintenanceSchedule.asset_id == asset_id)
    if active_only:
        query = query.filter(MaintenanceSchedule.is_active.is_(True))
    if overdue_only:
        query = query.filter(
            MaintenanceSchedule.is_active.is_(True),
            MaintenanceSchedule.next_due_date < today,
        )
    rows = query.order_by(MaintenanceSchedule.next_due_date.asc()).all()
    return [_to_out(row, today) for row in rows]


@router.post("", response_model=MaintenanceScheduleOut, status_code=status.HTTP_201_CREATED)
def create_schedule(
    payload: MaintenanceScheduleCreate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(["ADMIN", "SUPERVISOR", "ENGINEER"])),
):
    asset = db.query(Asset).filter(Asset.id == payload.asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found.")

    schedule = MaintenanceSchedule(
        asset_id=payload.asset_id,
        title=payload.title.strip(),
        frequency_days=payload.frequency_days,
        last_performed_date=payload.last_performed_date,
        next_due_date=payload.next_due_date,
        estimated_cost_inr=payload.estimated_cost_inr,
        checklist_notes=payload.checklist_notes,
        assigned_department=payload.assigned_department or asset.owner_department,
        is_active=payload.is_active,
        created_by_id=actor.id,
    )
    db.add(schedule)
    db.flush()
    log_audit(
        db,
        actor=actor,
        action="PM_SCHEDULE_CREATED",
        entity_type="MAINTENANCE_SCHEDULE",
        entity_id=schedule.id,
        summary=f"Created PM schedule '{schedule.title}' for '{asset.asset_code}' (every {schedule.frequency_days}d).",
    )
    db.commit()
    db.refresh(schedule)
    return _to_out(schedule, date.today())


@router.patch("/{schedule_id}", response_model=MaintenanceScheduleOut)
def update_schedule(
    schedule_id: int,
    payload: MaintenanceScheduleUpdate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(["ADMIN", "SUPERVISOR", "ENGINEER"])),
):
    schedule = db.query(MaintenanceSchedule).filter(MaintenanceSchedule.id == schedule_id).first()
    if not schedule:
        raise HTTPException(status_code=404, detail="Maintenance schedule not found.")

    for key, val in payload.model_dump(exclude_unset=True).items():
        setattr(schedule, key, val)

    log_audit(
        db,
        actor=actor,
        action="PM_SCHEDULE_UPDATED",
        entity_type="MAINTENANCE_SCHEDULE",
        entity_id=schedule.id,
        summary=f"Updated PM schedule '{schedule.title}'.",
    )
    db.commit()
    db.refresh(schedule)
    return _to_out(schedule, date.today())


@router.post("/{schedule_id}/generate-work-order", response_model=WorkOrderOut, status_code=status.HTTP_201_CREATED)
def generate_work_order_from_schedule(
    schedule_id: int,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(["ADMIN", "SUPERVISOR", "ENGINEER"])),
):
    schedule = db.query(MaintenanceSchedule).filter(MaintenanceSchedule.id == schedule_id).first()
    if not schedule:
        raise HTTPException(status_code=404, detail="Maintenance schedule not found.")

    wo_number = f"WO-PM-{datetime.now(timezone.utc).strftime('%Y%m')}-{uuid.uuid4().hex[:5].upper()}"
    wo = WorkOrder(
        wo_number=wo_number,
        asset_id=schedule.asset_id,
        schedule_id=schedule.id,
        title=f"PM: {schedule.title}",
        description=schedule.checklist_notes or f"Scheduled preventive maintenance ({schedule.frequency_days}-day cycle).",
        work_type="PREVENTIVE",
        priority="HIGH" if schedule.next_due_date < date.today() else "MEDIUM",
        status="PENDING_APPROVAL",
        estimated_cost_inr=schedule.estimated_cost_inr,
        due_date=schedule.next_due_date,
        requested_by_id=actor.id,
    )
    db.add(wo)
    db.flush()

    create_notification(
        db,
        category="APPROVAL_REQUIRED",
        severity="INFO",
        title=f"PM Work Order Submitted: {wo.wo_number}",
        message=f"Preventive maintenance work order '{wo.title}' awaits supervisor approval.",
        entity_type="WORK_ORDER",
        entity_id=wo.id,
        target_role="SUPERVISOR",
    )
    log_audit(
        db,
        actor=actor,
        action="WO_GENERATED_FROM_PM",
        entity_type="WORK_ORDER",
        entity_id=wo.id,
        summary=f"Generated preventive work order '{wo.wo_number}' from schedule #{schedule.id}.",
    )
    db.commit()
    db.refresh(wo)
    return wo
