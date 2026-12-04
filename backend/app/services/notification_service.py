"""Overdue maintenance, warranty expiry, and approval alert generator."""

from datetime import date, timedelta

from sqlalchemy.orm import Session

from app.models.asset import Asset
from app.models.maintenance import MaintenanceSchedule
from app.models.notification import Notification
from app.models.work_order import WorkOrder


def create_notification(
    db: Session,
    *,
    category: str,
    severity: str,
    title: str,
    message: str,
    entity_type: str | None = None,
    entity_id: int | None = None,
    target_role: str | None = None,
    user_id: int | None = None,
) -> Notification:
    notif = Notification(
        user_id=user_id,
        target_role=target_role,
        category=category,
        severity=severity,
        title=title,
        message=message,
        entity_type=entity_type,
        entity_id=entity_id,
        is_read=False,
    )
    db.add(notif)
    return notif


def sync_overdue_alerts(db: Session, reference_date: date | None = None) -> int:
    """
    Scan active preventive maintenance schedules, open work orders, and warranties,
    creating de-duplicated notifications for overdue items or expiring warranties.
    Returns count of newly generated notifications.
    """
    today = reference_date or date.today()
    created = 0

    def _exists(category: str, entity_type: str, entity_id: int) -> bool:
        return (
            db.query(Notification)
            .filter(
                Notification.category == category,
                Notification.entity_type == entity_type,
                Notification.entity_id == entity_id,
                Notification.is_read.is_(False),
            )
            .first()
            is not None
        )

    # 1. Overdue preventive maintenance schedules
    overdue_pms = (
        db.query(MaintenanceSchedule)
        .filter(
            MaintenanceSchedule.is_active.is_(True),
            MaintenanceSchedule.next_due_date < today,
        )
        .all()
    )
    for pm in overdue_pms:
        if not _exists("OVERDUE_PM", "MAINTENANCE_SCHEDULE", pm.id):
            days_late = (today - pm.next_due_date).days
            create_notification(
                db,
                category="OVERDUE_PM",
                severity="WARNING" if days_late < 14 else "CRITICAL",
                title=f"Overdue Preventive Maintenance: {pm.title}",
                message=(
                    f"Schedule #{pm.id} for asset ID {pm.asset_id} was due on "
                    f"{pm.next_due_date.isoformat()} ({days_late} day(s) overdue)."
                ),
                entity_type="MAINTENANCE_SCHEDULE",
                entity_id=pm.id,
            )
            created += 1

    # 2. Overdue open work orders
    overdue_wos = (
        db.query(WorkOrder)
        .filter(
            WorkOrder.due_date.isnot(None),
            WorkOrder.due_date < today,
            WorkOrder.status.notin_(["COMPLETED", "CLOSED", "REJECTED"]),
        )
        .all()
    )
    for wo in overdue_wos:
        if not _exists("OVERDUE_WO", "WORK_ORDER", wo.id):
            create_notification(
                db,
                category="OVERDUE_WO",
                severity="CRITICAL" if wo.priority in ("HIGH", "URGENT") else "WARNING",
                title=f"Overdue Work Order: {wo.wo_number}",
                message=(
                    f"Work order '{wo.title}' ({wo.status}) passed its due date "
                    f"({wo.due_date.isoformat()})."
                ),
                entity_type="WORK_ORDER",
                entity_id=wo.id,
            )
            created += 1

    # 3. Warranties expiring within 90 days
    cutoff = today + timedelta(days=90)
    expiring_assets = (
        db.query(Asset)
        .filter(
            Asset.warranty_expiry.isnot(None),
            Asset.warranty_expiry >= today,
            Asset.warranty_expiry <= cutoff,
            Asset.status != "DECOMMISSIONED",
        )
        .all()
    )
    for asset in expiring_assets:
        if not _exists("WARRANTY_EXPIRY", "ASSET", asset.id):
            create_notification(
                db,
                category="WARRANTY_EXPIRY",
                severity="INFO",
                title=f"Warranty Expiring Soon: {asset.asset_code}",
                message=(
                    f"Warranty for '{asset.name}' expires on "
                    f"{asset.warranty_expiry.isoformat()}."
                ),
                entity_type="ASSET",
                entity_id=asset.id,
            )
            created += 1

    if created:
        db.flush()
    return created
