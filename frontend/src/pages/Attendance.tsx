
import { useEffect, useState } from "react"
import { Icon } from "../components/Icon"
import {
    attendanceApi,
    type AttendanceAssignment,
    type AttendanceRecord,
    type AttendanceWorkItem,
    type OvertimeRecord,
} from "../services/attendanceApi"
import { span } from "framer-motion/client"

function getCurrentMonth() {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
}


function getDurationMinutes(
    clockIn: string | null,
    clockOut: string | null,
): number {
    if (!clockIn || !clockOut) return 0;

    const toMinutes = (value: string) => {
        const [hours, minutes] = value.split(":").map(Number);
        return hours * 60 + minutes;
    };

    let duration = toMinutes(clockOut) - toMinutes(clockIn);

    // Handle sessions crossing midnight.
    if (duration < 0) duration += 24 * 60;

    return duration;
}

function formatTotalHours(totalMinutes: number): string {
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    return `${hours}h ${String(minutes).padStart(2, "0")}m`;
}


function getAssignmentProgress(record: {
    assignment_progress: AttendanceWorkItem[] | string | null
}): AttendanceWorkItem[] {
    const raw = record.assignment_progress

    if (!raw) return []

    try {
        if (typeof raw === "string") {
            return JSON.parse(raw) as AttendanceWorkItem[]
        }

        return raw
    } catch (error) {
        console.error("Unable to parse attendance assignment progress:", error)
        return []
    }
}

function formatTime(value: string | null) {
    if (!value) return "—"

    const date = new Date(value)
    return date.toLocaleTimeString("en-MY", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    })
}

function formatDate(value: string) {
    const [year, month, day] = value.slice(0, 10).split("-").map(Number)
    return new Date(year, month - 1, day).toLocaleDateString("en-MY", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    })
}

function getDuration(record: AttendanceRecord) {
    if (!record.check_in_at || !record.check_out_at) return "In progress";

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
        // Weekday: deduct 1-hour break if duration > 4 hours.
        if (rawMinutes > 240) {
            minutes -= 60;
        }
    }

    minutes = Math.max(0, minutes);

    return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}


export default function Attendance() {
    const [month, setMonth] = useState(getCurrentMonth())
    const [todayRecord, setTodayRecord] = useState<AttendanceRecord | null>(null)
    const [records, setRecords] = useState<AttendanceRecord[]>([])
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState("")
    const [notice, setNotice] = useState("")
    const [modalMode, setModalMode] = useState<
        "clock-in" | "clock-out" | "overtime" | null
    >(null)

    const [otDate, setOtDate] = useState(getCurrentMonth() + `-${String(new Date().getDate()).padStart(2, "0")}`)
    const [otClockIn, setOtClockIn] = useState("18:00")
    const [otClockOut, setOtClockOut] = useState("20:00")
    const [overtimeRecords, setOvertimeRecords] = useState<OvertimeRecord[]>([])
    const [selectedOvertime, setSelectedOvertime] = useState<OvertimeRecord[] | null>(null)
    const [activeAssignments, setActiveAssignments] = useState<AttendanceAssignment[]>([])
    const [selectedAssignments, setSelectedAssignments] = useState<number[]>([])
    const [assignmentProgress, setAssignmentProgress] = useState<Record<number, number>>({})
    const [otherSelected, setOtherSelected] = useState(false)
    const [otherDescription, setOtherDescription] = useState("")
    const [otherProgress, setOtherProgress] = useState(0)

    const isWorking = Boolean(todayRecord?.check_in_at && !todayRecord?.check_out_at)


    const weekdayMinutes = records.reduce((total, record) => {
        const date = new Date(`${record.attendance_date.slice(0, 10)}T00:00:00`);
        const day = date.getDay();

        // Monday to Friday only.
        if (day === 0 || day === 6) return total;

        if (!record.check_in_at || !record.check_out_at) return total;

        const workedMinutes =
            Math.max(
                0,
                Math.floor(
                    (
                        new Date(record.check_out_at).getTime() -
                        new Date(record.check_in_at).getTime()
                    ) / 60000
                )
            );

        return total + workedMinutes;
    }, 0);

    const weekendMinutes = records.reduce((total, record) => {
        if (!record.is_weekend) return total;

        if (!record.check_in_at || !record.check_out_at) return total;

        const workedMinutes = Math.max(
            0,
            Math.floor(
                (
                    new Date(record.check_out_at).getTime() -
                    new Date(record.check_in_at).getTime()
                ) / 60000
            )
        );

        return total + workedMinutes;
    }, 0);

    const overtimeMinutes = overtimeRecords.reduce((total, record) => {
        const isWeekend = records.some(
            attendance =>
                attendance.attendance_date.slice(0, 10) ===
                record.ot_date.slice(0, 10) &&
                attendance.is_weekend
        );

        // Weekend hours are already counted from attendance.
        if (isWeekend) return total;

        return total + getDurationMinutes(
            record.ot_clock_in,
            record.ot_clock_out
        );
    }, weekendMinutes);


    async function loadAttendance() {
        setLoading(true)
        setError("")

        try {
            const [today, history, overtime] = await Promise.all([
                attendanceApi.getToday(),
                attendanceApi.getHistory(month),
                attendanceApi.getOvertime(month),
            ])

            setTodayRecord(today)
            setRecords(history)
            setOvertimeRecords(overtime)
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to load attendance information.",
            )
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        void loadAttendance()
    }, [month])

    async function handleClockAction() {
        setError("")
        setNotice("")

        if (isWorking) {
            setSaving(true)

            try {
                const assignments = await attendanceApi.getMyAssignments()

                setActiveAssignments(
                    assignments.filter(
                        (assignment) => assignment.assignment_status !== "CANCELLED",
                    ),
                )
                setSelectedAssignments([])
                setAssignmentProgress({})
                setOtherSelected(false)
                setOtherDescription("")
                setOtherProgress(0)
                setModalMode("clock-out")
            } catch (err) {
                setError(
                    err instanceof Error
                        ? err.message
                        : "Unable to load your active assignments.",
                )
            } finally {
                setSaving(false)
            }

            return
        }

        setModalMode("clock-in")
    }

    async function handleOpenOvertime() {
        setError("")
        setNotice("")
        setSaving(true)

        try {
            const assignments = await attendanceApi.getMyAssignments()

            setActiveAssignments(
                assignments.filter(
                    (assignment) => assignment.assignment_status !== "CANCELLED",
                ),
            )

            setSelectedAssignments([])
            setAssignmentProgress({})
            setOtherSelected(false)
            setOtherDescription("")
            setOtherProgress(0)

            setOtDate(
                `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(new Date().getDate()).padStart(2, "0")}`,
            )
            setOtClockIn("18:00")
            setOtClockOut("20:00")

            setModalMode("overtime")
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to load your assignments for overtime.",
            )
        } finally {
            setSaving(false)
        }
    }

    function closeModal() {
        if (saving) return
        setModalMode(null)
    }

    async function confirmClockIn() {
        setSaving(true)
        setError("")
        setNotice("")

        try {
            const updated = await attendanceApi.clockIn()
            setTodayRecord(updated)
            setModalMode(null)
            setNotice("You have successfully clocked in. Have a productive day!")
            setRecords(await attendanceApi.getHistory(month))
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to clock in. Please try again.",
            )
        } finally {
            setSaving(false)
        }
    }

    async function confirmClockOut() {
        if (selectedAssignments.length === 0 && !otherSelected) {
            setError("Please select at least one assignment or choose Other.")
            return
        }

        if (otherSelected && !otherDescription.trim()) {
            setError("Please describe the work completed under Other.")
            return
        }

        const selected = activeAssignments
            .filter((assignment) =>
                selectedAssignments.includes(assignment.assignment_id)
            )
            .map((assignment): AttendanceWorkItem => ({
                assignment_id: assignment.assignment_id,
                name: assignment.project_name,
                description: null,
                traits: assignment.traits ?? null,
                level: assignment.level ?? null,
                progress: assignmentProgress[assignment.assignment_id] ?? 0,
                progress_before: null,
            }));

        if (otherSelected) {
            selected.push({
                assignment_id: null,
                name: "Other",
                description: otherDescription.trim(),
                traits: null,
                level: null,
                progress: otherProgress,
                progress_before: null,
            });
        }

        setSaving(true)
        setError("")
        setNotice("")

        try {
            const updated = await attendanceApi.clockOut({
                assignments: selected.map(({ assignment_id, name, description }) => ({
                    assignment_id,
                    name: name ?? "Other",
                    ...(description ? { description } : {}),
                })),
                assignment_progress: selected.map((item) => ({
                    assignment_id: item.assignment_id,
                    name: item.name ?? "Other",
                    progress: item.progress,
                    ...(item.description ? { description: item.description } : {}),
                })),
            });

            setTodayRecord(updated);
            setModalMode(null);
            setNotice("You have successfully clocked out and saved your work report.");
            setRecords(await attendanceApi.getHistory(month));
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to clock out. Please try again.",
            );
        } finally {
            setSaving(false);
        }
    }

    async function confirmOvertime() {
        if (!otDate || !otClockIn || !otClockOut) {
            setError("Please provide the OT date, clock-in and clock-out times.")
            return
        }

        if (otClockIn === otClockOut) {
            setError("OT clock-in and clock-out cannot be the same.")
            return
        }

        if (selectedAssignments.length === 0 && !otherSelected) {
            setError("Please select at least one assignment or choose Other.")
            return
        }

        if (otherSelected && !otherDescription.trim()) {
            setError("Please describe the work completed under Other.")
            return
        }

        const selected = activeAssignments
            .filter((assignment) =>
                selectedAssignments.includes(assignment.assignment_id),
            )
            .map((assignment): AttendanceWorkItem => {
                const minimumProgress = assignment.assignment_progress ?? 0

                return {
                    assignment_id: assignment.assignment_id,
                    name: assignment.project_name,
                    description: null,
                    traits: assignment.traits ?? null,
                    level: assignment.level ?? null,
                    progress: Math.max(
                        minimumProgress,
                        assignmentProgress[assignment.assignment_id] ?? minimumProgress,
                    ),
                    progress_before: null,
                };
            })

        if (otherSelected) {
            selected.push({
                assignment_id: null,
                name: "Other",
                description: otherDescription.trim(),
                traits: null,
                level: null,
                progress: otherProgress,
                progress_before: null,
            });
        }

        setSaving(true)
        setError("")
        setNotice("")

        try {
            await attendanceApi.submitOvertime({
                ot_date: otDate,
                ot_clock_in: otClockIn,
                ot_clock_out: otClockOut,

                assignments: selected.map(
                    ({ assignment_id, name, description }) => ({
                        assignment_id,
                        name: name ?? "Other",
                        ...(description ? { description } : {}),
                    }),
                ),

                assignment_progress: selected.map((item) => ({
                    assignment_id: item.assignment_id,
                    name: item.name ?? "Other",
                    description: item.description ?? null,
                    traits: item.traits ?? null,
                    level: item.level ?? null,
                    progress: item.progress,
                    progress_before: item.progress_before ?? null,
                })),
            });

            setModalMode(null);
            setNotice("Your overtime record has been submitted successfully.");

            // Refresh OT records for the selected month.
            setOvertimeRecords(await attendanceApi.getOvertime(month));
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to submit overtime. Please try again.",
            )
        } finally {
            setSaving(false)
        }
    }

    return (
        <div className="space-y-6">
            <section>

                <h1 className="text-[30px] font-extrabold tracking-[-0.045em] bg-gradient-to-r from-[#3d0e10] to-[#f04855] bg-clip-text text-transparent sm:text-[36px]">
                    Record your working hours and review your attendance history.
                </h1>



            </section>

            {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {error}
                </div>
            )}

            {notice && (
                <div className="flex items-center gap-2 rounded-xl border border-[#b8ead9] bg-[#edf9f5] px-4 py-3 text-sm font-semibold text-[#167b5c]">
                    <Icon name="check" className="h-5 w-5" />
                    {notice}
                </div>
            )}

            <section className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(280px,.7fr)]">
                <div className="rounded-[20px] border border-[#da2121]/30 bg-zinc-950 p-6 text-zinc-100 shadow-[0_8px_30px_rgba(0,0,0,0.45)] sm:p-8">
                    <div className="flex items-start justify-between">
                        <div>
                            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#da2121]">
                                Today&apos;s attendance
                            </p>
                            <h2 className="mt-2 text-xl font-extrabold text-zinc-100">
                                {isWorking ? "You're currently working" : "Ready to start?"}
                            </h2>
                            <p className="mt-2 text-sm text-zinc-400">
                                {isWorking
                                    ? "Remember to clock out when your workday ends."
                                    : "Clock in when you begin your workday."}
                            </p>
                        </div>
                        <span className="grid h-12 w-12 place-items-center rounded-2xl border border-zinc-800 bg-zinc-900/80">
                            <Icon name="clock" className="h-6 w-6 text-zinc-400" />
                        </span>
                    </div>

                    <div className="my-7 grid grid-cols-2 gap-4">
                        <div className="rounded-xl border border-zinc-800/80 bg-zinc-950 p-4">
                            <p className="text-xs text-zinc-400">Clock in</p>
                            <p className="mt-2 text-2xl font-extrabold text-zinc-100">
                                {formatTime(todayRecord?.check_in_at ?? null)}
                            </p>
                        </div>
                        <div className="rounded-xl border border-zinc-800/80 bg-zinc-950 p-4">
                            <p className="text-xs text-zinc-400">Clock out</p>
                            <p className="mt-2 text-2xl font-extrabold text-zinc-100">
                                {formatTime(todayRecord?.check_out_at ?? null)}
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={handleClockAction}
                        disabled={loading || saving || Boolean(todayRecord?.check_out_at)}
                        className={`flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-extrabold transition shadow-sm disabled:cursor-not-allowed disabled:opacity-50 ${isWorking
                            ? "border border-amber-500/30 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20"
                            : "bg-[#ffffff] text-[#da2121] shadow-[#da2121]/20 hover:bg-[#ffd9da]"
                            }`}
                    >
                        <Icon name={isWorking ? "clock" : "check"} className="h-5 w-5" />
                        {saving
                            ? "Saving..."
                            : isWorking
                                ? "Working · Clock Out"
                                : todayRecord?.check_out_at
                                    ? "Workday completed"
                                    : "Clock In"}
                    </button>
                    <button
                        type="button"
                        onClick={handleOpenOvertime}
                        disabled={loading || saving}
                        className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 text-sm font-bold text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <Icon name="clock" className="h-4 w-4" />
                        Submit Overtime
                    </button>
                </div>


                <div className="rounded-[20px] border border-[#e1e5eb] bg-white p-6">
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8b94a5]">
                        Attendance summary
                    </p>

                    <h2 className="mt-2 text-[17px] font-extrabold">
                        Your records
                    </h2>

                    <div className="mt-5 space-y-4">
                        <div className="flex items-center justify-between rounded-xl bg-[#f5f7fa] px-4 py-3">
                            <span className="text-xs font-semibold text-[#7e8797]">
                                Selected month
                            </span>
                            <span className="text-sm font-extrabold">
                                {records.length} days
                            </span>
                        </div>

                        <div className="flex items-center justify-between rounded-xl bg-[#f5f7fa] px-4 py-3">
                            <span className="text-xs font-semibold text-[#7e8797]">
                                Weekday hours worked
                            </span>
                            <span className="text-sm font-extrabold text-[#3d0e10]">
                                {formatTotalHours(weekdayMinutes)}
                            </span>
                        </div>

                        <div className="flex items-center justify-between rounded-xl bg-[#f5f7fa] px-4 py-3">
                            <span className="text-xs font-semibold text-[#7e8797]">
                                OT total hours
                            </span>
                            <span className="text-sm font-extrabold text-[#1c61ed]">
                                {formatTotalHours(overtimeMinutes)}
                            </span>
                        </div>

                        <div className="flex items-center justify-between rounded-xl bg-[#f5f7fa] px-4 py-3">
                            <span className="text-xs font-semibold text-[#7e8797]">
                                Current status
                            </span>
                            <span className={`text-xs font-extrabold ${isWorking ? "text-[#167b5c]" : "text-[#7e8797]"
                                }`}>
                                {isWorking
                                    ? "WORKING"
                                    : todayRecord?.check_out_at
                                        ? "COMPLETED"
                                        : "NOT CLOCKED IN"}
                            </span>
                        </div>

                        <p className="text-xs leading-relaxed text-[#8b94a5]">
                            Weekday hours exclude weekends.
                        </p>
                    </div>
                </div>

            </section>


            <section className="overflow-hidden rounded-[20px] border border-[#e1e5eb] bg-white shadow-[0_8px_30px_rgba(24,39,75,.035)]">
                <div className="flex flex-col justify-between gap-4 border-b border-[#edf0f4] px-5 py-5 sm:flex-row sm:items-center sm:px-6">
                    <div>
                        <h2 className="text-[18px] font-extrabold">Attendance history</h2>
                        <p className="mt-1 text-xs text-[#8b94a5]">
                            Your recorded attendance and daily work progress
                        </p>
                    </div>

                    <label className="flex items-center gap-3 text-xs font-bold text-[#596579]">
                        Month
                        <input
                            type="month"
                            value={month}
                            onChange={(event) => setMonth(event.target.value)}
                            className="h-10 rounded-xl border border-[#dce2e9] bg-white px-3 text-sm font-semibold outline-none focus:border-[#246bfd] focus:ring-2 focus:ring-[#246bfd]/10"
                        />
                    </label>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full min-w-[1050px] text-left">
                        <thead className="bg-[#f8f9fb] text-[10px] uppercase tracking-[0.1em] text-[#8993a4]">
                            <tr>
                                <th className="px-5 py-4 font-bold">Date</th>
                                <th className="px-5 py-4 font-bold">Clock In</th>
                                <th className="px-5 py-4 font-bold">Clock Out</th>
                                <th className="px-5 py-4 font-bold">Duration</th>
                                <th className="px-5 py-4 font-bold">Assignment </th>
                                <th className="px-5 py-4 font-bold">Assignment Progress</th>
                                <th className="px-5 py-4 font-bold">Overtime Information</th>
                            </tr>
                        </thead>

                        <tbody className="divide-y divide-[#edf0f4] text-sm">
                            {loading ? (
                                <tr>
                                    <td colSpan={7} className="px-6 py-10 text-center text-[#8b94a5]">
                                        Loading attendance records...
                                    </td>
                                </tr>
                            ) : records.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="px-6 py-10 text-center text-[#8b94a5]">
                                        No attendance records found for this month.
                                    </td>
                                </tr>
                            ) : (
                                records.map((record) => {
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
                                                    (item: AttendanceWorkItem) =>
                                                        item.assignment_id === assignment.assignment_id
                                                );

                                                return {
                                                    ...assignment,
                                                    traits: assignment.traits ?? null,
                                                    level: assignment.level ?? null,
                                                    progress: progress?.progress ?? 0,
                                                    progress_before: progress?.progress_before ?? null,
                                                };
                                            });
                                        } catch {
                                            return [];
                                        }
                                    })();

                                    function normalizeDate(value: string) {
                                        if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
                                            return value
                                        }

                                        return new Date(value).toLocaleDateString("en-CA", {
                                            timeZone: "Asia/Kuala_Lumpur",
                                        })
                                    }

                                    const dayOvertime = overtimeRecords.filter(
                                        (item) =>
                                            normalizeDate(item.ot_date) ===
                                            normalizeDate(record.attendance_date),
                                    )

                                    return (
                                        <tr
                                            key={record.attendance_id}
                                            className="transition hover:bg-[#fafbfc]"
                                        >
                                            <td className="whitespace-nowrap px-5 py-4 font-bold text-[#263247]">
                                                <div className="flex items-center gap-2">
                                                    <div>
                                                        {(() => {
                                                            const dateObj = new Date(`${record.attendance_date.slice(0, 10)}T00:00:00`);
                                                            const datePart = dateObj.toLocaleDateString("en-MY", {
                                                                day: "numeric",
                                                                // Optional: remove if you only want the day number
                                                            });
                                                            const weekdayPart = dateObj.toLocaleDateString("en-MY", {
                                                                weekday: "long",
                                                            });

                                                            return `${datePart} | ${weekdayPart}`;
                                                        })()}
                                                    </div>

                                                    {record.is_weekend && (
                                                        <span className="rounded-md bg-amber-100 px-2 py-1 text-[10px] font-extrabold uppercase tracking-wide text-amber-700">
                                                            Weekends
                                                        </span>
                                                    )}
                                                </div>
                                            </td>


                                            <td className="whitespace-nowrap px-5 py-4 text-[#4e596c]">
                                                {formatTime(record.check_in_at)}
                                            </td>

                                            <td className="whitespace-nowrap px-5 py-4 text-[#4e596c]">
                                                {formatTime(record.check_out_at)}
                                            </td>

                                            <td className="whitespace-nowrap px-5 py-4">
                                                <div className="flex flex-col items-start gap-1">
                                                    <span className="font-semibold text-[#263247]">
                                                        {getDuration(record)}
                                                    </span>


                                                </div>
                                            </td>

                                            {/* Assignment IDs */}

                                            <td className="px-5 py-4">
                                                {workItems.length > 0 ? (
                                                    <div className="space-y-2">
                                                        {workItems.map((item, index) => (
                                                            <div
                                                                key={`${item.assignment_id ?? "other"}-${index}`}
                                                                className="whitespace-nowrap"
                                                            >
                                                                {item.assignment_id !== null ? (
                                                                    <div className="flex flex-col items-start gap-1">
                                                                        <span className="text-xs font-bold text-[#246bfd]">
                                                                            {item.traits || "—"}
                                                                        </span>
                                                                        <span className="text-xs text-[#596579]">
                                                                            {item.level || "—"}
                                                                        </span>
                                                                    </div>
                                                                ) : (
                                                                    <div className="flex flex-col items-start gap-1">
                                                                        <span className="rounded-md bg-[#f1f3f6] px-2 py-1 text-xs font-bold text-[#697589]">
                                                                            Other
                                                                        </span>
                                                                        <span className="text-xs text-[#697589]">
                                                                            {item.description || item.name || "—"}
                                                                        </span>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <span className="text-xs text-[#a0a8b5]">—</span>
                                                )}
                                            </td>


                                            {/* Assignment progress */}
                                            <td className="px-5 py-4">
                                                {workItems.length > 0 ? (
                                                    <div className="min-w-[150px] space-y-3">
                                                        {workItems.map((item, index) => (
                                                            <div
                                                                key={`${item.assignment_id ?? "other"}-${index}`}
                                                            >
                                                                <div className="mb-1 flex items-center justify-between gap-3">
                                                                    <span className="max-w-[110px] truncate text-xs text-[#596579]">
                                                                        {item.name}
                                                                    </span>

                                                                    <div className="flex-1 text-center px-2">
                                                                        <p className="text-xs font-bold text-[#111a2c]">
                                                                            {item.progress_before ?? "—"}% → <span className="font-extrabold text-[#246bfd]">{item.progress}%</span>
                                                                            {item.progress_before != null && (
                                                                                <span className={`ml-2 font-semibold ${item.progress > item.progress_before
                                                                                    ? "text-green-600"
                                                                                    : item.progress < item.progress_before
                                                                                        ? "text-red-500"
                                                                                        : "text-[#8b94a5]"
                                                                                    }`}>
                                                                                    ({item.progress > item.progress_before ? "+" : ""}{item.progress - item.progress_before}%)
                                                                                </span>
                                                                            )}
                                                                        </p>
                                                                    </div>
                                                                </div>

                                                                <div className="h-1.5 overflow-hidden rounded-full bg-[#edf0f4]">
                                                                    <div
                                                                        className="h-full rounded-full bg-[#246bfd] transition-all"
                                                                        style={{
                                                                            width: `${Math.min(100, Math.max(0, item.progress))}%`,
                                                                        }}
                                                                    />
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <span className="text-xs text-[#a0a8b5]">No report</span>
                                                )}
                                            </td>

                                            {/* Overtime placeholder */}
                                            {/* Overtime information */}
                                            <td className="px-5 py-4">
                                                <div className="space-y-2">
                                                    {record.is_weekend && (
                                                        <span className="inline-flex items-center rounded-md bg-amber-100 px-2 py-1 text-xs font-bold text-amber-700">
                                                            Weekend OT
                                                        </span>
                                                    )}

                                                    {dayOvertime.length > 0 ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => setSelectedOvertime(dayOvertime)}
                                                            className="inline-flex items-center gap-2 rounded-lg border border-[#dce7ff] bg-[#f3f7ff] px-3 py-2 text-xs font-bold text-[#246bfd] transition hover:bg-[#e7efff]"
                                                        >
                                                            <Icon name="clock" className="h-4 w-4" />
                                                            View OT ({dayOvertime.length})
                                                        </button>
                                                    ) : !record.is_weekend ? (
                                                        <span className="text-xs text-[#a0a8b5]">
                                                            No OT submitted
                                                        </span>
                                                    ) : null}
                                                </div>
                                            </td>
                                        </tr>
                                    )
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </section>

            {modalMode && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-[#091329]/60 p-4 backdrop-blur-sm"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) closeModal()
                    }}
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="attendance-modal-title"
                        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[22px] bg-white shadow-2xl"
                    >
                        <div className="flex items-start justify-between border-b border-[#edf0f4] px-6 py-5 sm:px-7">
                            <div>

                                <h2
                                    id="attendance-modal-title"
                                    className="mt-1 text-xl font-extrabold text-[#111a2c]"
                                >
                                    {modalMode === "clock-in"
                                        ? "Confirm clock in"
                                        : modalMode === "clock-out"
                                            ? "Clock out & report work"
                                            : "Submit overtime"}
                                </h2>
                                <p className="mt-2 text-sm text-[#7a8495]">
                                    {modalMode === "clock-in"
                                        ? "Confirm that you are starting your workday."
                                        : modalMode === "clock-out"
                                            ? "Select the assignments you worked on and report their progress."
                                            : "Provide details about the overtime work performed."}
                                </p>
                            </div>

                            <button
                                type="button"
                                aria-label="Close dialog"
                                onClick={closeModal}
                                disabled={saving}
                                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-xl text-[#7a8495] transition hover:bg-[#f1f4f8] disabled:opacity-50"
                            >
                                ×
                            </button>
                        </div>

                        {modalMode === "clock-in" ? (
                            <div className="px-6 py-6 sm:px-7">
                                <div className="rounded-xl border border-[#dce7ff] bg-[#ffc7c9] p-4">
                                    <p className="font-bold text-[#3d0e10]">Ready to start work?</p>
                                    <p className="mt-1 text-sm leading-relaxed text-[#536987]">
                                        Your clock-in time will be recorded by the server.
                                    </p>
                                </div>

                                <div className="mt-6 flex justify-end gap-3">
                                    <button
                                        type="button"
                                        onClick={closeModal}
                                        disabled={saving}
                                        className="rounded-xl border border-[#dce2e9] px-5 py-3 text-sm font-bold text-[#596579] hover:bg-[#f8f9fb]"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="button"
                                        onClick={confirmClockIn}
                                        disabled={saving}
                                        className="rounded-xl bg-[#3d0e10] px-5 py-3 text-sm font-extrabold text-white hover:bg-[#940311] disabled:opacity-60"
                                    >
                                        {saving ? "Saving..." : "Confirm Clock In"}
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <>
                                <div className="space-y-5 px-6 py-6 sm:px-7">
                                    <div>
                                        <h3 className="text-sm font-extrabold text-[#263247]">
                                            Which assignments did you work on?
                                        </h3>
                                        <p className="mt-1 text-xs text-[#8b94a5]">
                                            You can select multiple assignments. Set a progress value for each one.
                                        </p>
                                        <h4><br></br> </h4>


                                        {modalMode === "overtime" && (
                                            <div className="space-y-4 rounded-xl border border-[#ffdcdc] bg-[#faf0f0] p-4">
                                                <div>
                                                    <h3 className="text-sm font-extrabold text-[#3d0e10]">
                                                        Overtime details
                                                    </h3>
                                                    <p className="mt-1 text-xs text-[#536987]">
                                                        Enter the date and hours you worked overtime.
                                                    </p>
                                                </div>

                                                <div>
                                                    <label
                                                        htmlFor="ot-date"
                                                        className="mb-2 block text-xs font-bold text-[#596579]"
                                                    >
                                                        OT Date
                                                    </label>
                                                    <input
                                                        id="ot-date"
                                                        type="date"
                                                        value={otDate}
                                                        max={new Date().toLocaleDateString("en-CA")}
                                                        onChange={(event) => setOtDate(event.target.value)}
                                                        className="h-11 w-full rounded-xl border border-[#dce2e9] bg-white px-3 text-sm outline-none focus:border-[#246bfd]"
                                                    />
                                                </div>

                                                <div className="grid grid-cols-2 gap-3">
                                                    <div>
                                                        <label
                                                            htmlFor="ot-clock-in"
                                                            className="mb-2 block text-xs font-bold text-[#596579]"
                                                        >
                                                            OT Clock In
                                                        </label>
                                                        <input
                                                            id="ot-clock-in"
                                                            type="time"
                                                            value={otClockIn}
                                                            onChange={(event) => setOtClockIn(event.target.value)}
                                                            className="h-11 w-full rounded-xl border border-[#dce2e9] bg-white px-3 text-sm outline-none focus:border-[#246bfd]"
                                                        />
                                                    </div>

                                                    <div>
                                                        <label
                                                            htmlFor="ot-clock-out"
                                                            className="mb-2 block text-xs font-bold text-[#596579]"
                                                        >
                                                            OT Clock Out
                                                        </label>
                                                        <input
                                                            id="ot-clock-out"
                                                            type="time"
                                                            value={otClockOut}
                                                            onChange={(event) => setOtClockOut(event.target.value)}
                                                            className="h-11 w-full rounded-xl border border-[#dce2e9] bg-white px-3 text-sm outline-none focus:border-[#246bfd]"
                                                        />
                                                    </div>
                                                </div>

                                                <p className="text-[11px] text-[#536987]">
                                                    If your OT ends after midnight, enter the end time on the following clock cycle.
                                                </p>
                                            </div>
                                        )}
                                    </div>

                                    {activeAssignments.length === 0 && (
                                        <div className="rounded-xl border border-dashed border-[#dce2e9] bg-[#f8f9fb] p-4 text-sm text-[#697589]">
                                            No active assignments were found for your account. If you did other
                                            work, select Other below.
                                        </div>
                                    )}

                                    {activeAssignments.map((assignment) => {
                                        const checked = selectedAssignments.includes(assignment.assignment_id)
                                        const databaseProgress = assignment.assignment_progress ?? 0
                                        const progress = Math.max(
                                            databaseProgress,
                                            assignmentProgress[assignment.assignment_id] ?? databaseProgress
                                        )

                                        return (
                                            <div
                                                key={assignment.assignment_id}
                                                className={`rounded-xl border p-4 transition ${checked
                                                    ? "border-[#8eafff] bg-[#f5f8ff]"
                                                    : "border-[#e1e5eb] bg-white"
                                                    }`}
                                            >
                                                <label className="flex cursor-pointer items-start gap-3">
                                                    <input
                                                        type="checkbox"
                                                        checked={checked}
                                                        onChange={(event) => {
                                                            const id = assignment.assignment_id
                                                            setSelectedAssignments((current) =>
                                                                event.target.checked
                                                                    ? [...current, id]
                                                                    : current.filter((value) => value !== id),
                                                            )
                                                            setError("")
                                                        }}
                                                        className="mt-1 h-4 w-4 accent-[#246bfd]"
                                                    />

                                                    <span className="min-w-0 flex-1">
                                                        <span className="block text-sm font-extrabold text-[#263247]">
                                                            {assignment.project_name}
                                                        </span>
                                                        <span className="mt-1 block text-xs text-[#7a8495]">
                                                            Assignment #{assignment.assignment_id}
                                                            {assignment.project_building
                                                                ? ` · ${assignment.project_building}`
                                                                : ""}
                                                        </span>
                                                        {assignment.assignment_notes && (
                                                            <span className="mt-1 block text-xs text-[#7a8495]">
                                                                {assignment.assignment_notes}
                                                            </span>
                                                        )}
                                                    </span>
                                                </label>

                                                {checked && (
                                                    <div className="ml-7 mt-4">
                                                        <div className="mb-2 flex items-center justify-between gap-3">
                                                            <label
                                                                htmlFor={`progress-${assignment.assignment_id}`}
                                                                className="text-xs font-bold text-[#596579]"
                                                            >
                                                                Progress for this work
                                                            </label>
                                                            <span className="rounded-lg bg-[#e4ecff] px-2.5 py-1 text-sm font-extrabold text-[#246bfd]">
                                                                {progress}%
                                                            </span>
                                                        </div>
                                                        <input
                                                            id={`progress-${assignment.assignment_id}`}
                                                            type="range"
                                                            min={databaseProgress}
                                                            max={100}
                                                            step={1}
                                                            value={progress}
                                                            onChange={(event) =>
                                                                setAssignmentProgress((current) => ({
                                                                    ...current,
                                                                    [assignment.assignment_id]: Number(event.target.value),
                                                                }))
                                                            }
                                                            className="w-full cursor-pointer accent-[#246bfd]"
                                                        />

                                                    </div>
                                                )}
                                            </div>
                                        )
                                    })}

                                    <div
                                        className={`rounded-xl border p-4 ${otherSelected
                                            ? "border-[#8eafff] bg-[#f5f8ff]"
                                            : "border-[#e1e5eb] bg-white"
                                            }`}
                                    >
                                        <label className="flex cursor-pointer items-center gap-3">
                                            <input
                                                type="checkbox"
                                                checked={otherSelected}
                                                onChange={(event) => {
                                                    setOtherSelected(event.target.checked)
                                                    setError("")
                                                }}
                                                className="h-4 w-4 accent-[#246bfd]"
                                            />
                                            <span>
                                                <span className="block text-sm font-extrabold text-[#263247]">
                                                    Other work
                                                </span>
                                                <span className="mt-1 block text-xs text-[#7a8495]">
                                                    For work that is not listed in your assignments
                                                </span>
                                            </span>
                                        </label>

                                        {otherSelected && (
                                            <div className="mt-4 space-y-4">
                                                <div>
                                                    <label
                                                        htmlFor="other-work-description"
                                                        className="mb-2 block text-xs font-bold text-[#596579]"
                                                    >
                                                        Describe the work
                                                    </label>
                                                    <textarea
                                                        id="other-work-description"
                                                        value={otherDescription}
                                                        onChange={(event) => {
                                                            setOtherDescription(event.target.value)
                                                            setError("")
                                                        }}
                                                        rows={3}
                                                        maxLength={1000}
                                                        placeholder="e.g. Update drawing register, internal coordination..."
                                                        className="w-full rounded-xl border border-[#dce2e9] px-3 py-3 text-sm outline-none focus:border-[#246bfd] focus:ring-2 focus:ring-[#246bfd]/10"
                                                    />
                                                </div>

                                                <div>
                                                    <div className="mb-2 flex items-center justify-between gap-3">
                                                        <label
                                                            htmlFor="other-work-progress"
                                                            className="text-xs font-bold text-[#596579]"
                                                        >
                                                            Progress for this work
                                                        </label>
                                                        <span className="rounded-lg bg-[#e4ecff] px-2.5 py-1 text-sm font-extrabold text-[#246bfd]">
                                                            {otherProgress}%
                                                        </span>
                                                    </div>
                                                    <input
                                                        id="other-work-progress"
                                                        type="range"
                                                        min={0}
                                                        max={100}
                                                        step={1}
                                                        value={otherProgress}
                                                        onChange={(event) => setOtherProgress(Number(event.target.value))}
                                                        className="w-full cursor-pointer accent-[#246bfd]"
                                                    />

                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {error && (
                                        <div
                                            role="alert"
                                            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                                        >
                                            {error}
                                        </div>
                                    )}
                                </div>

                                <div className="flex flex-col-reverse gap-3 border-t border-[#edf0f4] px-6 py-5 sm:flex-row sm:justify-end sm:px-7">
                                    <button
                                        type="button"
                                        onClick={closeModal}
                                        disabled={saving}
                                        className="rounded-xl border border-[#dce2e9] px-5 py-3 text-sm font-bold text-[#596579] hover:bg-[#f8f9fb] disabled:opacity-60"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="button"
                                        onClick={modalMode === "overtime" ? confirmOvertime : confirmClockOut}
                                        disabled={saving}
                                        className="rounded-xl bg-[#3d0e10] px-5 py-3 text-sm font-extrabold text-white hover:bg-[#940311] disabled:opacity-60"
                                    >
                                        {saving
                                            ? "Saving..."
                                            : modalMode === "overtime"
                                                ? "Submit Overtime"
                                                : "Confirm Clock Out"}
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {selectedOvertime && (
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
                        className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-[22px] bg-white shadow-2xl"
                    >
                        <div className="flex items-start justify-between border-b border-[#edf0f4] px-6 py-5">
                            <div>
                                <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#246bfd]">
                                    Overtime records
                                </p>
                                <h2 className="mt-1 text-xl font-extrabold text-[#111a2c]">
                                    {formatDate(selectedOvertime[0].ot_date)}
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
                            {selectedOvertime.map((ot) => {
                                const items = getAssignmentProgress(ot)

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
                                                Submitted {formatTime(ot.submitted_at)}
                                            </span>
                                        </div>

                                        <div className="mt-4 grid grid-cols-2 gap-3">
                                            <div className="rounded-lg bg-[#f5f7fa] p-3">
                                                <p className="text-xs text-[#8b94a5]">Clock In</p>
                                                <p className="mt-1 text-lg font-extrabold text-[#263247]">
                                                    {ot.ot_clock_in.slice(0, 5)}
                                                </p>
                                            </div>
                                            <div className="rounded-lg bg-[#f5f7fa] p-3">
                                                <p className="text-xs text-[#8b94a5]">Clock Out</p>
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
                                                        <div key={`${item.assignment_id ?? "other"}-${index}`}>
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
                                                                <div className="text-right">
                                                                    <div className="text-right shrink-0">
                                                                        <p className="text-sm font-extrabold text-[#246bfd]">
                                                                            {item.progress_before ?? "0"}% → {item.progress}%
                                                                        </p>

                                                                        {item.progress_before != null && (
                                                                            <p className={`text-xs font-bold ${item.progress > item.progress_before
                                                                                ? "text-green-600"
                                                                                : item.progress < item.progress_before
                                                                                    ? "text-red-500"
                                                                                    : "text-[#8b94a5]"
                                                                                }`}>
                                                                                {item.progress > item.progress_before ? "+" : ""}
                                                                                {item.progress - item.progress_before}% progress
                                                                            </p>
                                                                        )}
                                                                    </div>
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
                            })}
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
    )
}
