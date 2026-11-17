
const API_BASE_URL =
    import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8080"

export interface AttendanceRecord {
    attendance_id: number
    employee_id: number
    attendance_date: string
    check_in_at: string | null
    check_out_at: string | null
    is_overtime: boolean
    overtime_id: number | null
    notes: string | null
    assignments: AttendanceWorkItem[] | string | null
    assignment_progress: AttendanceWorkItem[] | string | null
    is_weekend: boolean;
}

async function request<T>(
    path: string,
    options: RequestInit = {},
): Promise<T> {
    const method = (options.method ?? "GET").toUpperCase()
    const headers = new Headers(options.headers)



    if (options.body) {
        headers.set("Content-Type", "application/json")
    }

    if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
        const csrfResponse = await fetch(`${API_BASE_URL}/api/auth/csrf`, {
            credentials: "include",
        })

        if (!csrfResponse.ok) {
            throw new Error("Unable to initialize security verification.")
        }

        const { token } = await csrfResponse.json()
        headers.set("X-XSRF-TOKEN", token)
    }

    const response = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        method,
        headers,
        credentials: "include",
    })

    if (!response.ok) {
        let message = `Request failed (${response.status}).`

        try {
            const body = await response.json()
            message = body.message ?? body.error ?? message
        } catch {
            // Keep fallback message.
        }

        throw new Error(message)
    }

    if (response.status === 204) {
        return undefined as T
    }

    return response.json() as Promise<T>
}

export const attendanceApi = {
    getToday: () =>
        request<AttendanceRecord | null>("/api/attendance/today"),

    getTracker: (filters: {
        employeeName?: string
        day?: number
        month?: number
        year?: number
    }) => {
        const params = new URLSearchParams()

        if (filters.employeeName) params.set("employeeName", filters.employeeName)
        if (filters.day) params.set("day", String(filters.day))
        if (filters.month) params.set("month", String(filters.month))
        if (filters.year) params.set("year", String(filters.year))

        return request<AttendanceTrackerRecord[]>(
            `/api/attendance/tracker?${params.toString()}`,
        )
    },

    getHistory: (month: string) =>
        request<AttendanceRecord[]>(
            `/api/attendance?month=${encodeURIComponent(month)}`,
        ),

    clockIn: () =>
        request<AttendanceRecord>("/api/attendance/clock-in", {
            method: "POST",
        }),

    clockOut: (payload: ClockOutPayload) =>
        request<AttendanceRecord>("/api/attendance/clock-out", {
            method: "POST",
            body: JSON.stringify(payload),
        }),

    getMyAssignments: () =>
        request<AttendanceAssignment[]>("/api/assignments/my"),

    submitOvertime: (payload: OvertimePayload) =>
        request<OvertimeRecord>("/api/overtime", {
            method: "POST",
            body: JSON.stringify(payload),
        }),

    getOvertime: (month: string) =>
        request<OvertimeRecord[]>(
            `/api/overtime?month=${encodeURIComponent(month)}`,
        ),

    getOvertimeByDate: (date: string) =>
        request<OvertimeRecord[]>(
            `/api/overtime?date=${encodeURIComponent(date)}`,
        ),

    getTrackerOvertime: (employeeId: number, date: string) =>
        request<OvertimeRecord[]>(
            `/api/overtime/tracker?employeeId=${employeeId}&date=${encodeURIComponent(date)}`,
        ),
}

export interface AttendanceAssignment {
    assignment_id: number
    project_id: number
    project_name: string
    project_building: string | null
    assignment_progress: number
    assignment_status: string
    assignment_notes: string | null
    traits: string | null;
    level: string | null;
}

export interface AttendanceWorkItem {
    assignment_id: number | null;
    name: string | null;
    description: string | null;
    traits: string | null;
    level: string | null;
    progress: number;
    progress_before: number | null;
}

export interface ClockOutPayload {
    assignments: {
        assignment_id: number | null
        name: string
        description?: string
    }[]
    assignment_progress: {
        assignment_id: number | null
        name: string
        description?: string
        progress: number
    }[]
}

export interface OvertimeRecord {
    overtime_id: number
    employee_id: number
    submitted_at: string
    ot_date: string
    ot_clock_in: string
    ot_clock_out: string
    assignments: AttendanceWorkItem[] | string | null
    assignment_progress: AttendanceWorkItem[] | string | null
}

export interface OvertimePayload {
    ot_date: string
    ot_clock_in: string
    ot_clock_out: string
    assignments: {
        assignment_id: number | null
        name: string
        description?: string
    }[]
    assignment_progress: AttendanceWorkItem[]
}

export interface AttendanceTrackerRecord extends AttendanceRecord {
    has_overtime: boolean
    employee_code: string
    first_name: string
    last_name: string
    employee_name: string
}

