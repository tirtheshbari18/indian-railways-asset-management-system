import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CalendarPlus,
  ClipboardCheck,
  Download,
  FileUp,
  QrCode,
  Trash2,
  AlertTriangle,
} from "lucide-react";
import { api } from "../api/endpoints";
import { ApiError } from "../api/client";
import type {
  Asset,
  AssetCondition,
  Attachment,
  Defect,
  Inspection,
  MaintenanceSchedule,
  WorkOrder,
} from "../api/types";
import { QrCodeModal } from "../components/QrCodeModal";
import { StatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

export const AssetDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const assetId = Number(id);
  const { hasRole } = useAuth();
  const { showToast } = useToast();

  const [asset, setAsset] = useState<Asset | null>(null);
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [defects, setDefects] = useState<Defect[]>([]);
  const [schedules, setSchedules] = useState<MaintenanceSchedule[]>([]);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);

  // Inspection quick form
  const [inspForm, setInspForm] = useState({
    inspection_date: new Date().toISOString().slice(0, 10),
    condition_observed: "GOOD" as AssetCondition,
    findings: "",
    recommended_action: "",
  });
  const [savingInsp, setSavingInsp] = useState(false);

  // Attachment upload
  const [attDesc, setAttDesc] = useState("");
  const [uploading, setUploading] = useState(false);

  const canInspect = hasRole("ADMIN", "SUPERVISOR", "ENGINEER", "INSPECTOR");
  const canDeleteAttachment = hasRole("ADMIN", "SUPERVISOR", "ENGINEER");

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [a, insps, defs, scheds, wos, atts] = await Promise.all([
        api.getAsset(assetId),
        api.listInspections(assetId),
        api.listDefects({ asset_id: assetId }),
        api.listSchedules({ asset_id: assetId }),
        api.listWorkOrders({ asset_id: assetId }),
        api.listAttachments("ASSET", assetId),
      ]);
      setAsset(a);
      setInspForm((prev) => ({ ...prev, condition_observed: a.condition }));
      setInspections(insps);
      setDefects(defs);
      setSchedules(scheds);
      setWorkOrders(wos);
      setAttachments(atts);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load asset details.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (assetId) void loadAll();
  }, [assetId]);

  const handleRecordInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspForm.findings.trim()) {
      showToast("error", "Please enter inspection findings.");
      return;
    }
    setSavingInsp(true);
    try {
      await api.createInspection({
        asset_id: assetId,
        inspection_date: inspForm.inspection_date,
        condition_observed: inspForm.condition_observed,
        findings: inspForm.findings.trim(),
        recommended_action: inspForm.recommended_action.trim() || null,
        update_asset_condition: true,
      });
      showToast("success", "Inspection recorded and asset condition updated.");
      setInspForm((prev) => ({ ...prev, findings: "", recommended_action: "" }));
      await loadAll();
    } catch (err) {
      showToast("error", err instanceof ApiError ? err.detail : "Failed to record inspection.");
    } finally {
      setSavingInsp(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      await api.uploadAttachment("ASSET", assetId, file, attDesc.trim() || undefined);
      showToast("success", `Uploaded ${file.name}`);
      setAttDesc("");
      await loadAll();
    } catch (err) {
      showToast("error", err instanceof ApiError ? err.detail : "File upload failed.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  if (loading) {
    return <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />;
  }
  if (error || !asset) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-900">
        {error || "Asset not found."}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Link to="/assets" className="inline-flex items-center gap-1 text-xs font-medium text-rail-steel hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Asset Register
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-bold text-slate-900">{asset.name}</h2>
            <span className="rounded bg-slate-200 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">
              {asset.asset_code}
            </span>
            <StatusBadge value={asset.condition} />
            <StatusBadge value={asset.status} />
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowQr(true)}
          className="inline-flex items-center gap-1.5 self-start rounded-lg bg-rail-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-rail-steel"
        >
          <QrCode className="h-4 w-4" />
          Show QR Tag
        </button>
      </div>

      {asset.category?.inventory_only_notice && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
          <span>{asset.category.inventory_only_notice}</span>
        </div>
      )}

      {/* Metadata Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
          <h3 className="font-semibold text-slate-900 border-b border-slate-100 pb-2">Location &amp; Ownership</h3>
          <p><span className="text-slate-500">Department:</span> <strong>{asset.owner_department}</strong></p>
          <p><span className="text-slate-500">Location:</span> {asset.location?.name} ({asset.location?.code})</p>
          <p><span className="text-slate-500">Zone / Division:</span> {asset.location?.zone_label} / {asset.location?.division_label}</p>
          <p><span className="text-slate-500">Chainage:</span> {asset.location?.km_chainage || "N/A"}</p>
          <p><span className="text-slate-500">Provenance:</span> <span className="font-mono">{asset.data_provenance}</span></p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
          <h3 className="font-semibold text-slate-900 border-b border-slate-100 pb-2">Technical &amp; Warranty</h3>
          <p><span className="text-slate-500">Category:</span> {asset.category?.name}</p>
          <p><span className="text-slate-500">Manufacturer:</span> {asset.manufacturer || "N/A"}</p>
          <p><span className="text-slate-500">Model / Serial:</span> {asset.model_number || "N/A"} / {asset.serial_number || "N/A"}</p>
          <p><span className="text-slate-500">Installed:</span> {asset.installation_date || "N/A"}</p>
          <p><span className="text-slate-500">Warranty Expiry:</span> {asset.warranty_expiry || "None"} ({asset.warranty_provider || "—"})</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
          <h3 className="font-semibold text-slate-900 border-b border-slate-100 pb-2">Lifecycle &amp; Records</h3>
          <p><span className="text-slate-500">Acquisition Cost:</span> <strong>INR {asset.acquisition_cost_inr.toLocaleString("en-IN")}</strong></p>
          <p><span className="text-slate-500">Expected Lifespan:</span> {asset.expected_lifespan_years} years</p>
          <p><span className="text-slate-500">Inspections:</span> {inspections.length} • <span className="text-slate-500">Defects:</span> {defects.length}</p>
          <p><span className="text-slate-500">PM Schedules:</span> {schedules.length} • <span className="text-slate-500">Work Orders:</span> {workOrders.length}</p>
          {asset.notes && <p className="text-slate-600 italic pt-1">{asset.notes}</p>}
        </div>
      </div>

      {/* Inspections + Record Inspection */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-rail-steel" />
            Inspection History ({inspections.length})
          </h3>
          {inspections.length === 0 ? (
            <p className="text-xs text-slate-500">No inspections recorded yet.</p>
          ) : (
            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {inspections.map((insp) => (
                <div key={insp.id} className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800">{insp.inspection_date}</span>
                    <StatusBadge value={insp.condition_observed} />
                  </div>
                  <p className="mt-1.5 text-slate-700">{insp.findings}</p>
                  {insp.recommended_action && (
                    <p className="mt-1 text-[11px] text-slate-500">Action: {insp.recommended_action}</p>
                  )}
                  <p className="mt-1 text-[11px] text-slate-400">
                    Inspector: {insp.inspector?.full_name || "Staff"}
                  </p>
                </div>
              ))}
            </div>
          )}

          {canInspect && (
            <form onSubmit={handleRecordInspection} className="mt-4 border-t border-slate-200 pt-4 space-y-2.5 text-xs">
              <div className="font-semibold text-slate-800">Log New Inspection</div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={inspForm.inspection_date}
                  onChange={(e) => setInspForm({ ...inspForm, inspection_date: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
                <select
                  value={inspForm.condition_observed}
                  onChange={(e) =>
                    setInspForm({ ...inspForm, condition_observed: e.target.value as AssetCondition })
                  }
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                >
                  {["EXCELLENT", "GOOD", "FAIR", "POOR", "CRITICAL"].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={2}
                required
                placeholder="Observed findings..."
                value={inspForm.findings}
                onChange={(e) => setInspForm({ ...inspForm, findings: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
              <input
                type="text"
                placeholder="Recommended action (optional)"
                value={inspForm.recommended_action}
                onChange={(e) => setInspForm({ ...inspForm, recommended_action: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
              <button
                type="submit"
                disabled={savingInsp}
                className="rounded-lg bg-rail-navy px-3.5 py-2 font-semibold text-white hover:bg-rail-steel disabled:opacity-60"
              >
                {savingInsp ? "Saving..." : "Record Inspection"}
              </button>
            </form>
          )}
        </div>

        {/* Documents & Attachments */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
            <FileUp className="h-4 w-4 text-rail-steel" />
            Documents &amp; Attachments ({attachments.length})
          </h3>
          {attachments.length === 0 ? (
            <p className="text-xs text-slate-500 mb-4">No manuals, certificates, or photos uploaded for this asset.</p>
          ) : (
            <div className="space-y-2 mb-4">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-800 truncate">{att.original_filename}</div>
                    <div className="text-[11px] text-slate-500">
                      {(att.file_size_bytes / 1024).toFixed(1)} KB {att.description ? `• ${att.description}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => api.downloadAttachment(att.id, att.original_filename)}
                      className="rounded p-1.5 text-rail-steel hover:bg-slate-100"
                      title="Download"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                    {canDeleteAttachment && (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.deleteAttachment(att.id);
                          showToast("success", "Attachment deleted.");
                          await loadAll();
                        }}
                        className="rounded p-1.5 text-red-600 hover:bg-red-50"
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {canInspect && (
            <div className="border-t border-slate-200 pt-4 space-y-2 text-xs">
              <div className="font-semibold text-slate-800">Upload Document / Photo</div>
              <input
                type="text"
                placeholder="Short description (e.g., Warranty PDF, Thermal Photo)"
                value={attDesc}
                onChange={(e) => setAttDesc(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
              <input
                type="file"
                disabled={uploading}
                onChange={handleFileUpload}
                className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-rail-navy file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-rail-steel"
              />
              <p className="text-[11px] text-slate-400">
                Supported: PDF, PNG, JPG, TXT, CSV, JSON, DOCX, XLSX (max 10 MB).
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Linked Schedules & Work Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <CalendarPlus className="h-4 w-4 text-rail-steel" />
              Preventive Maintenance Schedules ({schedules.length})
            </h3>
            <Link to="/calendar" className="text-xs text-rail-steel hover:underline">
              PM Calendar &rarr;
            </Link>
          </div>
          {schedules.length === 0 ? (
            <p className="text-xs text-slate-500">No PM schedules configured.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {schedules.map((s) => (
                <div key={s.id} className="rounded-lg border border-slate-200 p-3 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-900">{s.title}</div>
                    <div className="text-slate-500">
                      Every {s.frequency_days} days • Next due: <strong>{s.next_due_date}</strong>
                    </div>
                  </div>
                  {s.is_overdue && (
                    <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-semibold text-red-800">
                      OVERDUE
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">Work Orders ({workOrders.length})</h3>
            <Link to="/work-orders" className="text-xs text-rail-steel hover:underline">
              Manage Work Orders &rarr;
            </Link>
          </div>
          {workOrders.length === 0 ? (
            <p className="text-xs text-slate-500">No work orders recorded for this asset.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {workOrders.map((wo) => (
                <div key={wo.id} className="rounded-lg border border-slate-200 p-3 flex items-center justify-between">
                  <div>
                    <div className="font-mono font-semibold text-slate-800">{wo.wo_number}</div>
                    <div className="text-slate-700">{wo.title}</div>
                  </div>
                  <StatusBadge value={wo.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <QrCodeModal asset={showQr ? asset : null} onClose={() => setShowQr(false)} />
    </div>
  );
};
