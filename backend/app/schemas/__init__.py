"""Pydantic v2 request and response schemas for RAMS API."""

from datetime import date, datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field

RoleType = Literal["ADMIN", "SUPERVISOR", "ENGINEER", "INSPECTOR", "VIEWER"]
AssetStatusType = Literal["ACTIVE", "UNDER_MAINTENANCE", "OUT_OF_SERVICE", "DECOMMISSIONED"]
AssetConditionType = Literal["EXCELLENT", "GOOD", "FAIR", "POOR", "CRITICAL"]
DefectSeverityType = Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
DefectStatusType = Literal["OPEN", "UNDER_REVIEW", "WORK_ORDER_CREATED", "RESOLVED", "CLOSED"]
WorkOrderType = Literal["PREVENTIVE", "CORRECTIVE", "INSPECTION_FOLLOWUP", "EMERGENCY_REPAIR"]
WorkOrderPriorityType = Literal["LOW", "MEDIUM", "HIGH", "URGENT"]
WorkOrderStatusType = Literal[
    "DRAFT",
    "PENDING_APPROVAL",
    "APPROVED",
    "REJECTED",
    "IN_PROGRESS",
    "COMPLETED",
    "CLOSED",
]
AttachmentEntityType = Literal["ASSET", "INSPECTION", "DEFECT", "WORK_ORDER"]


# --- Auth & Users ---
class LoginRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=64)
    password: str = Field(..., min_length=4, max_length=128)


class UserCreate(BaseModel):
    username: str = Field(..., min_length=3, max_length=64, pattern=r"^[a-zA-Z0-9._-]+$")
    email: EmailStr
    full_name: str = Field(..., min_length=2, max_length=160)
    password: str = Field(..., min_length=8, max_length=128)
    role: RoleType = "VIEWER"
    department: Optional[str] = Field(default=None, max_length=120)


class UserUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    role: Optional[RoleType] = None
    department: Optional[str] = Field(default=None, max_length=120)
    is_active: Optional[bool] = None
    password: Optional[str] = Field(default=None, min_length=8, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: str
    full_name: str
    role: str
    department: Optional[str]
    is_active: bool
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# --- Locations ---
class LocationCreate(BaseModel):
    code: str = Field(..., min_length=2, max_length=48)
    name: str = Field(..., min_length=2, max_length=160)
    zone_label: str = Field(..., min_length=2, max_length=100)
    division_label: str = Field(..., min_length=2, max_length=100)
    location_type: str = Field(default="STATION", max_length=64)
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    km_chainage: Optional[str] = Field(default=None, max_length=64)
    is_synthetic_demo: bool = True
    data_provenance: str = Field(default="USER_ENTERED", max_length=120)


class LocationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    zone_label: str
    division_label: str
    location_type: str
    latitude: Optional[float]
    longitude: Optional[float]
    km_chainage: Optional[str]
    is_synthetic_demo: bool
    data_provenance: str
    created_at: datetime


# --- Categories ---
class CategoryCreate(BaseModel):
    code: str = Field(..., min_length=2, max_length=32)
    name: str = Field(..., min_length=2, max_length=120)
    description: Optional[str] = None
    default_lifespan_years: int = Field(default=20, ge=1, le=120)
    inventory_only_notice: Optional[str] = Field(default=None, max_length=255)


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    description: Optional[str]
    default_lifespan_years: int
    inventory_only_notice: Optional[str]
    created_at: datetime


# --- Assets ---
class AssetCreate(BaseModel):
    asset_code: str = Field(..., min_length=3, max_length=64)
    name: str = Field(..., min_length=2, max_length=200)
    category_id: int = Field(..., gt=0)
    location_id: int = Field(..., gt=0)
    owner_department: str = Field(..., min_length=2, max_length=120)
    status: AssetStatusType = "ACTIVE"
    condition: AssetConditionType = "GOOD"
    manufacturer: Optional[str] = Field(default=None, max_length=160)
    model_number: Optional[str] = Field(default=None, max_length=120)
    serial_number: Optional[str] = Field(default=None, max_length=120)
    installation_date: Optional[date] = None
    warranty_expiry: Optional[date] = None
    warranty_provider: Optional[str] = Field(default=None, max_length=160)
    acquisition_cost_inr: float = Field(default=0.0, ge=0.0)
    expected_lifespan_years: int = Field(default=20, ge=1, le=120)
    is_safety_critical_inventory: bool = False
    data_provenance: str = Field(default="USER_ENTERED", max_length=120)
    notes: Optional[str] = None


class AssetUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=200)
    category_id: Optional[int] = Field(default=None, gt=0)
    location_id: Optional[int] = Field(default=None, gt=0)
    owner_department: Optional[str] = Field(default=None, min_length=2, max_length=120)
    status: Optional[AssetStatusType] = None
    condition: Optional[AssetConditionType] = None
    manufacturer: Optional[str] = Field(default=None, max_length=160)
    model_number: Optional[str] = Field(default=None, max_length=120)
    serial_number: Optional[str] = Field(default=None, max_length=120)
    installation_date: Optional[date] = None
    warranty_expiry: Optional[date] = None
    warranty_provider: Optional[str] = Field(default=None, max_length=160)
    acquisition_cost_inr: Optional[float] = Field(default=None, ge=0.0)
    expected_lifespan_years: Optional[int] = Field(default=None, ge=1, le=120)
    is_safety_critical_inventory: Optional[bool] = None
    notes: Optional[str] = None


class AssetOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    asset_code: str
    qr_payload: str
    name: str
    category_id: int
    location_id: int
    owner_department: str
    status: str
    condition: str
    manufacturer: Optional[str]
    model_number: Optional[str]
    serial_number: Optional[str]
    installation_date: Optional[date]
    warranty_expiry: Optional[date]
    warranty_provider: Optional[str]
    acquisition_cost_inr: float
    expected_lifespan_years: int
    is_safety_critical_inventory: bool
    data_provenance: str
    notes: Optional[str]
    created_at: datetime
    updated_at: datetime
    category: Optional[CategoryOut] = None
    location: Optional[LocationOut] = None


class AssetListResponse(BaseModel):
    items: List[AssetOut]
    total: int
    page: int
    page_size: int


class CsvImportRowError(BaseModel):
    row_number: int
    asset_code: Optional[str] = None
    error: str


class CsvImportSummary(BaseModel):
    created_count: int
    skipped_count: int
    error_count: int
    errors: List[CsvImportRowError]


# --- Inspections ---
class InspectionCreate(BaseModel):
    asset_id: int = Field(..., gt=0)
    inspection_date: date
    condition_observed: AssetConditionType
    findings: str = Field(..., min_length=3)
    measurements_json: Optional[Dict[str, Any]] = None
    recommended_action: Optional[str] = None
    next_inspection_due: Optional[date] = None
    update_asset_condition: bool = True


class InspectionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    asset_id: int
    inspector_id: Optional[int]
    inspection_date: date
    condition_observed: str
    findings: str
    measurements_json: Optional[Dict[str, Any]]
    recommended_action: Optional[str]
    next_inspection_due: Optional[date]
    created_at: datetime
    inspector: Optional[UserOut] = None


# --- Defects ---
class DefectCreate(BaseModel):
    asset_id: int = Field(..., gt=0)
    title: str = Field(..., min_length=3, max_length=200)
    description: str = Field(..., min_length=5)
    severity: DefectSeverityType = "MEDIUM"


class DefectUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=200)
    description: Optional[str] = Field(default=None, min_length=5)
    severity: Optional[DefectSeverityType] = None
    status: Optional[DefectStatusType] = None


class DefectOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    defect_code: str
    asset_id: int
    reported_by_id: Optional[int]
    title: str
    description: str
    severity: str
    status: str
    detected_at: datetime
    resolved_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime


# --- Maintenance Schedules ---
class MaintenanceScheduleCreate(BaseModel):
    asset_id: int = Field(..., gt=0)
    title: str = Field(..., min_length=3, max_length=200)
    frequency_days: int = Field(..., ge=1, le=3650)
    last_performed_date: Optional[date] = None
    next_due_date: date
    estimated_cost_inr: float = Field(default=0.0, ge=0.0)
    checklist_notes: Optional[str] = None
    assigned_department: Optional[str] = Field(default=None, max_length=120)
    is_active: bool = True


class MaintenanceScheduleUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=200)
    frequency_days: Optional[int] = Field(default=None, ge=1, le=3650)
    last_performed_date: Optional[date] = None
    next_due_date: Optional[date] = None
    estimated_cost_inr: Optional[float] = Field(default=None, ge=0.0)
    checklist_notes: Optional[str] = None
    assigned_department: Optional[str] = Field(default=None, max_length=120)
    is_active: Optional[bool] = None


class MaintenanceScheduleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    asset_id: int
    title: str
    frequency_days: int
    last_performed_date: Optional[date]
    next_due_date: date
    estimated_cost_inr: float
    checklist_notes: Optional[str]
    assigned_department: Optional[str]
    is_active: bool
    is_overdue: bool = False
    created_at: datetime
    updated_at: datetime


# --- Work Orders ---
class WorkOrderCreate(BaseModel):
    asset_id: int = Field(..., gt=0)
    defect_id: Optional[int] = Field(default=None, gt=0)
    schedule_id: Optional[int] = Field(default=None, gt=0)
    title: str = Field(..., min_length=2, max_length=200)
    description: str = Field(..., min_length=2)
    work_type: WorkOrderType = "CORRECTIVE"
    priority: WorkOrderPriorityType = "MEDIUM"
    estimated_cost_inr: float = Field(default=0.0, ge=0.0)
    due_date: Optional[date] = None
    assigned_to_id: Optional[int] = Field(default=None, gt=0)
    submit_for_approval: bool = True


class WorkOrderApprovalRequest(BaseModel):
    decision: Literal["APPROVE", "REJECT"]
    notes: Optional[str] = None


class WorkOrderCompleteRequest(BaseModel):
    actual_cost_inr: float = Field(..., ge=0.0)
    completion_notes: str = Field(..., min_length=1)
    asset_condition_after: Optional[AssetConditionType] = None


class WorkOrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    wo_number: str
    asset_id: int
    defect_id: Optional[int]
    schedule_id: Optional[int]
    title: str
    description: str
    work_type: str
    priority: str
    status: str
    estimated_cost_inr: float
    actual_cost_inr: Optional[float]
    due_date: Optional[date]
    requested_by_id: Optional[int]
    assigned_to_id: Optional[int]
    approved_by_id: Optional[int]
    approved_at: Optional[datetime]
    approval_notes: Optional[str]
    completed_at: Optional[datetime]
    completion_notes: Optional[str]
    created_at: datetime
    updated_at: datetime


# --- Attachments ---
class AttachmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    entity_type: str
    entity_id: int
    original_filename: str
    content_type: str
    file_size_bytes: int
    description: Optional[str]
    uploaded_by_id: Optional[int]
    created_at: datetime


# --- Notifications & Audit ---
class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: Optional[int]
    target_role: Optional[str]
    category: str
    severity: str
    title: str
    message: str
    entity_type: Optional[str]
    entity_id: Optional[int]
    is_read: bool
    created_at: datetime


class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    actor_id: Optional[int]
    actor_username: str
    action: str
    entity_type: str
    entity_id: Optional[int]
    summary: str
    details_json: Optional[Dict[str, Any]]
    created_at: datetime


# --- Reports & Dashboard ---
class LifecycleAssetCostItem(BaseModel):
    asset_id: int
    asset_code: str
    name: str
    category_name: str
    owner_department: str
    condition: str
    acquisition_cost_inr: float
    total_maintenance_cost_inr: float
    total_lifecycle_cost_inr: float
    work_order_count: int
    age_years: Optional[float]
    remaining_lifespan_years: Optional[float]
    warranty_status: str


class CategoryCostSummary(BaseModel):
    category_code: str
    category_name: str
    asset_count: int
    acquisition_cost_inr: float
    maintenance_cost_inr: float
    total_lifecycle_cost_inr: float


class LifecycleCostReport(BaseModel):
    generated_at: datetime
    total_assets: int
    total_acquisition_cost_inr: float
    total_maintenance_cost_inr: float
    total_lifecycle_cost_inr: float
    by_category: List[CategoryCostSummary]
    assets: List[LifecycleAssetCostItem]


class DashboardSummary(BaseModel):
    total_assets: int
    active_assets: int
    critical_or_poor_assets: int
    open_defects: int
    pending_approval_work_orders: int
    overdue_work_orders: int
    overdue_pm_schedules: int
    expiring_warranties_90d: int
    unread_notifications: int
    total_lifecycle_cost_inr: float
    condition_breakdown: Dict[str, int]
    status_breakdown: Dict[str, int]
    demo_notice: str
