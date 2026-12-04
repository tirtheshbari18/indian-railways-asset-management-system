"""Asset register CRUD, filtering, QR payload, and CSV import/export endpoints."""

from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.deps import get_current_user, require_roles
from app.models.asset import Asset
from app.models.category import AssetCategory
from app.models.location import Location
from app.models.user import User
from app.schemas import AssetCreate, AssetListResponse, AssetOut, AssetUpdate, CsvImportSummary
from app.services.audit_service import log_audit
from app.services.csv_service import build_qr_payload, export_assets_csv, import_assets_from_csv

router = APIRouter(prefix="/assets", tags=["Assets"])


def _apply_asset_filters(
    query,
    search: Optional[str],
    category_id: Optional[int],
    location_id: Optional[int],
    status_filter: Optional[str],
    condition_filter: Optional[str],
    department: Optional[str],
):
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Asset.asset_code.ilike(term),
                Asset.name.ilike(term),
                Asset.serial_number.ilike(term),
                Asset.manufacturer.ilike(term),
                Asset.owner_department.ilike(term),
            )
        )
    if category_id:
        query = query.filter(Asset.category_id == category_id)
    if location_id:
        query = query.filter(Asset.location_id == location_id)
    if status_filter:
        query = query.filter(Asset.status == status_filter)
    if condition_filter:
        query = query.filter(Asset.condition == condition_filter)
    if department:
        query = query.filter(Asset.owner_department == department)
    return query


@router.get("", response_model=AssetListResponse)
def list_assets(
    search: Optional[str] = Query(default=None),
    category_id: Optional[int] = Query(default=None),
    location_id: Optional[int] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    condition_filter: Optional[str] = Query(default=None, alias="condition"),
    department: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=200),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    base = db.query(Asset).options(joinedload(Asset.category), joinedload(Asset.location))
    filtered = _apply_asset_filters(
        base, search, category_id, location_id, status_filter, condition_filter, department
    )
    total = filtered.count()
    items = (
        filtered.order_by(Asset.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return AssetListResponse(items=items, total=total, page=page, page_size=page_size)


@router.get("/export/csv")
def export_assets_as_csv(
    search: Optional[str] = Query(default=None),
    category_id: Optional[int] = Query(default=None),
    location_id: Optional[int] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    condition_filter: Optional[str] = Query(default=None, alias="condition"),
    department: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    query = db.query(Asset).options(joinedload(Asset.category), joinedload(Asset.location))
    filtered = _apply_asset_filters(
        query, search, category_id, location_id, status_filter, condition_filter, department
    )
    assets = filtered.order_by(Asset.asset_code.asc()).all()
    csv_data = export_assets_csv(assets)
    return Response(
        content=csv_data,
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="rams_assets_export.csv"'},
    )


@router.post("/import/csv", response_model=CsvImportSummary)
async def import_assets_csv(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(["ADMIN", "SUPERVISOR"])),
):
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a .csv file.")
    raw = await file.read()
    if len(raw) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="CSV file exceeds 5 MB limit.")
    try:
        csv_text = raw.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise HTTPException(status_code=400, detail="CSV file must be UTF-8 encoded.") from exc
    return import_assets_from_csv(db, csv_text, actor)


@router.get("/{asset_id}", response_model=AssetOut)
def get_asset(
    asset_id: int,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    asset = (
        db.query(Asset)
        .options(joinedload(Asset.category), joinedload(Asset.location))
        .filter(Asset.id == asset_id)
        .first()
    )
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found.")
    return asset


@router.post("", response_model=AssetOut, status_code=status.HTTP_201_CREATED)
def create_asset(
    payload: AssetCreate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(["ADMIN", "SUPERVISOR", "ENGINEER"])),
):
    code = payload.asset_code.strip().upper()
    if db.query(Asset).filter(Asset.asset_code == code).first():
        raise HTTPException(status_code=409, detail=f"Asset code '{code}' already exists.")

    if not db.query(AssetCategory).filter(AssetCategory.id == payload.category_id).first():
        raise HTTPException(status_code=404, detail="Referenced category not found.")
    if not db.query(Location).filter(Location.id == payload.location_id).first():
        raise HTTPException(status_code=404, detail="Referenced location not found.")

    asset = Asset(
        asset_code=code,
        qr_payload=build_qr_payload(code),
        name=payload.name.strip(),
        category_id=payload.category_id,
        location_id=payload.location_id,
        owner_department=payload.owner_department.strip(),
        status=payload.status,
        condition=payload.condition,
        manufacturer=payload.manufacturer,
        model_number=payload.model_number,
        serial_number=payload.serial_number,
        installation_date=payload.installation_date,
        warranty_expiry=payload.warranty_expiry,
        warranty_provider=payload.warranty_provider,
        acquisition_cost_inr=payload.acquisition_cost_inr,
        expected_lifespan_years=payload.expected_lifespan_years,
        is_safety_critical_inventory=payload.is_safety_critical_inventory,
        data_provenance=payload.data_provenance,
        notes=payload.notes,
        created_by_id=actor.id,
    )
    db.add(asset)
    db.flush()
    log_audit(
        db,
        actor=actor,
        action="ASSET_CREATED",
        entity_type="ASSET",
        entity_id=asset.id,
        summary=f"Registered asset '{asset.asset_code}' ({asset.name}).",
    )
    db.commit()
    return get_asset(asset.id, db, actor)


@router.patch("/{asset_id}", response_model=AssetOut)
def update_asset(
    asset_id: int,
    payload: AssetUpdate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(["ADMIN", "SUPERVISOR", "ENGINEER"])),
):
    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found.")

    updates = payload.model_dump(exclude_unset=True)
    if "category_id" in updates:
        if not db.query(AssetCategory).filter(AssetCategory.id == updates["category_id"]).first():
            raise HTTPException(status_code=404, detail="Referenced category not found.")
    if "location_id" in updates:
        if not db.query(Location).filter(Location.id == updates["location_id"]).first():
            raise HTTPException(status_code=404, detail="Referenced location not found.")

    for key, val in updates.items():
        setattr(asset, key, val)

    log_audit(
        db,
        actor=actor,
        action="ASSET_UPDATED",
        entity_type="ASSET",
        entity_id=asset.id,
        summary=f"Updated asset '{asset.asset_code}'.",
        details={"updated_fields": sorted(updates.keys())},
    )
    db.commit()
    return get_asset(asset.id, db, actor)


@router.delete("/{asset_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_asset(
    asset_id: int,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(["ADMIN"])),
):
    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found.")
    code = asset.asset_code
    db.delete(asset)
    log_audit(
        db,
        actor=actor,
        action="ASSET_DELETED",
        entity_type="ASSET",
        entity_id=asset_id,
        summary=f"Deleted asset '{code}'.",
    )
    db.commit()
    return None
