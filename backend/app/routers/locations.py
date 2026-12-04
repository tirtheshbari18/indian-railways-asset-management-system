"""Locations endpoints (stations, depots, yards, bridge sections)."""

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user, require_roles
from app.models.location import Location
from app.models.user import User
from app.schemas import LocationCreate, LocationOut
from app.services.audit_service import log_audit

router = APIRouter(prefix="/locations", tags=["Locations"])


@router.get("", response_model=List[LocationOut])
def list_locations(
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    return db.query(Location).order_by(Location.name.asc()).all()


@router.post("", response_model=LocationOut, status_code=status.HTTP_201_CREATED)
def create_location(
    payload: LocationCreate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(["ADMIN", "SUPERVISOR"])),
):
    code = payload.code.strip().upper()
    if db.query(Location).filter(Location.code == code).first():
        raise HTTPException(status_code=409, detail=f"Location code '{code}' already exists.")

    loc = Location(
        code=code,
        name=payload.name.strip(),
        zone_label=payload.zone_label.strip(),
        division_label=payload.division_label.strip(),
        location_type=payload.location_type.strip(),
        latitude=payload.latitude,
        longitude=payload.longitude,
        km_chainage=payload.km_chainage,
        is_synthetic_demo=payload.is_synthetic_demo,
        data_provenance=payload.data_provenance,
    )
    db.add(loc)
    db.flush()
    log_audit(
        db,
        actor=actor,
        action="LOCATION_CREATED",
        entity_type="LOCATION",
        entity_id=loc.id,
        summary=f"Created location '{loc.code}' ({loc.name}).",
    )
    db.commit()
    db.refresh(loc)
    return loc
