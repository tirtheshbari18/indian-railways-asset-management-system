import React, { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Wrench, X } from "lucide-react";
import { api } from "../api/endpoints";
import { ApiError } from "../api/client";
import type { Asset, MaintenanceSchedule } from "../api/types";
import { EmptyState } from "../components/EmptyState";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

export const MaintenanceCalendarPage: React.FC = () => {
  const { hasRole } = useAuth();
  const { showToast } = useToast();

  const [schedules, setSchedules] = useState<MaintenanceSchedule[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [monthCursor, setMonthCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    asset_id: "",
    title: "",
    frequency_days: "90",
    next_due_date: new Date().toISOString().slice(0, 10),
    estimated_cost_inr: "15000",
    checklist_notes: "",
  });

  const canManage = hasRole("ADMIN", "SUPERVISOR", "ENGINEER");

  const loadData = async () => {
    setLoading(true);
    try {
      const [scheds, assetRes] = await Promise.all([
        api.listSchedules(),
        api.listAssets({ page_size: 200 }),
      ]);
      setSchedules(scheds);
      setAssets(assetRes.items);
      if (assetRes.items.length && !form.asset_id) {
        setForm((prev) => ({ ...prev, asset_id: String(assetRes.items[0].id) }));
      }
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to load PM schedules.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const assetMap = useMemo(() => {
    const m = new Map<number, Asset>();
    assets.forEach((a) => m.set(a.id, a));
    return m;
  }, [assets]);

  const calendarDays = useMemo(() => {
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ dateStr: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < firstDayOfWeek; i++) cells.push({ dateStr: null, dayNum: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(month + 1).padStart(2, "0");
      const dd = String(d).padStart(2, "0");
      cells.push({ dateStr: `${year}-${mm}-${dd}`, dayNum: d });
    }
    return cells;
  }, [monthCursor]);

  const schedulesByDate = useMemo(() => {
    const map = new Map<string, MaintenanceSchedule[]>();
    schedules.forEach((s) => {
      const arr = map.get(s.next_due_date) || [];
      arr.push(s);
      map.set(s.next_due_date, arr);
    });
    return map;
  }, [schedules]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createSchedule({
        asset_id: Number(form.asset_id),
        title: form.title.trim(),
        frequency_days: Number(form.frequency_days),
        next_due_date: form.next_due_date,
        estimated_cost_inr: Number(form.estimated_cost_inr || 0),
        checklist_notes: form.checklist_notes.trim() || null,
      });
      showToast("success", "Preventive maintenance schedule created.");
      setShowCreate(false);
      setForm((prev) => ({ ...prev, title: "", checklist_notes: "" }));
      await loadData();
    } catch (err) {
      showToast("error", err instanceof ApiError ? err.detail : "Failed to create schedule.");
    }
  };

  const handleGenerateWo = async (scheduleId: number) => {
    try {
      const wo = await api.generateWoFromSchedule(scheduleId);
      showToast("success", `Generated Work Order ${wo.wo_number} (pending approval).`);
    } catch (err) {
      showToast("error", err instanceof ApiError ? err.detail : "Failed to generate work order.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Preventive Maintenance Calendar</h2>
          <p className="text-xs text-slate-500">
            Track scheduled preventive cycles, spot overdue inspections, and dispatch PM work orders.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 self-start rounded-lg bg-rail-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-rail-steel"
          >
            <Plus className="h-3.5 w-3.5" />
            New PM Schedule
          </button>
        )}
      </div>

      {/* Month Calendar Grid */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-rail-steel" />
            {monthCursor.toLocaleString("en-IN", { month: "long", year: "numeric" })}
          </h3>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() - 1, 1))
              }
              className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setMonthCursor(new Date(now.getFullYear(), now.getMonth(), 1));
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() =>
                setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 1))
              }
              className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500 mb-1">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {calendarDays.map((cell, idx) => {
            const items = cell.dateStr ? schedulesByDate.get(cell.dateStr) || [] : [];
            return (
              <div
                key={idx}
                className={`min-h-[78px] rounded-lg border p-1.5 text-[11px] ${
                  cell.dayNum ? "border-slate-200 bg-white" : "border-transparent bg-slate-50/50"
                }`}
              >
                {cell.dayNum && <div className="font-semibold text-slate-700 mb-1">{cell.dayNum}</div>}
                <div className="space-y-1">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className={`truncate rounded px-1.5 py-0.5 font-medium ${
                        item.is_overdue
                          ? "bg-red-100 text-red-800"
                          : "bg-sky-100 text-sky-900"
                      }`}
                      title={item.title}
                    >
                      {assetMap.get(item.asset_id)?.asset_code || `#${item.asset_id}`}: {item.title}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Schedules List */}
      {loading ? (
        <div className="h-48 rounded-xl bg-white border border-slate-200 animate-pulse" />
      ) : schedules.length === 0 ? (
        <EmptyState
          title="No preventive maintenance schedules"
          description="Create recurring schedules to track upcoming and overdue maintenance tasks."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-3">Asset</th>
                <th className="px-4 py-3">Schedule Title</th>
                <th className="px-4 py-3">Cycle</th>
                <th className="px-4 py-3">Next Due</th>
                <th className="px-4 py-3">Est. Cost (INR)</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {schedules.map((s) => (
                <tr key={s.id} className={s.is_overdue ? "bg-red-50/40" : ""}>
                  <td className="px-4 py-3 font-mono font-semibold text-rail-navy">
                    {assetMap.get(s.asset_id)?.asset_code || `Asset #${s.asset_id}`}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{s.title}</div>
                    {s.checklist_notes && <div className="text-[11px] text-slate-500">{s.checklist_notes}</div>}
                  </td>
                  <td className="px-4 py-3">{s.frequency_days} days</td>
                  <td className="px-4 py-3">
                    <span className={s.is_overdue ? "font-bold text-red-700" : "text-slate-700"}>
                      {s.next_due_date}
                    </span>
                    {s.is_overdue && (
                      <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800">
                        OVERDUE
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">₹{s.estimated_cost_inr.toLocaleString("en-IN")}</td>
                  <td className="px-4 py-3 text-right">
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => handleGenerateWo(s.id)}
                        className="inline-flex items-center gap-1 rounded-md bg-rail-navy px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-rail-steel"
                      >
                        <Wrench className="h-3 w-3" />
                        Generate WO
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">Create PM Schedule</h3>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700">Asset *</label>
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
                <label className="font-semibold text-slate-700">Schedule Title *</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-semibold text-slate-700">Frequency (days)</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.frequency_days}
                    onChange={(e) => setForm({ ...form, frequency_days: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Next Due Date</label>
                  <input
                    type="date"
                    required
                    value={form.next_due_date}
                    onChange={(e) => setForm({ ...form, next_due_date: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Est. Cost (INR)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.estimated_cost_inr}
                    onChange={(e) => setForm({ ...form, estimated_cost_inr: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Checklist Notes</label>
                <textarea
                  rows={2}
                  value={form.checklist_notes}
                  onChange={(e) => setForm({ ...form, checklist_notes: e.target.value })}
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
                  className="rounded-lg bg-rail-navy px-4 py-2 font-semibold text-white hover:bg-rail-steel"
                >
                  Save Schedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
