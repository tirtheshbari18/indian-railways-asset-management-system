import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BarChart3, Download, IndianRupee } from "lucide-react";
import { api } from "../api/endpoints";
import type { CategoryItem, LifecycleCostReport } from "../api/types";
import { StatusBadge } from "../components/StatusBadge";
import { useToast } from "../context/ToastContext";

function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export const ReportsPage: React.FC = () => {
  const { showToast } = useToast();
  const [report, setReport] = useState<LifecycleCostReport | null>(null);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [categoryId, setCategoryId] = useState<string>("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.listCategories().then(setCategories).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    api
      .getLifecycleReport(categoryId ? Number(categoryId) : undefined)
      .then(setReport)
      .catch((err) => showToast("error", err instanceof Error ? err.message : "Failed to load report."))
      .finally(() => setLoading(false));
  }, [categoryId]);

  const maxCatTotal = Math.max(
    1,
    ...(report?.by_category.map((c) => c.total_lifecycle_cost_inr) || [1]),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Lifecycle Cost &amp; Replacement Analysis</h2>
          <p className="text-xs text-slate-500">
            Acquisition + cumulative maintenance expenditure, remaining lifespan, and warranty status.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            aria-label="Filter report by category"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => api.exportLifecycleCsv(categoryId ? Number(categoryId) : undefined)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rail-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-rail-steel"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {loading || !report ? (
        <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />
      ) : (
        <>
          {/* Totals */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Acquisition Capital (Demo)</div>
              <div className="mt-1.5 text-2xl font-bold text-slate-900">
                {formatInr(report.total_acquisition_cost_inr)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">Across {report.total_assets} asset(s)</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Cumulative Maintenance Spend</div>
              <div className="mt-1.5 text-2xl font-bold text-amber-700">
                {formatInr(report.total_maintenance_cost_inr)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">Approved, in-progress &amp; completed WOs</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-xs font-medium text-slate-500 flex items-center gap-1">
                <IndianRupee className="h-3.5 w-3.5 text-emerald-700" /> Total Lifecycle Cost
              </div>
              <div className="mt-1.5 text-2xl font-bold text-rail-navy">
                {formatInr(report.total_lifecycle_cost_inr)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">Generated {new Date(report.generated_at).toLocaleString()}</div>
            </div>
          </div>

          {/* Category Cost Breakdown */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-slate-900 mb-4 flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-rail-steel" />
              Cost Breakdown by Infrastructure Category
            </h3>
            <div className="space-y-3">
              {report.by_category.map((cat) => {
                const widthPct = Math.max(4, Math.round((cat.total_lifecycle_cost_inr / maxCatTotal) * 100));
                return (
                  <div key={cat.category_code} className="text-xs">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-slate-800">
                        {cat.category_name} ({cat.asset_count})
                      </span>
                      <span className="text-slate-600">
                        Acq: {formatInr(cat.acquisition_cost_inr)} + Maint: {formatInr(cat.maintenance_cost_inr)} ={" "}
                        <strong>{formatInr(cat.total_lifecycle_cost_inr)}</strong>
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full rounded-full bg-rail-steel" style={{ width: `${widthPct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Per-Asset Lifecycle Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Asset</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Condition</th>
                  <th className="px-4 py-3 text-right">Acquisition</th>
                  <th className="px-4 py-3 text-right">Maintenance</th>
                  <th className="px-4 py-3 text-right">Lifecycle Total</th>
                  <th className="px-4 py-3">Age / Remaining</th>
                  <th className="px-4 py-3">Warranty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.assets.map((item) => (
                  <tr key={item.asset_id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link to={`/assets/${item.asset_id}`} className="font-mono font-semibold text-rail-navy hover:underline">
                        {item.asset_code}
                      </Link>
                      <div className="text-[11px] text-slate-500 truncate max-w-[200px]">{item.name}</div>
                    </td>
                    <td className="px-4 py-3">{item.category_name}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={item.condition} />
                    </td>
                    <td className="px-4 py-3 text-right">{formatInr(item.acquisition_cost_inr)}</td>
                    <td className="px-4 py-3 text-right">{formatInr(item.total_maintenance_cost_inr)}</td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">
                      {formatInr(item.total_lifecycle_cost_inr)}
                    </td>
                    <td className="px-4 py-3">
                      {item.age_years !== null ? `${item.age_years}y / ${item.remaining_lifespan_years}y left` : "N/A"}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={item.warranty_status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
