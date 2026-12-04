"""CSV export and validated CSV import utilities."""

import csv
import io
from datetime import date
from typing import List

from sqlalchemy.orm import Session

from app.models.asset import ASSET_CONDITIONS, ASSET_STATUSES, Asset
from app.models.category import AssetCategory
from app.models.location import Location
from app.models.user import User
from app.schemas import CsvImportRowError, CsvImportSummary, LifecycleCostReport
from app.services.audit_service import log_audit


def build_qr_payload(asset_code: str) -> str:
    """Construct canonical QR/barcode-ready payload for an asset."""
    return f"RAMS-ASSET:{asset_code}"


def export_assets_csv(assets: List[Asset]) -> str:
    """Serialize asset register records to CSV string."""
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "asset_code",
            "qr_payload",
            "name",
            "category_code",
            "location_code",
            "owner_department",
            "status",
            "condition",
            "manufacturer",
            "model_number",
            "serial_number",
            "installation_date",
            "warranty_expiry",
            "acquisition_cost_inr",
            "expected_lifespan_years",
            "is_safety_critical_inventory",
            "data_provenance",
            "notes",
        ]
    )
    for asset in assets:
        writer.writerow(
            [
                asset.asset_code,
                asset.qr_payload,
                asset.name,
                asset.category.code if asset.category else "",
                asset.location.code if asset.location else "",
                asset.owner_department,
                asset.status,
                asset.condition,
                asset.manufacturer or "",
                asset.model_number or "",
                asset.serial_number or "",
                asset.installation_date.isoformat() if asset.installation_date else "",
                asset.warranty_expiry.isoformat() if asset.warranty_expiry else "",
                f"{asset.acquisition_cost_inr:.2f}",
                asset.expected_lifespan_years,
                str(asset.is_safety_critical_inventory).lower(),
                asset.data_provenance,
                asset.notes or "",
            ]
        )
    return output.getvalue()


def export_lifecycle_report_csv(report: LifecycleCostReport) -> str:
    """Serialize lifecycle cost report to CSV string."""
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "asset_code",
            "name",
            "category_name",
            "owner_department",
            "condition",
            "acquisition_cost_inr",
            "total_maintenance_cost_inr",
            "total_lifecycle_cost_inr",
            "work_order_count",
            "age_years",
            "remaining_lifespan_years",
            "warranty_status",
        ]
    )
    for item in report.assets:
        writer.writerow(
            [
                item.asset_code,
                item.name,
                item.category_name,
                item.owner_department,
                item.condition,
                f"{item.acquisition_cost_inr:.2f}",
                f"{item.total_maintenance_cost_inr:.2f}",
                f"{item.total_lifecycle_cost_inr:.2f}",
                item.work_order_count,
                item.age_years if item.age_years is not None else "",
                item.remaining_lifespan_years if item.remaining_lifespan_years is not None else "",
                item.warranty_status,
            ]
        )
    return output.getvalue()


def _parse_optional_date(raw: str | None, field_name: str) -> date | None:
    if not raw or not raw.strip():
        return None
    try:
        return date.fromisoformat(raw.strip())
    except ValueError as exc:
        raise ValueError(f"Invalid ISO date for '{field_name}': '{raw}' (expected YYYY-MM-DD)") from exc


def _parse_bool(raw: str | None) -> bool:
    if not raw:
        return False
    return raw.strip().lower() in ("1", "true", "yes", "y")


def import_assets_from_csv(db: Session, csv_text: str, actor: User) -> CsvImportSummary:
    """Parse, validate, and import assets from CSV text row by row."""
    reader = csv.DictReader(io.StringIO(csv_text))
    if not reader.fieldnames:
        return CsvImportSummary(
            created_count=0,
            skipped_count=0,
            error_count=1,
            errors=[CsvImportRowError(row_number=1, error="CSV file has no header row.")],
        )

    required_cols = {"asset_code", "name", "category_code", "location_code", "owner_department"}
    missing = required_cols - {f.strip() for f in reader.fieldnames if f}
    if missing:
        return CsvImportSummary(
            created_count=0,
            skipped_count=0,
            error_count=1,
            errors=[
                CsvImportRowError(
                    row_number=1,
                    error=f"Missing required CSV columns: {', '.join(sorted(missing))}",
                )
            ],
        )

    categories_by_code = {c.code.upper(): c for c in db.query(AssetCategory).all()}
    locations_by_code = {loc.code.upper(): loc for loc in db.query(Location).all()}

    created_count = 0
    skipped_count = 0
    errors: List[CsvImportRowError] = []

    for row_idx, row in enumerate(reader, start=2):
        asset_code = (row.get("asset_code") or "").strip()
        name = (row.get("name") or "").strip()
        cat_code = (row.get("category_code") or "").strip().upper()
        loc_code = (row.get("location_code") or "").strip().upper()
        owner_dept = (row.get("owner_department") or "").strip()

        if not asset_code or not name or not cat_code or not loc_code or not owner_dept:
            errors.append(
                CsvImportRowError(
                    row_number=row_idx,
                    asset_code=asset_code or None,
                    error="Missing required field(s): asset_code, name, category_code, location_code, or owner_department.",
                )
            )
            continue

        existing = db.query(Asset).filter(Asset.asset_code == asset_code).first()
        if existing:
            skipped_count += 1
            continue

        category = categories_by_code.get(cat_code)
        if not category:
            errors.append(
                CsvImportRowError(
                    row_number=row_idx,
                    asset_code=asset_code,
                    error=f"Unknown category_code '{cat_code}'.",
                )
            )
            continue

        location = locations_by_code.get(loc_code)
        if not location:
            errors.append(
                CsvImportRowError(
                    row_number=row_idx,
                    asset_code=asset_code,
                    error=f"Unknown location_code '{loc_code}'.",
                )
            )
            continue

        status_val = (row.get("status") or "ACTIVE").strip().upper()
        if status_val not in ASSET_STATUSES:
            errors.append(
                CsvImportRowError(
                    row_number=row_idx,
                    asset_code=asset_code,
                    error=f"Invalid status '{status_val}'. Allowed: {', '.join(ASSET_STATUSES)}",
                )
            )
            continue

        condition_val = (row.get("condition") or "GOOD").strip().upper()
        if condition_val not in ASSET_CONDITIONS:
            errors.append(
                CsvImportRowError(
                    row_number=row_idx,
                    asset_code=asset_code,
                    error=f"Invalid condition '{condition_val}'. Allowed: {', '.join(ASSET_CONDITIONS)}",
                )
            )
            continue

        try:
            install_date = _parse_optional_date(row.get("installation_date"), "installation_date")
            warranty_date = _parse_optional_date(row.get("warranty_expiry"), "warranty_expiry")
            cost_raw = (row.get("acquisition_cost_inr") or "0").strip()
            acq_cost = float(cost_raw) if cost_raw else 0.0
            if acq_cost < 0:
                raise ValueError("acquisition_cost_inr must be non-negative")
            lifespan_raw = (row.get("expected_lifespan_years") or "").strip()
            lifespan = int(lifespan_raw) if lifespan_raw else category.default_lifespan_years
            if lifespan < 1:
                raise ValueError("expected_lifespan_years must be >= 1")
        except ValueError as exc:
            errors.append(
                CsvImportRowError(
                    row_number=row_idx,
                    asset_code=asset_code,
                    error=str(exc),
                )
            )
            continue

        asset = Asset(
            asset_code=asset_code,
            qr_payload=build_qr_payload(asset_code),
            name=name,
            category_id=category.id,
            location_id=location.id,
            owner_department=owner_dept,
            status=status_val,
            condition=condition_val,
            manufacturer=(row.get("manufacturer") or "").strip() or None,
            model_number=(row.get("model_number") or "").strip() or None,
            serial_number=(row.get("serial_number") or "").strip() or None,
            installation_date=install_date,
            warranty_expiry=warranty_date,
            acquisition_cost_inr=acq_cost,
            expected_lifespan_years=lifespan,
            is_safety_critical_inventory=_parse_bool(row.get("is_safety_critical_inventory")),
            data_provenance=(row.get("data_provenance") or "CSV_IMPORT").strip(),
            notes=(row.get("notes") or "").strip() or None,
            created_by_id=actor.id,
        )
        db.add(asset)
        created_count += 1

    log_audit(
        db,
        actor=actor,
        action="CSV_IMPORT",
        entity_type="ASSET",
        entity_id=None,
        summary=f"CSV import processed: {created_count} created, {skipped_count} skipped, {len(errors)} error(s).",
        details={
            "created_count": created_count,
            "skipped_count": skipped_count,
            "error_count": len(errors),
        },
    )
    db.commit()

    return CsvImportSummary(
        created_count=created_count,
        skipped_count=skipped_count,
        error_count=len(errors),
        errors=errors,
    )
