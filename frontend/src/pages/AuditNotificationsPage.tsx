import React, { useEffect, useState } from "react";
import { Bell, CheckCheck, History, RefreshCw } from "lucide-react";
import { api } from "../api/endpoints";
import type { AuditLog, NotificationItem } from "../api/types";
import { useToast } from "../context/ToastContext";

export const AuditNotificationsPage: React.FC = () => {
  const { showToast } = useToast();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const [notifs, logs] = await Promise.all([
        api.listNotifications(false),
        api.listAuditLogs({ limit: 100 }),
      ]);
      setNotifications(notifs);
      setAuditLogs(logs);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to load alerts and audit trail.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleSync = async () => {
    const res = await api.syncAlerts();
    showToast("success", `Alert scan complete (${res.created_notifications} new).`);
    await loadData();
  };

  const handleMarkAllRead = async () => {
    await api.markAllNotificationsRead();
    showToast("success", "All notifications marked read.");
    await loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Overdue Alerts &amp; Immutable Audit Trail</h2>
          <p className="text-xs text-slate-500">
            System alerts for overdue preventive maintenance, overdue work orders, expiring warranties, and audit events.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSync}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Scan Alerts
          </button>
          <button
            type="button"
            onClick={handleMarkAllRead}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rail-navy px-3 py-2 text-xs font-semibold text-white hover:bg-rail-steel"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark All Read
          </button>
        </div>
      </div>

      {loading ? (
        <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Notifications */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
              <Bell className="h-4 w-4 text-amber-600" />
              Notifications ({notifications.length})
            </h3>
            {notifications.length === 0 ? (
              <p className="text-xs text-slate-500">No notifications recorded.</p>
            ) : (
              <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-lg border p-3 text-xs ${
                      n.is_read
                        ? "border-slate-200 bg-slate-50 opacity-75"
                        : n.severity === "CRITICAL"
                          ? "border-red-200 bg-red-50"
                          : "border-amber-200 bg-amber-50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-[10px] font-bold uppercase text-slate-500">
                          {n.category} • {n.severity}
                        </span>
                        <div className="font-semibold text-slate-900">{n.title}</div>
                      </div>
                      {!n.is_read && (
                        <button
                          type="button"
                          onClick={async () => {
                            await api.markNotificationRead(n.id);
                            await loadData();
                          }}
                          className="rounded bg-white border border-slate-300 px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-slate-600">{n.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Audit Trail */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
              <History className="h-4 w-4 text-rail-steel" />
              Audit Trail ({auditLogs.length})
            </h3>
            <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
              {auditLogs.map((log) => (
                <div key={log.id} className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-rail-navy">{log.action}</span>
                    <span className="text-[11px] text-slate-400">
                      {new Date(log.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-800">{log.summary}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Actor: <strong>{log.actor_username}</strong> • Entity: {log.entity_type}
                    {log.entity_id ? ` #${log.entity_id}` : ""}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
