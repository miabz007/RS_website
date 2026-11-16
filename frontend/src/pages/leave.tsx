
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Icon } from "../components/Icon";
import {
    leaveApi,
    type LeaveBalance,
    type LeaveType,
    type LeaveRequest,
    type AnnualLeaveScheduleEntry,
} from "../services/leaveApi";
type LeaveUser = {
    user_id: number;
    username: string;
    role: "ADMIN" | "HR" | "BIM_LEADER" | "BIM_MEMBER";
    employee_id: number;
    first_name: string;
    last_name: string;
};

type LeaveProps = {
    currentUser: LeaveUser;
};

type EmployeeOption = {
    employee_id: number;
    first_name: string;
    last_name: string;
};

function getMinimumLeaveDate() {
    const date = new Date();
    date.setDate(date.getDate() + 7);

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

export default function Leave({ currentUser }: LeaveProps) {
    const canManage = ["ADMIN", "HR"].includes(currentUser.role);

    const [year, setYear] = useState(new Date().getFullYear());
    const [balances, setBalances] = useState<LeaveBalance[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    const [scheduleOpen, setScheduleOpen] = useState(false);
    const [scheduleLoading, setScheduleLoading] = useState(false);
    const [scheduleError, setScheduleError] = useState("");
    const [scheduleEntries, setScheduleEntries] =
        useState<AnnualLeaveScheduleEntry[]>([]);
    const [scheduleMonth, setScheduleMonth] = useState(
        () => new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    );
    const [selectedScheduleDate, setSelectedScheduleDate] = useState(
        () => {
            const now = new Date();
            return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
        }
    );

    const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([]);
    const [myRequests, setMyRequests] = useState<LeaveRequest[]>([]);
    const [requestStatusFilter, setRequestStatusFilter] = useState("PENDING");

    const [reviewingRequest, setReviewingRequest] =
        useState<LeaveRequest | null>(null);

    const [reviewStatus, setReviewStatus] =
        useState<"APPROVED" | "REJECTED">("APPROVED");

    const [reviewComment, setReviewComment] = useState("");
    const [reviewSaving, setReviewSaving] = useState(false);
    const [requestsLoading, setRequestsLoading] = useState(true);
    const [requestSaving, setRequestSaving] = useState(false);

    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [leaveTypeId, setLeaveTypeId] = useState("");
    const [reason, setReason] = useState("");
    const [halfDay, setHalfDay] = useState(false);
    const [attachment, setAttachment] = useState<File | null>(null);

    const [requestModalOpen, setRequestModalOpen] = useState(false);
    const [editingRequest, setEditingRequest] = useState<LeaveRequest | null>(null);

    const [showLeaveDetails, setShowLeaveDetails] = useState(false);

    const [selectedEmployeeId, setSelectedEmployeeId] = useState(
        String(currentUser.employee_id)
    );

    const [editingBalance, setEditingBalance] =
        useState<LeaveBalance | null>(null);

    const [entitlement, setEntitlement] = useState("0");
    const [adjustment, setAdjustment] = useState("0");

    const minLeaveDate = getMinimumLeaveDate();

    const loadBalances = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            const result = canManage
                ? await leaveApi.getAllBalances(year)
                : await leaveApi.getMyBalances(year);

            setBalances(result);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to load leave balances."
            );
        } finally {
            setLoading(false);
        }
    }, [canManage, year]);

    useEffect(() => {
        void loadBalances();
    }, [loadBalances]);

    const loadLeaveRequests = useCallback(async () => {
        setRequestsLoading(true);

        try {
            const [types, requests] = await Promise.all([
                leaveApi.getLeaveTypes(),
                canManage
                    ? leaveApi.getAllRequests()
                    : leaveApi.getMyRequests(),
            ]);

            setLeaveTypes(types);
            setMyRequests(requests);

            if (types.length > 0) {
                setLeaveTypeId((current) =>
                    current || String(types[0].leave_type_id)
                );
            }
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to load leave requests."
            );
        } finally {
            setRequestsLoading(false);
        }
    }, [canManage]);

    const filteredRequests = useMemo(() => {
        if (!canManage || requestStatusFilter === "ALL") {
            return myRequests;
        }

        return myRequests.filter(
            (request) => request.request_status === requestStatusFilter
        );
    }, [myRequests, canManage, requestStatusFilter]);

    function openReviewModal(
        request: LeaveRequest,
        status: "APPROVED" | "REJECTED"
    ) {
        if (request.request_status !== "PENDING") return;

        setReviewingRequest(request);
        setReviewStatus(status);
        setReviewComment("");
        setError("");
        setNotice("");
    }

    async function handleReviewRequest(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (!reviewingRequest) return;

        setReviewSaving(true);
        setError("");
        setNotice("");

        try {
            await leaveApi.reviewRequest(
                reviewingRequest.leave_request_id,
                reviewStatus,
                reviewComment.trim()
            );

            setNotice(
                reviewStatus === "APPROVED"
                    ? "Leave request approved successfully."
                    : "Leave request rejected successfully."
            );

            setReviewingRequest(null);
            setReviewComment("");

            await Promise.all([
                loadLeaveRequests(),
                loadBalances(),
            ]);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to review leave request."
            );
        } finally {
            setReviewSaving(false);
        }
    }

    useEffect(() => {
        void loadLeaveRequests();
    }, [loadLeaveRequests]);

    const employees = useMemo<EmployeeOption[]>(() => {
        if (!canManage) return [];

        const uniqueEmployees = new Map<number, EmployeeOption>();

        balances.forEach((balance) => {
            if (
                balance.employee_id !== undefined &&
                !uniqueEmployees.has(balance.employee_id)
            ) {
                uniqueEmployees.set(balance.employee_id, {
                    employee_id: balance.employee_id,
                    first_name: balance.first_name ?? "",
                    last_name: balance.last_name ?? "",
                });
            }
        });

        return Array.from(uniqueEmployees.values()).sort((a, b) =>
            `${a.first_name} ${a.last_name}`.localeCompare(
                `${b.first_name} ${b.last_name}`
            )
        );
    }, [balances, canManage]);

    useEffect(() => {
        if (
            canManage &&
            employees.length > 0 &&
            !employees.some(
                (employee) =>
                    String(employee.employee_id) === selectedEmployeeId
            )
        ) {
            setSelectedEmployeeId(String(employees[0].employee_id));
        }
    }, [canManage, employees, selectedEmployeeId]);

    const displayedBalances = useMemo(() => {
        if (!canManage) return balances;

        return balances.filter(
            (balance) =>
                String(balance.employee_id) === selectedEmployeeId
        );
    }, [balances, canManage, selectedEmployeeId]);

    const selectedEmployee = employees.find(
        (employee) =>
            String(employee.employee_id) === selectedEmployeeId
    );

    const totalRemaining = displayedBalances.reduce(
        (total, balance) => total + Number(balance.remaining || 0),
        0
    );

    const totalTaken = displayedBalances.reduce(
        (total, balance) => total + Number(balance.taken || 0),
        0
    );

    function openEditor(balance: LeaveBalance) {
        setEditingBalance(balance);
        setEntitlement(String(balance.entitlement ?? 0));
        setAdjustment(String(balance.adjustment ?? 0));
        setError("");
        setNotice("");
    }



    async function handleSaveBalance(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (!editingBalance?.employee_id) return;

        const entitlementValue = Number(entitlement);
        const adjustmentValue = Number(adjustment);

        if (
            !Number.isFinite(entitlementValue) ||
            entitlementValue < 0
        ) {
            setError("Entitlement must be a valid number greater than or equal to zero.");
            return;
        }

        if (!Number.isFinite(adjustmentValue)) {
            setError("Adjustment must be a valid number.");
            return;
        }

        setSaving(true);
        setError("");
        setNotice("");

        try {
            await leaveApi.saveBalance(
                editingBalance.employee_id,
                editingBalance.leave_type_id,
                year,
                {
                    entitlement: entitlementValue,
                    adjustment: adjustmentValue,
                }
            );

            setEditingBalance(null);
            setNotice("Leave balance updated successfully.");
            await loadBalances();
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to save leave balance."
            );
        } finally {
            setSaving(false);
        }
    }

    function resetRequestForm() {
        setStartDate("");
        setEndDate("");
        setLeaveTypeId(
            leaveTypes.length > 0
                ? String(leaveTypes[0].leave_type_id)
                : ""
        );
        setReason("");
        setHalfDay(false);
        setAttachment(null);

        const fileInput = document.getElementById(
            "leave-attachment"
        ) as HTMLInputElement | null;

        if (fileInput) fileInput.value = "";
    }

    function openNewRequest() {
        setEditingRequest(null);
        resetRequestForm();
        setError("");
        setNotice("");
        setRequestModalOpen(true);
    }

    function openEditRequest(request: LeaveRequest) {
        if (request.request_status !== "PENDING") return;

        setEditingRequest(request);
        setStartDate(request.start_date);
        setEndDate(request.end_date);
        setLeaveTypeId(String(request.leave_type_id));
        setReason(request.reason ?? "");
        setHalfDay(request.half_day);
        setAttachment(null);

        setError("");
        setNotice("");
        setRequestModalOpen(true);
    }

    function closeRequestModal() {
        if (requestSaving) return;

        setRequestModalOpen(false);
        setEditingRequest(null);
        resetRequestForm();
    }

    async function handleSubmitRequest(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (!startDate || !endDate || !leaveTypeId || !reason.trim()) {
            setError("Please complete all required fields.");
            return;
        }

        if (startDate < minLeaveDate) {
            setError("Leave applications must be submitted at least 7 calendar days in advance.");
            return;
        }

        if (startDate > endDate) {
            setError("End date cannot be earlier than start date.");
            return;
        }

        if (halfDay && startDate !== endDate) {
            setError("A half-day request must use the same start and end date.");
            return;
        }

        if (attachment && attachment.size > 10 * 1024 * 1024) {
            setError("Attachment must not exceed 10 MB.");
            return;
        }

        setRequestSaving(true);
        setError("");
        setNotice("");

        try {
            const requestData = {
                start_date: startDate,
                end_date: endDate,
                leave_type_id: Number(leaveTypeId),
                reason: reason.trim(),
                half_day: halfDay,
                attachment,
            };

            if (editingRequest) {
                await leaveApi.updateRequest(
                    editingRequest.leave_request_id,
                    requestData
                );

                setNotice("Leave request updated successfully.");
            } else {
                await leaveApi.createRequest(requestData);

                setNotice("Leave request submitted successfully.");
            }

            setRequestModalOpen(false);
            setEditingRequest(null);
            resetRequestForm();

            await loadLeaveRequests();
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to save leave request."
            );
        } finally {
            setRequestSaving(false);
        }
    }

    function closeEditor() {
        if (!saving) {
            setEditingBalance(null);
        }
    }

    function formatScheduleDate(date: Date): string {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    useEffect(() => {
        if (!scheduleOpen || !canManage) return;

        let cancelled = false;

        async function loadSchedule() {
            setScheduleLoading(true);
            setScheduleError("");

            try {
                const entries = await leaveApi.getAnnualLeaveSchedule(
                    scheduleMonth.getFullYear(),
                    scheduleMonth.getMonth() + 1
                );

                if (!cancelled) {
                    setScheduleEntries(entries);
                }
            } catch (err) {
                if (!cancelled) {
                    setScheduleError(
                        err instanceof Error
                            ? err.message
                            : "Unable to load annual leave schedule."
                    );
                }
            } finally {
                if (!cancelled) {
                    setScheduleLoading(false);
                }
            }
        }

        loadSchedule();

        return () => {
            cancelled = true;
        };
    }, [scheduleOpen, scheduleMonth, canManage]);

    const calendarDays = useMemo(() => {
        const year = scheduleMonth.getFullYear();
        const month = scheduleMonth.getMonth();

        const firstDay = new Date(year, month, 1);
        const mondayOffset = (firstDay.getDay() + 6) % 7;

        return Array.from({ length: 42 }, (_, index) =>
            new Date(year, month, index - mondayOffset + 1)
        );
    }, [scheduleMonth]);

    const selectedDayEntries = useMemo(
        () => scheduleEntries.filter(
            (entry) => entry.leave_date === selectedScheduleDate
        ),
        [scheduleEntries, selectedScheduleDate]
    );

    function changeScheduleMonth(offset: number) {
        const nextMonth = new Date(
            scheduleMonth.getFullYear(),
            scheduleMonth.getMonth() + offset,
            1
        );

        setScheduleMonth(nextMonth);
        setSelectedScheduleDate(formatScheduleDate(nextMonth));
    }

    return (
        <div className="space-y-7">
            {/* Page heading */}
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                    <h2 className="text-[30px] font-extrabold tracking-[-0.045em] text-[#111a2c] sm:text-[36px]">
                        Leave Management
                    </h2>
                    <p className="mt-2 text-sm text-[#7a8495]">
                        {canManage
                            ? "Review employee leave entitlements and balances."
                            : "View your leave entitlements and remaining balance."}
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    <select
                        value={year}
                        onChange={(event) => setYear(Number(event.target.value))}
                        className="rounded-xl border border-[#e1e5eb] bg-white px-4 py-3 text-sm font-semibold text-[#172033] outline-none focus:border-[#246bfd]"
                    >
                        {[year - 1, year, year + 1].map((item) => (
                            <option key={item} value={item}>
                                {item}
                            </option>
                        ))}
                    </select>

                    <button
                        type="button"
                        onClick={() => void loadBalances()}
                        disabled={loading}
                        className="flex items-center gap-2 rounded-xl border border-[#e1e5eb] bg-white px-4 py-3 text-sm font-semibold text-[#172033] transition hover:bg-[#f8f9fb] disabled:opacity-50"
                    >
                        <Icon name="refresh" className="h-4 w-4" />
                        Refresh
                    </button>
                </div>
            </div>

            {/* Messages */}
            {error && (
                <div
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                >
                    {error}
                </div>
            )}

            {notice && (
                <div
                    role="status"
                    className="rounded-xl border border-[#b8ead9] bg-[#edf9f5] px-4 py-3 text-sm text-[#167b5c]"
                >
                    {notice}
                </div>
            )}

            {/* HR/Admin employee selector */}
            {canManage && (
                <section className="rounded-[20px] border border-[#e1e5eb] bg-white p-5">
                    <label
                        htmlFor="leave-employee"
                        className="mb-2 block text-sm font-bold text-[#172033]"
                    >
                        Select employee
                    </label>

                    <select
                        id="leave-employee"
                        value={selectedEmployeeId}
                        onChange={(event) =>
                            setSelectedEmployeeId(event.target.value)
                        }
                        className="w-full max-w-md rounded-xl border border-[#dfe4ec] bg-white px-4 py-3 text-sm outline-none focus:border-[#246bfd]"
                    >
                        {employees.map((employee) => (
                            <option
                                key={employee.employee_id}
                                value={String(employee.employee_id)}
                            >
                                {employee.first_name} {employee.last_name} (ID: {employee.employee_id})
                            </option>
                        ))}
                    </select>

                    {selectedEmployee && (
                        <p className="mt-2 text-xs text-[#8b94a5]">
                            Managing leave balances for{" "}
                            {selectedEmployee.first_name} {selectedEmployee.last_name}
                        </p>
                    )}
                </section>
            )}

            {/* Summary cards */}
            <div className="grid gap-4 sm:grid-cols-2">
                {/* Total remaining - dark theme with expandable details */}
                <div className="overflow-hidden rounded-[20px] bg-zinc-950 text-white">
                    <button
                        type="button"
                        onClick={() => setShowLeaveDetails((current) => !current)}
                        aria-expanded={showLeaveDetails}
                        className="flex w-full items-center justify-between p-5 text-left transition hover:bg-white/5"
                    >
                        <div>
                            <p className="text-sm font-semibold text-[#da2121]">
                                Total remaining
                            </p>
                            <p className="mt-4 text-3xl font-extrabold tracking-tight">
                                {totalRemaining.toFixed(2)}
                                <span className="ml-2 text-sm font-semibold text-white/50">
                                    days
                                </span>
                            </p>
                            <p className="mt-2 text-xs text-white/50">
                                {showLeaveDetails ? "Hide leave details" : "View leave details"}
                            </p>
                        </div>

                        <div className="flex items-center gap-3">
                            <div className="grid h-11 w-11 place-items-center rounded-xl bg-white/10 text-white">
                                <Icon name="calendar" className="h-5 w-5" />
                            </div>

                        </div>
                    </button>

                </div>

                {/* Total taken */}
                <div className="rounded-[20px] border border-[#e1e5eb] bg-white p-5">
                    <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold text-[#7a8495]">
                            Total taken
                        </p>
                        <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#fff5e9] text-[#d78a27]">
                            <Icon name="clock" className="h-5 w-5" />
                        </div>
                    </div>

                    <p className="mt-4 text-3xl font-extrabold tracking-tight text-[#3d0e10]">
                        {totalTaken.toFixed(2)}
                        <span className="ml-2 text-sm font-semibold text-[#8b94a5]">
                            days
                        </span>
                    </p>
                </div>
            </div>


            {/* Leave balance table */}
            <section className="overflow-hidden rounded-[20px] border border-[#e1e5eb] bg-white">
                <div className="flex flex-col justify-between gap-2 border-b border-[#edf0f4] px-5 py-5 sm:flex-row sm:items-center">
                    <div>
                        <h3 className="text-base font-extrabold text-[#172033]">
                            Leave balances
                        </h3>
                        <p className="mt-1 text-xs text-[#8b94a5]">
                            Entitlement, adjustments and approved leave taken for {year}.
                        </p>
                    </div>

                    {canManage && (
                        <span className="text-xs font-semibold text-[#246bfd]">
                            HR / Admin management
                        </span>
                    )}
                </div>

                {loading ? (
                    <div className="px-5 py-14 text-center">
                        <div className="mx-auto mb-3 h-7 w-7 animate-spin rounded-full border-4 border-[#dfe4ec] border-t-[#246bfd]" />
                        <p className="text-sm text-[#7a8495]">
                            Loading leave balances...
                        </p>
                    </div>
                ) : displayedBalances.length === 0 ? (
                    <div className="px-5 py-14 text-center">
                        <p className="text-sm font-semibold text-[#172033]">
                            No leave balances found
                        </p>
                        <p className="mt-2 text-xs text-[#8b94a5]">
                            {canManage
                                ? "There are no leave records for this employee and year."
                                : "Please contact HR if you believe your leave entitlement is missing."}
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[720px] text-left">
                            <thead className="bg-[#f8f9fb]">
                                <tr className="text-[11px] font-bold uppercase tracking-wider text-[#8b94a5]">
                                    <th className="px-5 py-4">Leave type</th>
                                    <th className="px-5 py-4 text-right">Entitlement</th>
                                    <th className="px-5 py-4 text-right">Adjustment</th>
                                    <th className="px-5 py-4 text-right">Taken</th>
                                    <th className="px-5 py-4 text-right">Remaining</th>
                                    {canManage && (
                                        <th className="px-5 py-4 text-right">Action</th>
                                    )}
                                </tr>
                            </thead>

                            <tbody className="divide-y divide-[#edf0f4]">
                                {displayedBalances.map((balance) => (
                                    <tr
                                        key={balance.leave_type_id}
                                        className="text-sm transition hover:bg-[#fafbfc]"
                                    >
                                        <td className="px-5 py-4">
                                            <p className="font-bold text-[#172033]">
                                                {balance.leave_type_name}
                                            </p>
                                            <p className="mt-1 text-xs text-[#8b94a5]">
                                                {balance.is_paid ? "Paid leave" : "Unpaid leave"}
                                            </p>
                                        </td>

                                        <td className="px-5 py-4 text-right font-semibold text-[#172033]">
                                            {Number(balance.entitlement).toFixed(2)}
                                        </td>

                                        <td className="px-5 py-4 text-right text-[#7a8495]">
                                            {Number(balance.adjustment).toFixed(2)}
                                        </td>

                                        <td className="px-5 py-4 text-right text-[#7a8495]">
                                            {Number(balance.taken).toFixed(2)}
                                        </td>

                                        <td className="px-5 py-4 text-right">
                                            <span className="font-extrabold text-[#167b5c]">
                                                {Number(balance.remaining).toFixed(2)}
                                            </span>
                                        </td>

                                        {canManage && (
                                            <td className="px-5 py-4 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => openEditor(balance)}
                                                    className="rounded-lg border border-[#dfe4ec] px-3 py-2 text-xs font-bold text-[#246bfd] transition hover:bg-[#edf3ff]"
                                                >
                                                    Edit balance
                                                </button>
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            <div className="relative my-4 flex items-center justify-between gap-4 py-2">
                <h2 className="text-[30px] font-extrabold tracking-[-0.045em] text-black sm:text-[24px]">
                    {canManage ? "All Leave Requests" : "My Leave Requests"}
                </h2>

                {canManage && (
                    <button
                        type="button"
                        onClick={() => setScheduleOpen(true)}
                        className="shrink-0 rounded-xl border border-blue-500 bg-blue-500/10 px-4 py-2.5 text-sm font-bold text-blue-500 transition hover:bg-blue-500/20"
                    >
                        <span className="mr-2">▦</span>
                        Annual Leave Schedule
                    </button>
                )}
            </div>
            {/* My leave requests */}
            <section className="overflow-hidden rounded-[20px] border border-[#da2121]/30 bg-zinc-950 text-zinc-100 shadow-[0_8px_30px_rgba(0,0,0,0.45)]">
                <div className="flex flex-col justify-between gap-4 border-b border-zinc-800/80 px-6 py-5 sm:flex-row sm:items-center">
                    <div>
                        <p className="mt-1 text-xs text-zinc-400">
                            {canManage
                                ? "Review and manage leave applications submitted by all employees."
                                : "Your submitted leave applications and their status."}
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {canManage && (
                            <select
                                value={requestStatusFilter}
                                onChange={(event) =>
                                    setRequestStatusFilter(event.target.value)
                                }
                                className="rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-xs font-semibold text-zinc-200 outline-none transition focus:border-[#da2121]/70 focus:ring-2 focus:ring-[#da2121]/15"
                            >
                                <option value="PENDING" className="bg-zinc-950 text-zinc-100">Pending</option>
                                <option value="ALL" className="bg-zinc-950 text-zinc-100">All statuses</option>
                                <option value="APPROVED" className="bg-zinc-950 text-zinc-100">Approved</option>
                                <option value="REJECTED" className="bg-zinc-950 text-zinc-100">Rejected</option>
                                <option value="CANCELLED" className="bg-zinc-950 text-zinc-100">Cancelled</option>
                            </select>
                        )}

                        <button
                            type="button"
                            onClick={() => void loadLeaveRequests()}
                            disabled={requestsLoading}
                            className="rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-xs font-semibold text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-800 hover:text-white disabled:opacity-50"
                        >
                            Refresh
                        </button>

                        {!canManage && (
                            <button
                                type="button"
                                onClick={openNewRequest}
                                className="rounded-xl bg-[#da2121] px-4 py-2 text-xs font-bold text-white shadow-sm shadow-[#da2121]/20 transition hover:bg-[#b91c1c]"
                            >
                                + Apply for Leave
                            </button>
                        )}
                    </div>
                </div>

                {requestsLoading ? (
                    <div className="px-5 py-12 text-center text-sm text-zinc-400">
                        Loading leave requests...
                    </div>
                ) : filteredRequests.length === 0 ? (
                    <div className="px-5 py-12 text-center">
                        <p className="text-sm font-semibold text-zinc-200">
                            {canManage
                                ? "No leave requests found"
                                : "No leave requests yet"}
                        </p>
                        <p className="mt-1 text-xs text-zinc-500">
                            {canManage
                                ? "There are no requests matching this status filter."
                                : "Your submitted applications will appear here."}
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[900px] border-collapse text-left">
                            <thead className="border-b border-zinc-800/80 bg-zinc-900/50">
                                <tr className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                                    {canManage && (
                                        <th className="px-6 py-4">Employee</th>
                                    )}
                                    <th className="px-6 py-4">Leave type</th>
                                    <th className="px-6 py-4">Dates</th>
                                    <th className="px-6 py-4 text-right">Days</th>
                                    <th className="px-6 py-4">Attachment</th>
                                    <th className="px-6 py-4">Status</th>
                                    <th className="px-6 py-4 text-right">
                                        {canManage ? "Review" : "Action"}
                                    </th>
                                </tr>
                            </thead>

                            <tbody className="divide-y divide-zinc-800/80">
                                {filteredRequests.map((request) => (
                                    <tr key={request.leave_request_id} className="text-sm transition-colors hover:bg-zinc-900/60">
                                        {canManage && (
                                            <td className="px-6 py-4">
                                                <p className="font-semibold text-zinc-100">
                                                    {request.first_name} {request.last_name}
                                                </p>
                                                <p className="mt-1 text-xs text-zinc-400">
                                                    Employee ID: {request.employee_id}
                                                </p>
                                            </td>
                                        )}
                                        <td className="px-6 py-4">
                                            <p className="font-semibold text-zinc-100">
                                                {request.leave_type_name}
                                            </p>
                                            {request.half_day && (
                                                <span className="mt-0.5 inline-block text-[11px] font-medium text-zinc-400">
                                                    Half day
                                                </span>
                                            )}
                                        </td>

                                        <td className="px-6 py-4 font-medium text-zinc-300">
                                            {request.start_date}
                                            {request.start_date !== request.end_date && (
                                                <span className="text-zinc-500"> – {request.end_date}</span>
                                            )}
                                        </td>

                                        <td className="px-6 py-4 text-right font-semibold text-zinc-200">
                                            {Number(request.total_days).toFixed(2)}
                                        </td>

                                        <td className="px-6 py-4 text-xs text-zinc-400">
                                            {request.attachment_file_name || "—"}
                                        </td>

                                        <td className="px-6 py-4">
                                            <span
                                                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${request.request_status === "APPROVED"
                                                        ? "border border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                                                        : request.request_status === "REJECTED"
                                                            ? "border border-[#da2121]/30 bg-[#da2121]/10 text-[#ff5c5c]"
                                                            : request.request_status === "CANCELLED"
                                                                ? "border border-zinc-700/40 bg-zinc-800/50 text-zinc-400"
                                                                : "border border-amber-500/20 bg-amber-500/10 text-amber-400"
                                                    }`}
                                            >
                                                {request.request_status}
                                            </span>
                                        </td>

                                        <td className="px-6 py-4 text-right">
                                            {canManage ? (
                                                request.request_status === "PENDING" ? (
                                                    <div className="flex justify-end gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => openReviewModal(request, "APPROVED")}
                                                            className="rounded-xl border border-[#da2121]/40 bg-[#da2121]/[0.06] px-4 py-2 text-xs font-bold text-[#ffffff] transition hover:border-[#da2121] hover:bg-[#da2121] hover:text-white"
                                                        >
                                                            View
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <span className="text-xs text-zinc-500">
                                                        Reviewed
                                                    </span>
                                                )
                                            ) : (
                                                request.request_status === "PENDING" && (
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditRequest(request)}
                                                        className="rounded-xl border border-zinc-700 bg-zinc-900/70 px-3 py-2 text-xs font-bold text-[#ff5c5c] transition hover:border-[#da2121]/60 hover:bg-[#da2121]/10"
                                                    >
                                                        Edit
                                                    </button>
                                                )
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {/* Admin / HR Review Modal */}
            {reviewingRequest && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget && !reviewSaving) {
                            setReviewingRequest(null);
                        }
                    }}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="review-leave-title"
                        className="w-full max-w-lg rounded-[22px] border border-slate-800 bg-slate-900 p-6 text-slate-100 shadow-2xl sm:p-8"
                    >
                        <div className="mb-6">
                            <p className="text-xs font-bold tracking-widest text-blue-400">
                                LEAVE APPLICATION REVIEW
                            </p>

                            <h3
                                id="review-leave-title"
                                className="mt-2 text-xl font-extrabold text-white"
                            >
                                {reviewingRequest.first_name} {reviewingRequest.last_name}
                            </h3>

                            <p className="mt-1 text-sm text-slate-400">
                                {reviewingRequest.leave_type_name}
                            </p>

                            {/* Highly noticeable Date & Duration Highlight Badge */}
                            <div className="mt-3 inline-flex flex-wrap items-center gap-2 rounded-xl border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-sm font-bold text-blue-300">
                                <span>📅 {reviewingRequest.start_date} {reviewingRequest.start_date !== reviewingRequest.end_date && `– ${reviewingRequest.end_date}`}</span>
                                <span className="text-blue-400/60">•</span>
                                <span>⏱️ {Number(reviewingRequest.total_days).toFixed(2)} days</span>
                            </div>
                        </div>

                        <div className="mb-5 rounded-xl border border-slate-800 bg-slate-800/40 p-4">
                            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                                Employee's reason
                            </p>
                            <p className="mt-2 whitespace-pre-wrap text-sm text-slate-200">
                                {reviewingRequest.reason}
                            </p>
                        </div>

                        <div className="space-y-5">
                            <div>
                                <label
                                    htmlFor="review-comment"
                                    className="mb-2 block text-sm font-semibold text-slate-200"
                                >
                                    Review comment
                                    <span className="ml-1 font-normal text-slate-400">
                                        (optional)
                                    </span>
                                </label>

                                <textarea
                                    id="review-comment"
                                    rows={3}
                                    maxLength={5000}
                                    value={reviewComment}
                                    onChange={(event) =>
                                        setReviewComment(event.target.value)
                                    }
                                    placeholder="Add a comment for the employee..."
                                    className="w-full rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-3 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-blue-500 transition-colors"
                                />
                            </div>

                            <div className="mb-5">
                                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                                    Supporting Document
                                </p>

                                {reviewingRequest && (
                                    <div
                                        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/1 backdrop-blur-sm p-4"
                                        onMouseDown={(event) => {
                                            if (event.target === event.currentTarget && !reviewSaving) {
                                                setReviewingRequest(null);
                                            }
                                        }}
                                    >
                                        <section
                                            role="dialog"
                                            aria-modal="true"
                                            aria-labelledby="review-leave-title"
                                            className="w-full max-w-lg rounded-[22px] border border-slate-800 bg-slate-900 p-6 text-slate-100 shadow-2xl sm:p-8"
                                        >
                                            {/* Helper function to format date with day */}
                                            {(() => {
                                                const formatDateWithDay = (dateStr) => {
                                                    if (!dateStr) return "";
                                                    const date = new Date(dateStr);
                                                    if (isNaN(date.getTime())) return dateStr; // Fallback if string isn't standard ISO
                                                    const weekday = date.toLocaleDateString('en-US', { weekday: 'short' });
                                                    return `${weekday}, ${dateStr}`;
                                                };

                                                const formattedStart = formatDateWithDay(reviewingRequest.start_date);
                                                const formattedEnd = reviewingRequest.start_date !== reviewingRequest.end_date
                                                    ? formatDateWithDay(reviewingRequest.end_date)
                                                    : null;

                                                return (
                                                    <div className="mb-6">
                                                        <p className="text-xs font-bold tracking-widest text-blue-400">
                                                            LEAVE APPLICATION REVIEW
                                                        </p>

                                                        <h3
                                                            id="review-leave-title"
                                                            className="mt-2 text-xl font-extrabold text-white"
                                                        >
                                                            {reviewingRequest.first_name} {reviewingRequest.last_name}
                                                        </h3>

                                                        <p className="mt-1 text-sm text-slate-400">
                                                            {reviewingRequest.leave_type_name}
                                                        </p>

                                                        {/* Highly noticeable Date & Duration Highlight Badge with Days */}
                                                        <div className="mt-3 inline-flex flex-wrap items-center gap-2 rounded-xl border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-sm font-bold text-blue-300">
                                                            <span>
                                                                📅 {formattedStart} {formattedEnd && `– ${formattedEnd}`}
                                                            </span>
                                                            <span className="text-blue-400/60">•</span>
                                                            <span>⏱️ {Number(reviewingRequest.total_days).toFixed(2)} days</span>
                                                        </div>
                                                    </div>
                                                );
                                            })()}

                                            <div className="mb-5 rounded-xl border border-slate-800 bg-slate-800/40 p-4">
                                                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                                                    Employee's reason
                                                </p>
                                                <p className="mt-2 whitespace-pre-wrap text-sm text-slate-200">
                                                    {reviewingRequest.reason}
                                                </p>
                                            </div>

                                            <div className="space-y-5">
                                                <div>
                                                    <label
                                                        htmlFor="review-comment"
                                                        className="mb-2 block text-sm font-semibold text-slate-200"
                                                    >
                                                        Review comment
                                                        <span className="ml-1 font-normal text-slate-400">
                                                            (optional)
                                                        </span>
                                                    </label>

                                                    <textarea
                                                        id="review-comment"
                                                        rows={3}
                                                        maxLength={5000}
                                                        value={reviewComment}
                                                        onChange={(event) =>
                                                            setReviewComment(event.target.value)
                                                        }
                                                        placeholder="Add a comment for the employee..."
                                                        className="w-full rounded-xl border border-slate-700 bg-slate-800/60 px-4 py-3 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-blue-500 transition-colors"
                                                    />
                                                </div>

                                                <div className="mb-5">
                                                    <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                                                        Supporting Document
                                                    </p>

                                                    {reviewingRequest.attachment_file_name ? (
                                                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700 bg-slate-800/40 p-4">
                                                            <div className="min-w-0">
                                                                <p className="truncate text-sm font-semibold text-slate-200">
                                                                    {reviewingRequest.attachment_file_name}
                                                                </p>
                                                                <p className="mt-1 text-xs text-slate-400">
                                                                    Supporting document
                                                                </p>
                                                            </div>

                                                            <a
                                                                href={leaveApi.getAttachmentUrl(
                                                                    reviewingRequest.leave_request_id
                                                                )}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="shrink-0 rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-blue-700 shadow-sm"
                                                            >
                                                                View Document ↗
                                                            </a>
                                                        </div>
                                                    ) : (
                                                        <p className="rounded-xl border border-slate-800 bg-slate-800/30 p-4 text-sm text-slate-400">
                                                            No supporting document attached.
                                                        </p>
                                                    )}
                                                </div>

                                                <div className="flex flex-col-reverse gap-3 border-t border-slate-800 pt-5 sm:flex-row sm:justify-end">
                                                    <button
                                                        type="button"
                                                        disabled={reviewSaving}
                                                        onClick={() => setReviewingRequest(null)}
                                                        className="rounded-xl border border-slate-700 bg-slate-800 px-5 py-3 text-sm font-bold text-slate-300 hover:bg-slate-700 hover:text-white disabled:opacity-50 transition"
                                                    >
                                                        Cancel
                                                    </button>

                                                    <button
                                                        type="button"
                                                        disabled={reviewSaving}
                                                        onClick={() => {
                                                            setReviewStatus("REJECTED");
                                                        }}
                                                        className="rounded-xl bg-rose-600 px-5 py-3 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-50 transition shadow-sm"
                                                    >
                                                        {reviewSaving && reviewStatus === "REJECTED" ? "Saving..." : "Reject Request"}
                                                    </button>

                                                    <button
                                                        type="button"
                                                        disabled={reviewSaving}
                                                        onClick={() => {
                                                            setReviewStatus("APPROVED");
                                                        }}
                                                        className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50 transition shadow-sm"
                                                    >
                                                        {reviewSaving && reviewStatus === "APPROVED" ? "Saving..." : "Approve Request"}
                                                    </button>
                                                </div>
                                            </div>
                                        </section>
                                    </div>
                                )}
                            </div>

                            <div className="flex flex-col-reverse gap-3 border-t border-slate-800 pt-5 sm:flex-row sm:justify-end">
                                <button
                                    type="button"
                                    disabled={reviewSaving}
                                    onClick={() => setReviewingRequest(null)}
                                    className="rounded-xl border border-slate-700 bg-slate-800 px-5 py-3 text-sm font-bold text-slate-300 hover:bg-slate-700 hover:text-white disabled:opacity-50 transition"
                                >
                                    Cancel
                                </button>

                                <button
                                    type="button"
                                    disabled={reviewSaving}
                                    onClick={() => {
                                        setReviewStatus("REJECTED");
                                        // Trigger your submit function or handle rejection here
                                    }}
                                    className="rounded-xl bg-rose-600 px-5 py-3 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-50 transition shadow-sm"
                                >
                                    {reviewSaving && reviewStatus === "REJECTED" ? "Saving..." : "Reject Request"}
                                </button>

                                <button
                                    type="button"
                                    disabled={reviewSaving}
                                    onClick={() => {
                                        setReviewStatus("APPROVED");
                                        // Trigger your submit function or handle approval here
                                    }}
                                    className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50 transition shadow-sm"
                                >
                                    {reviewSaving && reviewStatus === "APPROVED" ? "Saving..." : "Approve Request"}
                                </button>
                            </div>
                        </div>
                    </section>
                </div>
            )}

            {/* New leave request */}
            {/* New / Edit Leave Request Modal */}
            {requestModalOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1735]/60 p-4"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) {
                            closeRequestModal();
                        }
                    }}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="leave-request-modal-title"
                        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[22px] bg-white p-6 shadow-2xl sm:p-8"
                    >
                        {/* Modal heading */}
                        <div className="mb-6 flex items-start justify-between gap-4">
                            <div>
                                <p className="text-xs font-bold tracking-widest text-[#246bfd]">
                                    TIME OFF APPLICATION
                                </p>

                                <h3
                                    id="leave-request-modal-title"
                                    className="mt-2 text-xl font-extrabold text-[#172033]"
                                >
                                    {editingRequest
                                        ? "Edit leave application"
                                        : "Apply for leave"}
                                </h3>

                                <p className="mt-1 text-sm text-[#7a8495]">
                                    {editingRequest
                                        ? "Update your pending leave application."
                                        : "Submit a leave request for HR/Admin review."}
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={closeRequestModal}
                                disabled={requestSaving}
                                aria-label="Close"
                                className="rounded-lg p-2 text-[#7a8495] transition hover:bg-[#f2f5f9]"
                            >
                                <Icon name="x" className="h-5 w-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSubmitRequest} className="space-y-5">
                            {/* Dates */}
                            <div className="grid gap-5 sm:grid-cols-2">
                                <div>
                                    <label
                                        htmlFor="leave-start-date"
                                        className="mb-2 block text-sm font-semibold text-[#172033]"
                                    >
                                        Start date
                                    </label>

                                    <input
                                        id="leave-start-date"
                                        type="date"
                                        required
                                        min={minLeaveDate}
                                        value={startDate}
                                        onChange={(event) => {
                                            const value = event.target.value;
                                            setStartDate(value);

                                            if (endDate && endDate < value) {
                                                setEndDate(value);
                                            }
                                        }}
                                        className="w-full rounded-xl border border-[#dfe4ec] px-4 py-3 text-sm outline-none focus:border-[#246bfd]"
                                    />
                                    <p className="mt-1 text-xs text-[#8b94a5]">
                                        At least 7 calendar days in advance.
                                    </p>
                                </div>

                                <div>
                                    <label
                                        htmlFor="leave-end-date"
                                        className="mb-2 block text-sm font-semibold text-[#172033]"
                                    >
                                        End date
                                    </label>

                                    <input
                                        id="leave-end-date"
                                        type="date"
                                        required
                                        min={startDate || minLeaveDate}
                                        value={endDate}
                                        onChange={(event) =>
                                            setEndDate(event.target.value)
                                        }
                                        className="w-full rounded-xl border border-[#dfe4ec] px-4 py-3 text-sm outline-none focus:border-[#246bfd]"
                                    />
                                </div>
                            </div>

                            {/* Leave type */}
                            <div>
                                <label
                                    htmlFor="leave-type"
                                    className="mb-2 block text-sm font-semibold text-[#172033]"
                                >
                                    Leave type
                                </label>

                                <select
                                    id="leave-type"
                                    required
                                    value={leaveTypeId}
                                    onChange={(event) =>
                                        setLeaveTypeId(event.target.value)
                                    }
                                    disabled={leaveTypes.length === 0}
                                    className="w-full rounded-xl border border-[#dfe4ec] bg-white px-4 py-3 text-sm outline-none focus:border-[#246bfd] disabled:bg-[#f8f9fb]"
                                >
                                    {leaveTypes.length === 0 ? (
                                        <option value="">
                                            No leave types available
                                        </option>
                                    ) : (
                                        leaveTypes.map((type) => (
                                            <option
                                                key={type.leave_type_id}
                                                value={type.leave_type_id}
                                            >
                                                {type.leave_type_name}
                                            </option>
                                        ))
                                    )}
                                </select>
                            </div>

                            {/* Reason */}
                            <div>
                                <label
                                    htmlFor="leave-reason"
                                    className="mb-2 block text-sm font-semibold text-[#172033]"
                                >
                                    Reason
                                </label>

                                <textarea
                                    id="leave-reason"
                                    required
                                    maxLength={5000}
                                    rows={4}
                                    value={reason}
                                    onChange={(event) =>
                                        setReason(event.target.value)
                                    }
                                    placeholder="Please provide a reason for your leave..."
                                    className="w-full resize-y rounded-xl border border-[#dfe4ec] px-4 py-3 text-sm outline-none focus:border-[#246bfd]"
                                />

                                <p className="mt-1 text-right text-xs text-[#8b94a5]">
                                    {reason.length}/5000
                                </p>
                            </div>

                            {/* Half day */}
                            <div className="rounded-xl border border-[#e1e5eb] p-4">
                                <label className="flex cursor-pointer items-center gap-3">
                                    <input
                                        type="checkbox"
                                        checked={halfDay}
                                        onChange={(event) =>
                                            setHalfDay(event.target.checked)
                                        }
                                        className="h-4 w-4 accent-[#246bfd]"
                                    />

                                    <span className="text-sm font-semibold text-[#172033]">
                                        Half-day leave
                                    </span>
                                </label>

                                <p className="ml-7 mt-1 text-xs text-[#8b94a5]">
                                    Start and end dates must be the same.
                                </p>
                            </div>

                            {/* Attachment */}
                            <div>
                                <label
                                    htmlFor="leave-attachment"
                                    className="mb-2 block text-sm font-semibold text-[#172033]"
                                >
                                    Attachment{" "}
                                    <span className="font-normal text-[#8b94a5]">
                                        (optional)
                                    </span>
                                </label>

                                {editingRequest?.attachment_file_name && (
                                    <p className="mb-2 text-xs text-[#536078]">
                                        Current attachment:{" "}
                                        <span className="font-semibold">
                                            {editingRequest.attachment_file_name}
                                        </span>
                                    </p>
                                )}

                                <input
                                    id="leave-attachment"
                                    type="file"
                                    accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
                                    onChange={(event) =>
                                        setAttachment(
                                            event.target.files?.[0] ?? null
                                        )
                                    }
                                    className="block w-full rounded-xl border border-[#dfe4ec] bg-white text-sm text-[#536078] file:mr-4 file:border-0 file:bg-[#edf3ff] file:px-4 file:py-3 file:text-sm file:font-bold file:text-[#246bfd] hover:file:bg-[#e2ebff]"
                                />

                                <p className="mt-2 text-xs text-[#8b94a5]">
                                    PDF, DOC, DOCX, XLS, XLSX, JPG or PNG. Maximum 10 MB.
                                </p>

                                {attachment && (
                                    <p className="mt-2 text-xs font-semibold text-[#167b5c]">
                                        Selected: {attachment.name}
                                    </p>
                                )}

                                {editingRequest?.attachment_file_name && !attachment && (
                                    <p className="mt-1 text-xs text-[#8b94a5]">
                                        Leave this empty to keep the existing attachment.
                                    </p>
                                )}
                            </div>

                            {/* Buttons */}
                            <div className="flex flex-col-reverse gap-3 border-t border-[#edf0f4] pt-5 sm:flex-row sm:justify-end">
                                <button
                                    type="button"
                                    onClick={closeRequestModal}
                                    disabled={requestSaving}
                                    className="rounded-xl border border-[#dfe4ec] px-6 py-3 text-sm font-bold text-[#536078] transition hover:bg-[#f8f9fb] disabled:opacity-50"
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    disabled={requestSaving || leaveTypes.length === 0}
                                    className="rounded-xl bg-[#246bfd] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#1857e5] disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {requestSaving
                                        ? "Saving..."
                                        : editingRequest
                                            ? "Save changes"
                                            : "Submit leave request"}
                                </button>
                            </div>
                        </form>
                    </section>
                </div>
            )}

            {/* HR / Admin Annual Leave Schedule */}
            {canManage && scheduleOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1735]/60 p-4"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) {
                            setScheduleOpen(false);
                        }
                    }}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="annual-schedule-title"
                        className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-[22px] bg-white p-5 shadow-2xl sm:p-7"
                    >
                        <div className="flex flex-wrap items-center justify-between gap-4">
                            <div>
                                <p className="text-xs font-bold tracking-widest text-[#246bfd]">
                                    HR / ADMIN
                                </p>
                                <h2
                                    id="annual-schedule-title"
                                    className="mt-1 text-xl font-extrabold text-[#172033]"
                                >
                                    Annual Leave Schedule
                                </h2>
                                <p className="mt-1 text-sm text-[#8b94a5]">
                                    Approved annual leave reservations only.
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={() => setScheduleOpen(false)}
                                className="rounded-lg border border-[#dfe4ec] px-3 py-2 text-sm font-bold text-[#536078] hover:bg-[#f8f9fb]"
                            >
                                Close
                            </button>
                        </div>

                        <div className="mt-6 flex items-center justify-between">
                            <button
                                type="button"
                                onClick={() => changeScheduleMonth(-1)}
                                className="rounded-lg border border-[#dfe4ec] px-4 py-2 text-sm font-bold hover:bg-[#f8f9fb]"
                            >
                                ← Previous
                            </button>

                            <h3 className="text-lg font-extrabold text-[#172033]">
                                {scheduleMonth.toLocaleDateString("en-MY", {
                                    month: "long",
                                    year: "numeric",
                                })}
                            </h3>

                            <button
                                type="button"
                                onClick={() => changeScheduleMonth(1)}
                                className="rounded-lg border border-[#dfe4ec] px-4 py-2 text-sm font-bold hover:bg-[#f8f9fb]"
                            >
                                Next →
                            </button>
                        </div>

                        <div className="mt-5 grid grid-cols-7 gap-1 sm:gap-2">
                            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
                                (day) => (
                                    <div
                                        key={day}
                                        className="py-2 text-center text-xs font-bold text-[#8b94a5]"
                                    >
                                        {day}
                                    </div>
                                )
                            )}

                            {calendarDays.map((date) => {
                                const dateKey = formatScheduleDate(date);

                                const isCurrentMonth =
                                    date.getMonth() === scheduleMonth.getMonth();

                                const dayEntries = scheduleEntries.filter(
                                    (entry) => entry.leave_date === dateKey
                                );

                                const isSelected =
                                    selectedScheduleDate === dateKey;

                                return (
                                    <button
                                        key={dateKey}
                                        type="button"
                                        disabled={!isCurrentMonth}
                                        onClick={() => setSelectedScheduleDate(dateKey)}
                                        className={`relative flex min-h-[68px] flex-col items-center rounded-xl border p-2 transition sm:min-h-[82px] ${!isCurrentMonth
                                            ? "border-transparent text-slate-300"
                                            : isSelected
                                                ? "border-blue-500 bg-blue-50 text-blue-700"
                                                : dayEntries.length > 0
                                                    ? "border-blue-200 bg-blue-50/60 text-[#172033] hover:border-blue-400"
                                                    : "border-[#edf0f4] text-[#536078] hover:bg-[#f8f9fb]"
                                            }`}
                                    >
                                        <span className="text-sm font-bold">
                                            {date.getDate()}
                                        </span>

                                        {isCurrentMonth && dayEntries.length > 0 && (
                                            <>
                                                <span className="mt-1 h-2 w-2 rounded-full bg-blue-600" />
                                                <span className="mt-1 text-[10px] font-bold text-blue-600">
                                                    {dayEntries.length}{" "}
                                                    {dayEntries.length === 1
                                                        ? "employee"
                                                        : "employees"}
                                                </span>
                                            </>
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="mt-6 rounded-xl border border-[#e1e5eb] p-4 sm:p-5">
                            <h3 className="font-extrabold text-[#172033]">
                                Leave reservations
                            </h3>

                            <p className="mt-1 text-sm text-[#8b94a5]">
                                {new Date(
                                    `${selectedScheduleDate}T00:00:00`
                                ).toLocaleDateString("en-MY", {
                                    weekday: "long",
                                    day: "numeric",
                                    month: "long",
                                    year: "numeric",
                                })}
                            </p>

                            {scheduleLoading ? (
                                <p className="mt-4 text-sm text-[#8b94a5]">
                                    Loading schedule...
                                </p>
                            ) : scheduleError ? (
                                <p className="mt-4 text-sm text-rose-600">
                                    {scheduleError}
                                </p>
                            ) : selectedDayEntries.length === 0 ? (
                                <p className="mt-4 rounded-lg bg-[#f8f9fb] p-4 text-sm text-[#8b94a5]">
                                    No approved Annual Leave reservations on this date.
                                </p>
                            ) : (
                                <div className="mt-4 space-y-2">
                                    {selectedDayEntries.map((entry) => (
                                        <div
                                            key={`${entry.leave_request_id}-${entry.leave_date}`}
                                            className="flex items-center justify-between gap-3 rounded-lg bg-blue-50 p-3"
                                        >
                                            <div>
                                                <p className="text-sm font-bold text-[#172033]">
                                                    {entry.first_name} {entry.last_name}
                                                </p>
                                                <p className="mt-1 text-xs text-[#7e8797]">
                                                    Employee ID: {entry.employee_id}
                                                </p>
                                            </div>

                                            <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-700">
                                                Annual Leave
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="mt-4 flex items-center gap-2 text-xs text-[#8b94a5]">
                            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
                            Approved Annual Leave
                        </div>
                    </section>
                </div>
            )}



            {/* Edit balance modal */}
            {editingBalance && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1735]/50 p-4"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) closeEditor();
                    }}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="edit-leave-title"
                        className="w-full max-w-md rounded-[22px] bg-white p-6 shadow-2xl"
                    >
                        <div className="mb-6 flex items-start justify-between gap-4">
                            <div>
                                <p className="text-xs font-bold tracking-widest text-[#246bfd]">
                                    {year} ENTITLEMENT
                                </p>
                                <h3
                                    id="edit-leave-title"
                                    className="mt-2 text-xl font-extrabold text-[#172033]"
                                >
                                    Edit leave balance
                                </h3>
                                <p className="mt-1 text-sm text-[#7a8495]">
                                    {editingBalance.leave_type_name}
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={closeEditor}
                                disabled={saving}
                                aria-label="Close"
                                className="rounded-lg p-2 text-[#7a8495] hover:bg-[#f2f5f9]"
                            >
                                <Icon name="x" className="h-5 w-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSaveBalance} className="space-y-5">
                            <div>
                                <label
                                    htmlFor="leave-entitlement"
                                    className="mb-2 block text-sm font-semibold text-[#172033]"
                                >
                                    Annual entitlement (days)
                                </label>
                                <input
                                    id="leave-entitlement"
                                    type="number"
                                    min="0"
                                    step="0.5"
                                    required
                                    value={entitlement}
                                    onChange={(event) => setEntitlement(event.target.value)}
                                    className="w-full rounded-xl border border-[#dfe4ec] px-4 py-3 text-sm outline-none focus:border-[#246bfd] focus:ring-4 focus:ring-[#246bfd]/10"
                                />
                            </div>

                            <div>
                                <label
                                    htmlFor="leave-adjustment"
                                    className="mb-2 block text-sm font-semibold text-[#172033]"
                                >
                                    Adjustment (days)
                                </label>
                                <input
                                    id="leave-adjustment"
                                    type="number"
                                    step="0.5"
                                    required
                                    value={adjustment}
                                    onChange={(event) => setAdjustment(event.target.value)}
                                    className="w-full rounded-xl border border-[#dfe4ec] px-4 py-3 text-sm outline-none focus:border-[#246bfd] focus:ring-4 focus:ring-[#246bfd]/10"
                                />
                                <p className="mt-2 text-xs text-[#8b94a5]">
                                    Use a positive number to add days or a negative number to deduct days.
                                </p>
                            </div>

                            <div className="rounded-xl bg-[#f8f9fb] p-4">
                                <div className="flex justify-between text-sm">
                                    <span className="text-[#7a8495]">Approved leave taken</span>
                                    <span className="font-bold text-[#172033]">
                                        {Number(editingBalance.taken).toFixed(2)} days
                                    </span>
                                </div>
                                <div className="mt-2 flex justify-between text-sm">
                                    <span className="text-[#7a8495]">Current remaining</span>
                                    <span className="font-bold text-[#167b5c]">
                                        {Number(editingBalance.remaining).toFixed(2)} days
                                    </span>
                                </div>
                            </div>

                            <div className="flex gap-3 pt-2">
                                <button
                                    type="button"
                                    onClick={closeEditor}
                                    disabled={saving}
                                    className="flex-1 rounded-xl border border-[#dfe4ec] px-4 py-3 text-sm font-bold text-[#536078] hover:bg-[#f8f9fb] disabled:opacity-50"
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="flex-1 rounded-xl bg-[#246bfd] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#1857e5] disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    {saving ? "Saving..." : "Save changes"}
                                </button>
                            </div>
                        </form>
                    </section>
                </div>
            )}
        </div>
    );


}
