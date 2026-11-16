
package com.redstack_api.api.controller;

import java.math.BigDecimal;
import java.sql.Date;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class ProjectController {

    private final JdbcTemplate jdbc;

    public ProjectController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // ADMIN and BIM_LEADER see all projects.
    // BIM_MEMBER sees only projects to which they are assigned.
    @GetMapping("/projects")
    @PreAuthorize("hasAnyRole('ADMIN', 'BIM_LEADER', 'BIM_MEMBER')")
    public List<Map<String, Object>> getProjects(Authentication auth) {
        if (hasRole(auth, "ADMIN") || hasRole(auth, "BIM_LEADER")) {
            return jdbc.queryForList("""
                    SELECT p.project_id, p.project_name, p.project_building,
                           p.project_details, p.project_status,
                           p.created_at, p.updated_at
                    FROM projects p
                    ORDER BY p.project_name
                    """);
        }

        return jdbc.queryForList("""
                SELECT DISTINCT p.project_id, p.project_name,
                       p.project_building, p.project_details,
                       p.project_status, p.created_at, p.updated_at
                FROM projects p
                JOIN project_assignments a ON a.project_id = p.project_id
                JOIN app_users u ON u.employee_id = a.employee_id
                WHERE LOWER(u.username) = LOWER(?)
                  AND a.assignment_status IN ('ASSIGNED', 'IN_PROGRESS')
                ORDER BY p.project_name
                """, auth.getName());
    }

    @GetMapping("/project-employees")
    @PreAuthorize("hasAnyRole('ADMIN', 'BIM_LEADER')")
    public List<Map<String, Object>> getProjectEmployees() {
        return jdbc.queryForList("""
                                SELECT
                    e.employee_id,
                    e.employee_code,
                    e.first_name,
                    e.last_name,
                    u.role
                FROM employees e
                JOIN app_users u ON u.employee_id = e.employee_id
                WHERE e.employment_status = 'ACTIVE'
                  AND u.account_status = 'ACTIVE'
                ORDER BY e.first_name, e.last_name
                                """);
    }

    @PostMapping("/projects")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN', 'BIM_LEADER')")
    public Map<String, Object> createProject(@RequestBody ProjectRequest body) {
        validateProject(body);

        return jdbc.queryForMap("""
                INSERT INTO projects
                    (project_name, project_building, project_details, project_status)
                VALUES (?, ?, ?, ?)
                RETURNING project_id, project_name, project_building,
                          project_details, project_status, created_at, updated_at
                """,
                body.projectName().trim(),
                body.projectBuilding(),
                body.projectDetails(),
                projectStatus(body.projectStatus()));
    }

    @PutMapping("/projects/{projectId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'BIM_LEADER')")
    public Map<String, Object> updateProject(
            @PathVariable long projectId,
            @RequestBody ProjectRequest body) {

        validateProject(body);

        List<Map<String, Object>> result = jdbc.queryForList("""
                UPDATE projects
                SET project_name = ?,
                    project_building = ?,
                    project_details = ?,
                    project_status = ?,
                    updated_at = NOW()
                WHERE project_id = ?
                RETURNING project_id, project_name, project_building,
                          project_details, project_status, created_at, updated_at
                """,
                body.projectName().trim(),
                body.projectBuilding(),
                body.projectDetails(),
                projectStatus(body.projectStatus()),
                projectId);

        if (result.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND, "Project not found");
        }

        return result.get(0);
    }

    @DeleteMapping("/projects/{projectId}")
    @Transactional
    @PreAuthorize("hasAnyRole('ADMIN', 'BIM_LEADER')")
    public void deleteProject(@PathVariable long projectId) {
        int assignments = jdbc.queryForObject("""
                SELECT COUNT(*) FROM project_assignments WHERE project_id = ?
                """, Integer.class, projectId);

        if (assignments > 0) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Remove or cancel project assignments before deleting this project.");
        }

        int deleted = jdbc.update(
                "DELETE FROM projects WHERE project_id = ?", projectId);

        if (deleted == 0) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND, "Project not found");
        }
    }

    @GetMapping("/projects/{projectId}/assignments")
    @PreAuthorize("hasAnyRole('ADMIN', 'BIM_LEADER', 'BIM_MEMBER')")
    public List<Map<String, Object>> getAssignments(
            @PathVariable long projectId,
            Authentication auth) {

        if (hasRole(auth, "ADMIN") || hasRole(auth, "BIM_LEADER")) {
            return jdbc.queryForList("""
                                        SELECT a.assignment_id, a.project_id, a.employee_id,
                                               e.employee_code, e.first_name, e.last_name,
                                               a.assignment_start_date, a.assignment_end_date,
                                               a.assignment_progress, a.assignment_status,
                                               a.assignment_notes, a.level, a.traits,
                    a.created_at, a.updated_at, a.file_name
                                        FROM project_assignments a
                                        JOIN employees e ON e.employee_id = a.employee_id
                                        WHERE a.project_id = ?
                                        ORDER BY e.first_name, e.last_name
                                        """, projectId);
        }

        return jdbc.queryForList("""
                                SELECT a.assignment_id, a.project_id, a.employee_id,
                                       e.employee_code, e.first_name, e.last_name,
                                       a.assignment_start_date, a.assignment_end_date,
                                       a.assignment_progress, a.assignment_status,
                                       a.assignment_notes, a.level, a.traits,
                a.created_at, a.updated_at, a.file_name
                                FROM project_assignments a
                                JOIN employees e ON e.employee_id = a.employee_id
                                JOIN app_users u ON u.employee_id = a.employee_id
                                WHERE a.project_id = ?
                                  AND LOWER(u.username) = LOWER(?)
                                ORDER BY e.first_name, e.last_name
                                """, projectId, auth.getName());
    }

    @PostMapping("/projects/{projectId}/assignments")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN', 'BIM_LEADER')")
    public Map<String, Object> createAssignment(
            @PathVariable long projectId,
            @RequestBody AssignmentRequest body) {

        if (body.employeeId() == null || body.startDate() == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Employee and start date are required.");
        }

        if (body.endDate() != null && body.endDate().isBefore(body.startDate())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "End date cannot precede start date.");
        }

        String level = body.level() == null || body.level().isBlank()
                ? null
                : body.level().trim();

        String traits = validateTrait(body.traits());

        if (level != null && level.length() > 50) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Level cannot exceed 50 characters.");
        }

        return jdbc.queryForMap("""
                INSERT INTO project_assignments
                    (project_id, employee_id, assignment_start_date,
                     assignment_end_date, assignment_progress,
                     assignment_status, assignment_notes, level, traits)
                VALUES (?, ?, ?, ?, 0, 'ASSIGNED', ?, ?, ?)
                RETURNING assignment_id, project_id, employee_id,
                          assignment_start_date, assignment_end_date,
                          assignment_progress, assignment_status,
                          assignment_notes, level, traits,
                          created_at, updated_at
                """,
                projectId,
                body.employeeId(),
                Date.valueOf(body.startDate()),
                body.endDate() == null ? null : Date.valueOf(body.endDate()),
                body.notes(),
                level,
                traits);
    }

    @PutMapping("/assignments/{assignmentId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'BIM_LEADER')")
    public Map<String, Object> updateAssignment(
            @PathVariable long assignmentId,
            @RequestBody AssignmentUpdateRequest body) {

        if (body.employeeId() == null || body.startDate() == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Employee and start date are required.");
        }

        if (body.endDate() != null &&
                body.endDate().isBefore(body.startDate())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "End date cannot precede start date.");
        }

        if (body.progress() != null &&
                (body.progress().compareTo(BigDecimal.ZERO) < 0 ||
                        body.progress().compareTo(new BigDecimal("100")) > 0)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Progress must be between 0 and 100.");
        }

        String status = body.status() == null
                ? null
                : body.status().trim().toUpperCase();

        if (status != null && !List.of(
                "ASSIGNED", "IN_PROGRESS", "COMPLETED",
                "ON_HOLD", "CANCELLED").contains(status)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Invalid assignment status.");
        }

        String level = body.level() == null || body.level().isBlank()
                ? null
                : body.level().trim();

        if (level != null && level.length() > 50) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Level cannot exceed 50 characters.");
        }

        String traits = validateTrait(body.traits());

        List<Map<String, Object>> result = jdbc.queryForList("""
                UPDATE project_assignments
                SET employee_id = ?,
                    assignment_start_date = ?,
                    assignment_end_date = ?,
                    assignment_notes = ?,
                    assignment_progress = COALESCE(?, assignment_progress),
                    assignment_status = COALESCE(?, assignment_status),
                    level = ?,
                    traits = ?,
                    updated_at = NOW()
                WHERE assignment_id = ?
                RETURNING assignment_id, project_id, employee_id,
                          assignment_start_date, assignment_end_date,
                          assignment_progress, assignment_status,
                          assignment_notes, level, traits,
                          file_name, created_at, updated_at
                """,
                body.employeeId(),
                Date.valueOf(body.startDate()),
                body.endDate() == null ? null : Date.valueOf(body.endDate()),
                body.notes(),
                body.progress(),
                status,
                level,
                traits,
                assignmentId);

        if (result.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND, "Assignment not found.");
        }

        return result.get(0);
    }

    @PatchMapping("/assignments/{assignmentId}/file-name")
    @PreAuthorize("hasAnyRole('ADMIN', 'BIM_LEADER', 'BIM_MEMBER')")
    public Map<String, Object> updateAssignmentFileName(
            @PathVariable long assignmentId,
            @RequestBody FileNameRequest body,
            Authentication auth) {

        if (body.fileName() != null && body.fileName().length() > 255) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "File name cannot exceed 255 characters.");
        }

        String fileName = body.fileName() == null || body.fileName().isBlank()
                ? null
                : body.fileName().trim();

        boolean privileged = hasRole(auth, "ADMIN") || hasRole(auth, "BIM_LEADER");

        List<Map<String, Object>> result;

        if (privileged) {
            result = jdbc.queryForList("""
                    UPDATE project_assignments
                    SET file_name = ?,
                        updated_at = NOW()
                    WHERE assignment_id = ?
                    RETURNING assignment_id, project_id, employee_id,
                              file_name, updated_at
                    """, fileName, assignmentId);
        } else {
            result = jdbc.queryForList("""
                    UPDATE project_assignments a
                    SET file_name = ?,
                        updated_at = NOW()
                    WHERE a.assignment_id = ?
                      AND a.employee_id = (
                          SELECT u.employee_id
                          FROM app_users u
                          WHERE LOWER(u.username) = LOWER(?)
                      )
                    RETURNING a.assignment_id, a.project_id, a.employee_id,
                              a.file_name, a.updated_at
                    """, fileName, assignmentId, auth.getName());
        }

        if (result.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND, "Assignment not found.");
        }

        return result.get(0);
    }

    // Members can update only progress and status on their own assignments.
    // They cannot submit an employee ID to impersonate another member.
    @PatchMapping("/assignments/{assignmentId}/progress")
    @PreAuthorize("hasAnyRole('ADMIN', 'BIM_LEADER', 'BIM_MEMBER')")
    public Map<String, Object> updateProgress(
            @PathVariable long assignmentId,
            @RequestBody ProgressRequest body,
            Authentication auth) {

        if (body.progress() == null ||
                body.progress().compareTo(BigDecimal.ZERO) < 0 ||
                body.progress().compareTo(new BigDecimal("100")) > 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Progress must be between 0 and 100.");
        }

        String status = body.status() == null
                ? null
                : body.status().trim().toUpperCase();

        if (status != null && !List.of(
                "ASSIGNED", "IN_PROGRESS", "COMPLETED",
                "ON_HOLD", "CANCELLED").contains(status)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Invalid assignment status.");
        }

        boolean privileged = hasRole(auth, "ADMIN") || hasRole(auth, "BIM_LEADER");

        List<Map<String, Object>> result;

        if (privileged) {
            result = jdbc.queryForList("""
                    UPDATE project_assignments
                    SET assignment_progress = ?,
                        assignment_status = COALESCE(?, assignment_status),
                        updated_at = NOW()
                    WHERE assignment_id = ?
                    RETURNING assignment_id, project_id, employee_id,
                              assignment_progress, assignment_status, updated_at
                    """, body.progress(), status, assignmentId);
        } else {
            result = jdbc.queryForList("""
                    UPDATE project_assignments a
                    SET assignment_progress = ?,
                        assignment_status = COALESCE(?, a.assignment_status),
                        updated_at = NOW()
                    WHERE a.assignment_id = ?
                      AND a.employee_id = (
                          SELECT u.employee_id
                          FROM app_users u
                          WHERE LOWER(u.username) = LOWER(?)
                      )
                    RETURNING a.assignment_id, a.project_id, a.employee_id,
                              a.assignment_progress, a.assignment_status,
                              a.updated_at
                    """, body.progress(), status, assignmentId, auth.getName());
        }

        if (result.isEmpty()) {
            // Same response whether the assignment is missing or belongs to
            // another employee, to avoid disclosing other members' records.
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND, "Assignment not found.");
        }

        return result.get(0);
    }

    // Return assignments belonging only to the currently logged-in employee.
    @GetMapping("/assignments/my")
    @PreAuthorize("hasAnyRole('ADMIN', 'BIM_LEADER', 'BIM_MEMBER')")
    public List<Map<String, Object>> getMyAssignments(Authentication auth) {
        return jdbc.queryForList("""
                                SELECT
                                    a.assignment_id,
                                    a.project_id,
                                    a.employee_id,
                                    p.project_name,
                                    p.project_building,
                                    a.assignment_start_date,
                                    a.assignment_end_date,
                                    a.assignment_progress,
                                    a.assignment_status,
                a.assignment_notes,
                a.level,
                a.traits,
                a.file_name
                                FROM project_assignments a
                                JOIN projects p ON p.project_id = a.project_id
                                JOIN app_users u ON u.employee_id = a.employee_id
                                WHERE LOWER(u.username) = LOWER(?)
                                AND a.assignment_status IN ('ASSIGNED', 'IN_PROGRESS')
                                ORDER BY
                                    a.assignment_end_date NULLS LAST,
                                    a.assignment_start_date,
                                    a.assignment_id
                                """, auth.getName());
    }

    private boolean hasRole(Authentication auth, String role) {
        return auth.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_" + role));
    }

    private void validateProject(ProjectRequest body) {
        if (body.projectName() == null ||
                body.projectName().isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Project name is required.");
        }
    }

    private String projectStatus(String status) {
        String value = status == null ? "ACTIVE" : status.trim().toUpperCase();

        if (!List.of(
                "PLANNED", "ACTIVE", "ON_HOLD",
                "COMPLETED", "CANCELLED").contains(value)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Invalid project status.");
        }

        return value;
    }

    public record ProjectRequest(
            String projectName,
            String projectBuilding,
            String projectDetails,
            String projectStatus) {
    }

    public record AssignmentRequest(
            Long employeeId,
            LocalDate startDate,
            LocalDate endDate,
            String notes,
            String level,
            String traits) {
    }

    public record ProgressRequest(
            BigDecimal progress,
            String status) {
    }

    public record AssignmentUpdateRequest(
            Long employeeId,
            LocalDate startDate,
            LocalDate endDate,
            String notes,
            BigDecimal progress,
            String status,
            String level,
            String traits) {
    }

    public record FileNameRequest(String fileName) {
    }

    private String validateTrait(String trait) {
        if (trait == null || trait.isBlank()) {
            return null;
        }

        String value = trait.trim();

        if (!List.of(
                "ACMV",
                "Electrical",
                "Fire Protection",
                "Domestic Cold Water",
                "Sanitary",
                "Architecture",
                "Structure").contains(value)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Invalid assignment trait.");
        }

        return value;
    }

}
