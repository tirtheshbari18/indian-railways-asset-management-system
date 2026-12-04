import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Download,
  Plus,
  QrCode,
  Search,
  Upload,
  X,
} from "lucide-react";
import { api } from "../api/endpoints";
import { ApiError } from "../api/client";
import type { Asset, CategoryItem, CsvImportSummary, LocationItem } from "../api/types";
import { EmptyState } from "../components/EmptyState";
import { QrCodeModal } from "../components/QrCodeModal";
import { StatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

export const AssetsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [assets, setAssets] = useState<Asset[]>([]);
  const [total, setTotal] = useState(0);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [locations, setLocations] = useState<LocationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [locationId, setLocationId] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [conditionFilter, setConditionFilter] = useState<string>("");

  // Modals
  const [qrAsset, setQrAsset] = useState<Asset | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [importResult, setImportResult] = useState<CsvImportSummary | null>(null);

  // Create form state
  const [form, setForm] = useState({
    asset_code: "",
    name: "",
    category_id: "",
    location_id: "",
    owner_department: "Civil Engineering",
    status: "ACTIVE",
    condition: "GOOD",
    manufacturer: "",
    model_number: "",
    serial_number: "",
    installation_date: "",
    warranty_expiry: "",
    acquisition_cost_inr: "0",
    expected_lifespan_years: "20",
    is_safety_critical_inventory: false,
    notes: "",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const canEdit = hasRole("ADMIN", "SUPERVISOR", "ENGINEER");
  const canImportCsv = hasRole("ADMIN", "SUPERVISOR");

  const loadAssets = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listAssets({
        search: search || undefined,
        category_id: categoryId ? Number(categoryId) : undefined,
        location_id: locationId ? Number(locationId) : undefined,
        status: statusFilter || undefined,
        condition: conditionFilter || undefined,
        page_size: 100,
      });
      setAssets(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load assets.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    Promise.all([api.listCategories(), api.listLocations()])
      .then(([cats, locs]) => {
        setCategories(cats);
        setLocations(locs);
        if (cats.length && !form.category_id) {
          setForm((prev) => ({
            ...prev,
            category_id: String(cats[0].id),
            location_id: locs[0] ? String(locs[0].id) : "",
          }));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    void loadAssets();
  }, [categoryId, locationId, statusFilter, conditionFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void loadAssets();
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.asset_code.trim() || !form.name.trim()) {
      setFormError("Asset Code and Asset Name are required.");
      return;
    }
    if (!form.category_id || !form.location_id) {
      setFormError("Category and Location are required.");
      return;
    }
    setSaving(true);
    try {
      await api.createAsset({
        ...form,
        asset_code: form.asset_code.trim().toUpperCase(),
        name: form.name.trim(),
        category_id: Number(form.category_id),
        location_id: Number(form.location_id),
        installation_date: form.installation_date || null,
        warranty_expiry: form.warranty_expiry || null,
        acquisition_cost_inr: Number(form.acquisition_cost_inr || 0),
        expected_lifespan_years: Number(form.expected_lifespan_years || 20),
        manufacturer: form.manufacturer || null,
        model_number: form.model_number || null,
        serial_number: form.serial_number || null,
        notes: form.notes || null,
        data_provenance: "USER_ENTERED",
      });
      showToast("success", `Asset ${form.asset_code.toUpperCase()} registered.`);
      setShowCreate(false);
      setForm((prev) => ({ ...prev, asset_code: "", name: "", serial_number: "", notes: "" }));
      await loadAssets();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.detail : "Failed to register asset.");
    } finally {
      setSaving(false);
    }
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const result = await api.importAssetsCsv(file);
      setImportResult(result);
      showToast(
        result.error_count > 0 ? "info" : "success",
        `CSV import: ${result.created_count} created, ${result.skipped_count} skipped, ${result.error_count} error(s).`,
      );
      await loadAssets();
    } catch (err) {
      showToast("error", err instanceof ApiError ? err.detail : "CSV import failed.");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleExportCsv = async () => {
    try {
      await api.exportAssetsCsv({
        search: search || undefined,
        category_id: categoryId ? Number(categoryId) : undefined,
        location_id: locationId ? Number(locationId) : undefined,
        status: statusFilter || undefined,
        condition: conditionFilter || undefined,
      });
      showToast("success", "Exported asset register CSV.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "CSV export failed.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Asset Register ({total})</h2>
          <p className="text-xs text-slate-500">
            Track buildings, bridges, track components, signalling inventory records, electrical, machinery &amp; station equipment.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>

          {canImportCsv && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                onChange={handleCsvUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Upload className="h-3.5 w-3.5" />
                Import CSV
              </button>
            </>
          )}

          {canEdit && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rail-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-rail-steel"
            >
              <Plus className="h-3.5 w-3.5" />
              Register Asset
            </button>
          )}
        </div>
      </div>

      {/* CSV Import Summary */}
      {importResult && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-xs text-sky-950">
          <div className="flex items-center justify-between">
            <strong>
              CSV Import Summary: {importResult.created_count} created, {importResult.skipped_count} skipped,{" "}
              {importResult.error_count} error(s)
            </strong>
            <button type="button" onClick={() => setImportResult(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
          {importResult.errors.length > 0 && (
            <ul className="mt-2 list-disc pl-5 space-y-0.5 text-red-800">
              {importResult.errors.map((e, idx) => (
                <li key={idx}>
                  Row {e.row_number} ({e.asset_code || "N/A"}): {e.error}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <form
        onSubmit={handleSearchSubmit}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <div className="lg:col-span-2 relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search code, name, serial, dept..."
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-1.5 text-xs focus:border-rail-steel focus:outline-none"
          />
        </div>
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
          aria-label="Filter by category"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} — {c.name}
            </option>
          ))}
        </select>
        <select
          value={locationId}
          onChange={(e) => setLocationId(e.target.value)}
          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
          aria-label="Filter by location"
        >
          <option value="">All Locations</option>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>
              {l.code} — {l.name}
            </option>
          ))}
        </select>
        <select
          value={conditionFilter}
          onChange={(e) => setConditionFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
          aria-label="Filter by condition"
        >
          <option value="">All Conditions</option>
          {["EXCELLENT", "GOOD", "FAIR", "POOR", "CRITICAL"].map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            aria-label="Filter by status"
          >
            <option value="">All Statuses</option>
            {["ACTIVE", "UNDER_MAINTENANCE", "OUT_OF_SERVICE", "DECOMMISSIONED"].map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, " ")}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
          >
            Go
          </button>
        </div>
      </form>

      {/* Asset Table */}
      {loading ? (
        <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">{error}</div>
      ) : assets.length === 0 ? (
        <EmptyState
          title="No assets match your filters"
          description="Try clearing search filters or register a new railway infrastructure asset."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-3 font-semibold">Asset ID</th>
                <th className="px-4 py-3 font-semibold">Name &amp; Category</th>
                <th className="px-4 py-3 font-semibold">Location</th>
                <th className="px-4 py-3 font-semibold">Owner Dept</th>
                <th className="px-4 py-3 font-semibold">Condition</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {assets.map((asset) => (
                <tr key={asset.id} className="hover:bg-slate-50/80">
                  <td className="px-4 py-3 font-mono font-semibold text-rail-navy whitespace-nowrap">
                    <Link to={`/assets/${asset.id}`} className="hover:underline">
                      {asset.asset_code}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <Link to={`/assets/${asset.id}`} className="font-semibold text-slate-900 hover:text-rail-steel">
                      {asset.name}
                    </Link>
                    <div className="text-[11px] text-slate-500">
                      {asset.category?.name || `Cat #${asset.category_id}`}
                      {asset.category?.code === "SIG" && (
                        <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                          Inventory Only
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    <div className="font-medium">{asset.location?.code}</div>
                    <div className="text-[11px] text-slate-500 truncate max-w-[190px]">{asset.location?.name}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{asset.owner_department}</td>
                  <td className="px-4 py-3">
                    <StatusBadge value={asset.condition} />
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge value={asset.status} />
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setQrAsset(asset)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 mr-1.5"
                      title="View QR/Barcode Tag"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      QR
                    </button>
                    <Link
                      to={`/assets/${asset.id}`}
                      className="inline-flex items-center rounded-md bg-rail-navy/10 px-2.5 py-1 text-[11px] font-semibold text-rail-navy hover:bg-rail-navy/20"
                    >
                      Details
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <QrCodeModal asset={qrAsset} onClose={() => setQrAsset(null)} />

      {/* Create Asset Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-xl border border-slate-200 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">Register New Asset</h3>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="h-5 w-5 text-slate-400 hover:text-slate-700" />
              </button>
            </div>
            <form onSubmit={handleCreateSubmit} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700">Asset Code *</label>
                <input
                  required
                  value={form.asset_code}
                  onChange={(e) => setForm({ ...form, asset_code: e.target.value })}
                  placeholder="e.g., DEMO-ELC-901"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Asset Name *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Descriptive equipment or structure name"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Category *</label>
                <select
                  value={form.category_id}
                  onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Location *</label>
                <select
                  value={form.location_id}
                  onChange={(e) => setForm({ ...form, location_id: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} — {l.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Owner Department *</label>
                <input
                  required
                  value={form.owner_department}
                  onChange={(e) => setForm({ ...form, owner_department: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-700">Condition</label>
                  <select
                    value={form.condition}
                    onChange={(e) => setForm({ ...form, condition: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2"
                  >
                    {["EXCELLENT", "GOOD", "FAIR", "POOR", "CRITICAL"].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2"
                  >
                    {["ACTIVE", "UNDER_MAINTENANCE", "OUT_OF_SERVICE", "DECOMMISSIONED"].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Installation Date</label>
                <input
                  type="date"
                  value={form.installation_date}
                  onChange={(e) => setForm({ ...form, installation_date: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Warranty Expiry</label>
                <input
                  type="date"
                  value={form.warranty_expiry}
                  onChange={(e) => setForm({ ...form, warranty_expiry: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Acquisition Cost (INR)</label>
                <input
                  type="number"
                  min={0}
                  value={form.acquisition_cost_inr}
                  onChange={(e) => setForm({ ...form, acquisition_cost_inr: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Expected Lifespan (Years)</label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={form.expected_lifespan_years}
                  onChange={(e) => setForm({ ...form, expected_lifespan_years: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700">Notes</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              {formError && (
                <div className="sm:col-span-2 rounded-lg bg-red-50 border border-red-200 p-2.5 text-red-800">
                  {formError}
                </div>
              )}
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-rail-navy px-4 py-2 font-semibold text-white hover:bg-rail-steel disabled:opacity-60"
                >
                  {saving ? "Saving..." : "Save Asset"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
