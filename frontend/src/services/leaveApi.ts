
const API_BASE_URL =
    import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8080"

export type LeaveBalance = {
    employee_id?: number
    first_name?: string
    last_name?: string
    leave_type_id: number
    leave_type_name: string
    is_paid: boolean
    entitlement: number
    adjustment: number
    taken: number
    remaining: number
}

export type SaveLeaveBalanceRequest = {
    entitlement: number
    adjustment: number
}

export type LeaveType = {
    leave_type_id: number
    leave_type_name: string
    is_paid: boolean
    requires_approval: boolean
}

export type LeaveRequest = {
    leave_request_id: number
    employee_id?: number
    first_name?: string
    last_name?: string
    leave_type_id: number
    leave_type_name: string
    start_date: string
    end_date: string
    total_days: number
    reason: string
    request_status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED"
    half_day: boolean
    attachment_file_name?: string | null
    attachment_content_type?: string | null
    attachment_size_bytes?: number | null
    review_comment?: string | null
    reviewed_at?: string | null
    created_at: string
}

export type CreateLeaveRequest = {
    start_date: string
    end_date: string
    leave_type_id: number
    reason: string
    half_day: boolean
    attachment?: File | null
}

export type AnnualLeaveScheduleEntry = {
    leave_date: string;
    leave_request_id: number;
    employee_id: number;
    first_name: string;
    last_name: string;
    leave_type_id: number;
};



async function getCsrfToken(): Promise<string> {
    const response = await fetch(`${API_BASE_URL}/api/auth/csrf`, {
        credentials: "include",
    })

    if (!response.ok) {
        throw new Error("Unable to obtain security token.")
    }

    const cookie = document.cookie
        .split("; ")
        .find((row) => row.startsWith("XSRF-TOKEN="))

    return cookie
        ? decodeURIComponent(cookie.substring("XSRF-TOKEN=".length))
        : ""
}

async function handleResponse<T>(response: Response): Promise<T> {
    if (!response.ok) {
        const message = await response.text()
        throw new Error(message || `Request failed (${response.status})`)
    }

    return response.json() as Promise<T>
}

export const leaveApi = {
    async getMyBalances(year: number): Promise<LeaveBalance[]> {
        const response = await fetch(
            `${API_BASE_URL}/api/leave/balances?year=${year}`,
            { credentials: "include" },
        )

        return handleResponse<LeaveBalance[]>(response)
    },

    async getAllBalances(year: number): Promise<LeaveBalance[]> {
        const response = await fetch(
            `${API_BASE_URL}/api/leave/management/balances?year=${year}`,
            { credentials: "include" },
        )

        return handleResponse<LeaveBalance[]>(response)
    },

    async saveBalance(
        employeeId: number,
        leaveTypeId: number,
        year: number,
        body: SaveLeaveBalanceRequest,
    ): Promise<LeaveBalance> {
        const csrfToken = await getCsrfToken()

        const response = await fetch(
            `${API_BASE_URL}/api/leave/management/balances/${employeeId}/${leaveTypeId}/${year}`,
            {
                method: "PUT",
                credentials: "include",
                headers: {
                    "Content-Type": "application/json",
                    "X-XSRF-TOKEN": csrfToken,
                },
                body: JSON.stringify(body),
            },
        )

        return handleResponse<LeaveBalance>(response)
    },

    async getLeaveTypes(): Promise<LeaveType[]> {
        const response = await fetch(
            `${API_BASE_URL}/api/leave/types`,
            { credentials: "include" },
        )
        return handleResponse<LeaveType[]>(response)
    },

    async getMyRequests(): Promise<LeaveRequest[]> {
        const response = await fetch(
            `${API_BASE_URL}/api/leave/requests/my`,
            { credentials: "include" },
        )
        return handleResponse<LeaveRequest[]>(response)
    },

    async getAllRequests(): Promise<LeaveRequest[]> {
        const response = await fetch(
            `${API_BASE_URL}/api/leave/management/requests`,
            { credentials: "include" },
        )

        return handleResponse<LeaveRequest[]>(response)
    },

    async reviewRequest(
        requestId: number,
        status: "APPROVED" | "REJECTED",
        comment: string,
    ): Promise<LeaveRequest> {
        const csrfToken = await getCsrfToken()

        const response = await fetch(
            `${API_BASE_URL}/api/leave/management/requests/${requestId}/review`,
            {
                method: "PUT",
                credentials: "include",
                headers: {
                    "Content-Type": "application/json",
                    "X-XSRF-TOKEN": csrfToken,
                },
                body: JSON.stringify({ status, comment }),
            },
        )

        return handleResponse<LeaveRequest>(response)
    },

    async createRequest(data: CreateLeaveRequest): Promise<LeaveRequest> {
        const csrfToken = await getCsrfToken()
        const formData = new FormData()

        formData.append("start_date", data.start_date)
        formData.append("end_date", data.end_date)
        formData.append("leave_type_id", String(data.leave_type_id))
        formData.append("reason", data.reason)
        formData.append("half_day", String(data.half_day))

        if (data.attachment) {
            formData.append("attachment", data.attachment)
        }

        const response = await fetch(
            `${API_BASE_URL}/api/leave/requests`,
            {
                method: "POST",
                credentials: "include",
                headers: {
                    "X-XSRF-TOKEN": csrfToken,
                },
                body: formData,
            },
        )

        return handleResponse<LeaveRequest>(response)
    },

    async updateRequest(
        requestId: number,
        data: CreateLeaveRequest
    ): Promise<LeaveRequest> {
        const csrfToken = await getCsrfToken();
        const formData = new FormData();

        formData.append("start_date", data.start_date);
        formData.append("end_date", data.end_date);
        formData.append("leave_type_id", String(data.leave_type_id));
        formData.append("reason", data.reason);
        formData.append("half_day", String(data.half_day));

        if (data.attachment) {
            formData.append("attachment", data.attachment);
        }

        const response = await fetch(
            `${API_BASE_URL}/api/leave/requests/${requestId}`,
            {
                method: "PUT",
                credentials: "include",
                headers: {
                    "X-XSRF-TOKEN": csrfToken,
                },
                body: formData,
            }
        );

        return handleResponse<LeaveRequest>(response);
    },

    async getAnnualLeaveSchedule(
        year: number,
        month: number,
    ): Promise<AnnualLeaveScheduleEntry[]> {
        const response = await fetch(
            `${API_BASE_URL}/api/leave/management/annual-leave-schedule?year=${year}&month=${month}`,
            { credentials: "include" },
        );

        return handleResponse<AnnualLeaveScheduleEntry[]>(response);
    },

    getAttachmentUrl(requestId: number): string {
        return `${API_BASE_URL}/api/leave/management/requests/${requestId}/attachment`;
    },
}

