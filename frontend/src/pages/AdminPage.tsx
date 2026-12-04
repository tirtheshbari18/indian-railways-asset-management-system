import React, { useEffect, useState } from "react";
import { MapPin, Plus, Tag, Users } from "lucide-react";
import { api } from "../api/endpoints";
import { ApiError } from "../api/client";
import type { CategoryItem, LocationItem, RoleType, User } from "../api/types";
import { PermissionDenied } from "../components/PermissionDenied";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

export const AdminPage: React.FC = () => {
  const { hasRole } = useAuth();
  const { showToast } = useToast();

  const [users, setUsers] = useState<User[]>([]);
  const [locations, setLocations] = useState<LocationItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [userForm, setUserForm] = useState({
    username: "",
    email: "",
    full_name: "",
    password: "",
    role: "ENGINEER" as RoleType,
    department: "",
  });

  const [locForm, setLocForm] = useState({
    code: "",
    name: "",
    zone_label: "Demo Zone Central",
    division_label: "Demo Division",
    location_type: "STATION",
    latitude: "",
    longitude: "",
    km_chainage: "",
  });

  const isAdmin = hasRole("ADMIN");
  const canViewAdmin = hasRole("ADMIN", "SUPERVISOR");

  const loadAll = async () => {
    setLoading(true);
    try {
      const [u, l, c] = await Promise.all([
        api.listUsers(),
        api.listLocations(),
        api.listCategories(),
      ]);
      setUsers(u);
      setLocations(l);
      setCategories(c);
    } catch (err) {
      showToast("error", err instanceof ApiError ? err.detail : "Failed to load admin data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (canViewAdmin) void loadAll();
  }, [canViewAdmin]);

  if (!canViewAdmin) {
    return <PermissionDenied message="Only ADMIN and SUPERVISOR roles can access Users & Taxonomy management." />;
  }

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createUser({
        ...userForm,
        department: userForm.department || null,
      });
      showToast("success", `User '${userForm.username}' created.`);
      setUserForm({ username: "", email: "", full_name: "", password: "", role: "ENGINEER", department: "" });
      await loadAll();
    } catch (err) {
      showToast("error", err instanceof ApiError ? err.detail : "Failed to create user.");
    }
  };

  const handleToggleUser = async (u: User) => {
    try {
      await api.updateUser(u.id, { is_active: !u.is_active });
      showToast("success", `${u.username} ${u.is_active ? "disabled" : "enabled"}.`);
      await loadAll();
    } catch (err) {
      showToast("error", err instanceof ApiError ? err.detail : "Failed to update user.");
    }
  };

  const handleCreateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createLocation({
        ...locForm,
        latitude: locForm.latitude ? Number(locForm.latitude) : null,
        longitude: locForm.longitude ? Number(locForm.longitude) : null,
        km_chainage: locForm.km_chainage || null,
        is_synthetic_demo: true,
        data_provenance: "USER_ENTERED",
      });
      showToast("success", `Location '${locForm.code.toUpperCase()}' added.`);
      setLocForm({
        code: "",
        name: "",
        zone_label: "Demo Zone Central",
        division_label: "Demo Division",
        location_type: "STATION",
        latitude: "",
        longitude: "",
        km_chainage: "",
      });
      await loadAll();
    } catch (err) {
      showToast("error", err instanceof ApiError ? err.detail : "Failed to create location.");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Users, RBAC &amp; Infrastructure Taxonomy</h2>
        <p className="text-xs text-slate-500">
          Manage user roles, railway stations/depots, and asset categories.
        </p>
      </div>

      {loading ? (
        <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Users & RBAC */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Users className="h-4 w-4 text-rail-steel" />
              Registered Users ({users.length})
            </h3>
            <div className="space-y-2 text-xs">
              {users.map((u) => (
                <div key={u.id} className="rounded-lg border border-slate-200 p-3 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-900">
                      {u.full_name} <span className="font-mono text-slate-500">({u.username})</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Role: <strong>{u.role}</strong> • {u.department || "General"}
                    </div>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleToggleUser(u)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                        u.is_active
                          ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                          : "bg-slate-200 text-slate-700 hover:bg-slate-300"
                      }`}
                    >
                      {u.is_active ? "Active" : "Disabled"}
                    </button>
                  )}
                </div>
              ))}
            </div>

            {isAdmin && (
              <form onSubmit={handleCreateUser} className="border-t border-slate-200 pt-4 space-y-2.5 text-xs">
                <div className="font-semibold text-slate-800 flex items-center gap-1">
                  <Plus className="h-3.5 w-3.5" /> Add User Account
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    placeholder="username"
                    value={userForm.username}
                    onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                  <input
                    required
                    type="email"
                    placeholder="email"
                    value={userForm.email}
                    onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    placeholder="Full Name"
                    value={userForm.full_name}
                    onChange={(e) => setUserForm({ ...userForm, full_name: e.target.value })}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                  <input
                    required
                    type="password"
                    minLength={8}
                    placeholder="Password (min 8 chars)"
                    value={userForm.password}
                    onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={userForm.role}
                    onChange={(e) => setUserForm({ ...userForm, role: e.target.value as RoleType })}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                  >
                    {["ADMIN", "SUPERVISOR", "ENGINEER", "INSPECTOR", "VIEWER"].map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  <input
                    placeholder="Department"
                    value={userForm.department}
                    onChange={(e) => setUserForm({ ...userForm, department: e.target.value })}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-rail-navy px-3.5 py-2 font-semibold text-white hover:bg-rail-steel"
                >
                  Create User
                </button>
              </form>
            )}
          </div>

          {/* Locations & Categories */}
          <div className="space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <MapPin className="h-4 w-4 text-rail-steel" />
                Locations ({locations.length})
              </h3>
              <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
                {locations.map((l) => (
                  <div key={l.id} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 flex justify-between">
                    <span>
                      <strong className="font-mono">{l.code}</strong> — {l.name}
                    </span>
                    <span className="text-[11px] text-slate-500">{l.location_type}</span>
                  </div>
                ))}
              </div>
              <form onSubmit={handleCreateLocation} className="border-t border-slate-200 pt-3 space-y-2 text-xs">
                <div className="font-semibold text-slate-800">Add Location</div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    placeholder="Code (e.g. LOC-PUNE-DEMO)"
                    value={locForm.code}
                    onChange={(e) => setLocForm({ ...locForm, code: e.target.value })}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                  <input
                    required
                    placeholder="Name"
                    value={locForm.name}
                    onChange={(e) => setLocForm({ ...locForm, name: e.target.value })}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="any"
                    placeholder="Latitude (optional)"
                    value={locForm.latitude}
                    onChange={(e) => setLocForm({ ...locForm, latitude: e.target.value })}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                  <input
                    type="number"
                    step="any"
                    placeholder="Longitude (optional)"
                    value={locForm.longitude}
                    onChange={(e) => setLocForm({ ...locForm, longitude: e.target.value })}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-rail-navy px-3.5 py-1.5 font-semibold text-white hover:bg-rail-steel"
                >
                  Add Location
                </button>
              </form>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Tag className="h-4 w-4 text-rail-steel" />
                Asset Categories ({categories.length})
              </h3>
              <div className="space-y-1.5 text-xs">
                {categories.map((c) => (
                  <div key={c.id} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                    <div className="flex justify-between font-semibold text-slate-800">
                      <span>
                        {c.code} — {c.name}
                      </span>
                      <span className="text-slate-500">{c.default_lifespan_years} yr lifespan</span>
                    </div>
                    {c.inventory_only_notice && (
                      <div className="text-[11px] text-amber-800 mt-0.5">{c.inventory_only_notice}</div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
