"""Lifecycle cost analysis and dashboard summary computations."""

from datetime import date, datetime, timedelta, timezone
from typing import Dict, List

from sqlalchemy.orm import Session, joinedload

from app.models.asset import Asset
from app.models.defect import Defect
from app.models.maintenance import MaintenanceSchedule
from app.models.notification import Notification
from app.models.work_order import WorkOrder
from app.schemas import (
    CategoryCostSummary,
    DashboardSummary,
    LifecycleAssetCostItem,
    LifecycleCostReport,
)


def _warranty_status(warranty_expiry: date | None, today: date) -> str:
    if not warranty_expiry:
        return "NO_WARRANTY"
    if warranty_expiry < today:
        return "EXPIRED"
    if warranty_expiry <= today + timedelta(days=90):
        return "EXPIRING_SOON"
    return "ACTIVE"


def compute_lifecycle_cost_report(
    db: Session,
    *,
    category_id: int | None = None,
    department: str | None = None,
) -> LifecycleCostReport:
    """Compute per-asset and per-category acquisition + maintenance lifecycle cost report."""
    today = date.today()
    query = db.query(Asset).options(joinedload(Asset.category), joinedload(Asset.work_orders))
    if category_id:
        query = query.filter(Asset.category_id == category_id)
    if department:
        query = query.filter(Asset.owner_department == department)

    assets = query.order_by(Asset.asset_code.asc()).all()

    asset_items: List[LifecycleAssetCostItem] = []
    category_buckets: Dict[str, CategoryCostSummary] = {}

    total_acq = 0.0
    total_maint = 0.0

    for asset in assets:
        maint_cost = 0.0
        for wo in asset.work_orders:
            if wo.status in ("COMPLETED", "CLOSED"):
                maint_cost += float(wo.actual_cost_inr if wo.actual_cost_inr is not None else wo.estimated_cost_inr)
            elif wo.status in ("APPROVED", "IN_PROGRESS"):
                maint_cost += float(wo.estimated_cost_inr or 0.0)

        acq_cost = float(asset.acquisition_cost_inr or 0.0)
        lifecycle_cost = acq_cost + maint_cost
        total_acq += acq_cost
        total_maint += maint_cost

        age_years = None
        remaining_years = None
        if asset.installation_date:
            age_years = round((today - asset.installation_date).days / 365.25, 1)
            remaining_years = round(max(0.0, asset.expected_lifespan_years - age_years), 1)

        cat_code = asset.category.code if asset.category else "OTHER"
        cat_name = asset.category.name if asset.category else "Uncategorized"

        asset_items.append(
            LifecycleAssetCostItem(
                asset_id=asset.id,
                asset_code=asset.asset_code,
                name=asset.name,
                category_name=cat_name,
                owner_department=asset.owner_department,
                condition=asset.condition,
                acquisition_cost_inr=round(acq_cost, 2),
                total_maintenance_cost_inr=round(maint_cost, 2),
                total_lifecycle_cost_inr=round(lifecycle_cost, 2),
                work_order_count=len(asset.work_orders),
                age_years=age_years,
                remaining_lifespan_years=remaining_years,
                warranty_status=_warranty_status(asset.warranty_expiry, today),
            )
        )

        if cat_code not in category_buckets:
            category_buckets[cat_code] = CategoryCostSummary(
                category_code=cat_code,
                category_name=cat_name,
                asset_count=0,
                acquisition_cost_inr=0.0,
                maintenance_cost_inr=0.0,
                total_lifecycle_cost_inr=0.0,
            )
        bucket = category_buckets[cat_code]
        bucket.asset_count += 1
        bucket.acquisition_cost_inr = round(bucket.acquisition_cost_inr + acq_cost, 2)
        bucket.maintenance_cost_inr = round(bucket.maintenance_cost_inr + maint_cost, 2)
        bucket.total_lifecycle_cost_inr = round(bucket.total_lifecycle_cost_inr + lifecycle_cost, 2)

    return LifecycleCostReport(
        generated_at=datetime.now(timezone.utc),
        total_assets=len(asset_items),
        total_acquisition_cost_inr=round(total_acq, 2),
        total_maintenance_cost_inr=round(total_maint, 2),
        total_lifecycle_cost_inr=round(total_acq + total_maint, 2),
        by_category=sorted(
            category_buckets.values(),
            key=lambda c: c.total_lifecycle_cost_inr,
            reverse=True,
        ),
        assets=asset_items,
    )


def compute_dashboard_summary(db: Session) -> DashboardSummary:
    """Compute KPI cards and breakdowns for the main operations dashboard."""
    today = date.today()
    assets = db.query(Asset).all()
    condition_breakdown: Dict[str, int] = {}
    status_breakdown: Dict[str, int] = {}
    critical_or_poor = 0
    active_count = 0
    expiring_90d = 0
    cutoff = today + timedelta(days=90)

    for a in assets:
        condition_breakdown[a.condition] = condition_breakdown.get(a.condition, 0) + 1
        status_breakdown[a.status] = status_breakdown.get(a.status, 0) + 1
        if a.condition in ("POOR", "CRITICAL"):
            critical_or_poor += 1
        if a.status == "ACTIVE":
            active_count += 1
        if a.warranty_expiry and today <= a.warranty_expiry <= cutoff and a.status != "DECOMMISSIONED":
            expiring_90d += 1

    open_defects = (
        db.query(Defect)
        .filter(Defect.status.in_(["OPEN", "UNDER_REVIEW", "WORK_ORDER_CREATED"]))
        .count()
    )
    pending_approval_wos = (
        db.query(WorkOrder).filter(WorkOrder.status == "PENDING_APPROVAL").count()
    )
    overdue_wos = (
        db.query(WorkOrder)
        .filter(
            WorkOrder.due_date.isnot(None),
            WorkOrder.due_date < today,
            WorkOrder.status.notin_(["COMPLETED", "CLOSED", "REJECTED"]),
        )
        .count()
    )
    overdue_pms = (
        db.query(MaintenanceSchedule)
        .filter(MaintenanceSchedule.is_active.is_(True), MaintenanceSchedule.next_due_date < today)
        .count()
    )
    unread_notifs = db.query(Notification).filter(Notification.is_read.is_(False)).count()

    cost_report = compute_lifecycle_cost_report(db)

    return DashboardSummary(
        total_assets=len(assets),
        active_assets=active_count,
        critical_or_poor_assets=critical_or_poor,
        open_defects=open_defects,
        pending_approval_work_orders=pending_approval_wos,
        overdue_work_orders=overdue_wos,
        overdue_pm_schedules=overdue_pms,
        expiring_warranties_90d=expiring_90d,
        unread_notifications=unread_notifs,
        total_lifecycle_cost_inr=cost_report.total_lifecycle_cost_inr,
        condition_breakdown=condition_breakdown,
        status_breakdown=status_breakdown,
        demo_notice=(
            "DEMO / PORTFOLIO SYSTEM: All seeded stations, coordinates, assets, and costs are "
            "synthetic demonstration records. This platform performs asset record-keeping and "
            "maintenance planning only — it does not control or configure railway equipment."
        ),
    )
