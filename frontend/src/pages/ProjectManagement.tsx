
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Icon } from "../components/Icon";
import {
  projectApi,
  type Project,
  type Assignment,
  type ProjectStatus,
  type AssignmentStatus,
  type ProjectEmployee,
} from "../services/projectApi";


type UserRole = "ADMIN" | "HR" | "BIM_LEADER" | "BIM_MEMBER";

type ProjectManagementProps = {
  currentUser: {
    role: UserRole;
    employee_id: number;
    username: string;
  };
};

const projectStatuses: ProjectStatus[] = [
  "PLANNED", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED",
];

const assignmentTraits = [
  "ACMV",
  "Electrical",
  "Fire Protection",
  "Domestic Cold Water",
  "Sanitary",
  "Architecture",
  "Structure",
];

const assignmentStatuses: AssignmentStatus[] = [
  "ASSIGNED", "IN_PROGRESS", "COMPLETED", "ON_HOLD", "CANCELLED",
];

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    PLANNED: "bg-slate-100 text-slate-600",
    ACTIVE: "bg-blue-50 text-blue-700",
    ON_HOLD: "bg-amber-50 text-amber-700",
    COMPLETED: "bg-emerald-50 text-emerald-700",
    CANCELLED: "bg-rose-50 text-rose-700",
    ASSIGNED: "bg-slate-100 text-slate-600",
    IN_PROGRESS: "bg-blue-50 text-blue-700",
  };

  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${styles[status] ?? "bg-slate-100 text-slate-600"}`}>
      {status.replace(/_/g, " ")}
    </span>
  );
}


function FileNameEditor({
  assignment,
  saving,
  canEdit,
  onSave,
  setNotice,
  setError,
}: {
  assignment: Assignment;
  saving: boolean;
  canEdit: boolean;
  onSave: (fileName: string | null) => Promise<void>;
  setNotice: (message: string) => void;
  setError: (message: string) => void;
}) {
  const [fileName, setFileName] = useState(
    assignment.file_name ?? ""
  );

  useEffect(() => {
    setFileName(assignment.file_name ?? "");
  }, [assignment.file_name]);

  const copyFilePath = async () => {
    if (!fileName.trim()) {
      setError("There is no file path to copy.");
      return;
    }

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(fileName);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = fileName;
        textArea.style.position = "fixed";
        textArea.style.left = "-9999px";
        document.body.appendChild(textArea);
        textArea.select();

        const copied = document.execCommand("copy");
        document.body.removeChild(textArea);

        if (!copied) throw new Error("Copy failed");
      }

      setNotice("File path copied successfully.");
      setError("");
    } catch {
      setError("Unable to copy file path. Please copy it manually.");
    }
  };

  return (
    <div className="mt-3 rounded-lg border border-[#000000] bg-black p-3">
      <label className="block">
        <span className="mb-2 block text-xs font-semibold text-[#ffffff]">
          Assignment File Path
        </span>

        <div className="flex items-center gap-2">
          <textarea
            value={fileName}
            onChange={(event) => setFileName(event.target.value)}
            readOnly={!canEdit}
            disabled={saving}
            rows={1}
            spellCheck={false}
            className="min-h-[20px] w-full resize-y rounded-lg border border-[#dfe4eb] bg-black px-3 py-2 text-sm text-[#ffffff] outline-none focus:border-[#246bfd] focus:ring-2 focus:ring-[#246bfd]/10 disabled:bg-slate-50"
          />

          <button
            type="button"
            onClick={() => void copyFilePath()}
            disabled={!fileName.trim()}
            className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[#dfe4eb] bg-white px-3 text-xs font-bold text-[#175dff] hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Icon name="copy" className="h-3.5 w-3.5" />
            Copy
          </button>
        </div>
      </label>

      {canEdit && (
        <button
          type="button"
          disabled={saving || fileName === (assignment.file_name ?? "")}
          onClick={() => void onSave(fileName.trim() || null)}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-[#175dff] px-3 py-2.5 text-xs font-bold text-white hover:bg-[#5286ff] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {saving ? (
            <>
              <Icon name="loader" className="h-3.5 w-3.5 animate-spin" />
              Saving...
            </>
          ) : (
            "Save file path"
          )}
        </button>
      )}
    </div>
  );
}



export default function ProjectManagement({
  currentUser,
}: ProjectManagementProps) {
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const canManage = ["ADMIN", "BIM_LEADER"].includes(currentUser.role);


  const [editingAssignmentId, setEditingAssignmentId] =
    useState<number | null>(null);


  const [projects, setProjects] = useState<Project[]>([]);
  const [employees, setEmployees] = useState<ProjectEmployee[]>([]);
  const [assignmentsByProject, setAssignmentsByProject] =
    useState<Record<number, Assignment[]>>({});
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [projectFormOpen, setProjectFormOpen] = useState(false);
  const [assignmentFormOpen, setAssignmentFormOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [assignmentOverviewOpen, setAssignmentOverviewOpen] = useState(false);

  const [progressDrafts, setProgressDrafts] = useState<Record<number, number>>({});

  const selectedProject = projects.find(
    (project) => project.project_id === selectedProjectId,
  );

  const assignments = selectedProject
    ? assignmentsByProject[selectedProject.project_id] ?? []
    : [];

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const loadedProjects = await projectApi.getProjects();

      const assignmentResults = await Promise.all(
        loadedProjects.map(async (project) => {
          const result = await projectApi.getAssignments(project.project_id);
          return [project.project_id, result] as const;
        }),
      );

      setProjects(loadedProjects);
      setAssignmentsByProject(Object.fromEntries(assignmentResults));

      setSelectedProjectId((previous) => {
        if (
          previous !== null &&
          loadedProjects.some((project) => project.project_id === previous)
        ) {
          return previous;
        }

        return loadedProjects[0]?.project_id ?? null;
      });

      if (canManage) {
        const employeeList = await projectApi.getEmployees();
        setEmployees(employeeList);
      } else {
        setEmployees([]);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load project data from the server.",
      );
    } finally {
      setLoading(false);
    }
  }, [canManage]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredProjects = useMemo(() => {
    const query = search.trim().toLowerCase();

    return projects.filter((project) => {
      const matchesSearch =
        project.project_name.toLowerCase().includes(query) ||
        (project.project_building ?? "").toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "ALL" || project.project_status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [projects, search, statusFilter]);

  const allAssignments = Object.values(assignmentsByProject).flat();

  const activeProjects = projects.filter(
    (project) => project.project_status === "ACTIVE",
  ).length;

  const averageProgress = (items: Assignment[]) =>
    items.length
      ? Math.round(
        items.reduce((sum, assignment) => sum + Number(assignment.assignment_progress), 0) /
        items.length,
      )
      : 0;

  const updateProjectStatus = async (status: ProjectStatus) => {
    if (!selectedProject || !canManage) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      await projectApi.updateProject(selectedProject.project_id, {
        projectName: selectedProject.project_name,
        projectBuilding: selectedProject.project_building ?? "",
        projectDetails: selectedProject.project_details ?? "",
        projectStatus: status,
      });

      setProjects((current) =>
        current.map((project) =>
          project.project_id === selectedProject.project_id
            ? { ...project, project_status: status }
            : project,
        ),
      );

      setNotice("Project status saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update project.");
    } finally {
      setSaving(false);
    }
  };

  const createProject = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canManage) return;

    const form = new FormData(event.currentTarget);
    const projectName = String(form.get("name") ?? "").trim();

    if (!projectName) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const created = await projectApi.createProject({
        projectName,
        projectBuilding: String(form.get("building") ?? "").trim(),
        projectDetails: String(form.get("details") ?? "").trim(),
        projectStatus: String(form.get("status") ?? "PLANNED") as ProjectStatus,
      });

      setProjects((current) => [...current, created]);
      setAssignmentsByProject((current) => ({
        ...current,
        [created.project_id]: [],
      }));
      setSelectedProjectId(created.project_id);
      setProjectFormOpen(false);
      setNotice("Project created successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create project.");
    } finally {
      setSaving(false);
    }
  };

  const updateProject = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!canManage || !editingProject) return;

    const form = new FormData(event.currentTarget);
    const projectName = String(form.get("name") ?? "").trim();

    if (!projectName) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const updated = await projectApi.updateProject(editingProject.project_id, {
        projectName,
        projectBuilding: String(form.get("building") ?? "").trim(),
        projectDetails: String(form.get("details") ?? "").trim(),
        projectStatus: String(form.get("status") ?? "PLANNED") as ProjectStatus,
      });

      setProjects((current) =>
        current.map((project) =>
          project.project_id === editingProject.project_id
            ? { ...project, ...updated }
            : project,
        ),
      );

      setProjectFormOpen(false);
      setEditingProject(null);
      setNotice("Project updated successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update project.");
    } finally {
      setSaving(false);
    }
  };

  const createAssignment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canManage || !selectedProject) return;

    const form = new FormData(event.currentTarget);
    const employeeId = Number(form.get("employeeId"));
    const startDate = String(form.get("startDate") ?? "");
    const endDate = String(form.get("endDate") ?? "");
    const level = String(form.get("level") ?? "").trim();
    const traits = String(form.get("traits") ?? "");

    if (!employeeId || !startDate) {
      setError("Select an employee and a start date.");
      return;
    }

    if (endDate && endDate < startDate) {
      setError("End date cannot be earlier than the start date.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      await projectApi.createAssignment(selectedProject.project_id, {
        employeeId,
        startDate,
        ...(endDate ? { endDate } : {}),
        notes: String(form.get("notes") ?? "").trim(),
        level,
        traits,
      });

      const refreshed = await projectApi.getAssignments(selectedProject.project_id);

      setAssignmentsByProject((current) => ({
        ...current,
        [selectedProject.project_id]: refreshed,
      }));

      setAssignmentFormOpen(false);
      setNotice("Employee assigned successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to assign employee.");
    } finally {
      setSaving(false);
    }
  };

  const saveProgress = async (assignment: Assignment) => {
    const progress = progressDrafts[assignment.assignment_id] ??
      Number(assignment.assignment_progress);

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const status =
        progress === 100 ? "COMPLETED" : assignment.assignment_status;

      const updated = await projectApi.updateProgress(
        assignment.assignment_id,
        progress,
        status,
      );

      setAssignmentsByProject((current) => ({
        ...current,
        [updated.project_id]: (current[updated.project_id] ?? []).map((item) =>
          item.assignment_id === updated.assignment_id
            ? { ...item, ...updated }
            : item,
        ),
      }));

      setProgressDrafts((current) => {
        const next = { ...current };
        delete next[assignment.assignment_id];
        return next;
      });

      setNotice("Assignment progress saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save progress.");
    } finally {
      setSaving(false);
    }
  };

  const updateAssignmentStatus = async (
    assignment: Assignment,
    status: AssignmentStatus,
  ) => {
    setSaving(true);
    setError("");
    setNotice("");

    try {
      const progress =
        status === "COMPLETED"
          ? 100
          : Number(assignment.assignment_progress);

      const updated = await projectApi.updateProgress(
        assignment.assignment_id,
        progress,
        status,
      );

      setAssignmentsByProject((current) => ({
        ...current,
        [updated.project_id]: (current[updated.project_id] ?? []).map((item) =>
          item.assignment_id === updated.assignment_id
            ? { ...item, ...updated }
            : item,
        ),
      }));

      setProgressDrafts((current) => {
        const next = { ...current };
        delete next[assignment.assignment_id];
        return next;
      });

      setNotice("Assignment status saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update status.");
    } finally {
      setSaving(false);
    }
  };


  const saveAssignmentDetails = async (
    event: FormEvent<HTMLFormElement>,
    assignment: Assignment,
  ) => {
    event.preventDefault();

    if (!canManage) return;

    const form = new FormData(event.currentTarget);

    const employeeId = Number(form.get("employeeId"));
    const endDateValue = String(form.get("endDate") ?? "");
    const status = String(form.get("status")) as AssignmentStatus;
    const notes = String(form.get("notes") ?? "").trim();
    const level = String(form.get("level") ?? "").trim();
    const traits = String(form.get("traits") ?? "");

    if (!employeeId) {
      setError("Please select an assigned employee.");
      return;
    }

    if (
      endDateValue &&
      endDateValue < assignment.assignment_start_date.slice(0, 10)
    ) {
      setError("End date cannot be earlier than the start date.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const updated = await projectApi.updateAssignment(
        assignment.assignment_id,
        {
          employeeId,
          startDate: assignment.assignment_start_date.slice(0, 10),
          endDate: endDateValue || null,
          notes,
          progress: Number(assignment.assignment_progress),
          status,
          level: level || null,
          traits: traits || null,
        },
      );

      await loadData();

      setEditingAssignmentId(null);
      setNotice("Assignment details updated successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update assignment.",
      );
    } finally {
      setSaving(false);
    }
  };


  const employeeAlreadyAssigned = (employeeId: number) =>
    assignments.some((assignment) => assignment.employee_id === employeeId);

  if (loading) {
    return (
      <div className="grid min-h-64 place-items-center text-sm text-[#7a8495]">
        Loading projects from PostgreSQL...
      </div>
    );
  }



  return (
    <div className="space-y-7">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>

          <h1 className="text-[30px] font-extrabold tracking-[-0.045em] bg-gradient-to-r from-[#3d0e10] to-[#f04855] bg-clip-text text-transparent sm:text-[36px]">
            Manage projects, employee assignments, deadlines and progress.
          </h1>



        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => {
              setProjectFormOpen(true)
              setEditingProject(null);
              setProjectFormOpen(true);
            }}
            className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#3d0e10] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#1559dc]"
          >
            <span className="text-lg">+</span> Add project
          </button>
        )}
      </section>

      {error && (
        <div role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")} aria-label="Dismiss error">×</button>
        </div>
      )}

      {notice && (
        <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice("")} aria-label="Dismiss message">×</button>
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Visible projects", value: projects.length, color: "#490101" },
          { label: "Active projects", value: activeProjects, color: "#175dff" },
          { label: "Visible assignments", value: allAssignments.length, color: "#5286ff" },
        ].map((item) => (
          <div key={item.label} className="rounded-[18px] border border-[#e1e5eb] bg-white p-5">
            <p className="text-xs font-semibold text-[#7a8495]">{item.label}</p>
            <p className="mt-2 text-3xl font-extrabold" style={{ color: item.color }}>
              {item.value}
            </p>
          </div>
        ))}
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(360px,0.9fr)]">
        <div className="min-w-0 overflow-hidden rounded-[20px] border border-[#da2121]/30 bg-zinc-950 shadow-[0_8px_30px_rgba(0,0,0,0.45)]">
          <div className="border-b border-zinc-800/80 p-5">
            <h2 className="text-lg font-extrabold text-zinc-100">Projects</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Select a project to view its assignments.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="flex h-10 items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 transition focus-within:border-[#da2121]/70 focus-within:ring-2 focus-within:ring-[#da2121]/15">
                <Icon name="search" className="h-4 w-4 text-zinc-500" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search projects..."
                  className="min-w-0 flex-1 bg-transparent text-sm text-zinc-100 placeholder-zinc-500 outline-none"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                className="h-10 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 text-sm text-zinc-100 outline-none transition focus:border-[#da2121]/70 focus:ring-2 focus:ring-[#da2121]/15"
              >
                <option value="ALL" className="bg-zinc-950 text-zinc-100">All statuses</option>
                {projectStatuses.map((status) => (
                  <option key={status} value={status} className="bg-zinc-950 text-zinc-100">
                    {status.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="divide-y divide-zinc-800/80">
            {filteredProjects.map((project) => {
              const projectAssignments = assignmentsByProject[project.project_id] ?? [];
              const progress = averageProgress(projectAssignments);
              const selected = selectedProjectId === project.project_id;

              return (
                <button
                  key={project.project_id}
                  type="button"
                  onClick={() => setSelectedProjectId(project.project_id)}
                  className={`block w-full p-5 text-left transition hover:bg-zinc-900/60 ${selected
                    ? "bg-[#da2121]/[0.06] ring-1 ring-inset ring-[#da2121]/60"
                    : ""
                    }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className={`truncate text-sm font-extrabold ${selected ? "text-[#ff5c5c]" : "text-zinc-100"}`}>
                        {project.project_name}
                      </h3>
                      <p className="mt-1 text-xs text-zinc-400">
                        {project.project_building || "No building specified"}
                      </p>
                    </div>
                    <StatusBadge status={project.project_status} />
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-3 text-xs">
                    <span className="text-zinc-400">
                      {projectAssignments.length} assignment(s)
                    </span>
                    <span className="font-bold text-zinc-200">{progress}% average progress</span>
                  </div>

                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-[#da2121] transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </button>
              );
            })}

            {filteredProjects.length === 0 && (
              <div className="p-8 text-center text-sm text-zinc-500">
                {projects.length === 0
                  ? "No projects have been created yet."
                  : "No projects match your search."}
              </div>
            )}
          </div>
        </div>

        <div className="min-w-0 rounded-[20px] border border-[#da2121]/30 bg-white text-zinc-100 shadow-[0_8px_30px_rgba(0,0,0,0.45)]">
          {selectedProject ? (
            <>
              <div className="border-b border-zinc-800 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#ff5c5c]">
                      Project details
                    </p>
                    <h2 className="mt-2 text-lg font-extrabold text-black">{selectedProject.project_name}</h2>
                    <p className="mt-1 text-xs text-zinc-500">
                      {selectedProject.project_building || "No building specified"}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-2">


                    {assignmentOverviewOpen && (
                      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                        <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-xl">

                          <div className="sticky top-0 flex items-center justify-between border-b border-[#edf0f4] bg-white p-5">
                            <div>
                              <h2 className="text-lg font-extrabold">Assignment Overview</h2>
                              <p className="mt-1 text-xs text-[#8b94a5]">
                                {selectedProject.project_name}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => setAssignmentOverviewOpen(false)}
                              className="rounded-lg px-3 py-2 text-sm font-bold text-[#697489] hover:bg-slate-100"
                            >
                              ✕
                            </button>
                          </div>

                          {(() => {
                            const activeAssignments = assignments.filter(
                              (item) => item.assignment_status !== "CANCELLED"
                            );

                            const total = activeAssignments.length;

                            const completed = activeAssignments.filter(
                              (item) => item.assignment_status === "COMPLETED"
                            ).length;

                            const average = total > 0
                              ? Math.round(
                                activeAssignments.reduce(
                                  (sum, item) => sum + Number(item.assignment_progress),
                                  0
                                ) / total
                              )
                              : 0;

                            return (
                              <div className="space-y-5 p-5">

                                <div className="grid grid-cols-3 gap-3">
                                  <div className="rounded-xl bg-slate-50 p-3">
                                    <p className="text-2xl font-extrabold">{total}</p>
                                    <p className="text-xs text-[#8b94a5]">Assignments</p>
                                  </div>

                                  <div className="rounded-xl bg-slate-50 p-3">
                                    <p className="text-2xl font-extrabold text-[#00a136]">
                                      {completed}
                                    </p>
                                    <p className="text-xs text-[#8b94a5]">Completed</p>
                                  </div>

                                  <div className="rounded-xl bg-slate-50 p-3">
                                    <p className="text-2xl font-extrabold text-[#2969ff]">
                                      {average}%
                                    </p>
                                    <p className="text-xs text-[#8b94a5]">Average Progress</p>
                                  </div>
                                </div>

                                <div>
                                  <h3 className="mb-3 text-sm font-extrabold">
                                    Employee Assignments
                                  </h3>

                                  {assignments.length === 0 ? (
                                    <p className="rounded-xl bg-slate-50 p-5 text-center text-sm text-[#8b94a5]">
                                      No assignments available.
                                    </p>
                                  ) : (
                                    <div className="space-y-3">
                                      {assignments.map((assignment) => {
                                        const progress = Number(assignment.assignment_progress);

                                        return (
                                          <div
                                            key={assignment.assignment_id}
                                            className="rounded-xl border border-[#e6eaf0] p-4"
                                          >
                                            <div className="flex items-start justify-between gap-3">
                                              <div className="min-w-0">
                                                <p className="text-sm font-bold">
                                                  {[assignment.first_name, assignment.last_name]
                                                    .filter(Boolean)
                                                    .join(" ") ||
                                                    `Employee #${assignment.employee_id}`}
                                                </p>

                                                <p className="mt-1 text-xs text-[#8b94a5]">
                                                  {assignment.level || "No level"} ·{" "}
                                                  {assignment.traits || "No discipline"}
                                                </p>
                                              </div>

                                              <StatusBadge status={assignment.assignment_status} />
                                            </div>

                                            <div className="mt-3 flex justify-between">
                                              <span className="text-xs font-semibold text-[#697489]">
                                                Progress
                                              </span>
                                              <span className="text-sm font-extrabold text-[#2969ff]">
                                                {progress}%
                                              </span>
                                            </div>

                                            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                                              <div
                                                className="h-full rounded-full bg-[#2969ff] transition-all"
                                                style={{
                                                  width: `${Math.min(100, Math.max(0, progress))}%`,
                                                }}
                                              />
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>

                                <div className="flex justify-end border-t border-[#edf0f4] pt-4">
                                  <button
                                    type="button"
                                    onClick={() => setAssignmentOverviewOpen(false)}
                                    className="rounded-xl bg-[#3d0e10] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#940311]"
                                  >
                                    Close
                                  </button>
                                </div>

                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setAssignmentOverviewOpen(true)}
                      className="rounded-xl border border-[#940311] px-3 py-2 text-xs font-bold text-[#940311] hover:bg-blue-50"
                    >
                      <Icon name="chart" className="mr-1 inline h-3.5 w-3.5" />
                      Overview
                    </button>

                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProject(selectedProject);
                            setProjectFormOpen(true);
                          }}
                          className="rounded-xl bg-[#636363] px-3 py-2 text-xs font-bold text-white hover:bg-[#bababa]"
                        >
                          Edit Project
                        </button>

                        <button
                          type="button"
                          onClick={() => setAssignmentFormOpen(true)}
                          className="rounded-xl bg-[#940311] px-3 py-2 text-xs font-bold text-white hover:bg-[#ff000b]"
                        >
                          + Assign
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {selectedProject.project_details && (
                  <p className="mt-4 text-sm leading-6 text-zinc-400">
                    {selectedProject.project_details}
                  </p>
                )}

                {canManage ? (
                  <label className="mt-4 block">
                    <span className="mb-2 block text-xs font-bold text-zinc-900">Project status</span>
                    <select
                      disabled={saving}
                      value={selectedProject.project_status}
                      onChange={(event) => void updateProjectStatus(event.target.value as ProjectStatus)}
                      className="h-10 w-full rounded-xl border border-zinc-300 bg-white px-3 text-sm text-black disabled:opacity-50"
                    >
                      {projectStatuses.map((status) => (
                        <option key={status} value={status}>{status.replace(/_/g, " ")}</option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <div className="mt-4">
                    <StatusBadge status={selectedProject.project_status} />
                  </div>
                )}
              </div>

              <div className="rounded-[20px] border border-[#e1e5eb] bg-white p-6 text-[#111a2c] shadow-sm">
                <div className="flex items-center justify-between border-b border-[#edf0f4] pb-4">
                  <h3 className="text-base font-extrabold text-[#111a2c] tracking-tight">
                    Employee assignments
                  </h3>
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-[#5286ff] border border-blue-500/20">
                    {assignments.length} Total
                  </span>
                </div>

                {assignments.length === 0 ? (
                  <div className="mt-6 rounded-2xl border border-dashed border-[#dce2e9] bg-[#f8fafc] p-8 text-center">
                    <p className="text-sm font-semibold text-[#1c2638]">No visible assignments</p>
                    <p className="mt-1 text-xs text-[#8b94a5]">
                      {canManage ? "Assign an employee to start tracking progress." : "No assignments are available for your account."}
                    </p>
                  </div>
                ) : (
                  <div className="mt-6 space-y-4">
                    {assignments.map((assignment) => {
                      const isAssignmentOwner =
                        Number(assignment.employee_id) === Number(currentUser.employee_id);
                      const draft = progressDrafts[assignment.assignment_id] ??
                        Number(assignment.assignment_progress);

                      return (
                        <div
                          key={assignment.assignment_id}
                          className="rounded-2xl border border-[#e1e5eb] bg-black p-5 transition hover:border-[#5286ff] hover:bg-black/95 hover:shadow-md"
                        >
                          {/* Top row: Employee Name & Status */}
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <h4 className="text-sm font-bold text-[#ffffff]">
                                {[assignment.first_name, assignment.last_name].filter(Boolean).join(" ") ||
                                  `Employee #${assignment.employee_id}`}
                              </h4>
                              {assignment.assignment_notes && (
                                <p className="mt-1 text-sm text-[#175dff] font-medium">
                                  {assignment.assignment_notes}
                                </p>
                              )}
                              <p className="mt-1 text-sm text-[#64748b] flex items-center gap-1.5">
                                📅 {assignment.assignment_start_date ? assignment.assignment_start_date.split('T')[0] : ""}
                                {" → "}
                                {assignment.assignment_end_date ? assignment.assignment_end_date.split('T')[0] : "No end date"}
                              </p>
                            </div>
                            <StatusBadge status={assignment.assignment_status} />
                          </div>

                          {/* Metadata Grid (Level & Traits) */}
                          <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-[#0000000] bg-[#000000] p-3 shadow-2xs">
                            <div>
                              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#ffffff]">Level</span>
                              <p className="mt-0.5 text-xs font-semibold text-[#ffffff]">
                                {assignment.level || "Not specified"}
                              </p>
                            </div>

                            <div>
                              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#ffffff]">Traits</span>
                              <p className="mt-0.5 text-xs font-semibold text-[#ffffff]">
                                {assignment.traits || "Not specified"}
                              </p>
                            </div>
                          </div>

                          {/* Progress Slider Section */}
                          <div className="mt-5 space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-[#ffffff]">Progress</span>
                              <span className="font-extrabold text-[#2969ff]">{draft}%</span>
                            </div>

                            <input
                              id={`progress-${assignment.assignment_id}`}
                              type="range"
                              min="0"
                              max="100"
                              step="1"
                              value={draft}
                              disabled={saving || !isAssignmentOwner}
                              onChange={(event) =>
                                setProgressDrafts((current) => ({
                                  ...current,
                                  [assignment.assignment_id]: Number(event.target.value),
                                }))
                              }
                              style={{
                                background: `linear-gradient(to right, #276fdb ${draft}%, #dbe4f0 ${draft}%)`,
                              }}
                              className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-full outline-none
                                            [&::-webkit-slider-thumb]:h-4
                                            [&::-webkit-slider-thumb]:w-4
                                            [&::-webkit-slider-thumb]:appearance-none
                                            [&::-webkit-slider-thumb]:rounded-full
                                            [&::-webkit-slider-thumb]:border-2
                                            [&::-webkit-slider-thumb]:border-white
                                            [&::-webkit-slider-thumb]:bg-[#2969ff]
                                            [&::-webkit-slider-thumb]:shadow-md
                                            [&::-moz-range-thumb]:h-4
                                            [&::-moz-range-thumb]:w-4
                                            [&::-moz-range-thumb]:rounded-full
                                            [&::-moz-range-thumb]:border-2
                                            [&::-moz-range-thumb]:border-white
                                            [&::-moz-range-thumb]:bg-[#2969ff]
                                            disabled:cursor-not-allowed disabled:opacity-50"
                            />
                          </div>

                          {/* Save Progress Button */}
                          {isAssignmentOwner && (
                            <button
                              type="button"
                              disabled={saving || draft === Number(assignment.assignment_progress)}
                              onClick={() => void saveProgress(assignment)}
                              className="mt-4 w-full rounded-xl bg-[#2969ff] px-3 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#1559dc] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              {saving ? "Saving..." : "Save progress"}
                            </button>
                          )}

                          <FileNameEditor
                            assignment={assignment}
                            saving={saving}
                            canEdit={isAssignmentOwner}
                            setNotice={setNotice}
                            setError={setError}
                            onSave={async (fileName) => {
                              try {
                                await projectApi.updateAssignmentFileName(
                                  assignment.assignment_id,
                                  fileName
                                );

                                await loadData();
                                setNotice("File name updated successfully.");
                              } catch (err) {
                                setError(
                                  err instanceof Error
                                    ? err.message
                                    : "Unable to update file name."
                                );
                              }
                            }}
                          />

                          {/* Management Actions */}
                          {canManage && (
                            <div className="mt-4 pt-4 border-t border-[#e2e8f0]">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAssignmentId(
                                    editingAssignmentId === assignment.assignment_id
                                      ? null
                                      : assignment.assignment_id
                                  );
                                }}
                                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#cbd5e1] bg-white px-3 py-2.5 text-xs font-bold text-[#2969ff] transition hover:bg-blue-50"
                              >
                                <Icon name="edit" className="h-3.5 w-3.5" />
                                {editingAssignmentId === assignment.assignment_id
                                  ? "Close editor"
                                  : "Edit Assignment Details"}
                              </button>

                              {editingAssignmentId === assignment.assignment_id && (
                                <form
                                  onSubmit={(event) => saveAssignmentDetails(event, assignment)}
                                  className="mt-4 space-y-4 rounded-xl border border-[#cbd5e1] bg-white p-4 shadow-sm"
                                >
                                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#334155]">Edit Assignment Details</h4>

                                  <label className="block">
                                    <span className="mb-1 block text-xs font-semibold text-[#475569]">Assigned Employee</span>
                                    <select
                                      name="employeeId"
                                      defaultValue={assignment.employee_id}
                                      required
                                      disabled={saving}
                                      className="h-10 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 text-xs text-[#1e293b] outline-none focus:border-[#246bfd]"
                                    >
                                      {employees.map((employee) => (
                                        <option key={employee.employee_id} value={employee.employee_id}>
                                          {employee.employee_code} - {employee.first_name} {employee.last_name}
                                        </option>
                                      ))}
                                    </select>
                                  </label>

                                  <label className="block">
                                    <span className="mb-1 block text-xs font-semibold text-[#475569]">End Date</span>
                                    <input
                                      name="endDate"
                                      type="date"
                                      defaultValue={assignment.assignment_end_date?.slice(0, 10) ?? ""}
                                      disabled={saving}
                                      className="h-10 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 text-xs text-[#1e293b] outline-none focus:border-[#246bfd]"
                                    />
                                  </label>

                                  <label className="block">
                                    <span className="mb-1 block text-xs font-semibold text-[#475569]">Assignment Status</span>
                                    <select
                                      name="status"
                                      defaultValue={assignment.assignment_status}
                                      required
                                      disabled={saving}
                                      className="h-10 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 text-xs text-[#1e293b] outline-none focus:border-[#246bfd]"
                                    >
                                      {assignmentStatuses.map((status) => (
                                        <option key={status} value={status}>
                                          {status.replace(/_/g, " ")}
                                        </option>
                                      ))}
                                    </select>
                                  </label>

                                  <label className="block">
                                    <span className="mb-1 block text-xs font-semibold text-[#475569]">Assignment Notes</span>
                                    <textarea
                                      name="notes"
                                      defaultValue={assignment.assignment_notes ?? ""}
                                      disabled={saving}
                                      rows={3}
                                      className="w-full rounded-xl border border-[#cbd5e1] bg-white p-3 text-xs text-[#1e293b] outline-none focus:border-[#246bfd]"
                                    />
                                  </label>

                                  <label className="block">
                                    <span className="mb-1 block text-xs font-semibold text-[#475569]">Level</span>
                                    <input
                                      name="level"
                                      type="text"
                                      maxLength={50}
                                      defaultValue={assignment.level ?? ""}
                                      disabled={saving}
                                      placeholder="e.g. Level 05"
                                      className="h-10 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 text-xs text-[#1e293b] outline-none focus:border-[#246bfd]"
                                    />
                                  </label>

                                  <label className="block">
                                    <span className="mb-1 block text-xs font-semibold text-[#475569]">Traits</span>
                                    <select
                                      name="traits"
                                      defaultValue={assignment.traits ?? ""}
                                      disabled={saving}
                                      className="h-10 w-full rounded-xl border border-[#cbd5e1] bg-white px-3 text-xs text-[#1e293b] outline-none focus:border-[#246bfd]"
                                    >
                                      <option value="">Select a discipline</option>
                                      {assignmentTraits.map((trait) => (
                                        <option key={trait} value={trait}>
                                          {trait}
                                        </option>
                                      ))}
                                    </select>
                                  </label>

                                  <div className="flex gap-2 pt-2">
                                    <button
                                      type="submit"
                                      disabled={saving}
                                      className="flex-1 rounded-xl bg-[#246bfd] px-3 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#1559dc] disabled:opacity-50"
                                    >
                                      {saving ? "Saving..." : "Save Changes"}
                                    </button>

                                    <button
                                      type="button"
                                      disabled={saving}
                                      onClick={() => setEditingAssignmentId(null)}
                                      className="rounded-xl border border-[#cbd5e1] bg-white px-4 py-2.5 text-xs font-bold text-[#475569] hover:bg-[#f1f5f9]"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </form>
                              )}
                            </div>
                          )}

                          {/* Assignment Status Selector & File Name Editor for Owners */}

                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="grid min-h-72 place-items-center p-8 text-center">
              <div>
                <Icon name="tasks" className="mx-auto h-8 w-8 text-[#8b94a5]" />
                <h2 className="mt-3 text-sm font-bold">No project selected</h2>
                <p className="mt-1 text-xs text-[#8b94a5]">
                  {projects.length ? "Choose a project from the list." : "Create a project to get started."}
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {projectFormOpen && canManage && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-[#071126]/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={editingProject ? updateProject : createProject}
            className="my-4 w-full max-w-lg rounded-[22px] bg-white p-6 shadow-2xl sm:p-7"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#246bfd]">
                  Project setup
                </p>
                <h2 className="mt-1 text-2xl font-extrabold">
                  {editingProject ? "Edit project" : "Add project"}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => {
                  setProjectFormOpen(false);
                  setEditingProject(null);
                }}
                aria-label="Close project form"
              >
                ×
              </button>
            </div>

            <div className="mt-6 space-y-4">
              <label className="block">
                <span className="mb-2 block text-xs font-bold">Project name *</span>
                <input
                  name="name"
                  required
                  maxLength={200}
                  defaultValue={editingProject?.project_name ?? ""}
                  placeholder="e.g. Office Tower Development"
                  className="h-11 w-full rounded-xl border border-[#dfe4eb] px-3 text-sm outline-none focus:border-[#246bfd]"
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-xs font-bold">Building / location</span>
                <input
                  name="building"
                  maxLength={150}
                  defaultValue={editingProject?.project_building ?? ""}
                  placeholder="e.g. Kuala Lumpur"
                  className="h-11 w-full rounded-xl border border-[#dfe4eb] px-3 text-sm outline-none focus:border-[#246bfd]"
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-xs font-bold">Project details</span>
                <textarea
                  name="details"
                  rows={3}
                  defaultValue={editingProject?.project_details ?? ""}
                  placeholder="Describe the project..."
                  className="w-full resize-none rounded-xl border border-[#dfe4eb] px-3 py-3 text-sm outline-none focus:border-[#246bfd]"
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-xs font-bold">
                  {editingProject ? "Project status" : "Initial status"}
                </span>
                <select
                  name="status"
                  defaultValue={editingProject?.project_status ?? "PLANNED"}
                  className="h-11 w-full rounded-xl border border-[#dfe4eb] bg-white px-3 text-sm"
                >
                  {projectStatuses.map((status) => (
                    <option key={status} value={status}>
                      {status.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setProjectFormOpen(false);
                  setEditingProject(null);
                }}
                className="h-11 flex-1 rounded-xl border border-[#dfe4eb] text-sm font-bold"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={saving}
                className="h-11 flex-1 rounded-xl bg-[#246bfd] text-sm font-bold text-white hover:bg-[#1559dc] disabled:opacity-50"
              >
                {saving
                  ? editingProject ? "Saving..." : "Creating..."
                  : editingProject ? "Save changes" : "Create project"}
              </button>
            </div>
          </form>
        </div>
      )}

      {assignmentFormOpen && canManage && selectedProject && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-[#071126]/60 p-4 backdrop-blur-sm">
          <form onSubmit={createAssignment} className="my-4 w-full max-w-md rounded-[22px] bg-white p-6 shadow-2xl sm:p-7">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#246bfd]">{selectedProject.project_name}</p>
                <h2 className="mt-1 text-2xl font-extrabold">Assign employee</h2>
              </div>
              <button type="button" onClick={() => setAssignmentFormOpen(false)} aria-label="Close assignment form">×</button>
            </div>

            <div className="mt-6 space-y-4">
              <label className="block">
                <span className="mb-2 block text-xs font-bold">Employee *</span>
                <select name="employeeId" required defaultValue="" className="h-11 w-full rounded-xl border border-[#dfe4eb] bg-white px-3 text-sm">
                  <option value="" disabled>Select an employee</option>
                  {employees
                    .filter(
                      (employee) =>
                        employee.role !== "ADMIN" &&
                        !employeeAlreadyAssigned(employee.employee_id)
                    )
                    .map((employee) => (
                      <option key={employee.employee_id} value={employee.employee_id}>
                        {employee.first_name} {employee.last_name} ({employee.employee_code})
                      </option>
                    ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-2 block text-xs font-bold">Start date *</span>
                  <input name="startDate" type="date" required className="h-11 w-full rounded-xl border border-[#dfe4eb] px-2 text-sm" />
                </label>
                <label className="block">
                  <span className="mb-2 block text-xs font-bold">End date</span>
                  <input name="endDate" type="date" className="h-11 w-full rounded-xl border border-[#dfe4eb] px-2 text-sm" />
                </label>


                <label className="block">
                  <span className="mb-2 block text-xs font-bold">Level *</span>
                  <input
                    name="level"
                    type="text"
                    required
                    maxLength={50}
                    placeholder="e.g. Level 05, Basement 1"
                    className="h-11 w-full rounded-xl border border-[#dfe4eb] px-3 text-sm outline-none focus:border-[#246bfd]"
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-xs font-bold">Traits *</span>
                  <select
                    name="traits"
                    required
                    defaultValue=""
                    className="h-11 w-full rounded-xl border border-[#dfe4eb] bg-white px-3 text-sm"
                  >
                    <option value="" disabled>Select a discipline</option>
                    {assignmentTraits.map((trait) => (
                      <option key={trait} value={trait}>
                        {trait}
                      </option>
                    ))}
                  </select>
                </label>

              </div>

              <label className="block">
                <span className="mb-2 block text-xs font-bold">Assignment notes</span>
                <textarea name="notes" rows={2} className="w-full resize-none rounded-xl border border-[#dfe4eb] px-3 py-3 text-sm" />
              </label>
            </div>

            <div className="mt-6 flex gap-3">
              <button type="button" onClick={() => setAssignmentFormOpen(false)} className="h-11 flex-1 rounded-xl border border-[#dfe4eb] text-sm font-bold">Cancel</button>
              <button type="submit" disabled={
                saving ||
                employees.length === 0 ||
                employees.every((employee) =>
                  employeeAlreadyAssigned(employee.employee_id)
                )
              } className="h-11 flex-1 rounded-xl bg-[#246bfd] text-sm font-bold text-white hover:bg-[#1559dc] disabled:cursor-not-allowed disabled:opacity-50">
                {saving ? "Saving..." : "Save assignment"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
