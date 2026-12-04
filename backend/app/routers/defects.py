"""Defect reporting and conversion-to-work-order endpoints."""

import uuid
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user, require_roles
from app.models.asset import Asset
from app.models.defect import Defect
from app.models.user import User
from app.models.work_order import WorkOrder
from app.schemas import DefectCreate, DefectOut, DefectUpdate, WorkOrderOut
from app.services.audit_service import log_audit
from app.services.notification_service import create_notification

router = APIRouter(prefix="/defects", tags=["Defects"])


@router.get("", response_model=List[DefectOut])
def list_defects(
    asset_id: Optional[int] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    severity: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    query = db.query(Defect)
    if asset_id:
        query = query.filter(Defect.asset_id == asset_id)
    if status_filter:
        query = query.filter(Defect.status == status_filter)
    if severity:
        query = query.filter(Defect.severity == severity)
    return query.order_by(Defect.detected_at.desc(), Defect.id.desc()).all()


@router.post("", response_model=DefectOut, status_code=status.HTTP_201_CREATED)
def create_defect(
    payload: DefectCreate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(["ADMIN", "SUPERVISOR", "ENGINEER", "INSPECTOR"])),
):
    asset = db.query(Asset).filter(Asset.id == payload.asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found.")

    defect_code = f"DEF-{datetime.now(timezone.utc).strftime('%Y%m')}-{uuid.uuid4().hex[:6].upper()}"
    defect = Defect(
        defect_code=defect_code,
        asset_id=payload.asset_id,
        reported_by_id=actor.id,
        title=payload.title.strip(),
        description=payload.description.strip(),
        severity=payload.severity,
        status="OPEN",
    )
    db.add(defect)
    db.flush()

    if payload.severity in ("HIGH", "CRITICAL"):
        create_notification(
            db,
            category="DEFECT_ALERT",
            severity="CRITICAL" if payload.severity == "CRITICAL" else "WARNING",
            title=f"{payload.severity} Defect Reported: {asset.asset_code}",
            message=f"{defect.defect_code}: {defect.title}",
            entity_type="DEFECT",
            entity_id=defect.id,
            target_role="SUPERVISOR",
        )

    log_audit(
        db,
        actor=actor,
        action="DEFECT_REPORTED",
        entity_type="DEFECT",
        entity_id=defect.id,
        summary=f"Reported {defect.severity} defect '{defect.defect_code}' on '{asset.asset_code}'.",
    )
    db.commit()
    db.refresh(defect)
    return defect


@router.patch("/{defect_id}", response_model=DefectOut)
def update_defect(
    defect_id: int,
    payload: DefectUpdate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(["ADMIN", "SUPERVISOR", "ENGINEER", "INSPECTOR"])),
):
    defect = db.query(Defect).filter(Defect.id == defect_id).first()
    if not defect:
        raise HTTPException(status_code=404, detail="Defect not found.")

    updates = payload.model_dump(exclude_unset=True)
    for key, val in updates.items():
        setattr(defect, key, val)

    if updates.get("status") in ("RESOLVED", "CLOSED") and not defect.resolved_at:
        defect.resolved_at = datetime.now(timezone.utc)

    log_audit(
        db,
        actor=actor,
        action="DEFECT_UPDATED",
        entity_type="DEFECT",
        entity_id=defect.id,
        summary=f"Updated defect '{defect.defect_code}' (status={defect.status}).",
    )
    db.commit()
    db.refresh(defect)
    return defect


@router.post("/{defect_id}/create-work-order", response_model=WorkOrderOut, status_code=status.HTTP_201_CREATED)
def convert_defect_to_work_order(
    defect_id: int,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(["ADMIN", "SUPERVISOR", "ENGINEER", "INSPECTOR"])),
):
    defect = db.query(Defect).filter(Defect.id == defect_id).first()
    if not defect:
        raise HTTPException(status_code=404, detail="Defect not found.")

    priority_map = {"LOW": "LOW", "MEDIUM": "MEDIUM", "HIGH": "HIGH", "CRITICAL": "URGENT"}
    wo_number = f"WO-{datetime.now(timezone.utc).strftime('%Y%m')}-{uuid.uuid4().hex[:6].upper()}"
    wo = WorkOrder(
        wo_number=wo_number,
        asset_id=defect.asset_id,
        defect_id=defect.id,
        title=f"Resolve {defect.defect_code}: {defect.title}",
        description=defect.description,
        work_type="EMERGENCY_REPAIR" if defect.severity == "CRITICAL" else "CORRECTIVE",
        priority=priority_map.get(defect.severity, "MEDIUM"),
        status="PENDING_APPROVAL",
        estimated_cost_inr=0.0,
        requested_by_id=actor.id,
    )
    defect.status = "WORK_ORDER_CREATED"
    db.add(wo)
    db.flush()

    create_notification(
        db,
        category="APPROVAL_REQUIRED",
        severity="WARNING",
        title=f"Work Order Approval Required: {wo.wo_number}",
        message=f"Generated from defect {defect.defect_code}: {wo.title}",
        entity_type="WORK_ORDER",
        entity_id=wo.id,
        target_role="SUPERVISOR",
    )
    log_audit(
        db,
        actor=actor,
        action="WO_CREATED_FROM_DEFECT",
        entity_type="WORK_ORDER",
        entity_id=wo.id,
        summary=f"Created work order '{wo.wo_number}' from defect '{defect.defect_code}'.",
    )
    db.commit()
    db.refresh(wo)
    return wo
