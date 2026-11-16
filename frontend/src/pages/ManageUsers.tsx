
import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "../components/Icon";
import {
  userApi,
  type ManagedUser,
  type UserRole,
  type AccountStatus,
} from "../services/userApi";

const roles: UserRole[] = [
  "ADMIN",
  "HR",
  "BIM_LEADER",
  "BIM_MEMBER",
];

export default function ManageUsers() {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    username: "",
    password: "",
    role: "BIM_MEMBER" as UserRole,
  });

  const [passwordUser, setPasswordUser] = useState<ManagedUser | null>(null);
  const [newPassword, setNewPassword] = useState("");

  const loadUsers = useCallback(async () => {
    try {
      setError("");
      const data = await userApi.getUsers();
      setUsers(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load users.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return users;

    return users.filter((user) =>
      [
        user.first_name,
        user.last_name,
        user.username,
        user.email,
        user.employee_code,
        user.department ?? "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(term),
    );
  }, [users, search]);

  const activeCount = users.filter(
    (user) => user.account_status === "ACTIVE",
  ).length;

  const disabledCount = users.length - activeCount;

  async function handleCreateUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      await userApi.createUser(form);

      setSuccess("User account created successfully.");
      setForm({
        firstName: "",
        lastName: "",
        email: "",
        username: "",
        password: "",
        role: "BIM_MEMBER",
      });
      setShowAddForm(false);

      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create user.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRoleChange(user: ManagedUser, role: UserRole) {
    if (role === user.role) return;

    const confirmed = window.confirm(
      `Change ${user.username}'s role to ${role.replace(/_/g, " ")}?`,
    );

    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");

      await userApi.changeRole(user.user_id, role);
      setSuccess("User role updated successfully.");
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update role.");
    }
  }

  async function handlePasswordChange(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!passwordUser) return;

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      await userApi.changePassword(passwordUser.user_id, newPassword);

      setSuccess(`Password updated for ${passwordUser.username}.`);
      setPasswordUser(null);
      setNewPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update password.");
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(user: ManagedUser) {
    const nextStatus: AccountStatus =
      user.account_status === "ACTIVE" ? "DISABLED" : "ACTIVE";

    const confirmed = window.confirm(
      nextStatus === "DISABLED"
        ? `Disable ${user.username}'s account? They will no longer be able to sign in.`
        : `Enable ${user.username}'s account?`,
    );

    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");

      await userApi.changeStatus(user.user_id, nextStatus);

      setSuccess(
        nextStatus === "DISABLED"
          ? "User account disabled."
          : "User account enabled.",
      );

      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update account.");
    }
  }

  return (
    <div className="space-y-7">
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#172033]">
            Manage Users
          </h2>
          <p className="mt-1 text-sm text-[#8b94a5]">
            Create employee accounts and manage system access.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowAddForm(!showAddForm);
            setError("");
            setSuccess("");
          }}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#246bfd] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-500/20 transition hover:bg-blue-700"
        >
          <Icon name="plus" className="h-4 w-4" />
          Add User
        </button>
      </div>

      {/* Feedback messages */}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {success}
        </div>
      )}

      {/* Summary cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#e7eaf0] bg-white p-5">
          <p className="text-sm font-medium text-[#8b94a5]">Total users</p>
          <p className="mt-2 text-3xl font-extrabold text-[#172033]">
            {users.length}
          </p>
        </div>

        <div className="rounded-2xl border border-[#e7eaf0] bg-white p-5">
          <p className="text-sm font-medium text-[#8b94a5]">Active accounts</p>
          <p className="mt-2 text-3xl font-extrabold text-green-600">
            {activeCount}
          </p>
        </div>

        <div className="rounded-2xl border border-[#e7eaf0] bg-white p-5">
          <p className="text-sm font-medium text-[#8b94a5]">Disabled accounts</p>
          <p className="mt-2 text-3xl font-extrabold text-[#d97706]">
            {disabledCount}
          </p>
        </div>
      </div>

      {/* Add user form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateUser}
          className="rounded-2xl border border-[#e7eaf0] bg-white p-6 shadow-sm"
        >
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h3 className="text-lg font-extrabold text-[#172033]">
                Create User Account
              </h3>
              <p className="mt-1 text-xs text-[#8b94a5]">
                A new employee record and login account will be created.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-lg p-2 text-[#8b94a5] hover:bg-[#f3f5f8]"
              aria-label="Close form"
            >
              <Icon name="x" className="h-5 w-5" />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField label="First name">
              <input
                required
                value={form.firstName}
                onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                className={inputClass}
                placeholder="First name"
              />
            </FormField>

            <FormField label="Last name">
              <input
                required
                value={form.lastName}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                className={inputClass}
                placeholder="Last name"
              />
            </FormField>

            <FormField label="Email">
              <input
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={inputClass}
                placeholder="employee@redstack.my"
              />
            </FormField>

            <FormField label="Username">
              <input
                required
                minLength={3}
                maxLength={100}
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                className={inputClass}
                placeholder="Login username"
              />
            </FormField>

            <FormField label="Initial password">
              <input
                required
                type="password"
                minLength={8}
                maxLength={72}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className={inputClass}
                placeholder="At least 8 characters"
              />
            </FormField>

            <FormField label="System role">
              <select
                value={form.role}
                onChange={(e) =>
                  setForm({ ...form, role: e.target.value as UserRole })
                }
                className={inputClass}
              >
                {roles.map((role) => (
                  <option key={role} value={role}>
                    {role.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="mt-6 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-xl border border-[#e1e5eb] px-5 py-2.5 text-sm font-bold text-[#697489] hover:bg-[#f5f7fa]"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#246bfd] px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? "Creating..." : "Create Account"}
            </button>
          </div>
        </form>
      )}

      {/* User table */}
      <div className="overflow-hidden rounded-2xl border border-[#e7eaf0] bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-[#edf0f4] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-extrabold text-[#172033]">All Users</h3>
            <p className="mt-1 text-xs text-[#8b94a5]">
              {filteredUsers.length} of {users.length} users
            </p>
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1 sm:w-72">
              <Icon
                name="search"
                className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9aa3b2]"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search users..."
                className="w-full rounded-xl border border-[#e1e5eb] py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-[#246bfd] focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <button
              type="button"
              onClick={() => void loadUsers()}
              title="Refresh users"
              className="rounded-xl border border-[#e1e5eb] px-3 text-[#697489] hover:bg-[#f5f7fa]"
            >
              <Icon name="refresh" className="h-4 w-4" />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-sm text-[#8b94a5]">
            Loading users...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-12 text-center text-sm text-[#8b94a5]">
            No users found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left">
              <thead className="bg-[#f8f9fb]">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-[#8b94a5]">
                  <th className="px-5 py-4">Employee</th>
                  <th className="px-5 py-4">Username</th>
                  <th className="px-5 py-4">Role</th>
                  <th className="px-5 py-4">Account status</th>
                  <th className="px-5 py-4">Profile</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#edf0f4]">
                {filteredUsers.map((user) => (
                  <tr key={user.user_id} className="hover:bg-[#fafbfc]">
                    <td className="px-5 py-4">
                      <p className="text-sm font-bold text-[#172033]">
                        {user.first_name} {user.last_name}
                      </p>
                      <p className="mt-1 text-xs text-[#8b94a5]">
                        {user.employee_code} · {user.email}
                      </p>
                    </td>

                    <td className="px-5 py-4 text-sm font-medium text-[#475166]">
                      {user.username}
                    </td>

                    <td className="px-5 py-4">
                      <select
                        value={user.role}
                        onChange={(e) =>
                          void handleRoleChange(user, e.target.value as UserRole)
                        }
                        disabled={user.account_status !== "ACTIVE"}
                        className="rounded-lg border border-[#e1e5eb] bg-white px-2.5 py-2 text-xs font-semibold text-[#475166] disabled:opacity-50"
                      >
                        {roles.map((role) => (
                          <option key={role} value={role}>
                            {role.replace(/_/g, " ")}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          user.account_status === "ACTIVE"
                            ? "bg-green-50 text-green-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {user.account_status}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <span className="text-xs font-semibold text-[#697489]">
                        {user.profile_completed ? "Completed" : "Pending"}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          title="Change password"
                          onClick={() => {
                            setPasswordUser(user);
                            setNewPassword("");
                            setError("");
                            setSuccess("");
                          }}
                          className="rounded-lg border border-[#e1e5eb] p-2 text-[#697489] hover:border-[#246bfd] hover:text-[#246bfd]"
                        >
                          <Icon name="key" className="h-4 w-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleStatusChange(user)}
                          className={`rounded-lg border p-2 text-xs font-bold ${
                            user.account_status === "ACTIVE"
                              ? "border-red-100 text-red-600 hover:bg-red-50"
                              : "border-green-100 text-green-600 hover:bg-green-50"
                          }`}
                        >
                          {user.account_status === "ACTIVE" ? "Disable" : "Enable"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Change password modal */}
      {passwordUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1735]/50 p-4">
          <form
            onSubmit={handlePasswordChange}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-[#172033]">
                  Change Password
                </h3>
                <p className="mt-1 text-xs text-[#8b94a5]">
                  Account: {passwordUser.username}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setPasswordUser(null)}
                className="rounded-lg p-2 text-[#8b94a5] hover:bg-[#f3f5f8]"
              >
                <Icon name="x" className="h-5 w-5" />
              </button>
            </div>

            <FormField label="New password">
              <input
                required
                type="password"
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={inputClass}
                placeholder="At least 8 characters"
              />
            </FormField>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setPasswordUser(null)}
                className="rounded-xl border border-[#e1e5eb] px-5 py-2.5 text-sm font-bold text-[#697489]"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#246bfd] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"
              >
                {saving ? "Saving..." : "Update Password"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

const inputClass =
  "w-full rounded-xl border border-[#e1e5eb] bg-white px-3.5 py-2.5 text-sm text-[#172033] outline-none transition placeholder:text-[#a4acb9] focus:border-[#246bfd] focus:ring-2 focus:ring-blue-100";

function FormField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-bold text-[#697489]">{label}</span>
      {children}
    </label>
  );
}
