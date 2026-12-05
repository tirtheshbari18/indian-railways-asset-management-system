import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCircle2,
  Database,
  IndianRupee,
  RefreshCw,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { api } from "../api/endpoints";
import type { DashboardSummary, NotificationItem, WorkOrder } from "../api/types";
import { StatusBadge } from "../components/StatusBadge";
import { useToast } from "../context/ToastContext";

function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

/** Allocate integer percentages summing to 100 via Largest Remainder Method. */
export function computeNormalizedPercentages(counts: number[], total: number): number[] {
  if (total <= 0) return counts.map(() => 0);
  const exacts = counts.map((c) => (c / total) * 100);
  const floors = exacts.map((v) => Math.floor(v));
  const remaining = 100 - floors.reduce((acc, v) => acc + v, 0);
  const order = exacts
    .map((v, idx) => ({ idx, rem: v - floors[idx] }))
    .sort((a, b) => (b.rem !== a.rem ? b.rem - a.rem : a.idx - b.idx));
  const result = [...floors];
  for (let i = 0; i < remaining && i < order.length; i++) {
    result[order[i].idx] += 1;
  }
  return result;
}

export const DashboardPage: React.FC = () => {
  const { showToast } = useToast();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [pendingWos, setPendingWos] = useState<WorkOrder[]>([]);
  const [alerts, setAlerts] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [dash, wos, notifs] = await Promise.all([
        api.getDashboard(),
        api.listWorkOrders({ status: "PENDING_APPROVAL" }),
        api.listNotifications(true),
      ]);
      setSummary(dash);
      setPendingWos(wos.slice(0, 5));
      setAlerts(notifs.slice(0, 5));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleSyncAlerts = async () => {
    setSyncing(true);
    try {
      const res = await api.syncAlerts();
      showToast("success", `Alert scan complete (${res.created_notifications} new alert(s)).`);
      await loadData();
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Alert sync failed.");
    } finally {
      setSyncing(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-900">
        {error || "Dashboard unavailable."}
      </div>
    );
  }

  const kpis = [
    {
      label: "Total Registered Assets",
      value: summary.total_assets,
      sub: `${summary.active_assets} active • ${summary.critical_or_poor_assets} poor/critical`,
      icon: Database,
      color: "text-rail-steel bg-sky-50",
      to: "/assets",
    },
    {
      label: "Overdue PM / Work Orders",
      value: summary.overdue_pm_schedules + summary.overdue_work_orders,
      sub: `${summary.overdue_pm_schedules} PM schedules • ${summary.overdue_work_orders} WOs`,
      icon: CalendarClock,
      color: "text-red-700 bg-red-50",
      to: "/calendar",
    },
    {
      label: "Pending Approvals & Defects",
      value: summary.pending_approval_work_orders,
      sub: `${summary.open_defects} open defect(s) across fleet`,
      icon: Wrench,
      color: "text-amber-700 bg-amber-50",
      to: "/work-orders",
    },
    {
      label: "Total Lifecycle Cost (Demo)",
      value: formatInr(summary.total_lifecycle_cost_inr),
      sub: `${summary.expiring_warranties_90d} warranty expiring ≤ 90d`,
      icon: IndianRupee,
      color: "text-emerald-700 bg-emerald-50",
      to: "/reports",
    },
  ];

  const conditions = ["EXCELLENT", "GOOD", "FAIR", "POOR", "CRITICAL"];
  const conditionCounts = conditions.map((c) => summary.condition_breakdown[c] || 0);
  const conditionPcts = computeNormalizedPercentages(conditionCounts, summary.total_assets);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Operations &amp; Lifecycle Overview</h2>
          <p className="text-xs text-slate-500">
            Real-time snapshot of registered infrastructure, overdue schedules, and pending approvals.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSyncAlerts}
          disabled={syncing}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
          Run Overdue Alert Scan
        </button>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link
              key={kpi.label}
              to={kpi.to}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-rail-steel transition-colors"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
                  <p className="mt-2 text-2xl font-bold text-slate-900">{kpi.value}</p>
                </div>
                <div className={`rounded-lg p-2.5 ${kpi.color}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-[11px] text-slate-500">{kpi.sub}</p>
            </Link>
          );
        })}
      </div>

      {/* Condition Breakdown + Pending Approvals */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-4 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-rail-steel" />
            Asset Condition Distribution
          </h3>
          <div className="space-y-3">
            {conditions.map((cond, idx) => {
              const count = conditionCounts[idx];
              const pct = conditionPcts[idx];
              return (
                <div key={cond}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <StatusBadge value={cond} />
                    <span className="font-medium text-slate-700">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        cond === "CRITICAL"
                          ? "bg-red-600"
                          : cond === "POOR"
                            ? "bg-orange-500"
                            : cond === "FAIR"
                              ? "bg-amber-500"
                              : "bg-emerald-500"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Work Orders Awaiting Supervisor Approval
            </h3>
            <Link to="/work-orders" className="text-xs font-medium text-rail-steel hover:underline">
              View all &rarr;
            </Link>
          </div>
          {pendingWos.length === 0 ? (
            <div className="flex items-center gap-2 rounded-lg bg-emerald-50 p-4 text-xs text-emerald-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              No work orders are currently waiting for approval.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {pendingWos.map((wo) => (
                <div key={wo.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-800">{wo.wo_number}</span>
                      <StatusBadge value={wo.priority} />
                    </div>
                    <p className="text-sm font-medium text-slate-900 mt-0.5">{wo.title}</p>
                    <p className="text-xs text-slate-500">
                      Est. Cost: {formatInr(wo.estimated_cost_inr)} • Due: {wo.due_date || "Unscheduled"}
                    </p>
                  </div>
                  <Link
                    to="/work-orders"
                    className="self-start sm:self-center rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Review
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Unread Alerts */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Bell className="h-4 w-4 text-red-600" />
            Active Unread Alerts ({summary.unread_notifications})
          </h3>
          <Link to="/alerts" className="text-xs font-medium text-rail-steel hover:underline">
            Open Alerts &amp; Audit &rarr;
          </Link>
        </div>
        {alerts.length === 0 ? (
          <p className="text-xs text-slate-500">All overdue and warranty alerts have been acknowledged.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {alerts.map((a) => (
              <div
                key={a.id}
                className={`rounded-lg border p-3 text-xs ${
                  a.severity === "CRITICAL"
                    ? "border-red-200 bg-red-50/70"
                    : "border-amber-200 bg-amber-50/70"
                }`}
              >
                <div className="font-semibold text-slate-900">{a.title}</div>
                <p className="text-slate-600 mt-1">{a.message}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
