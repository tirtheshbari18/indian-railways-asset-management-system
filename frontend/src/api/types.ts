export type RoleType = "ADMIN" | "SUPERVISOR" | "ENGINEER" | "INSPECTOR" | "VIEWER";
export type AssetStatus = "ACTIVE" | "UNDER_MAINTENANCE" | "OUT_OF_SERVICE" | "DECOMMISSIONED";
export type AssetCondition = "EXCELLENT" | "GOOD" | "FAIR" | "POOR" | "CRITICAL";
export type DefectSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type DefectStatus = "OPEN" | "UNDER_REVIEW" | "WORK_ORDER_CREATED" | "RESOLVED" | "CLOSED";
export type WorkOrderStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CLOSED";
export type WorkOrderPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
export type WorkOrderType = "PREVENTIVE" | "CORRECTIVE" | "INSPECTION_FOLLOWUP" | "EMERGENCY_REPAIR";

export interface User {
  id: number;
  username: string;
  email: string;
  full_name: string;
  role: RoleType;
  department: string | null;
  is_active: boolean;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface LocationItem {
  id: number;
  code: string;
  name: string;
  zone_label: string;
  division_label: string;
  location_type: string;
  latitude: number | null;
  longitude: number | null;
  km_chainage: string | null;
  is_synthetic_demo: boolean;
  data_provenance: string;
  created_at: string;
}

export interface CategoryItem {
  id: number;
  code: string;
  name: string;
  description: string | null;
  default_lifespan_years: number;
  inventory_only_notice: string | null;
  created_at: string;
}

export interface Asset {
  id: number;
  asset_code: string;
  qr_payload: string;
  name: string;
  category_id: number;
  location_id: number;
  owner_department: string;
  status: AssetStatus;
  condition: AssetCondition;
  manufacturer: string | null;
  model_number: string | null;
  serial_number: string | null;
  installation_date: string | null;
  warranty_expiry: string | null;
  warranty_provider: string | null;
  acquisition_cost_inr: number;
  expected_lifespan_years: number;
  is_safety_critical_inventory: boolean;
  data_provenance: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
  category?: CategoryItem | null;
  location?: LocationItem | null;
}

export interface AssetListResponse {
  items: Asset[];
  total: number;
  page: number;
  page_size: number;
}

export interface Inspection {
  id: number;
  asset_id: number;
  inspector_id: number | null;
  inspection_date: string;
  condition_observed: AssetCondition;
  findings: string;
  measurements_json: Record<string, unknown> | null;
  recommended_action: string | null;
  next_inspection_due: string | null;
  created_at: string;
  inspector?: User | null;
}

export interface Defect {
  id: number;
  defect_code: string;
  asset_id: number;
  reported_by_id: number | null;
  title: string;
  description: string;
  severity: DefectSeverity;
  status: DefectStatus;
  detected_at: string;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MaintenanceSchedule {
  id: number;
  asset_id: number;
  title: string;
  frequency_days: number;
  last_performed_date: string | null;
  next_due_date: string;
  estimated_cost_inr: number;
  checklist_notes: string | null;
  assigned_department: string | null;
  is_active: boolean;
  is_overdue: boolean;
  created_at: string;
  updated_at: string;
}

export interface WorkOrder {
  id: number;
  wo_number: string;
  asset_id: number;
  defect_id: number | null;
  schedule_id: number | null;
  title: string;
  description: string;
  work_type: WorkOrderType;
  priority: WorkOrderPriority;
  status: WorkOrderStatus;
  estimated_cost_inr: number;
  actual_cost_inr: number | null;
  due_date: string | null;
  requested_by_id: number | null;
  assigned_to_id: number | null;
  approved_by_id: number | null;
  approved_at: string | null;
  approval_notes: string | null;
  completed_at: string | null;
  completion_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Attachment {
  id: number;
  entity_type: "ASSET" | "INSPECTION" | "DEFECT" | "WORK_ORDER";
  entity_id: number;
  original_filename: string;
  content_type: string;
  file_size_bytes: number;
  description: string | null;
  uploaded_by_id: number | null;
  created_at: string;
}

export interface NotificationItem {
  id: number;
  user_id: number | null;
  target_role: string | null;
  category: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  title: string;
  message: string;
  entity_type: string | null;
  entity_id: number | null;
  is_read: boolean;
  created_at: string;
}

export interface AuditLog {
  id: number;
  actor_id: number | null;
  actor_username: string;
  action: string;
  entity_type: string;
  entity_id: number | null;
  summary: string;
  details_json: Record<string, unknown> | null;
  created_at: string;
}

export interface LifecycleAssetCostItem {
  asset_id: number;
  asset_code: string;
  name: string;
  category_name: string;
  owner_department: string;
  condition: AssetCondition;
  acquisition_cost_inr: number;
  total_maintenance_cost_inr: number;
  total_lifecycle_cost_inr: number;
  work_order_count: number;
  age_years: number | null;
  remaining_lifespan_years: number | null;
  warranty_status: string;
}

export interface CategoryCostSummary {
  category_code: string;
  category_name: string;
  asset_count: number;
  acquisition_cost_inr: number;
  maintenance_cost_inr: number;
  total_lifecycle_cost_inr: number;
}

export interface LifecycleCostReport {
  generated_at: string;
  total_assets: number;
  total_acquisition_cost_inr: number;
  total_maintenance_cost_inr: number;
  total_lifecycle_cost_inr: number;
  by_category: CategoryCostSummary[];
  assets: LifecycleAssetCostItem[];
}

export interface DashboardSummary {
  total_assets: number;
  active_assets: number;
  critical_or_poor_assets: number;
  open_defects: number;
  pending_approval_work_orders: number;
  overdue_work_orders: number;
  overdue_pm_schedules: number;
  expiring_warranties_90d: number;
  unread_notifications: number;
  total_lifecycle_cost_inr: number;
  condition_breakdown: Record<string, number>;
  status_breakdown: Record<string, number>;
  demo_notice: string;
}

export interface CsvImportSummary {
  created_count: number;
  skipped_count: number;
  error_count: number;
  errors: Array<{ row_number: number; asset_code?: string | null; error: string }>;
}
