import React, { useEffect, useMemo, useState } from "react";
import { Check, Download, Play, Plus, ShieldCheck, X } from "lucide-react";
import { api } from "../api/endpoints";
import { ApiError } from "../api/client";
import type { Asset, WorkOrder, WorkOrderPriority, WorkOrderType } from "../api/types";
import { EmptyState } from "../components/EmptyState";
import { StatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

export const WorkOrdersPage: React.FC = () => {
  const { hasRole } = useAuth();
  const { showToast } = useToast();

  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyWoId, setBusyWoId] = useState<number | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [completingWo, setCompletingWo] = useState<WorkOrder | null>(null);
  const [completeError, setCompleteError] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);
  const [completeForm, setCompleteForm] = useState({
    actual_cost_inr: "0",
    completion_notes: "",
    asset_condition_after: "GOOD",
  });

  const [createForm, setCreateForm] = useState({
    asset_id: "",
    title: "",
    description: "",
    work_type: "CORRECTIVE" as WorkOrderType,
    priority: "MEDIUM" as WorkOrderPriority,
    estimated_cost_inr: "25000",
    due_date: "",
    submit_for_approval: true,
  });

  const canCreate = hasRole("ADMIN", "SUPERVISOR", "ENGINEER", "INSPECTOR");
  const canApprove = hasRole("ADMIN", "SUPERVISOR");
  const canExecute = hasRole("ADMIN", "SUPERVISOR", "ENGINEER");

  const loadData = async () => {
    setLoading(true);
    try {
      const [wos, assetRes] = await Promise.all([
        api.listWorkOrders({ status: statusFilter || undefined }),
        api.listAssets({ page_size: 200 }),
      ]);
      setWorkOrders(wos);
      setAssets(assetRes.items);
      if (assetRes.items.length && !createForm.asset_id) {
        setCreateForm((prev) => ({ ...prev, asset_id: String(assetRes.items[0].id) }));
      }
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to load work orders.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [statusFilter]);

  const assetMap = useMemo(() => {
    const m = new Map<number, Asset>();
    assets.forEach((a) => m.set(a.id, a));
    return m;
  }, [assets]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (!createForm.asset_id) {
      setCreateError("Please select an asset.");
      return;
    }
    if (createForm.title.trim().length < 2 || createForm.description.trim().length < 2) {
      setCreateError("Title and description must each be at least 2 characters.");
      return;
    }
    setCreating(true);
    try {
      await api.createWorkOrder({
        ...createForm,
        title: createForm.title.trim(),
        description: createForm.description.trim(),
        asset_id: Number(createForm.asset_id),
        estimated_cost_inr: Number(createForm.estimated_cost_inr || 0),
        due_date: createForm.due_date || null,
      });
      showToast("success", "Work order created.");
      setShowCreate(false);
      setCreateForm((prev) => ({ ...prev, title: "", description: "" }));
      await loadData();
    } catch (err) {
      const msg = err instanceof ApiError ? err.detail : "Failed to create work order.";
      setCreateError(msg);
      showToast("error", msg);
    } finally {
      setCreating(false);
    }
  };

  const runAction = async (woId: number, fn: () => Promise<unknown>, successMsg: string): Promise<boolean> => {
    if (busyWoId !== null) return false;
    setBusyWoId(woId);
    try {
      await fn();
      showToast("success", successMsg);
      await loadData();
      return true;
    } catch (err) {
      showToast("error", err instanceof ApiError ? err.detail : "Action failed.");
      await loadData();
      return false;
    } finally {
      setBusyWoId(null);
    }
  };

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completingWo) return;
    setCompleteError(null);

    const trimmedNotes = completeForm.completion_notes.trim();
    const parsedCost = Number(completeForm.actual_cost_inr || 0);
    if (Number.isNaN(parsedCost) || parsedCost < 0) {
      setCompleteError("Actual cost must be a non-negative number.");
      return;
    }
    if (!trimmedNotes) {
      setCompleteError("Please enter completion notes.");
      return;
    }

    setCompleting(true);
    try {
      await api.completeWorkOrder(completingWo.id, {
        actual_cost_inr: parsedCost,
        completion_notes: trimmedNotes,
        asset_condition_after: completeForm.asset_condition_after || undefined,
      });
      showToast("success", `Work order ${completingWo.wo_number} marked COMPLETED.`);
      setCompletingWo(null);
      await loadData();
    } catch (err) {
      const msg = err instanceof ApiError ? err.detail : "Failed to complete work order.";
      setCompleteError(msg);
      showToast("error", msg);
      await loadData();
    } finally {
      setCompleting(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      await api.exportWorkOrdersCsv();
      showToast("success", "Exported work orders CSV.");
    } catch (err) {
      showToast("error", err instanceof ApiError ? err.detail : "Failed to export work orders.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Work Orders &amp; Role-Based Approvals</h2>
          <p className="text-xs text-slate-500">
            Workflow: Draft &rarr; Pending Approval &rarr; Supervisor Approve/Reject &rarr; In Progress &rarr; Completed &rarr; Closed.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            aria-label="Filter by status"
          >
            <option value="">All Statuses</option>
            {["DRAFT", "PENDING_APPROVAL", "APPROVED", "REJECTED", "IN_PROGRESS", "COMPLETED", "CLOSED"].map(
              (s) => (
                <option key={s} value={s}>
                  {s.replace(/_/g, " ")}
                </option>
              ),
            )}
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>

          {canCreate && (
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setShowCreate(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rail-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-rail-steel"
            >
              <Plus className="h-3.5 w-3.5" />
              New Work Order
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="h-56 rounded-xl bg-white border border-slate-200 animate-pulse" />
      ) : workOrders.length === 0 ? (
        <EmptyState title="No work orders" description="No work orders match the selected filter." />
      ) : (
        <div className="space-y-3">
          {workOrders.map((wo) => {
            const asset = assetMap.get(wo.asset_id);
            const isBusy = busyWoId === wo.id;
            return (
              <div
                key={wo.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-rail-navy">{wo.wo_number}</span>
                    <StatusBadge value={wo.status} />
                    <StatusBadge value={wo.priority} />
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700">
                      {wo.work_type.replace(/_/g, " ")}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{wo.title}</h3>
                  <p className="text-xs text-slate-600">{wo.description}</p>
                  <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                    <span>
                      Asset: <strong>{asset ? `${asset.asset_code} (${asset.name})` : `#${wo.asset_id}`}</strong>
                    </span>
                    <span>Est: ₹{wo.estimated_cost_inr.toLocaleString("en-IN")}</span>
                    {wo.actual_cost_inr != null && (
                      <span>Actual: ₹{wo.actual_cost_inr.toLocaleString("en-IN")}</span>
                    )}
                    {wo.due_date && <span>Due: {wo.due_date}</span>}
                  </div>
                  {wo.approval_notes && (
                    <p className="text-[11px] text-slate-500 italic">Approval note: {wo.approval_notes}</p>
                  )}
                </div>

                {/* Role-gated workflow controls */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {(wo.status === "DRAFT" || wo.status === "REJECTED") && canCreate && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runAction(wo.id, () => api.submitWorkOrder(wo.id), `Submitted ${wo.wo_number}`)
                      }
                      className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                    >
                      {isBusy ? "Submitting..." : "Submit for Approval"}
                    </button>
                  )}

                  {wo.status === "PENDING_APPROVAL" && (
                    canApprove ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void runAction(
                              wo.id,
                              () => api.approveWorkOrder(wo.id, "APPROVE", "Approved via RAMS console"),
                              `Approved ${wo.wo_number}`,
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <Check className="h-3.5 w-3.5" />
                          {isBusy ? "Saving..." : "Approve"}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void runAction(
                              wo.id,
                              () => api.approveWorkOrder(wo.id, "REJECT", "Returned for revision"),
                              `Rejected ${wo.wo_number}`,
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </>
                    ) : (
                      <span className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] text-amber-900">
                        Supervisor/Admin approval required
                      </span>
                    )
                  )}

                  {wo.status === "APPROVED" && canExecute && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runAction(wo.id, () => api.startWorkOrder(wo.id), `Started ${wo.wo_number}`)
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                    >
                      <Play className="h-3.5 w-3.5" />
                      {isBusy ? "Starting..." : "Start Work"}
                    </button>
                  )}

                  {(wo.status === "APPROVED" || wo.status === "IN_PROGRESS") && canExecute && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setCompleteError(null);
                        setCompletingWo(wo);
                        setCompleteForm({
                          actual_cost_inr: String(wo.estimated_cost_inr ?? 0),
                          completion_notes: "",
                          asset_condition_after: asset?.condition || "GOOD",
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Complete
                    </button>
                  )}

                  {wo.status === "COMPLETED" && canApprove && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runAction(wo.id, () => api.closeWorkOrder(wo.id), `Closed ${wo.wo_number}`)
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-60"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {isBusy ? "Closing..." : "Supervisor Close"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create WO Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">Create Work Order</h3>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700">Asset *</label>
                <select
                  value={createForm.asset_id}
                  onChange={(e) => setCreateForm({ ...createForm, asset_id: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.asset_code} — {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Title *</label>
                <input
                  required
                  value={createForm.title}
                  onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-700">Work Type</label>
                  <select
                    value={createForm.work_type}
                    onChange={(e) => setCreateForm({ ...createForm, work_type: e.target.value as WorkOrderType })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  >
                    {["PREVENTIVE", "CORRECTIVE", "INSPECTION_FOLLOWUP", "EMERGENCY_REPAIR"].map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Priority</label>
                  <select
                    value={createForm.priority}
                    onChange={(e) => setCreateForm({ ...createForm, priority: e.target.value as WorkOrderPriority })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  >
                    {["LOW", "MEDIUM", "HIGH", "URGENT"].map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-700">Estimated Cost (INR)</label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={createForm.estimated_cost_inr}
                    onChange={(e) => setCreateForm({ ...createForm, estimated_cost_inr: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Due Date</label>
                  <input
                    type="date"
                    value={createForm.due_date}
                    onChange={(e) => setCreateForm({ ...createForm, due_date: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Scope &amp; Description *</label>
                <textarea
                  rows={3}
                  required
                  value={createForm.description}
                  onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <label className="flex items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={createForm.submit_for_approval}
                  onChange={(e) => setCreateForm({ ...createForm, submit_for_approval: e.target.checked })}
                />
                Submit immediately for Supervisor approval
              </label>
              {createError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-800">
                  {createError}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-lg bg-rail-navy px-4 py-2 font-semibold text-white hover:bg-rail-steel disabled:opacity-60"
                >
                  {creating ? "Creating..." : "Create Work Order"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Complete WO Modal */}
      {completingWo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">Complete {completingWo.wo_number}</h3>
              <button type="button" onClick={() => setCompletingWo(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCompleteSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700">Actual Cost (INR) *</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  required
                  value={completeForm.actual_cost_inr}
                  onChange={(e) => setCompleteForm({ ...completeForm, actual_cost_inr: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Asset Condition After Work</label>
                <select
                  value={completeForm.asset_condition_after}
                  onChange={(e) => setCompleteForm({ ...completeForm, asset_condition_after: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {["EXCELLENT", "GOOD", "FAIR", "POOR", "CRITICAL"].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Completion Notes *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Describe work completed, parts replaced, or verification readings..."
                  value={completeForm.completion_notes}
                  onChange={(e) => setCompleteForm({ ...completeForm, completion_notes: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              {completeError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-800">
                  {completeError}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCompletingWo(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={completing}
                  className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {completing ? "Saving..." : "Mark Completed"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
