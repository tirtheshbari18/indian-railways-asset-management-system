import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldAlert, TrainFront, Lock, User as UserIcon } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { ApiError } from "../api/client";

const DEMO_ACCOUNTS = [
  { label: "Admin", username: "admin", pass: "Admin@1234", desc: "Full system & user management" },
  { label: "Supervisor", username: "supervisor", pass: "Super@1234", desc: "Approves & closes work orders" },
  { label: "Engineer", username: "engineer", pass: "Engnr@1234", desc: "Assets, PM schedules & WO execution" },
  { label: "Inspector", username: "inspector", pass: "Inspc@1234", desc: "Inspections & defect reporting" },
  { label: "Viewer", username: "viewer", pass: "Viewr@1234", desc: "Read-only audit & reports" },
];

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("supervisor");
  const [password, setPassword] = useState("Super@1234");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError("Please enter both username and password.");
      return;
    }
    setSubmitting(true);
    try {
      await login(username.trim(), password);
      navigate("/", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Unable to sign in. Check server connection.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500 text-rail-navy shadow-lg">
          <TrainFront className="h-8 w-8" />
        </div>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-white">
          Railway Asset Management System
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Lifecycle Registry, Preventive Maintenance &amp; Work-Order Approvals
        </p>
      </div>

      <div className="mt-7 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="rounded-2xl bg-white px-6 py-7 shadow-2xl sm:px-8">
          <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 flex gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              <strong>Portfolio Demo System:</strong> Synthetic demonstration data only. Does not
              connect to official Indian Railways APIs or control railway equipment.
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="username" className="block text-xs font-semibold text-slate-700">
                Username
              </label>
              <div className="mt-1 relative">
                <UserIcon className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-rail-steel focus:outline-none focus:ring-1 focus:ring-rail-steel"
                  placeholder="Enter username"
                  autoComplete="username"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-semibold text-slate-700">
                Password
              </label>
              <div className="mt-1 relative">
                <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-rail-steel focus:outline-none focus:ring-1 focus:ring-rail-steel"
                  placeholder="Enter password"
                  autoComplete="current-password"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-rail-navy py-2.5 text-sm font-semibold text-white hover:bg-rail-steel disabled:opacity-60 transition-colors"
            >
              {submitting ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <div className="mt-6 border-t border-slate-200 pt-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Quick-Fill Demo Role Accounts
            </p>
            <div className="grid grid-cols-1 gap-1.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.username}
                  type="button"
                  onClick={() => {
                    setUsername(acc.username);
                    setPassword(acc.pass);
                    setError(null);
                  }}
                  className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-1.5 text-left text-xs hover:bg-slate-50"
                >
                  <span>
                    <strong className="text-slate-800">{acc.label}</strong>{" "}
                    <span className="text-slate-500">({acc.username})</span>
                  </span>
                  <span className="text-[11px] text-slate-500">{acc.desc}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
