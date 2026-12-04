"""Work orders and role-based approval workflow endpoints."""

import csv
import io
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user, require_roles
from app.models.asset import Asset
from app.models.defect import Defect
from app.models.maintenance import MaintenanceSchedule
from app.models.user import User
from app.models.work_order import WorkOrder
from app.schemas import (
    WorkOrderApprovalRequest,
    WorkOrderCompleteRequest,
    WorkOrderCreate,
    WorkOrderOut,
)
from app.services.audit_service import log_audit
from app.services.notification_service import create_notification

router = APIRouter(prefix="/work-orders", tags=["Work Orders & Approvals"])


@router.get("", response_model=List[WorkOrderOut])
def list_work_orders(
    asset_id: Optional[int] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    priority: Optional[str] = Query(default=None),
    overdue_only: bool = Query(default=False),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    today = date.today()
    query = db.query(WorkOrder)
    if asset_id:
        query = query.filter(WorkOrder.asset_id == asset_id)
    if status_filter:
        query = query.filter(WorkOrder.status == status_filter)
    if priority:
        query = query.filter(WorkOrder.priority == priority)
    if overdue_only:
        query = query.filter(
            WorkOrder.due_date.isnot(None),
            WorkOrder.due_date < today,
            WorkOrder.status.notin_(["COMPLETED", "CLOSED", "REJECTED"]),
        )
    return query.order_by(WorkOrder.created_at.desc(), WorkOrder.id.desc()).all()


@router.get("/export/csv")
def export_work_orders_csv(
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    rows = db.query(WorkOrder).order_by(WorkOrder.id.asc()).all()
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "wo_number",
            "asset_id",
            "title",
            "work_type",
            "priority",
            "status",
            "estimated_cost_inr",
            "actual_cost_inr",
            "due_date",
            "created_at",
        ]
    )
    for wo in rows:
        writer.writerow(
            [
                wo.wo_number,
                wo.asset_id,
                wo.title,
                wo.work_type,
                wo.priority,
                wo.status,
                f"{wo.estimated_cost_inr:.2f}",
                f"{wo.actual_cost_inr:.2f}" if wo.actual_cost_inr is not None else "",
                wo.due_date.isoformat() if wo.due_date else "",
                wo.created_at.isoformat(),
            ]
        )
    return Response(
        content=output.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="rams_work_orders.csv"'},
    )


@router.post("", response_model=WorkOrderOut, status_code=status.HTTP_201_CREATED)
def create_work_order(
    payload: WorkOrderCreate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(["ADMIN", "SUPERVISOR", "ENGINEER", "INSPECTOR"])),
):
    asset = db.query(Asset).filter(Asset.id == payload.asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found.")

    if payload.defect_id and not db.query(Defect).filter(Defect.id == payload.defect_id).first():
        raise HTTPException(status_code=404, detail="Referenced defect not found.")
    if payload.schedule_id and not db.query(MaintenanceSchedule).filter(MaintenanceSchedule.id == payload.schedule_id).first():
        raise HTTPException(status_code=404, detail="Referenced maintenance schedule not found.")

    wo_number = f"WO-{datetime.now(timezone.utc).strftime('%Y%m')}-{uuid.uuid4().hex[:6].upper()}"
    initial_status = "PENDING_APPROVAL" if payload.submit_for_approval else "DRAFT"

    wo = WorkOrder(
        wo_number=wo_number,
        asset_id=payload.asset_id,
        defect_id=payload.defect_id,
        schedule_id=payload.schedule_id,
        title=payload.title.strip(),
        description=payload.description.strip(),
        work_type=payload.work_type,
        priority=payload.priority,
        status=initial_status,
        estimated_cost_inr=payload.estimated_cost_inr,
        due_date=payload.due_date,
        requested_by_id=actor.id,
        assigned_to_id=payload.assigned_to_id,
    )
    db.add(wo)
    db.flush()

    if initial_status == "PENDING_APPROVAL":
        create_notification(
            db,
            category="APPROVAL_REQUIRED",
            severity="WARNING" if payload.priority in ("HIGH", "URGENT") else "INFO",
            title=f"Approval Needed: {wo.wo_number}",
            message=f"{wo.title} (Est. INR {wo.estimated_cost_inr:,.0f}) submitted by {actor.username}.",
            entity_type="WORK_ORDER",
            entity_id=wo.id,
            target_role="SUPERVISOR",
        )

    log_audit(
        db,
        actor=actor,
        action="WO_CREATED",
        entity_type="WORK_ORDER",
        entity_id=wo.id,
        summary=f"Created work order '{wo.wo_number}' ({wo.status}) for asset '{asset.asset_code}'.",
    )
    db.commit()
    db.refresh(wo)
    return wo


@router.post("/{wo_id}/submit", response_model=WorkOrderOut)
def submit_work_order(
    wo_id: int,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(["ADMIN", "SUPERVISOR", "ENGINEER", "INSPECTOR"])),
):
    wo = db.query(WorkOrder).filter(WorkOrder.id == wo_id).first()
    if not wo:
        raise HTTPException(status_code=404, detail="Work order not found.")
    if wo.status not in ("DRAFT", "REJECTED"):
        raise HTTPException(
            status_code=400,
            detail=f"Cannot submit work order from status '{wo.status}'.",
        )
    wo.status = "PENDING_APPROVAL"
    log_audit(
        db,
        actor=actor,
        action="WO_SUBMITTED",
        entity_type="WORK_ORDER",
        entity_id=wo.id,
        summary=f"Submitted work order '{wo.wo_number}' for supervisor approval.",
    )
    db.commit()
    db.refresh(wo)
    return wo


@router.post("/{wo_id}/approve", response_model=WorkOrderOut)
def approve_or_reject_work_order(
    wo_id: int,
    payload: WorkOrderApprovalRequest,
    db: Session = Depends(get_db),
    approver: User = Depends(require_roles(["ADMIN", "SUPERVISOR"])),
):
    """Role-gated approval endpoint: only SUPERVISOR or ADMIN may approve or reject."""
    wo = db.query(WorkOrder).filter(WorkOrder.id == wo_id).first()
    if not wo:
        raise HTTPException(status_code=404, detail="Work order not found.")
    if wo.status != "PENDING_APPROVAL":
        raise HTTPException(
            status_code=400,
            detail=f"Work order must be PENDING_APPROVAL to decide (current: '{wo.status}').",
        )

    wo.status = "APPROVED" if payload.decision == "APPROVE" else "REJECTED"
    wo.approved_by_id = approver.id
    wo.approved_at = datetime.now(timezone.utc)
    wo.approval_notes = payload.notes

    if wo.requested_by_id:
        create_notification(
            db,
            user_id=wo.requested_by_id,
            category="SYSTEM",
            severity="INFO" if wo.status == "APPROVED" else "WARNING",
            title=f"Work Order {wo.status}: {wo.wo_number}",
            message=f"{approver.full_name} marked '{wo.title}' as {wo.status}.",
            entity_type="WORK_ORDER",
            entity_id=wo.id,
        )

    log_audit(
        db,
        actor=approver,
        action=f"WO_{wo.status}",
        entity_type="WORK_ORDER",
        entity_id=wo.id,
        summary=f"{approver.username} ({approver.role}) {wo.status.lower()} work order '{wo.wo_number}'.",
        details={"notes": payload.notes},
    )
    db.commit()
    db.refresh(wo)
    return wo


@router.post("/{wo_id}/start", response_model=WorkOrderOut)
def start_work_order(
    wo_id: int,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(["ADMIN", "SUPERVISOR", "ENGINEER"])),
):
    wo = db.query(WorkOrder).filter(WorkOrder.id == wo_id).first()
    if not wo:
        raise HTTPException(status_code=404, detail="Work order not found.")
    if wo.status != "APPROVED":
        raise HTTPException(
            status_code=400,
            detail=f"Work order must be APPROVED before execution starts (current: '{wo.status}').",
        )
    wo.status = "IN_PROGRESS"
    if not wo.assigned_to_id:
        wo.assigned_to_id = actor.id

    asset = db.query(Asset).filter(Asset.id == wo.asset_id).first()
    if asset and asset.status == "ACTIVE":
        asset.status = "UNDER_MAINTENANCE"

    log_audit(
        db,
        actor=actor,
        action="WO_STARTED",
        entity_type="WORK_ORDER",
        entity_id=wo.id,
        summary=f"Started execution of work order '{wo.wo_number}'.",
    )
    db.commit()
    db.refresh(wo)
    return wo


@router.post("/{wo_id}/complete", response_model=WorkOrderOut)
def complete_work_order(
    wo_id: int,
    payload: WorkOrderCompleteRequest,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(["ADMIN", "SUPERVISOR", "ENGINEER"])),
):
    wo = db.query(WorkOrder).filter(WorkOrder.id == wo_id).first()
    if not wo:
        raise HTTPException(status_code=404, detail="Work order not found.")
    if wo.status not in ("APPROVED", "IN_PROGRESS"):
        raise HTTPException(
            status_code=400,
            detail=f"Cannot complete work order in status '{wo.status}'.",
        )

    now = datetime.now(timezone.utc)
    wo.status = "COMPLETED"
    wo.actual_cost_inr = payload.actual_cost_inr
    wo.completion_notes = payload.completion_notes
    wo.completed_at = now

    asset = db.query(Asset).filter(Asset.id == wo.asset_id).first()
    if asset:
        if payload.asset_condition_after:
            asset.condition = payload.asset_condition_after
        other_active_wos = (
            db.query(WorkOrder)
            .filter(
                WorkOrder.asset_id == asset.id,
                WorkOrder.id != wo.id,
                WorkOrder.status == "IN_PROGRESS",
            )
            .count()
        )
        if asset.status == "UNDER_MAINTENANCE" and other_active_wos == 0:
            asset.status = "ACTIVE"

    if wo.defect_id:
        defect = db.query(Defect).filter(Defect.id == wo.defect_id).first()
        if defect and defect.status not in ("RESOLVED", "CLOSED"):
            defect.status = "RESOLVED"
            defect.resolved_at = now

    if wo.schedule_id:
        schedule = db.query(MaintenanceSchedule).filter(MaintenanceSchedule.id == wo.schedule_id).first()
        if schedule:
            done_date = date.today()
            schedule.last_performed_date = done_date
            schedule.next_due_date = done_date + timedelta(days=schedule.frequency_days)

    log_audit(
        db,
        actor=actor,
        action="WO_COMPLETED",
        entity_type="WORK_ORDER",
        entity_id=wo.id,
        summary=f"Completed work order '{wo.wo_number}' (actual INR {payload.actual_cost_inr:,.2f}).",
    )
    db.commit()
    db.refresh(wo)
    return wo


@router.post("/{wo_id}/close", response_model=WorkOrderOut)
def close_work_order(
    wo_id: int,
    db: Session = Depends(get_db),
    approver: User = Depends(require_roles(["ADMIN", "SUPERVISOR"])),
):
    wo = db.query(WorkOrder).filter(WorkOrder.id == wo_id).first()
    if not wo:
        raise HTTPException(status_code=404, detail="Work order not found.")
    if wo.status != "COMPLETED":
        raise HTTPException(
            status_code=400,
            detail=f"Only COMPLETED work orders can be closed (current: '{wo.status}').",
        )
    wo.status = "CLOSED"
    if wo.defect_id:
        defect = db.query(Defect).filter(Defect.id == wo.defect_id).first()
        if defect:
            defect.status = "CLOSED"
            if not defect.resolved_at:
                defect.resolved_at = datetime.now(timezone.utc)

    log_audit(
        db,
        actor=approver,
        action="WO_CLOSED",
        entity_type="WORK_ORDER",
        entity_id=wo.id,
        summary=f"Supervisor '{approver.username}' closed work order '{wo.wo_number}'.",
    )
    db.commit()
    db.refresh(wo)
    return wo
