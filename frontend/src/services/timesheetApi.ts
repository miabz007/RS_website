
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8080";

export type TimesheetAssignment = {
  assignment_id: number | null;
  name: string | null;
  description: string | null;
  file_name: string | null;
  project_name: string | null;
};

export type TimesheetAttendance = {
  attendance_id: number;
  attendance_date: string;
  day_name: string;
  check_in_at: string | null;
  check_out_at: string | null;
  normal_hours: number;
  assignments: TimesheetAssignment[] | string;
};

export type TimesheetOvertime = {
  overtime_id: number;
  ot_date: string;
  day_name: string;
  ot_day_type: "WEEKDAY" | "WEEKEND";
  ot_clock_in: string | null;
  ot_clock_out: string | null;
  ot_hours: number;
  assignments: unknown;
  assignment_progress: unknown;
  ot_source: "OVERTIME" | "ATTENDANCE";
};

export type TimesheetEmployee = {
  employee_id: number;
  employee_code: string;
  first_name: string;
  last_name: string;
  email: string;
  department: string | null;
  job_title: string | null;
};

export type EmployeeTimesheet = {
  employee: TimesheetEmployee;
  month: string;
  attendance: TimesheetAttendance[];
  overtime: TimesheetOvertime[];
  total_normal_hours: number;
  total_overtime_hours: number;
  total_hours: number;
};

export const timesheetApi = {
  async getPreview(
    month: string,
    employeeId?: number
  ): Promise<EmployeeTimesheet[]> {
    const params = new URLSearchParams({ month });

    if (employeeId !== undefined) {
      params.set("employeeId", String(employeeId));
    }

    const response = await fetch(
      `${API_BASE_URL}/api/timesheets/preview?${params}`,
      {
        method: "GET",
        credentials: "include",
        headers: {
          Accept: "application/json",
        },
      }
    );

    if (!response.ok) {
      const message = await response.text();
      throw new Error(
        message || `Unable to load timesheet (${response.status})`
      );
    }

    return response.json();
  },

  async downloadDaily(
  month: string,
  employeeId?: number
): Promise<Blob> {
  return downloadReport("daily", month, employeeId);
},

async downloadOvertime(
  month: string,
  employeeId?: number
): Promise<Blob> {
  return downloadReport("overtime", month, employeeId);
},
};

async function downloadReport(
  endpoint: string,
  month: string,
  employeeId?: number
): Promise<Blob> {
  const params = new URLSearchParams({ month });

  if (employeeId !== undefined) {
    params.set("employeeId", String(employeeId));
  }

  const response = await fetch(
    `${API_BASE_URL}/api/timesheets/export/${endpoint}?${params}`,
    {
      method: "GET",
      credentials: "include",
      headers: {
        Accept:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/zip",
      },
    }
  );

  if (!response.ok) {
    const message = await response.text();
    throw new Error(
      message || `Unable to download report (${response.status})`
    );
  }

  return response.blob();
}
