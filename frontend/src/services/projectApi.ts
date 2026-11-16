
const API_BASE_URL =
    import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8080";

export type ProjectStatus =
    | "PLANNED"
    | "ACTIVE"
    | "ON_HOLD"
    | "COMPLETED"
    | "CANCELLED";

export type AssignmentStatus =
    | "ASSIGNED"
    | "IN_PROGRESS"
    | "COMPLETED"
    | "ON_HOLD"
    | "CANCELLED";

export interface Project {
    project_id: number;
    project_name: string;
    project_building: string | null;
    project_details: string | null;
    project_status: ProjectStatus;
    created_at: string;
    updated_at: string;
}

export interface Assignment {
    assignment_id: number;
    project_id: number;
    employee_id: number;
    employee_code?: string;
    first_name?: string;
    last_name?: string;
    assignment_start_date: string;
    assignment_end_date: string | null;
    assignment_progress: number;
    assignment_status: AssignmentStatus;
    assignment_notes: string | null;
    file_name: string | null;
    level: string | null;
traits: string | null;
}

async function request<T>(
    path: string,
    options: RequestInit = {}
): Promise<T> {
    const method = (options.method ?? "GET").toUpperCase();
    const headers = new Headers(options.headers);

    if (options.body) {
        headers.set("Content-Type", "application/json");
    }

    if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
        const csrfResponse = await fetch(`${API_BASE_URL}/api/auth/csrf`, {
            credentials: "include",
        });

        if (!csrfResponse.ok) {
            throw new Error("Unable to initialize security verification.");
        }

        const { token } = await csrfResponse.json();
        headers.set("X-XSRF-TOKEN", token);
    }

    const response = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        method,
        headers,
        credentials: "include",
    });

    if (!response.ok) {
        let message = `Request failed (${response.status}).`;

        try {
            const body = await response.json();
            message = body.message ?? body.error ?? message;
        } catch {
            // Keep the fallback message if the response has no JSON body.
        }

        throw new Error(message);
    }

    if (response.status === 204) {
        return undefined as T;
    }

    return response.json() as Promise<T>;
}

export const projectApi = {
    getProjects: () =>
        request<Project[]>("/api/projects"),

    createProject: (project: {
        projectName: string;
        projectBuilding?: string;
        projectDetails?: string;
        projectStatus?: ProjectStatus;
    }) =>
        request<Project>("/api/projects", {
            method: "POST",
            body: JSON.stringify(project),
        }),

    updateProject: (
        projectId: number,
        project: {
            projectName: string;
            projectBuilding?: string;
            projectDetails?: string;
            projectStatus?: ProjectStatus;
        }
    ) =>
        request<Project>(`/api/projects/${projectId}`, {
            method: "PUT",
            body: JSON.stringify(project),
        }),

    deleteProject: (projectId: number) =>
        request<void>(`/api/projects/${projectId}`, {
            method: "DELETE",
        }),

    getAssignments: (projectId: number) =>
        request<Assignment[]>(`/api/projects/${projectId}/assignments`),

    createAssignment: (
    projectId: number,
    assignment: {
        employeeId: number;
        startDate: string;
        endDate?: string;
        notes?: string;
        level: string;
        traits: string;
    }
) =>
    request<Assignment>(`/api/projects/${projectId}/assignments`, {
        method: "POST",
        body: JSON.stringify(assignment),
    }),

    updateProgress: (
        assignmentId: number,
        progress: number,
        status?: AssignmentStatus
    ) =>
        request<Assignment>(`/api/assignments/${assignmentId}/progress`, {
            method: "PATCH",
            body: JSON.stringify({ progress, status }),
        }),

    updateAssignment: (
    assignmentId: number,
    assignment: {
        employeeId: number;
        startDate: string;
        endDate?: string | null;
        notes?: string | null;
        progress?: number;
        status?: AssignmentStatus;
        level?: string | null;
        traits?: string | null;
    }
) =>
    request<Assignment>(`/api/assignments/${assignmentId}`, {
        method: "PUT",
        body: JSON.stringify(assignment),
    }),

    updateAssignmentFileName: (
        assignmentId: number,
        fileName: string | null
    ) =>
        request<Assignment>(
            `/api/assignments/${assignmentId}/file-name`,
            {
                method: "PATCH",
                body: JSON.stringify({ fileName }),
            }
        ),

    getEmployees: () =>
        request<ProjectEmployee[]>("/api/project-employees"),
    getMyAssignments: () =>
        request<MyAssignment[]>("/api/assignments/my"),
};

export interface ProjectEmployee {
    role: string;
    employee_id: number;
    employee_code: string;
    first_name: string;
    last_name: string;
}

export interface MyAssignment {
    assignment_id: number;
    project_id: number;
    employee_id: number;
    project_name: string;
    project_building: string | null;
    assignment_start_date: string;
    assignment_end_date: string | null;
    assignment_progress: number;
    assignment_status: AssignmentStatus;
    assignment_notes: string | null;
    level: string | null;
    traits: string | null;
    file_name: string | null;
}