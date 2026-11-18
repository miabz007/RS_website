
import { useEffect, useState } from "react"
import { Icon } from "../components/Icon"
import {
    attendanceApi,
    type AttendanceTrackerRecord,
    type AttendanceWorkItem,
    type OvertimeRecord,
} from "../services/attendanceApi"

type AttendanceTrackerProps = {
    onNavigate: (page: string) => void
}

export function AttendanceTracker({ onNavigate }: AttendanceTrackerProps) {
    const today = new Date()

    const [records, setRecords] = useState<AttendanceTrackerRecord[]>([])
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState("")

    const [employeeName, setEmployeeName] = useState("")
    const [day, setDay] = useState("")
    const [month, setMonth] = useState("")
    const [year, setYear] = useState(String(today.getFullYear()))

    const [selectedOvertime, setSelectedOvertime] =
        useState<OvertimeRecord[] | null>(null)

    const [loadingOvertime, setLoadingOvertime] = useState(false)

    const [overtimeError, setOvertimeError] = useState("")

    const loadRecords = async () => {
        setLoading(true)
        setError("")

        try {
            const data = await attendanceApi.getTracker({
                employeeName: employeeName.trim() || undefined,
                day: day ? Number(day) : undefined,
                month: month ? Number(month) : undefined,
                year: year ? Number(year) : undefined,
            })

            setRecords(data)
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to load attendance records.",
            )
        } finally {
            setLoading(false)
        }
    }

    const viewOvertime = async (record: AttendanceTrackerRecord) => {
        setLoadingOvertime(true)
        setOvertimeError("")

        try {
            const overtime = await attendanceApi.getTrackerOvertime(
                record.employee_id,
                record.attendance_date,
            )

            setSelectedOvertime(overtime)
        } catch (error) {
            setOvertimeError(
                error instanceof Error
                    ? error.message
                    : "Unable to load overtime records.",
            )
        } finally {
            setLoadingOvertime(false)
        }
    }

    useEffect(() => {
        void loadRecords()
    }, [])

    const resetFilters = () => {
        setEmployeeName("")
        setDay("")
        setMonth("")
        setYear("")
    }

    const formatTime = (value: string | null) => {
        if (!value) return "—"

        return new Date(value).toLocaleTimeString("en-MY", {
            timeZone: "Asia/Kuala_Lumpur",
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
        })
    }

    const getDuration = (record: AttendanceTrackerRecord) => {
        if (!record.check_in_at || !record.check_out_at) return "—";

        const rawMinutes = Math.floor(
            (new Date(record.check_out_at).getTime() -
                new Date(record.check_in_at).getTime()) / 60000,
        );

        let minutes = rawMinutes;

        if (record.is_weekend) {
            // Weekend: deduct 1-hour break only if duration >= 8 hours.
            if (rawMinutes >= 560) {
                minutes -= 60;
            }
        } else {
            // Weekday: retain existing 4-hour rule.
            if (rawMinutes > 240) {
                minutes -= 60;
            }
        }

        minutes = Math.max(0, minutes);

        return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
    };


    const getWorkItems = (record: AttendanceTrackerRecord): AttendanceWorkItem[] => {
        try {
            const progress = record.assignment_progress

            if (typeof progress === "string") {
                return JSON.parse(progress || "[]")
            }

            return progress ?? []
        } catch {
            return []
        }
    }

    const generateTimesheet = () => {
        alert("Monthly timesheet generation will be implemented later.")
    }



    return (
        <div className="space-y-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>

                    <h1 className="text-[30px] font-extrabold tracking-[-0.045em] bg-gradient-to-r from-[#3d0e10] to-[#f04855] bg-clip-text text-transparent sm:text-[36px]">
                        View and monitor attendance records across all employees
                    </h1>

                </div>

                <button
                    type="button"
                    onClick={() => onNavigate("Monthly Timesheets")}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#3d0e10] px-5 text-sm font-bold text-white shadow-sm transition hover:bg-[#940311]"
                >
                    <Icon name="file-text" className="h-4 w-4" />
                    Generate Monthly Timesheet
                </button>
            </div>

            {/* Filters */}
            <section className="rounded-[20px] border border-[#da2121]/30 bg-zinc-950 p-5 text-zinc-100 shadow-[0_8px_30px_rgba(0,0,0,0.45)] backdrop-blur-md">
                <div className="mb-4">
                    <h2 className="text-sm font-extrabold text-zinc-100">
                        Filter Attendance
                    </h2>
                    <p className="mt-1 text-xs text-zinc-400">
                        Select one or more filters to narrow down the records.
                    </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="space-y-2">
                        <span className="text-xs font-bold text-zinc-300">
                            Employee Name
                        </span>
                        <input
                            type="text"
                            value={employeeName}
                            onChange={(e) => setEmployeeName(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") void loadRecords()
                            }}
                            placeholder="Search employee..."
                            className="h-11 w-full rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 text-sm text-zinc-100 placeholder-zinc-500 outline-none transition focus:border-[#da2121]/70 focus:ring-2 focus:ring-[#da2121]/15"
                        />
                    </label>

                    <label className="space-y-2">
                        <span className="text-xs font-bold text-zinc-300">
                            Day
                        </span>
                        <select
                            value={day}
                            onChange={(e) => setDay(e.target.value)}
                            className="h-11 w-full rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 text-sm text-zinc-100 outline-none transition focus:border-[#da2121]/70 focus:ring-2 focus:ring-[#da2121]/15"
                        >
                            <option value="" className="bg-zinc-950 text-zinc-100">All days</option>
                            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                                <option key={d} value={d} className="bg-zinc-950 text-zinc-100">{d}</option>
                            ))}
                        </select>
                    </label>

                    <label className="space-y-2">
                        <span className="text-xs font-bold text-zinc-300">
                            Month
                        </span>
                        <select
                            value={month}
                            onChange={(e) => setMonth(e.target.value)}
                            className="h-11 w-full rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 text-sm text-zinc-100 outline-none transition focus:border-[#da2121]/70 focus:ring-2 focus:ring-[#da2121]/15"
                        >
                            <option value="" className="bg-zinc-950 text-zinc-100">All months</option>
                            {[
                                "January", "February", "March", "April",
                                "May", "June", "July", "August",
                                "September", "October", "November", "December",
                            ].map((name, i) => (
                                <option key={i} value={i + 1} className="bg-zinc-950 text-zinc-100">{name}</option>
                            ))}
                        </select>
                    </label>

                    <label className="space-y-2">
                        <span className="text-xs font-bold text-zinc-300">
                            Year
                        </span>
                        <select
                            value={year}
                            onChange={(e) => setYear(e.target.value)}
                            className="h-11 w-full rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 text-sm text-zinc-100 outline-none transition focus:border-[#da2121]/70 focus:ring-2 focus:ring-[#da2121]/15"
                        >
                            <option value="" className="bg-zinc-950 text-zinc-100">All years</option>
                            {Array.from(
                                { length: 7 },
                                (_, i) => today.getFullYear() - 5 + i,
                            ).map((y) => (
                                <option key={y} value={y} className="bg-zinc-950 text-zinc-100">{y}</option>
                            ))}
                        </select>
                    </label>
                </div>

                <div className="mt-5 flex flex-wrap justify-end gap-3">
                    <button
                        type="button"
                        onClick={resetFilters}
                        className="h-10 rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 text-xs font-bold text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-800 hover:text-white"
                    >
                        Reset
                    </button>

                    <button
                        type="button"
                        onClick={() => void loadRecords()}
                        disabled={loading}
                        className="rounded-xl border border-[#da2121]/40 bg-[#da2121]/[0.06] px-4 py-2 text-xs font-bold text-[#ffffff] transition hover:border-[#da2121] hover:bg-[#da2121] hover:text-white"                    >

                        Apply Filters
                    </button>
                </div>
            </section>

            {/* Attendance Records */}
            <section className="overflow-hidden rounded-[20px] border border-[#e1e5eb] bg-white shadow-[0_8px_30px_rgba(24,39,75,.035)]">
                <div className="flex items-center justify-between border-b border-[#edf0f4] px-5 py-5 sm:px-6">
                    <div>
                        <h2 className="text-[18px] font-extrabold">
                            Attendance Records
                        </h2>
                        <p className="mt-1 text-xs text-[#8b94a5]">
                            {records.length} record(s) found
                        </p>
                    </div>
                </div>

                {error && (
                    <div className="m-5 rounded-xl bg-red-50 p-3 text-sm text-red-600">
                        {error}
                    </div>
                )}

                <div className="overflow-x-auto">
                    <table className="w-full min-w-[1200px] text-left">
                        <thead className="bg-[#f8f9fb] text-[10px] uppercase tracking-[0.1em] text-[#8993a4]">
                            <tr>
                                <th className="px-5 py-4">Employee</th>
                                <th className="px-5 py-4">Date</th>
                                <th className="px-5 py-4">Clock In</th>
                                <th className="px-5 py-4">Clock Out</th>
                                <th className="px-5 py-4">Duration</th>
                                <th className="px-5 py-4">Assignments</th>
                                <th className="px-5 py-4">Progress</th>
                                <th className="px-5 py-4">Overtime</th>
                            </tr>
                        </thead>

                        <tbody className="divide-y divide-[#edf0f4] text-sm">
                            {loading ? (
                                <tr>
                                    <td colSpan={8} className="px-6 py-10 text-center text-[#8b94a5]">
                                        Loading attendance records...
                                    </td>
                                </tr>
                            ) : records.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="px-6 py-10 text-center text-[#8b94a5]">
                                        No attendance records found.
                                    </td>
                                </tr>
                            ) : records.map((record) => {
                                const workItems: AttendanceWorkItem[] = (() => {
                                    try {
                                        const assignments =
                                            typeof record.assignments === "string"
                                                ? JSON.parse(record.assignments)
                                                : record.assignments || [];

                                        const progressRecords =
                                            typeof record.assignment_progress === "string"
                                                ? JSON.parse(record.assignment_progress)
                                                : record.assignment_progress || [];

                                        return assignments.map((assignment: AttendanceWorkItem) => {
                                            const progress = progressRecords.find(
                                                (item: any) =>
                                                    item.assignment_id === assignment.assignment_id
                                            );

                                            return {
                                                ...assignment,
                                                progress: progress?.progress ?? 0,
                                                progress_before: progress?.progress_before ?? null,
                                            };
                                        });
                                    } catch {
                                        return [];
                                    }
                                })();
                                return (
                                    <tr key={record.attendance_id} className="hover:bg-[#fafbfc]">
                                        <td className="px-5 py-4">
                                            <div className="font-bold text-[#263247]">
                                                {record.employee_name}
                                            </div>
                                            <div className="mt-1 text-xs text-[#8993a4]">
                                                {record.employee_code}
                                            </div>
                                        </td>

                                        <td className="whitespace-nowrap px-5 py-4 font-semibold text-[#263247]">
                                            {new Date(`${record.attendance_date.slice(0, 10)}T00:00:00`).toLocaleDateString("en-MY", {
                                                weekday: "short", // Outputs "Mon", "Tue", "Wed", etc.
                                                day: "numeric",
                                                month: "short",

                                            })}
                                            {record.is_weekend && (
                                                <div className="mt-1 text-[10px] font-bold text-amber-700">
                                                    Weekend
                                                </div>
                                            )}
                                        </td>


                                        <td className="whitespace-nowrap px-5 py-4 text-[#4e596c]">
                                            {formatTime(record.check_in_at)}
                                        </td>

                                        <td className="whitespace-nowrap px-5 py-4 text-[#4e596c]">
                                            {formatTime(record.check_out_at)}
                                        </td>

                                        <td className="whitespace-nowrap px-5 py-4 font-semibold text-[#263247]">
                                            {getDuration(record)}
                                        </td>

                                        <td className="px-5 py-4">
                                            {workItems.length ? (
                                                <div className="space-y-2">
                                                    {workItems.map((item, index) => {
                                                        const isOther = item.assignment_id === null;

                                                        return (
                                                            <div key={`${item.assignment_id ?? "other"}-${index}`}>
                                                                <span className="text-xs font-bold text-[#246bfd]">
                                                                    {isOther
                                                                        ? item.description || "Other"
                                                                        : item.traits || "—"}
                                                                </span>

                                                                {!isOther && (
                                                                    <div className="text-xs text-[#596579]">
                                                                        {item.level || "—"}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            ) : "—"}
                                        </td>

                                        <td className="px-5 py-4">
                                            {workItems.length ? (
                                                <div className="min-w-[150px] space-y-2">
                                                    {workItems.map((item, index) => (
                                                        <div key={`${item.assignment_id ?? "other"}-${index}`}>
                                                            <div className="mb-1 flex justify-between gap-2 text-xs">
                                                                <span className="truncate text-[#596579]">{item.name}</span>
                                                                <span className="font-bold text-[#246bfd]">
                                                                    {item.progress_before ?? "—"}% → {item.progress}%
                                                                </span>
                                                            </div>
                                                            <div className="h-1.5 overflow-hidden rounded-full bg-[#edf0f4]">
                                                                <div
                                                                    className="h-full rounded-full bg-[#246bfd]"
                                                                    style={{ width: `${Math.min(100, Math.max(0, item.progress))}%` }}
                                                                />
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            ) : (
                                                <span className="text-xs text-[#a0a8b5]">No report</span>
                                            )}
                                        </td>

                                        <td className="px-5 py-4">
                                            {record.has_overtime || record.is_overtime ? (
                                                <button
                                                    type="button"
                                                    onClick={() => void viewOvertime(record)}
                                                    disabled={loadingOvertime}
                                                    className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-[#246bfd] hover:bg-blue-100 disabled:opacity-50"
                                                >
                                                    <span className="inline-flex items-center gap-1">
                                                        <Icon name="eye" />
                                                        View OT
                                                    </span>
                                                </button>
                                            ) : record.is_weekend ? (
                                                <span className="rounded-md bg-amber-100 px-2 py-1 text-xs font-bold text-amber-700">
                                                    Weekend
                                                </span>
                                            ) : (
                                                <span className="text-xs text-[#a0a8b5]">—</span>
                                            )}
                                        </td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>

                    {loadingOvertime && (
                        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#091329]/40">
                            <div className="rounded-xl bg-white px-6 py-4 text-sm font-semibold text-[#263247] shadow-xl">
                                Loading overtime records...
                            </div>
                        </div>
                    )}

                    {overtimeError && (
                        <div className="fixed bottom-5 right-5 z-[70] rounded-xl bg-red-50 px-5 py-3 text-sm font-semibold text-red-600 shadow-lg">
                            {overtimeError}
                            <button
                                type="button"
                                onClick={() => setOvertimeError("")}
                                className="ml-3 font-bold"
                            >
                                ×
                            </button>
                        </div>
                    )}

                    {selectedOvertime !== null && (
                        <div
                            className="fixed inset-0 z-[60] flex items-center justify-center bg-[#091329]/60 p-4 backdrop-blur-sm"
                            onMouseDown={(event) => {
                                if (event.target === event.currentTarget) {
                                    setSelectedOvertime(null)
                                }
                            }}
                        >
                            <div
                                role="dialog"
                                aria-modal="true"
                                aria-labelledby="tracker-overtime-title"
                                className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-[22px] bg-white shadow-2xl"
                            >
                                <div className="flex items-start justify-between border-b border-[#edf0f4] px-6 py-5">
                                    <div>
                                        <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#246bfd]">
                                            Employee overtime
                                        </p>

                                        <h2
                                            id="tracker-overtime-title"
                                            className="mt-1 text-xl font-extrabold text-[#111a2c]"
                                        >
                                            {selectedOvertime.length > 0
                                                ? selectedOvertime[0].ot_date
                                                : "Overtime records"}
                                        </h2>

                                        <p className="mt-1 text-xs text-[#8b94a5]">
                                            {selectedOvertime.length} OT submission(s)
                                        </p>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => setSelectedOvertime(null)}
                                        className="grid h-9 w-9 place-items-center rounded-xl text-xl text-[#7a8495] hover:bg-[#f1f4f8]"
                                    >
                                        ×
                                    </button>
                                </div>

                                <div className="space-y-4 p-6">
                                    {selectedOvertime.length > 0 ? (
                                        selectedOvertime.map((ot) => {
                                            const items: AttendanceWorkItem[] =
                                                typeof ot.assignment_progress === "string"
                                                    ? JSON.parse(ot.assignment_progress || "[]")
                                                    : ot.assignment_progress ?? []

                                            return (
                                                <div
                                                    key={ot.overtime_id}
                                                    className="rounded-xl border border-[#e1e5eb] p-4"
                                                >
                                                    <div className="flex items-center justify-between gap-3">
                                                        <span className="text-sm font-extrabold text-[#263247]">
                                                            OT #{ot.overtime_id}
                                                        </span>

                                                        <span className="text-xs text-[#8b94a5]">
                                                            Submitted{" "}
                                                            {new Date(ot.submitted_at).toLocaleTimeString(
                                                                "en-MY",
                                                                {
                                                                    timeZone: "Asia/Kuala_Lumpur",
                                                                    hour: "2-digit",
                                                                    minute: "2-digit",
                                                                    hour12: true,
                                                                }
                                                            )}
                                                        </span>
                                                    </div>

                                                    <div className="mt-4 grid grid-cols-2 gap-3">
                                                        <div className="rounded-lg bg-[#f5f7fa] p-3">
                                                            <p className="text-xs text-[#8b94a5]">
                                                                Clock In
                                                            </p>
                                                            <p className="mt-1 text-lg font-extrabold text-[#263247]">
                                                                {ot.ot_clock_in.slice(0, 5)}
                                                            </p>
                                                        </div>

                                                        <div className="rounded-lg bg-[#f5f7fa] p-3">
                                                            <p className="text-xs text-[#8b94a5]">
                                                                Clock Out
                                                            </p>
                                                            <p className="mt-1 text-lg font-extrabold text-[#263247]">
                                                                {ot.ot_clock_out.slice(0, 5)}
                                                            </p>
                                                        </div>
                                                    </div>

                                                    <div className="mt-4">
                                                        <p className="mb-3 text-xs font-extrabold uppercase tracking-wide text-[#8b94a5]">
                                                            Work reported
                                                        </p>

                                                        {items.length > 0 ? (
                                                            <div className="space-y-3">
                                                                {items.map((item, index) => (
                                                                    <div
                                                                        key={`${item.assignment_id ?? "other"}-${index}`}
                                                                    >
                                                                        <div className="flex items-center justify-between gap-3">
                                                                            <div className="min-w-0">
                                                                                <p className="truncate text-sm font-bold text-[#263247]">
                                                                                    {item.name}
                                                                                </p>

                                                                                <p className="text-xs text-[#8b94a5]">
                                                                                    {item.assignment_id !== null
                                                                                        ? `Assignment #${item.assignment_id}`
                                                                                        : item.description || "Other work"}
                                                                                </p>
                                                                            </div>

                                                                            <div className="shrink-0 text-right">
                                                                                <p className="text-sm font-extrabold text-[#246bfd]">
                                                                                    {item.progress_before ?? 0}% → {item.progress}%
                                                                                </p>

                                                                                {item.progress_before != null && (
                                                                                    <p
                                                                                        className={`text-xs font-bold ${item.progress > item.progress_before
                                                                                            ? "text-green-600"
                                                                                            : item.progress < item.progress_before
                                                                                                ? "text-red-500"
                                                                                                : "text-[#8b94a5]"
                                                                                            }`}
                                                                                    >
                                                                                        {item.progress > item.progress_before
                                                                                            ? "+"
                                                                                            : ""}
                                                                                        {item.progress - item.progress_before}%
                                                                                        progress
                                                                                    </p>
                                                                                )}
                                                                            </div>
                                                                        </div>

                                                                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#edf0f4]">
                                                                            <div
                                                                                className="h-full rounded-full bg-[#246bfd]"
                                                                                style={{
                                                                                    width: `${Math.min(100, Math.max(0, item.progress))}%`,
                                                                                }}
                                                                            />
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        ) : (
                                                            <p className="text-sm text-[#8b94a5]">
                                                                No assignment details available.
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            )
                                        })
                                    ) : (
                                        <p className="py-6 text-center text-sm text-[#8b94a5]">
                                            No overtime records found for this date.
                                        </p>
                                    )}
                                </div>

                                <div className="border-t border-[#edf0f4] px-6 py-4 text-right">
                                    <button
                                        type="button"
                                        onClick={() => setSelectedOvertime(null)}
                                        className="rounded-xl bg-[#0e1c3d] px-5 py-3 text-sm font-bold text-white hover:bg-[#1a2d55]"
                                    >
                                        Close
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </section>
        </div>


    )
}
