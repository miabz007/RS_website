export type UserRole =
  | "ADMIN"
  | "HR"
  | "BIM_LEADER"
  | "BIM_MEMBER";

export type AccountStatus = "ACTIVE" | "DISABLED";

export type ManagedUser = {
  user_id: number;
  employee_id: number;
  username: string;
  role: UserRole;
  account_status: AccountStatus;
  created_at: string;
  employee_code: string;
  first_name: string;
  last_name: string;
  email: string;
  department: string | null;
  job_title: string | null;
  profile_completed: boolean;
};

export type CreateUserData = {
  firstName: string;
  lastName: string;
  email: string;
  username: string;
  password: string;
  role: UserRole;
};

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8080";

// Get a fresh CSRF token for POST, PUT, PATCH and DELETE requests.
async function getCsrfToken(): Promise<string> {
  const response = await fetch(`${API_BASE_URL}/api/auth/csrf`, {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error("Could not initialize secure request.");
  }

  const data = await response.json();
  return data.token;
}

async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const headers = new Headers(options.headers);

  if (options.body) {
    headers.set("Content-Type", "application/json");
  }

  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    const csrfToken = await getCsrfToken();
    headers.set("X-XSRF-TOKEN", csrfToken);
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    method,
    headers,
    credentials: "include",
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(
      message || `Request failed with status ${response.status}`,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const responseText = await response.text();

  if (!responseText) {
    return undefined as T;
  }

  return JSON.parse(responseText) as T;
}

export const userApi = {
  // Get all users
  getUsers: () =>
    apiRequest<ManagedUser[]>("/api/users"),

  // Create a new employee and user account
  createUser: (data: CreateUserData) =>
    apiRequest("/api/users", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  // Change a user's password
  changePassword: (userId: number, password: string) =>
    apiRequest(`/api/users/${userId}/password`, {
      method: "PUT",
      body: JSON.stringify({ password }),
    }),

  // Change a user's role
  changeRole: (userId: number, role: UserRole) =>
    apiRequest(`/api/users/${userId}/role`, {
      method: "PUT",
      body: JSON.stringify({ role }),
    }),

  // Enable or disable a user account
  changeStatus: (userId: number, status: AccountStatus) =>
    apiRequest(`/api/users/${userId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),

  // Soft-disable a user account
  deleteUser: (userId: number) =>
    apiRequest(`/api/users/${userId}`, {
      method: "DELETE",
    }),
};