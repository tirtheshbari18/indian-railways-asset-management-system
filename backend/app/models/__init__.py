"""Aggregate ORM model exports for Alembic metadata discovery."""

from app.models.asset import Asset
from app.models.attachment import Attachment
from app.models.audit import AuditLog
from app.models.category import AssetCategory
from app.models.defect import Defect
from app.models.inspection import Inspection
from app.models.location import Location
from app.models.maintenance import MaintenanceSchedule
from app.models.notification import Notification
from app.models.user import User
from app.models.work_order import WorkOrder

__all__ = [
    "Asset",
    "AssetCategory",
    "Attachment",
    "AuditLog",
    "Defect",
    "Inspection",
    "Location",
    "MaintenanceSchedule",
    "Notification",
    "User",
    "WorkOrder",
]
