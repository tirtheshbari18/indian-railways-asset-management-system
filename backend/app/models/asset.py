"""Core railway infrastructure and equipment asset record model."""

from datetime import date, datetime, timezone
from typing import Optional

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

ASSET_STATUSES = ("ACTIVE", "UNDER_MAINTENANCE", "OUT_OF_SERVICE", "DECOMMISSIONED")
ASSET_CONDITIONS = ("EXCELLENT", "GOOD", "FAIR", "POOR", "CRITICAL")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Asset(Base):
    __tablename__ = "assets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    asset_code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    qr_payload: Mapped[str] = mapped_column(String(255), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False, index=True)

    category_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("asset_categories.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    location_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("locations.id", ondelete="RESTRICT"), nullable=False, index=True
    )

    owner_department: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="ACTIVE", index=True)
    condition: Mapped[str] = mapped_column(String(32), nullable=False, default="GOOD", index=True)

    manufacturer: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    model_number: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    serial_number: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)

    installation_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    warranty_expiry: Mapped[Optional[date]] = mapped_column(Date, nullable=True, index=True)
    warranty_provider: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)

    acquisition_cost_inr: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    expected_lifespan_years: Mapped[int] = mapped_column(Integer, nullable=False, default=20)

    is_safety_critical_inventory: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    data_provenance: Mapped[str] = mapped_column(
        String(120), nullable=False, default="USER_ENTERED"
    )
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_by_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    category = relationship("AssetCategory", back_populates="assets")
    location = relationship("Location", back_populates="assets")
    inspections = relationship("Inspection", back_populates="asset", cascade="all, delete-orphan")
    defects = relationship("Defect", back_populates="asset", cascade="all, delete-orphan")
    maintenance_schedules = relationship(
        "MaintenanceSchedule", back_populates="asset", cascade="all, delete-orphan"
    )
    work_orders = relationship("WorkOrder", back_populates="asset", cascade="all, delete-orphan")
