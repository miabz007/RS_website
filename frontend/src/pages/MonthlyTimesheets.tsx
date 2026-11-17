
import { useEffect, useState } from "react";
import { Icon } from "../components/Icon";
import { userApi, type ManagedUser } from "../services/userApi";
import {
    timesheetApi,
    type EmployeeTimesheet,
    type TimesheetAssignment,
} from "../services/timesheetApi";

function formatTime(value: string | null) {
    if (!value) return "—";

    // Supports both timestamp and SQL time formats.
    const match = value.match(/(\d{2}:\d{2})(?::\d{2})?/);
    return match ? match[1] : value;
}

function formatHours(value: number | string | null | undefined) {
    const hours = Number(value ?? 0);
    return Number.isFinite(hours) ? hours.toFixed(2) : "0.00";
}


function getAssignments(value: unknown): TimesheetAssignment[] {
    try {
        // Handle PostgreSQL JSONB wrapper if one is returned.
        if (
            value &&
            typeof value === "object" &&
            "value" in value
        ) {
            value = (value as { value: unknown }).value;
        }

        if (typeof value === "string") {
            value = JSON.parse(value);
        }

        return Array.isArray(value) ? value : [];
    } catch {
        return [];
    }
}


function getAssignmentLabel(item: Record<string, unknown>) {
    return String(item.name || item.description || "Other work");
}

export function MonthlyTimesheets() {
    const today = new Date();

    const [employees, setEmployees] = useState<ManagedUser[]>([]);
    const [selectedEmployee, setSelectedEmployee] = useState("all");
    const [selectedMonth, setSelectedMonth] = useState(
        String(today.getMonth() + 1).padStart(2, "0")
    );
    const [selectedYear, setSelectedYear] = useState(
        String(today.getFullYear())
    );

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [showPreview, setShowPreview] = useState(false);

    const [previewLoading, setPreviewLoading] = useState(false);
    const [previewError, setPreviewError] = useState("");
    const [previewData, setPreviewData] = useState<EmployeeTimesheet[]>([]);

    const [downloading, setDownloading] = useState<
        "daily" | "overtime" | null
    >(null);

    const [downloadError, setDownloadError] = useState("");

    useEffect(() => {
        const loadEmployees = async () => {
            try {
                setLoading(true);
                setError("");

                const users = await userApi.getUsers();

                setEmployees(
                    users.filter(
                        (user) => user.account_status === "ACTIVE"
                    )
                );
            } catch (err) {
                setError(
                    err instanceof Error
                        ? err.message
                        : "Unable to load employees."
                );
            } finally {
                setLoading(false);
            }
        };

        void loadEmployees();
    }, []);

    const years = Array.from(
        { length: 7 },
        (_, index) => today.getFullYear() - 3 + index
    );

    const months = [
        "January", "February", "March", "April",
        "May", "June", "July", "August",
        "September", "October", "November", "December",
    ];

    const selectedEmployeeDetails = employees.find(
        (employee) => String(employee.employee_id) === selectedEmployee
    );

    const reportTitle =
        selectedEmployee === "all"
            ? "All Employees"
            : selectedEmployeeDetails
                ? `${selectedEmployeeDetails.first_name} ${selectedEmployeeDetails.last_name}`
                : "Selected Employee";

    const monthValue = `${selectedYear}-${selectedMonth}`;

    const handleGeneratePreview = async () => {
        try {
            setPreviewLoading(true);
            setPreviewError("");
            setPreviewData([]);
            setShowPreview(true);

            const employeeId =
                selectedEmployee === "all"
                    ? undefined
                    : Number(selectedEmployee);

            const reports = await timesheetApi.getPreview(
                monthValue,
                employeeId
            );

            setPreviewData(reports);
        } catch (err) {
            setPreviewError(
                err instanceof Error
                    ? err.message
                    : "Unable to generate timesheet preview."
            );
        } finally {
            setPreviewLoading(false);
        }
    };

    const handleDownload = async (type: "daily" | "overtime") => {
        try {
            setDownloading(type);
            setDownloadError("");

            const employeeId =
                selectedEmployee === "all"
                    ? undefined
                    : Number(selectedEmployee);

            const blob =
                type === "daily"
                    ? await timesheetApi.downloadDaily(monthValue, employeeId)
                    : await timesheetApi.downloadOvertime(monthValue, employeeId);

            const url = window.URL.createObjectURL(blob);
            const link = document.createElement("a");

            const reportType =
                type === "daily" ? "Daily_Timesheet" : "Daily_OT";

            let filename: string;

            if (employeeId !== undefined) {
                const employeeCode =
                    selectedEmployeeDetails?.employee_code || "Employee";

                filename = `${reportType}_${employeeCode}_${monthValue}.xlsx`;
            } else {
                filename = `${reportType}_${monthValue}.zip`;
            }

            link.href = url;
            link.download = filename;

            document.body.appendChild(link);
            link.click();
            link.remove();

            window.setTimeout(() => {
                window.URL.revokeObjectURL(url);
            }, 1000);

        } catch (err) {
            setDownloadError(
                err instanceof Error
                    ? err.message
                    : "Unable to download Excel report."
            );
        } finally {
            setDownloading(null);
        }
    };

    return (
        <div className="space-y-7">

            {/* Page heading */}
            <div>

                <h1 className="mt-2 text-2xl font-extrabold text-[#111a2c] sm:text-3xl">
                    Generate monthly attendance and overtime reports for employees.
                </h1>

            </div>

            {/* Report configuration */}
            <div className="rounded-[20px] border border-[#da2121]/30 bg-zinc-950 p-5 text-zinc-100 shadow-[0_8px_30px_rgba(0,0,0,0.45)] backdrop-blur-md sm:p-7">

                <div className="mb-6">
                    <h2 className="text-lg font-extrabold text-zinc-100">
                        Report Configuration
                    </h2>

                    <p className="mt-1 text-sm text-zinc-400">
                        Select the reporting period and employees.
                    </p>
                </div>

                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">

                    {/* Month */}
                    <div>
                        <label className="mb-2 block text-sm font-bold text-zinc-300">
                            Reporting Month
                        </label>

                        <select
                            value={selectedMonth}
                            onChange={(event) => setSelectedMonth(event.target.value)}
                            className="w-full rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 py-3 text-sm font-medium text-zinc-100 outline-none transition focus:border-[#da2121]/70 focus:ring-2 focus:ring-[#da2121]/15"
                        >
                            {months.map((month, index) => (
                                <option
                                    key={month}
                                    value={String(index + 1).padStart(2, "0")}
                                    className="bg-zinc-950 text-zinc-100"
                                >
                                    {month}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Year */}
                    <div>
                        <label className="mb-2 block text-sm font-bold text-zinc-300">
                            Reporting Year
                        </label>

                        <select
                            value={selectedYear}
                            onChange={(event) => setSelectedYear(event.target.value)}
                            className="w-full rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 py-3 text-sm font-medium text-zinc-100 outline-none transition focus:border-[#da2121]/70 focus:ring-2 focus:ring-[#da2121]/15"
                        >
                            {years.map((year) => (
                                <option key={year} value={String(year)} className="bg-zinc-950 text-zinc-100">
                                    {year}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Employee selection */}
                    <div className="md:col-span-2">
                        <label className="mb-2 block text-sm font-bold text-zinc-300">
                            Employee Selection
                        </label>

                        <select
                            value={selectedEmployee}
                            onChange={(event) => setSelectedEmployee(event.target.value)}
                            disabled={loading}
                            className="w-full rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 py-3 text-sm font-medium text-zinc-100 outline-none transition focus:border-[#da2121]/70 focus:ring-2 focus:ring-[#da2121]/15 disabled:opacity-50"
                        >
                            <option value="all" className="bg-zinc-950 text-zinc-100">
                                All Active Employees
                            </option>

                            {employees.map((employee) => (
                                <option
                                    key={employee.employee_id}
                                    value={String(employee.employee_id)}
                                    className="bg-zinc-950 text-zinc-100"
                                >
                                    {employee.employee_code} {employee.first_name} {employee.last_name}
                                </option>
                            ))}
                        </select>

                        <p className="mt-2 text-xs text-zinc-400">
                            {loading
                                ? "Loading employees..."
                                : `${employees.length} active employee(s) available`}
                        </p>
                    </div>
                </div>

                {error && (
                    <div className="mt-5 rounded-xl border border-rose-500/20 bg-rose-500/10 p-4 text-sm font-medium text-rose-400">
                        {error}
                    </div>
                )}

                <div className="mt-7 flex flex-col justify-between gap-4 border-t border-zinc-800/80 pt-6 sm:flex-row sm:items-center">

                    <div className="flex items-center gap-3">
                        <div className="grid h-11 w-11 place-items-center rounded-xl border border-[#da2121]/30 bg-[#da2121]/10 text-[#ff8080]">
                            <Icon name="calendar" />
                        </div>

                        <div>
                            <p className="text-sm font-bold text-zinc-100">
                                {months[Number(selectedMonth) - 1]} {selectedYear}
                            </p>

                            <p className="text-xs text-zinc-400">
                                {reportTitle}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                        <button
                            type="button"
                            onClick={() => handleDownload("daily")}
                            disabled={
                                loading ||
                                !!error ||
                                employees.length === 0 ||
                                downloading !== null
                            }
                            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#da2121]/40 bg-zinc-900/70 px-5 py-3 text-sm font-bold text-[#ff8080] transition hover:border-[#da2121] hover:bg-[#da2121]/10 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <Icon name="file-spreadsheet" />
                            {downloading === "daily"
                                ? "Downloading..."
                                : "Download Daily Timesheet"}
                        </button>

                        <button
                            type="button"
                            onClick={() => handleDownload("overtime")}
                            disabled={
                                loading ||
                                !!error ||
                                employees.length === 0 ||
                                downloading !== null
                            }
                            className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-5 py-3 text-sm font-bold text-amber-400 transition hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <Icon name="file-spreadsheet" />
                            {downloading === "overtime"
                                ? "Downloading..."
                                : "Download OT Report"}
                        </button>

                        <button
                            type="button"
                            onClick={handleGeneratePreview}
                            disabled={
                                loading ||
                                !!error ||
                                employees.length === 0 ||
                                previewLoading ||
                                downloading !== null
                            }
                            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#ffffff] px-6 py-3 text-sm font-bold text-[#da2121]  transition hover:bg-[#a8a8a8] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <Icon name="eye" />
                            Generate Preview
                        </button>
                    </div>
                </div>

                {downloadError && (
                    <div className="mt-4 rounded-xl border border-rose-500/20 bg-rose-500/10 p-4 text-sm font-medium text-rose-400">
                        {downloadError}
                    </div>
                )}
            </div>

            {/* Report information */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">

                <div className="rounded-2xl border border-[#e8ecf2] bg-white p-5">
                    <div className="flex items-center gap-3">
                        <div className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-[#246bfd]">
                            <Icon name="clock" />
                        </div>
                        <p className="text-sm font-bold text-[#263247]">
                            Daily Attendance
                        </p>
                    </div>
                    <p className="mt-3 text-xs text-[#8b94a5]">
                        Daily clock-in, clock-out and actual working hours.
                    </p>
                </div>

                <div className="rounded-2xl border border-[#e8ecf2] bg-white p-5">
                    <div className="flex items-center gap-3">
                        <div className="grid h-10 w-10 place-items-center rounded-xl bg-amber-50 text-amber-600">
                            <Icon name="clock" />
                        </div>
                        <p className="text-sm font-bold text-[#263247]">
                            Overtime Records
                        </p>
                    </div>
                    <p className="mt-3 text-xs text-[#8b94a5]">
                        OT dates, clock-in, clock-out and overtime hours.
                    </p>
                </div>

                <div className="rounded-2xl border border-[#e8ecf2] bg-white p-5">
                    <div className="flex items-center gap-3">
                        <div className="grid h-10 w-10 place-items-center rounded-xl bg-green-50 text-green-600">
                            <Icon name="briefcase" />
                        </div>
                        <p className="text-sm font-bold text-[#263247]">
                            Excel Export
                        </p>
                    </div>
                    <p className="mt-3 text-xs text-[#8b94a5]">
                        Individual employee Excel timesheets.
                    </p>
                </div>
            </div>

            {/* Real preview modal */}
            {showPreview && (
                <div
                    className="fixed inset-0 z-[60] flex items-center justify-center bg-[#091329]/60 p-4 backdrop-blur-sm"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) {
                            setShowPreview(false);
                        }
                    }}
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="timesheet-preview-title"
                        className="max-h-[90vh] w-full max-w-6xl overflow-y-auto rounded-[22px] bg-white shadow-2xl"
                    >
                        {/* Modal heading */}
                        <div className="sticky top-0 z-10 flex items-start justify-between border-b border-[#edf0f4] bg-white px-6 py-5">
                            <div>
                                <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#246bfd]">
                                    Monthly Timesheet Preview
                                </p>

                                <h2
                                    id="timesheet-preview-title"
                                    className="mt-1 text-xl font-extrabold text-[#111a2c]"
                                >
                                    {months[Number(selectedMonth) - 1]} {selectedYear}
                                </h2>

                                <p className="mt-1 text-xs text-[#8b94a5]">
                                    {reportTitle}
                                </p>
                            </div>

                            <button
                                type="button"
                                aria-label="Close preview"
                                onClick={() => setShowPreview(false)}
                                className="grid h-9 w-9 place-items-center rounded-xl text-xl text-[#7a8495] hover:bg-[#f1f4f8]"
                            >
                                ×
                            </button>
                        </div>

                        <div className="space-y-8 p-6">

                            {/* Loading */}
                            {previewLoading && (
                                <div className="py-16 text-center">
                                    <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-[#dfe4ec] border-t-[#246bfd]" />
                                    <p className="mt-4 text-sm font-semibold text-[#263247]">
                                        Generating timesheet preview...
                                    </p>
                                    <p className="mt-1 text-xs text-[#8b94a5]">
                                        Retrieving attendance and overtime records.
                                    </p>
                                </div>
                            )}

                            {/* Error */}
                            {!previewLoading && previewError && (
                                <div className="rounded-xl border border-red-100 bg-red-50 p-5">
                                    <p className="text-sm font-bold text-red-700">
                                        Unable to generate preview
                                    </p>
                                    <p className="mt-2 whitespace-pre-wrap text-sm text-red-600">
                                        {previewError}
                                    </p>
                                    <button
                                        type="button"
                                        onClick={handleGeneratePreview}
                                        className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700"
                                    >
                                        Try Again
                                    </button>
                                </div>
                            )}

                            {/* Empty */}
                            {!previewLoading && !previewError && previewData.length === 0 && (
                                <div className="rounded-xl border border-dashed border-[#cbd5e1] bg-[#f8fafc] px-5 py-12 text-center">
                                    <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-blue-50 text-[#246bfd]">
                                        <Icon name="calendar" />
                                    </div>

                                    <h3 className="mt-4 text-base font-extrabold text-[#263247]">
                                        No employee reports found
                                    </h3>

                                    <p className="mt-2 text-sm text-[#8b94a5]">
                                        No employee records were returned for this reporting period.
                                    </p>
                                </div>
                            )}

                            {/* Employee reports */}
                            {!previewLoading && !previewError && previewData.map((report) => {
                                const employee = report.employee;

                                return (
                                    <section
                                        key={employee.employee_id}
                                        className="space-y-5"
                                    >
                                        {/* Employee details */}
                                        <div className="rounded-xl border border-[#e8ecf2] bg-[#f8fafc] p-5">
                                            <div className="flex flex-col justify-between gap-3 sm:flex-row">
                                                <div>
                                                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#246bfd]">
                                                        Employee
                                                    </p>
                                                    <h3 className="mt-1 text-lg font-extrabold text-[#172033]">
                                                        {employee.first_name} {employee.last_name}
                                                    </h3>
                                                    <p className="mt-1 text-xs text-[#7b8494]">
                                                        {employee.employee_code} · {employee.job_title || "No position specified"}
                                                    </p>
                                                    <p className="mt-1 text-xs text-[#7b8494]">
                                                        {employee.department || "No department specified"}
                                                    </p>
                                                </div>

                                                <div className="text-sm sm:text-right">
                                                    <p className="font-bold text-[#263247]">
                                                        {months[Number(selectedMonth) - 1]} {selectedYear}
                                                    </p>
                                                    <p className="mt-1 text-xs text-[#8b94a5]">
                                                        {employee.email}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Summary cards */}
                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                            <div className="rounded-xl border border-[#e8ecf2] p-4">
                                                <p className="text-xs font-semibold text-[#8b94a5]">
                                                    Normal Hours
                                                </p>
                                                <p className="mt-2 text-2xl font-extrabold text-[#246bfd]">
                                                    {formatHours(report.total_normal_hours)}
                                                </p>
                                            </div>

                                            <div className="rounded-xl border border-[#e8ecf2] p-4">
                                                <p className="text-xs font-semibold text-[#8b94a5]">
                                                    Overtime Hours
                                                </p>
                                                <p className="mt-2 text-2xl font-extrabold text-amber-600">
                                                    {formatHours(report.total_overtime_hours)}
                                                </p>
                                            </div>

                                            <div className="rounded-xl border border-[#e8ecf2] p-4">
                                                <p className="text-xs font-semibold text-[#8b94a5]">
                                                    Total Hours
                                                </p>
                                                <p className="mt-2 text-2xl font-extrabold text-green-600">
                                                    {formatHours(report.total_hours)}
                                                </p>
                                            </div>
                                        </div>

                                        {/* Attendance table */}
                                        <div>
                                            <div className="mb-3 flex items-center justify-between">
                                                <h4 className="text-sm font-extrabold text-[#263247]">
                                                    Daily Attendance
                                                </h4>
                                                <span className="text-xs text-[#8b94a5]">
                                                    {report.attendance.length} record(s)
                                                </span>
                                            </div>

                                            <div className="overflow-x-auto rounded-xl border border-[#e8ecf2]">
                                                <table className="w-full min-w-[850px] text-left text-xs">
                                                    <thead className="bg-[#f8fafc] text-[#647084]">
                                                        <tr>
                                                            <th className="px-4 py-3 font-bold">Date</th>
                                                            <th className="px-4 py-3 font-bold">Day</th>
                                                            <th className="px-4 py-3 font-bold">Time In</th>
                                                            <th className="px-4 py-3 font-bold">Time Out</th>
                                                            <th className="px-4 py-3 text-right font-bold">Hours</th>
                                                            <th className="px-4 py-3 font-bold">Assignments / File Name</th>
                                                        </tr>
                                                    </thead>

                                                    <tbody className="divide-y divide-[#edf0f4]">
                                                        {report.attendance.map((record) => {
                                                            const assignments = getAssignments(record.assignments);

                                                            return (
                                                                <tr key={record.attendance_id}>
                                                                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-[#263247]">
                                                                        {record.attendance_date}
                                                                    </td>
                                                                    <td className="px-4 py-3 text-[#647084]">
                                                                        {record.day_name?.trim()}
                                                                    </td>
                                                                    <td className="whitespace-nowrap px-4 py-3 text-[#647084]">
                                                                        {formatTime(record.check_in_at)}
                                                                    </td>
                                                                    <td className="whitespace-nowrap px-4 py-3 text-[#647084]">
                                                                        {formatTime(record.check_out_at)}
                                                                    </td>
                                                                    <td className="px-4 py-3 text-right font-bold text-[#246bfd]">
                                                                        {formatHours(record.normal_hours)}
                                                                    </td>
                                                                    <td className="px-4 py-3 text-[#647084]">
                                                                        {assignments.length > 0 ? (

                                                                            <div className="space-y-1">
                                                                                {getAssignments(record.assignments).length > 0 ? (
                                                                                    getAssignments(record.assignments).map((assignment, index) => (
                                                                                        <div key={`${assignment.assignment_id ?? "other"}-${index}`}>
                                                                                            <p className="font-medium text-[#172033]">
                                                                                                {assignment.file_name ||
                                                                                                    assignment.name ||
                                                                                                    assignment.project_name ||
                                                                                                    assignment.description ||
                                                                                                    "Other work"}
                                                                                            </p>

                                                                                            {assignment.file_name && assignment.project_name && (
                                                                                                <p className="text-xs text-[#8b94a5]">
                                                                                                    {assignment.project_name}
                                                                                                </p>
                                                                                            )}
                                                                                        </div>
                                                                                    ))
                                                                                ) : (
                                                                                    <span className="text-[#8b94a5]">No assignment</span>
                                                                                )}
                                                                            </div>

                                                                        ) : (
                                                                            "—"
                                                                        )}
                                                                    </td>
                                                                </tr>
                                                            );
                                                        })}

                                                        {report.attendance.length === 0 && (
                                                            <tr>
                                                                <td colSpan={6} className="px-4 py-8 text-center text-[#8b94a5]">
                                                                    No weekday attendance records for this month.
                                                                </td>
                                                            </tr>
                                                        )}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>

                                        {/* Overtime table */}
                                        <div>
                                            <div className="mb-3 flex items-center justify-between">
                                                <h4 className="text-sm font-extrabold text-[#263247]">
                                                    Overtime Records
                                                </h4>
                                                <span className="text-xs text-[#8b94a5]">
                                                    {report.overtime.length} record(s)
                                                </span>
                                            </div>

                                            <div className="overflow-x-auto rounded-xl border border-[#e8ecf2]">
                                                <table className="w-full min-w-[650px] text-left text-xs">
                                                    <thead className="bg-[#fffbeb] text-[#92400e]">
                                                        <tr>
                                                            <th className="px-4 py-3 font-bold">Date</th>
                                                            <th className="px-4 py-3 font-bold">OT Time In</th>
                                                            <th className="px-4 py-3 font-bold">OT Time Out</th>
                                                            <th className="px-4 py-3 text-right font-bold">OT Hours</th>
                                                            <th className="px-4 py-3 font-bold">OT type</th>
                                                            <th className="px-4 py-3 font-bold">File/Assignment</th>
                                                        </tr>
                                                    </thead>

                                                    <tbody className="divide-y divide-[#edf0f4]">
                                                        {report.overtime.map((record) => (
                                                            <tr key={record.overtime_id}>
                                                                <td className="whitespace-nowrap px-4 py-3 font-semibold text-[#263247]">
                                                                    {record.ot_date}
                                                                </td>
                                                                <td className="px-4 py-3 text-[#647084]">
                                                                    {formatTime(record.ot_clock_in)}
                                                                </td>
                                                                <td className="px-4 py-3 text-[#647084]">
                                                                    {formatTime(record.ot_clock_out)}
                                                                </td>
                                                                <td className="px-4 py-3 text-right font-bold text-amber-600">
                                                                    {formatHours(record.ot_hours)}
                                                                </td>
                                                                <td className="px-4 py-3">
                                                                    <span
                                                                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${record.ot_day_type === "WEEKEND"
                                                                            ? "bg-orange-50 text-orange-700"
                                                                            : "bg-blue-50 text-blue-700"
                                                                            }`}
                                                                    >
                                                                        {record.ot_day_type === "WEEKEND"
                                                                            ? "Weekend OT"
                                                                            : "Weekday OT"}
                                                                    </span>
                                                                </td>
                                                                <td>

                                                                    <div className="space-y-1">
                                                                        {getAssignments(record.assignments).length > 0 ? (
                                                                            getAssignments(record.assignments).map((assignment, index) => (
                                                                                <div key={`${assignment.assignment_id ?? "other"}-${index}`}>
                                                                                    <p className="font-medium text-[#172033]">
                                                                                        {assignment.file_name ||
                                                                                            assignment.name ||
                                                                                            assignment.project_name ||
                                                                                            assignment.description ||
                                                                                            "Other work"}
                                                                                    </p>

                                                                                    {assignment.file_name && assignment.project_name && (
                                                                                        <p className="text-xs text-[#8b94a5]">
                                                                                            {assignment.project_name}
                                                                                        </p>
                                                                                    )}
                                                                                </div>
                                                                            ))
                                                                        ) : (
                                                                            <span className="text-[#8b94a5]">No assignment</span>
                                                                        )}
                                                                    </div>

                                                                </td>
                                                            </tr>
                                                        ))}

                                                        {report.overtime.length === 0 && (
                                                            <tr>
                                                                <td colSpan={5} className="px-4 py-8 text-center text-[#8b94a5]">
                                                                    No weekday overtime records for this month.
                                                                </td>
                                                            </tr>
                                                        )}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>

                                    </section>
                                );
                            })}
                        </div>

                        {/* Modal footer */}
                        <div className="sticky bottom-0 flex justify-end border-t border-[#edf0f4] bg-white px-6 py-4">
                            <button
                                type="button"
                                onClick={() => setShowPreview(false)}
                                className="rounded-xl bg-[#0e1c3d] px-5 py-3 text-sm font-bold text-white hover:bg-[#1a2d55]"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
