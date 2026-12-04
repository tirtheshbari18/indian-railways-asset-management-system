"""Inspection history endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.deps import get_current_user, require_roles
from app.models.asset import Asset
from app.models.inspection import Inspection
from app.models.user import User
from app.schemas import InspectionCreate, InspectionOut
from app.services.audit_service import log_audit

router = APIRouter(prefix="/inspections", tags=["Inspections"])


@router.get("", response_model=List[InspectionOut])
def list_inspections(
    asset_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    query = db.query(Inspection).options(joinedload(Inspection.inspector))
    if asset_id:
        query = query.filter(Inspection.asset_id == asset_id)
    return query.order_by(Inspection.inspection_date.desc(), Inspection.id.desc()).all()


@router.post("", response_model=InspectionOut, status_code=status.HTTP_201_CREATED)
def create_inspection(
    payload: InspectionCreate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(["ADMIN", "SUPERVISOR", "ENGINEER", "INSPECTOR"])),
):
    asset = db.query(Asset).filter(Asset.id == payload.asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found.")

    inspection = Inspection(
        asset_id=payload.asset_id,
        inspector_id=actor.id,
        inspection_date=payload.inspection_date,
        condition_observed=payload.condition_observed,
        findings=payload.findings,
        measurements_json=payload.measurements_json,
        recommended_action=payload.recommended_action,
        next_inspection_due=payload.next_inspection_due,
    )
    db.add(inspection)
    if payload.update_asset_condition:
        asset.condition = payload.condition_observed

    db.flush()
    log_audit(
        db,
        actor=actor,
        action="INSPECTION_RECORDED",
        entity_type="INSPECTION",
        entity_id=inspection.id,
        summary=f"Inspection recorded for '{asset.asset_code}' (condition={payload.condition_observed}).",
    )
    db.commit()
    return (
        db.query(Inspection)
        .options(joinedload(Inspection.inspector))
        .filter(Inspection.id == inspection.id)
        .first()
    )
