import { apiDownloadBlob, apiFetch } from "./client";
import type {
  Asset,
  AssetListResponse,
  Attachment,
  AuditLog,
  CategoryItem,
  CsvImportSummary,
  DashboardSummary,
  Defect,
  Inspection,
  LifecycleCostReport,
  LocationItem,
  MaintenanceSchedule,
  NotificationItem,
  TokenResponse,
  User,
  WorkOrder,
} from "./types";

export const api = {
  // Auth
  login: (username: string, password: string) =>
    apiFetch<TokenResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),
  me: () => apiFetch<User>("/auth/me"),

  // Users
  listUsers: () => apiFetch<User[]>("/users"),
  listAssignees: () => apiFetch<User[]>("/users/assignees"),
  createUser: (payload: Record<string, unknown>) =>
    apiFetch<User>("/users", { method: "POST", body: JSON.stringify(payload) }),
  updateUser: (id: number, payload: Record<string, unknown>) =>
    apiFetch<User>(`/users/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),

  // Locations & Categories
  listLocations: () => apiFetch<LocationItem[]>("/locations"),
  createLocation: (payload: Record<string, unknown>) =>
    apiFetch<LocationItem>("/locations", { method: "POST", body: JSON.stringify(payload) }),
  listCategories: () => apiFetch<CategoryItem[]>("/categories"),
  createCategory: (payload: Record<string, unknown>) =>
    apiFetch<CategoryItem>("/categories", { method: "POST", body: JSON.stringify(payload) }),

  // Assets
  listAssets: (params: Record<string, string | number | undefined>) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "") qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiFetch<AssetListResponse>(`/assets${query ? `?${query}` : ""}`);
  },
  getAsset: (id: number) => apiFetch<Asset>(`/assets/${id}`),
  createAsset: (payload: Record<string, unknown>) =>
    apiFetch<Asset>("/assets", { method: "POST", body: JSON.stringify(payload) }),
  updateAsset: (id: number, payload: Record<string, unknown>) =>
    apiFetch<Asset>(`/assets/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteAsset: (id: number) => apiFetch<void>(`/assets/${id}`, { method: "DELETE" }),
  exportAssetsCsv: (params: Record<string, string | number | undefined> = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "") qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiDownloadBlob(`/assets/export/csv${query ? `?${query}` : ""}`, "rams_assets_export.csv");
  },
  importAssetsCsv: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return apiFetch<CsvImportSummary>("/assets/import/csv", { method: "POST", body: fd });
  },

  // Inspections
  listInspections: (assetId?: number) =>
    apiFetch<Inspection[]>(`/inspections${assetId ? `?asset_id=${assetId}` : ""}`),
  createInspection: (payload: Record<string, unknown>) =>
    apiFetch<Inspection>("/inspections", { method: "POST", body: JSON.stringify(payload) }),

  // Defects
  listDefects: (params?: { asset_id?: number; status?: string; severity?: string }) => {
    const qs = new URLSearchParams();
    if (params?.asset_id) qs.set("asset_id", String(params.asset_id));
    if (params?.status) qs.set("status", params.status);
    if (params?.severity) qs.set("severity", params.severity);
    const q = qs.toString();
    return apiFetch<Defect[]>(`/defects${q ? `?${q}` : ""}`);
  },
  createDefect: (payload: Record<string, unknown>) =>
    apiFetch<Defect>("/defects", { method: "POST", body: JSON.stringify(payload) }),
  updateDefect: (id: number, payload: Record<string, unknown>) =>
    apiFetch<Defect>(`/defects/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  createWorkOrderFromDefect: (defectId: number) =>
    apiFetch<WorkOrder>(`/defects/${defectId}/create-work-order`, { method: "POST" }),

  // Maintenance Schedules
  listSchedules: (params?: { asset_id?: number; overdue_only?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.asset_id) qs.set("asset_id", String(params.asset_id));
    if (params?.overdue_only) qs.set("overdue_only", "true");
    const q = qs.toString();
    return apiFetch<MaintenanceSchedule[]>(`/maintenance-schedules${q ? `?${q}` : ""}`);
  },
  createSchedule: (payload: Record<string, unknown>) =>
    apiFetch<MaintenanceSchedule>("/maintenance-schedules", { method: "POST", body: JSON.stringify(payload) }),
  generateWoFromSchedule: (scheduleId: number) =>
    apiFetch<WorkOrder>(`/maintenance-schedules/${scheduleId}/generate-work-order`, { method: "POST" }),

  // Work Orders
  listWorkOrders: (params?: { asset_id?: number; status?: string; overdue_only?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.asset_id) qs.set("asset_id", String(params.asset_id));
    if (params?.status) qs.set("status", params.status);
    if (params?.overdue_only) qs.set("overdue_only", "true");
    const q = qs.toString();
    return apiFetch<WorkOrder[]>(`/work-orders${q ? `?${q}` : ""}`);
  },
  createWorkOrder: (payload: Record<string, unknown>) =>
    apiFetch<WorkOrder>("/work-orders", { method: "POST", body: JSON.stringify(payload) }),
  submitWorkOrder: (id: number) => apiFetch<WorkOrder>(`/work-orders/${id}/submit`, { method: "POST" }),
  approveWorkOrder: (id: number, decision: "APPROVE" | "REJECT", notes?: string) =>
    apiFetch<WorkOrder>(`/work-orders/${id}/approve`, {
      method: "POST",
      body: JSON.stringify({ decision, notes }),
    }),
  startWorkOrder: (id: number) => apiFetch<WorkOrder>(`/work-orders/${id}/start`, { method: "POST" }),
  completeWorkOrder: (
    id: number,
    payload: { actual_cost_inr: number; completion_notes: string; asset_condition_after?: string },
  ) => apiFetch<WorkOrder>(`/work-orders/${id}/complete`, { method: "POST", body: JSON.stringify(payload) }),
  closeWorkOrder: (id: number) => apiFetch<WorkOrder>(`/work-orders/${id}/close`, { method: "POST" }),
  exportWorkOrdersCsv: () => apiDownloadBlob("/work-orders/export/csv", "rams_work_orders.csv"),

  // Attachments
  listAttachments: (entityType: string, entityId: number) =>
    apiFetch<Attachment[]>(`/attachments?entity_type=${entityType}&entity_id=${entityId}`),
  uploadAttachment: (entityType: string, entityId: number, file: File, description?: string) => {
    const fd = new FormData();
    fd.append("entity_type", entityType);
    fd.append("entity_id", String(entityId));
    if (description) fd.append("description", description);
    fd.append("file", file);
    return apiFetch<Attachment>("/attachments", { method: "POST", body: fd });
  },
  downloadAttachment: (id: number, filename: string) =>
    apiDownloadBlob(`/attachments/${id}/download`, filename),
  deleteAttachment: (id: number) => apiFetch<void>(`/attachments/${id}`, { method: "DELETE" }),

  // Notifications & Audit
  listNotifications: (unreadOnly = false) =>
    apiFetch<NotificationItem[]>(`/notifications${unreadOnly ? "?unread_only=true" : ""}`),
  syncAlerts: () => apiFetch<{ created_notifications: number }>("/notifications/sync", { method: "POST" }),
  markNotificationRead: (id: number) =>
    apiFetch<NotificationItem>(`/notifications/${id}/read`, { method: "PATCH" }),
  markAllNotificationsRead: () => apiFetch<{ marked_read: number }>("/notifications/read-all", { method: "POST" }),
  listAuditLogs: (params?: { entity_type?: string; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.entity_type) qs.set("entity_type", params.entity_type);
    if (params?.limit) qs.set("limit", String(params.limit));
    const q = qs.toString();
    return apiFetch<AuditLog[]>(`/audit-logs${q ? `?${q}` : ""}`);
  },

  // Reports
  getDashboard: () => apiFetch<DashboardSummary>("/reports/dashboard"),
  getLifecycleReport: (categoryId?: number) =>
    apiFetch<LifecycleCostReport>(
      `/reports/lifecycle-cost${categoryId ? `?category_id=${categoryId}` : ""}`,
    ),
  exportLifecycleCsv: (categoryId?: number) =>
    apiDownloadBlob(
      `/reports/lifecycle-cost/csv${categoryId ? `?category_id=${categoryId}` : ""}`,
      "rams_lifecycle_cost_report.csv",
    ),
};
