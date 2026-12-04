import React, { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  CalendarDays,
  ClipboardCheck,
  Database,
  LogOut,
  MapPin,
  Menu,
  TrainFront,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { DemoBanner } from "./DemoBanner";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: Activity },
  { to: "/assets", label: "Asset Register", icon: Database },
  { to: "/map", label: "Corridor Map", icon: MapPin },
  { to: "/calendar", label: "PM Calendar", icon: CalendarDays },
  { to: "/defects", label: "Defects", icon: AlertTriangle },
  { to: "/work-orders", label: "Work Orders", icon: Wrench },
  { to: "/reports", label: "Lifecycle Costs", icon: BarChart3 },
  { to: "/alerts", label: "Alerts & Audit", icon: Bell },
];

export const Layout: React.FC = () => {
  const { user, logout, hasRole } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
      isActive
        ? "bg-rail-steel text-white shadow-sm"
        : "text-slate-200 hover:bg-white/10 hover:text-white"
    }`;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-rail-navy text-white">
      <div className="flex items-center justify-between px-4 py-4 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500 text-rail-navy">
            <TrainFront className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-wide">RAMS</div>
            <div className="text-[11px] text-slate-300">Asset & Maintenance</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden rounded p-1 text-slate-300 hover:bg-white/10"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={linkClass}
              onClick={() => setSidebarOpen(false)}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}

        {hasRole("ADMIN", "SUPERVISOR") && (
          <NavLink
            to="/admin"
            className={linkClass}
            onClick={() => setSidebarOpen(false)}
          >
            <Users className="h-4 w-4 shrink-0" />
            <span>Users & Taxonomy</span>
          </NavLink>
        )}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="flex items-center gap-2 text-xs text-slate-300 mb-2">
          <ClipboardCheck className="h-4 w-4 text-amber-400 shrink-0" />
          <span>Record & Planning Tool Only</span>
        </div>
        {user && (
          <div className="rounded-lg bg-white/5 p-3">
            <div className="text-xs font-semibold text-white truncate">{user.full_name}</div>
            <div className="text-[11px] text-amber-300 font-medium">{user.role}</div>
            <div className="text-[11px] text-slate-400 truncate">{user.department || "Railway Ops"}</div>
            <button
              type="button"
              onClick={logout}
              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-md bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0">{sidebarContent}</aside>

      {/* Mobile drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative z-50 w-64 max-w-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main content column */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-sm sm:text-base font-semibold text-slate-900">
                Railway Asset Management System
              </h1>
              <p className="text-[11px] text-slate-500 hidden sm:block">
                Lifecycle Registry, Preventive Maintenance, Defect Tracking & Approvals
              </p>
            </div>
          </div>
          {user && (
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <span className="hidden sm:inline">{user.username}</span>
              <span className="rounded-full bg-rail-navy px-2.5 py-0.5 text-[11px] font-semibold text-white">
                {user.role}
              </span>
            </div>
          )}
        </header>

        <DemoBanner />

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
