"""Asset category taxonomy endpoints."""

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user, require_roles
from app.models.category import AssetCategory
from app.models.user import User
from app.schemas import CategoryCreate, CategoryOut
from app.services.audit_service import log_audit

router = APIRouter(prefix="/categories", tags=["Categories"])


@router.get("", response_model=List[CategoryOut])
def list_categories(
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    return db.query(AssetCategory).order_by(AssetCategory.name.asc()).all()


@router.post("", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
def create_category(
    payload: CategoryCreate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(["ADMIN", "SUPERVISOR"])),
):
    code = payload.code.strip().upper()
    if db.query(AssetCategory).filter(AssetCategory.code == code).first():
        raise HTTPException(status_code=409, detail=f"Category code '{code}' already exists.")

    cat = AssetCategory(
        code=code,
        name=payload.name.strip(),
        description=payload.description,
        default_lifespan_years=payload.default_lifespan_years,
        inventory_only_notice=payload.inventory_only_notice,
    )
    db.add(cat)
    db.flush()
    log_audit(
        db,
        actor=actor,
        action="CATEGORY_CREATED",
        entity_type="CATEGORY",
        entity_id=cat.id,
        summary=f"Created asset category '{cat.code}' ({cat.name}).",
    )
    db.commit()
    db.refresh(cat)
    return cat
