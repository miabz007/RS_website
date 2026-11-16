
import { useEffect, useState, type FormEvent } from "react"
import { Icon } from "../components/Icon"
import { ProgressRing } from "../components/ProgressRing"
import { projectApi, type MyAssignment } from "../services/projectApi"
import { attendanceApi, type AttendanceRecord } from "../services/attendanceApi"
import { leaveApi, type LeaveBalance } from "../services/leaveApi";

type DashboardProps = {
  onNavigate: (page: string) => void
}


function formatDueDate(dateString: string | null): string {
  if (!dateString) return "No date"

  // Parse date locally to avoid timezone shifts.
  const parts = dateString.slice(0, 10).split("-").map(Number)
  const dueDate = new Date(parts[0], parts[1] - 1, parts[2])

  return dueDate.toLocaleDateString("en-MY", {
    day: "numeric",
    month: "short",
  })
}


function getProgressColor(assignment: MyAssignment): string {
  if (assignment.assignment_status === "COMPLETED") return "#2bab7f"
  if (assignment.assignment_status === "ON_HOLD") return "#8b94a5"
  if (assignment.assignment_progress >= 80) return "#2bab7f"
  if (assignment.assignment_progress >= 40) return "#f1a52b"

  return "#246bfd"
}

function getDueCountdown(dateValue: string | null | undefined): string {
  if (!dateValue) return "No due date";

  // Use the date portion to avoid UTC timezone shifting.
  const datePart = dateValue.slice(0, 10);
  const [year, month, day] = datePart.split("-").map(Number);

  if (!year || !month || !day) return "Invalid due date";

  const dueDate = new Date(year, month - 1, day);
  const today = new Date();

  today.setHours(0, 0, 0, 0);

  const daysRemaining = Math.round(
    (dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
  );

  if (daysRemaining < 0) {
    return `Overdue by ${Math.abs(daysRemaining)} days`;
  }

  if (daysRemaining === 0) {
    return "Due today";
  }

  return `${daysRemaining} days remaining before due date`;
}


function getAssignmentPace(
  progressValue: number,
  startDate: string | null,
  endDate: string | null,
): string {
  if (!startDate || !endDate) return "No schedule"

  const parseDate = (value: string) => {
    const [year, month, day] = value.slice(0, 10).split("-").map(Number)
    return new Date(year, month - 1, day)
  }

  const start = parseDate(startDate)
  const end = parseDate(endDate)
  const today = new Date()

  today.setHours(0, 0, 0, 0)

  if (today < start) return "Not started"

  if (end < start) return "Invalid schedule"

  if (today > end) {
    return progressValue >= 100 ? "Completed" : "Overdue"
  }

  const totalDays = Math.max(
    1,
    (end.getTime() - start.getTime()) / 86400000,
  )

  const elapsedDays = Math.max(
    0,
    (today.getTime() - start.getTime()) / 86400000,
  )

  const expectedProgress = Math.min(
    100,
    (elapsedDays / totalDays) * 100,
  )

  return progressValue >= expectedProgress - 5
    ? "Good pace"
    : "Slow pace"
}



export default function Dashboard({ onNavigate }: DashboardProps) {
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [leaveSubmitted, setLeaveSubmitted] = useState(false)

  const [myAssignments, setMyAssignments] = useState<MyAssignment[]>([])
  const [assignmentsLoading, setAssignmentsLoading] = useState(true)
  const [assignmentsError, setAssignmentsError] = useState("")

  const [timeDisplay, setTimeDisplay] = useState("--:--:--")
  const [dateDisplay, setDateDisplay] = useState("")

  // Attendance data from the backend
  const [todayAttendance, setTodayAttendance] =
    useState<AttendanceRecord | null>(null)
  const [attendanceLoading, setAttendanceLoading] = useState(true)
  const [attendanceError, setAttendanceError] = useState(false)

  // Determine attendance status from the actual record
  const hasClockedIn = Boolean(todayAttendance?.check_in_at)
  const hasClockedOut = Boolean(todayAttendance?.check_out_at)
  const attendanceSubmitted = hasClockedIn && hasClockedOut

  const [annualLeaveBalance, setAnnualLeaveBalance] = useState<number | null>(null);
  const [leaveBalanceLoading, setLeaveBalanceLoading] = useState(true);

  // Live date and time display — independent of attendance status
  useEffect(() => {
    const updateClock = () => {
      const now = new Date()

      setDateDisplay(
        now.toLocaleDateString("en-MY", {
          weekday: "long",
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "Asia/Kuala_Lumpur",
        }),
      )

      setTimeDisplay(
        now.toLocaleTimeString("en-MY", {
          timeZone: "Asia/Kuala_Lumpur",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        }),
      )
    }

    updateClock()
    const timerId = window.setInterval(updateClock, 1000)

    return () => window.clearInterval(timerId)
  }, [])

  useEffect(() => {
    let cancelled = false;

    async function loadAnnualLeaveBalance() {
      try {
        const balances: LeaveBalance[] = await leaveApi.getMyBalances(
          new Date().getFullYear()
        );

        const annualLeave = balances.find(
          (balance) =>
            balance.leave_type_name.toLowerCase() === "annual leave"
        );

        if (!cancelled) {
          setAnnualLeaveBalance(
            Number(annualLeave?.remaining ?? 0)
          );
        }
      } catch (error) {
        console.error("Unable to load annual leave balance:", error);
      } finally {
        if (!cancelled) {
          setLeaveBalanceLoading(false);
        }
      }
    }

    loadAnnualLeaveBalance();

    return () => {
      cancelled = true;
    };
  }, []);

  // Load today's attendance from the backend
  useEffect(() => {
    let cancelled = false

    async function loadTodayAttendance() {
      try {
        setAttendanceLoading(true)
        setAttendanceError(false)

        const record = await attendanceApi.getToday()

        if (!cancelled) {
          setTodayAttendance(record ?? null)
        }
      } catch (error) {
        console.error("Failed to load today's attendance:", error)

        if (!cancelled) {
          setAttendanceError(true)
        }
      } finally {
        if (!cancelled) {
          setAttendanceLoading(false)
        }
      }
    }

    void loadTodayAttendance()

    return () => {
      cancelled = true
    }
  }, [])

  const formatAttendanceTime = (value?: string | null) => {
    if (!value) return "--:--"

    return new Date(value).toLocaleTimeString("en-MY", {
      timeZone: "Asia/Kuala_Lumpur",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
  }

  // Load the current employee's assignments
  useEffect(() => {
    let cancelled = false

    async function loadAssignments() {
      setAssignmentsLoading(true)
      setAssignmentsError("")

      try {
        const assignments = await projectApi.getMyAssignments()

        if (!cancelled) {
          setMyAssignments(assignments)
        }
      } catch (error) {
        if (!cancelled) {
          setAssignmentsError(
            error instanceof Error
              ? error.message
              : "Unable to load your assignments.",
          )
        }
      } finally {
        if (!cancelled) {
          setAssignmentsLoading(false)
        }
      }
    }

    void loadAssignments()

    return () => {
      cancelled = true
    }
  }, [])

  const activeAssignments = myAssignments.filter(
    (assignment) =>
      assignment.assignment_status !== "COMPLETED" &&
      assignment.assignment_status !== "CANCELLED",
  )

  const submitLeave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setLeaveSubmitted(true)
    setLeaveOpen(false)
  }

  // Keep the rest of your existing Dashboard JSX below this point.



  return (
    <>
      <section className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-[30px] font-extrabold tracking-[-0.045em] text-[#111a2c] sm:text-[36px]">
            Here&apos;s what&apos;s happening across your workspace today.
          </h1>
          
        </div>
      </section>

      {leaveSubmitted && (
        <div className="mb-5 flex items-center gap-3 rounded-xl border border-[#b8ead9] bg-[#edf9f5] px-4 py-3 text-sm font-semibold text-[#167b5c]">
          <Icon name="check" className="h-5 w-5" />
          Your leave request has been submitted for approval.
          <button
            type="button"
            onClick={() => setLeaveSubmitted(false)}
            className="ml-auto"
            aria-label="Dismiss"
          >
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(340px,.75fr)]">
        <section className="overflow-hidden rounded-[20px] border border-[#e1e5eb] bg-white shadow-[0_8px_30px_rgba(24,39,75,.035)]">
          <div className="flex items-center justify-between border-b border-[#edf0f4] px-5 py-5 sm:px-6">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[18px] font-extrabold">My tasks</h2>
                <span className="rounded-md bg-[#f58c8c] px-2 py-0.5 text-[10px] font-bold text-[#000000]">
                  {assignmentsLoading
                    ? "LOADING"
                    : `${activeAssignments.length} ACTIVE`}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#8b94a5]">
                Your assigned deliverables and current progress
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("Project Management")}
              className="flex items-center gap-2 text-xs font-bold text-[#000000] hover:text-[#ff7575]"
            >
              View all <Icon name="arrow" className="h-4 w-4" />
            </button>
          </div>

          <div className="divide-y divide-[#edf0f4]">
            {assignmentsLoading ? (
              <div className="px-6 py-8 text-center text-sm text-[#8b94a5]">
                Loading your assignments...
              </div>
            ) : assignmentsError ? (
              <div className="px-6 py-8 text-center">
                <p className="text-sm font-semibold text-red-600">
                  Unable to load your assignments
                </p>
                <p className="mt-2 text-xs text-[#8b94a5]">
                  {assignmentsError}
                </p>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="mt-3 rounded-lg border border-[#dce2e9] px-4 py-2 text-xs font-bold hover:border-[#246bfd] hover:text-[#246bfd]"
                >
                  Reload dashboard
                </button>
              </div>
            ) : myAssignments.length === 0 ? (
              <div className="px-6 py-8 text-center">
                <p className="text-sm font-bold text-[#1c2638]">
                  No assignments yet
                </p>
                <p className="mt-1 text-xs text-[#8b94a5]">
                  Your assigned projects will appear here.
                </p>
              </div>
            ) : (
              myAssignments.map((assignment) => {
                const progress = Math.max(
                  0,
                  Math.min(100, Number(assignment.assignment_progress) || 0),
                );

                const countdown = getDueCountdown(
                  assignment.assignment_end_date,
                );

                const pace = getAssignmentPace(
                  progress,
                  assignment.assignment_start_date,
                  assignment.assignment_end_date,
                );

                const isOverdue = countdown.startsWith("Overdue");
                const isDueToday = countdown === "Due today";

                return (
                  <button
                    key={assignment.assignment_id}
                    type="button"
                    onClick={() => onNavigate("Project Management")}
                    className="group flex w-full items-center justify-between gap-6 px-5 py-4 text-left transition hover:bg-[#fafbfc] sm:px-6"
                  >
                    {/* Left: Progress Ring + Main Info */}
                    <div className="flex min-w-0 items-center gap-4 flex-1">
                      <div className="flex shrink-0 items-center">
                        <ProgressRing
                          value={progress}
                          color={getProgressColor(assignment)}
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-[#246bfd]">
                            ASG-{assignment.assignment_id}
                          </span>
                        </div>

                        <h4 className="truncate text-sm font-extrabold text-[#1c2638]">
                          {assignment.project_name}
                        </h4>

                        <p className="truncate text-xs text-[#8a93a3]">
                          {assignment.assignment_notes?.trim() ||
                            assignment.project_building ||
                            `Status: ${assignment.assignment_status.replace(/_/g, " ")}`}
                        </p>
                      </div>
                    </div>

                    {/* Center: Dates & Pace (Hidden on mobile) */}
                    <div className="hidden lg:flex items-center gap-32 shrink-8 px-4 border-x border-[#edf0f4]">
                      {/* Dates combined into a single clean line */}
                      <div className="flex flex-col text-xs text-[#64748b]">
                        <span className="font-semibold text-[#475569]">Timeline</span>
                        <span className="mt-0.5 font-medium">
                          {formatDueDate(assignment.assignment_start_date)} → {assignment.assignment_end_date ? formatDueDate(assignment.assignment_end_date) : "No end date"}
                        </span>
                      </div>

                      {/* Pace Indicator */}
                      <div className="flex flex-col text-xs min-w-[80px]">
                        <span className="font-semibold text-[#475569]">Pace</span>
                        <span className={`mt-0.5 font-bold ${pace === "Good pace"
                          ? "text-green-600"
                          : pace === "Slow pace"
                            ? "text-amber-600"
                            : pace === "Overdue"
                              ? "text-red-600"
                              : "text-slate-500"
                          }`}>
                          {pace}
                        </span>
                      </div>
                    </div>

                    {/* Right: Status/Countdown Badge & Chevron */}
                    <div className="flex shrink-0 items-center gap-4">
                      <span
                        className={`hidden rounded-full px-3 py-1 text-xs font-semibold sm:inline-block ${isOverdue
                          ? "bg-red-50 text-red-600"
                          : isDueToday
                            ? "bg-amber-50 text-amber-700"
                            : "bg-blue-50 text-[#246bfd]"
                          }`}
                      >
                        {countdown}
                      </span>

                      <Icon
                        name="chevron-right"
                        className="h-4 w-4 text-[#9aa3b1] transition group-hover:translate-x-0.5 group-hover:text-[#246bfd]"
                      />
                    </div>
                  </button>
                );
              })
            )}</div>
        </section>

        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-1">


          <section className="rounded-[20px] bg-zinc-950 p-6 text-white">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#da2121]">
                  Today&apos;s attendance
                </p>
                
              </div>
              <Icon name="clock" className="h-6 w-6 shrink-0 text-[#ffffff]" />
            </div>

            <div className="my-6 flex items-center justify-between gap-4">
              {/* Left: Date and live time */}
              <div className="min-w-0">
                <div className="mb-2 text-xs font-medium text-[#ffffff]">
                  {dateDisplay || "Loading date..."}
                </div>

                <div className="text-[34px] font-extrabold leading-none">
                  {timeDisplay}
                </div>
              </div>

              {/* Right: Clock-in, clock-out, and status */}
              <div className="flex shrink-0 flex-col items-end gap-2">
                <div className="text-right text-xs text-[#ffffff]">
                  <p>
                    In:{" "}
                    {todayAttendance?.check_in_at
                      ? formatAttendanceTime(todayAttendance.check_in_at)
                      : "--:--"}
                  </p>
                  <p className="mt-1">
                    Out:{" "}
                    {todayAttendance?.check_out_at
                      ? formatAttendanceTime(todayAttendance.check_out_at)
                      : "--:--"}
                  </p>
                </div>

                <span
                  className={`rounded-full px-3 py-1.5 text-xs font-bold ${attendanceLoading || attendanceError
                    ? "bg-[#ffa8ac] text-[#9ba9c7]"
                    : attendanceSubmitted
                      ? "bg-[#000000] text-[#5ee5b5]"
                      : hasClockedIn
                        ? "bg-[#000000] text-[#ffaa00]"
                        : "bg-[#d4d4d4] text-[#000000]"
                    }`}
                >
                  {attendanceLoading
                    ? "Loading..."
                    : attendanceError
                      ? "Unavailable"
                      : attendanceSubmitted
                        ? "Submitted"
                        : hasClockedIn
                          ? "Working"
                          : "Not submitted"}
                </span>
              </div>
            </div>



            <button
              type="button"
              onClick={() => onNavigate("Attendance")}
              disabled={attendanceLoading || attendanceError}
              className="mt-5 h-11 w-full rounded-xl bg-[#ffffff] text-sm font-bold text-[#da2121] disabled:bg-[#203052] disabled:text-[#7fa5a0]"
            >
              {attendanceLoading
                ? "Loading..."
                : attendanceError
                  ? "Retry by refreshing"
                  : attendanceSubmitted
                    ? "Attendance submitted"
                    : hasClockedIn
                      ? "Continue to clock out"
                      : "Go to Attendance"}
            </button>
          </section>



          <section className="rounded-[20px] border border-[#e1e5eb] bg-white p-6">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8b94a5]">
              Time off
            </p>
            <h2 className="mt-2 text-[17px] font-extrabold">Plan your leave</h2>
            <div className="mt-5 flex items-center justify-between rounded-xl bg-[#f5f7fa] px-4 py-3">
              <span className="text-xs font-semibold text-[#7e8797]">
                Annual balance
              </span>
              <span className="text-sm font-extrabold">
                {leaveBalanceLoading
                  ? "Loading..."
                  : `${(annualLeaveBalance ?? 0).toFixed(2)} days`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("Leave Requests")}
              className="mt-4 h-11 w-full rounded-xl border border-[#dce2e9] text-sm font-bold hover:border-[#246bfd] hover:text-[#246bfd]"
            >
              View leave requests
            </button>
            <button
              type="button"
              onClick={() => onNavigate("Leave Requests")}
              className="mt-3 h-11 w-full rounded-xl bg-zinc-950 text-sm font-bold text-white hover:bg-[#da2121]"
            >
              Apply for leave
            </button>
          </section>
        </div>
      </div>

      {/* <section className="mt-5 grid gap-5 sm:grid-cols-3">
        {[
          ["6", "Open assignments", "+2 this week", "#246bfd"],
          ["84%", "Average progress", "+6% from May", "#2bab7f"],
          ["128h", "Project hours", "June total", "#e6971c"],
        ].map(([value, label, note, color]) => (
          <div
            key={label}
            className="flex items-center justify-between rounded-[18px] border border-[#e1e5eb] bg-white px-5 py-4"
          >
            <div>
              <p className="text-[24px] font-extrabold" style={{ color }}>
                {value}
              </p>
              <p className="mt-0.5 text-xs font-bold text-[#4e596c]">{label}</p>
            </div>
            <p className="rounded-lg bg-[#f5f7fa] px-2.5 py-1.5 text-[10px] text-[#8a93a3]">
              {note}
            </p>
          </div>
        ))}
      </section> */}

    </>
  )
}
