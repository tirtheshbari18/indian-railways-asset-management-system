import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Plus, Wrench, X } from "lucide-react";
import { api } from "../api/endpoints";
import { ApiError } from "../api/client";
import type { Asset, Defect, DefectSeverity } from "../api/types";
import { EmptyState } from "../components/EmptyState";
import { StatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

export const DefectsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const { showToast } = useToast();

  const [defects, setDefects] = useState<Defect[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [severityFilter, setSeverityFilter] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  const [form, setForm] = useState({
    asset_id: "",
    title: "",
    description: "",
    severity: "MEDIUM" as DefectSeverity,
  });

  const canReport = hasRole("ADMIN", "SUPERVISOR", "ENGINEER", "INSPECTOR");

  const loadData = async () => {
    setLoading(true);
    try {
      const [defs, assetRes] = await Promise.all([
        api.listDefects({ severity: severityFilter || undefined }),
        api.listAssets({ page_size: 200 }),
      ]);
      setDefects(defs);
      setAssets(assetRes.items);
      if (assetRes.items.length && !form.asset_id) {
        setForm((prev) => ({ ...prev, asset_id: String(assetRes.items[0].id) }));
      }
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to load defects.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [severityFilter]);

  const assetMap = useMemo(() => {
    const m = new Map<number, Asset>();
    assets.forEach((a) => m.set(a.id, a));
    return m;
  }, [assets]);

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createDefect({
        asset_id: Number(form.asset_id),
        title: form.title.trim(),
        description: form.description.trim(),
        severity: form.severity,
      });
      showToast("success", "Defect reported.");
      setShowCreate(false);
      setForm((prev) => ({ ...prev, title: "", description: "" }));
      await loadData();
    } catch (err) {
      showToast("error", err instanceof ApiError ? err.detail : "Failed to report defect.");
    }
  };

  const handleCreateWo = async (defectId: number) => {
    try {
      const wo = await api.createWorkOrderFromDefect(defectId);
      showToast("success", `Work order ${wo.wo_number} created (pending approval).`);
      await loadData();
    } catch (err) {
      showToast("error", err instanceof ApiError ? err.detail : "Failed to create work order.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Defect Reporting &amp; Triage</h2>
          <p className="text-xs text-slate-500">
            Log field defects, prioritize severity, and convert defects into tracked work orders.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            aria-label="Filter by severity"
          >
            <option value="">All Severities</option>
            {["LOW", "MEDIUM", "HIGH", "CRITICAL"].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          {canReport && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rail-crimson px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Report Defect
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="h-48 rounded-xl bg-white border border-slate-200 animate-pulse" />
      ) : defects.length === 0 ? (
        <EmptyState title="No defects found" description="All assets are currently defect-free for this filter." />
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {defects.map((d) => {
            const asset = assetMap.get(d.asset_id);
            return (
              <div
                key={d.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    <span className="font-mono text-xs font-bold text-slate-800">{d.defect_code}</span>
                    <StatusBadge value={d.severity} />
                    <StatusBadge value={d.status} />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{d.title}</h3>
                  <p className="text-xs text-slate-600">{d.description}</p>
                  <p className="text-[11px] text-slate-500">
                    Asset: <strong>{asset ? `${asset.asset_code} — ${asset.name}` : `#${d.asset_id}`}</strong> •
                    Reported: {new Date(d.detected_at).toLocaleDateString()}
                  </p>
                </div>

                {canReport && d.status !== "WORK_ORDER_CREATED" && d.status !== "CLOSED" && d.status !== "RESOLVED" && (
                  <button
                    type="button"
                    onClick={() => handleCreateWo(d.id)}
                    className="inline-flex items-center gap-1.5 self-start sm:self-center shrink-0 rounded-lg bg-rail-navy px-3 py-2 text-xs font-semibold text-white hover:bg-rail-steel"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    Convert to Work Order
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">Report Asset Defect</h3>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleReport} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700">Affected Asset *</label>
                <select
                  value={form.asset_id}
                  onChange={(e) => setForm({ ...form, asset_id: e.target.value })}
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
                <label className="font-semibold text-slate-700">Severity</label>
                <select
                  value={form.severity}
                  onChange={(e) => setForm({ ...form, severity: e.target.value as DefectSeverity })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {["LOW", "MEDIUM", "HIGH", "CRITICAL"].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Title *</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Description *</label>
                <textarea
                  rows={3}
                  required
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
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
                  className="rounded-lg bg-rail-crimson px-4 py-2 font-semibold text-white hover:bg-red-800"
                >
                  Submit Defect
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
