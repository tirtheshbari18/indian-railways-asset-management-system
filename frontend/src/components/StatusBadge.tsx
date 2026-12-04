import React from "react";

const BADGE_STYLES: Record<string, string> = {
  // Conditions
  EXCELLENT: "bg-emerald-100 text-emerald-800 border-emerald-200",
  GOOD: "bg-teal-100 text-teal-800 border-teal-200",
  FAIR: "bg-amber-100 text-amber-800 border-amber-200",
  POOR: "bg-orange-100 text-orange-800 border-orange-200",
  CRITICAL: "bg-red-100 text-red-800 border-red-200",

  // Statuses
  ACTIVE: "bg-emerald-100 text-emerald-800 border-emerald-200",
  UNDER_MAINTENANCE: "bg-amber-100 text-amber-800 border-amber-200",
  OUT_OF_SERVICE: "bg-red-100 text-red-800 border-red-200",
  DECOMMISSIONED: "bg-slate-200 text-slate-700 border-slate-300",

  // Work Orders & Defects
  DRAFT: "bg-slate-100 text-slate-700 border-slate-300",
  PENDING_APPROVAL: "bg-amber-100 text-amber-900 border-amber-300",
  APPROVED: "bg-sky-100 text-sky-800 border-sky-200",
  REJECTED: "bg-rose-100 text-rose-800 border-rose-200",
  IN_PROGRESS: "bg-indigo-100 text-indigo-800 border-indigo-200",
  COMPLETED: "bg-emerald-100 text-emerald-800 border-emerald-200",
  CLOSED: "bg-slate-200 text-slate-800 border-slate-300",
  OPEN: "bg-red-100 text-red-800 border-red-200",
  UNDER_REVIEW: "bg-amber-100 text-amber-800 border-amber-200",
  WORK_ORDER_CREATED: "bg-sky-100 text-sky-800 border-sky-200",
  RESOLVED: "bg-emerald-100 text-emerald-800 border-emerald-200",

  // Priorities / Severities
  LOW: "bg-slate-100 text-slate-700 border-slate-200",
  MEDIUM: "bg-amber-100 text-amber-800 border-amber-200",
  HIGH: "bg-orange-100 text-orange-800 border-orange-200",
  URGENT: "bg-red-100 text-red-800 border-red-200",
};

export const StatusBadge: React.FC<{ value: string }> = ({ value }) => {
  const cls = BADGE_STYLES[value] || "bg-slate-100 text-slate-700 border-slate-200";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${cls}`}
    >
      {value.replace(/_/g, " ")}
    </span>
  );
};
