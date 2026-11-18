
package com.redstack_api.api.controller;

import org.springframework.security.access.prepost.PreAuthorize;
import java.util.ArrayList;

import java.math.BigDecimal;
import java.sql.Date;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import tools.jackson.databind.json.JsonMapper;

import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Set;

import org.springframework.transaction.annotation.Transactional;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/attendance")
public class AttendanceController {

    private static final ZoneId MALAYSIA_ZONE = ZoneId.of("Asia/Kuala_Lumpur");

    private final JdbcTemplate jdbc;
    private final JsonMapper objectMapper;

    public AttendanceController(
            JdbcTemplate jdbc,
            JsonMapper objectMapper) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
    }

    private Long getEmployeeId(Authentication authentication) {
        try {
            return jdbc.queryForObject(
                    """
                            SELECT employee_id
                            FROM app_users
                            WHERE LOWER(username) = LOWER(?)
                            """,
                    Long.class,
                    authentication.getName());
        } catch (EmptyResultDataAccessException ex) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Your account is not linked to an employee record.");
        }
    }

    private LocalDate todayInMalaysia() {
        return LocalDate.now(MALAYSIA_ZONE);
    }

    private Map<String, Object> findToday(
            Long employeeId, LocalDate today) {

        List<Map<String, Object>> rows = jdbc.queryForList(
                """
                        SELECT attendance_id, employee_id, attendance_date,
                               check_in_at, check_out_at, is_overtime,is_weekend,
                               overtime_id, notes
                        FROM public.attendance_records
                        WHERE employee_id = ?
                          AND attendance_date = ?
                        """,
                employeeId,
                Date.valueOf(today));

        return rows.isEmpty() ? null : rows.get(0);
    }

    @GetMapping("/today")
    public ResponseEntity<Map<String, Object>> getToday(
            Authentication authentication) {

        Long employeeId = getEmployeeId(authentication);
        Map<String, Object> record = findToday(employeeId, todayInMalaysia());

        if (record == null) {
            return ResponseEntity.noContent().build();
        }

        return ResponseEntity.ok(record);
    }

    @GetMapping
    public List<Map<String, Object>> getHistory(
            @RequestParam String month,
            Authentication authentication) {

        Long employeeId = getEmployeeId(authentication);

        final YearMonth selectedMonth;

        try {
            selectedMonth = YearMonth.parse(month);
        } catch (Exception ex) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Month must use YYYY-MM format.");
        }

        LocalDate start = selectedMonth.atDay(1);
        LocalDate end = selectedMonth.plusMonths(1).atDay(1);

        return jdbc.queryForList(
                """
                        SELECT
                            TO_CHAR(a.attendance_date, 'YYYY-MM-DD') AS attendance_date,
                            a.employee_id,
                            a.is_weekend,
                            a.check_in_at,
                            a.check_out_at,
                            a.is_overtime,
                            a.overtime_id,
                            a.notes,

                            (
                                SELECT COALESCE(
                                    jsonb_agg(
                                        assignment ||
                                        jsonb_build_object(
                                            'traits', pa.traits,
                                            'level', pa.level
                                        )
                                    ),
                                    '[]'::jsonb
                                )::text
                                FROM jsonb_array_elements(
                                    COALESCE(a.assignments, '[]'::jsonb)
                                ) AS assignment
                                LEFT JOIN public.project_assignments pa
                                    ON pa.assignment_id =
                                        NULLIF(assignment->>'assignment_id', '')::BIGINT
                            ) AS assignments,

                            a.assignment_progress::text AS assignment_progress

                        FROM public.attendance_records a
                        WHERE a.employee_id = ?
                        AND a.attendance_date >= ?
                        AND a.attendance_date < ?
                        ORDER BY a.attendance_date DESC
                                                                        """,
                employeeId,
                Date.valueOf(start),
                Date.valueOf(end));

    }

    @GetMapping("/tracker")
    @PreAuthorize("hasAnyRole('ADMIN', 'HR')")
    public List<Map<String, Object>> getAttendanceTracker(
            @RequestParam(required = false) String employeeName,
            @RequestParam(required = false) Integer day,
            @RequestParam(required = false) Integer month,
            @RequestParam(required = false) Integer year) {

        if (day != null && (day < 1 || day > 31)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Day must be between 1 and 31.");
        }

        if (month != null && (month < 1 || month > 12)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Month must be between 1 and 12.");
        }

        if (year != null && (year < 2000 || year > 2100)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Invalid year.");
        }

        StringBuilder sql = new StringBuilder("""
                            SELECT
                                a.attendance_id,
                                a.employee_id,
                                e.employee_code,
                                e.first_name,
                                e.last_name,
                                CONCAT_WS(' ', e.first_name, e.last_name) AS employee_name,
                                TO_CHAR(a.attendance_date, 'YYYY-MM-DD') AS attendance_date,
                                a.is_weekend,
                                a.check_in_at,
                                a.check_out_at,
                                a.is_overtime,
                                a.overtime_id,

                                EXISTS (
                                    SELECT 1
                                    FROM public.overtime_records o
                                    WHERE o.employee_id = a.employee_id
                                    AND o.ot_date = a.attendance_date
                                ) AS has_overtime,

                                a.notes,

                                (
                                    SELECT COALESCE(
                                        jsonb_agg(
                                            assignment ||
                                            jsonb_build_object(
                                                'traits', pa.traits,
                                                'level', pa.level
                                            )
                                        ),
                                        '[]'::jsonb
                                    )::text
                                    FROM jsonb_array_elements(
                                        COALESCE(a.assignments, '[]'::jsonb)
                                    ) AS assignment
                                    LEFT JOIN public.project_assignments pa
                                        ON pa.assignment_id =
                                        NULLIF(assignment->>'assignment_id', '')::BIGINT
                                ) AS assignments,

                                a.assignment_progress::text AS assignment_progress
                                                            FROM public.attendance_records a
                                                            JOIN public.employees e
                                                                ON e.employee_id = a.employee_id
                                                            WHERE 1 = 1
                                                            """);

        List<Object> params = new ArrayList<>();

        if (employeeName != null && !employeeName.isBlank()) {
            sql.append("""
                    AND (
                        LOWER(CONCAT_WS(' ', e.first_name, e.last_name))
                        LIKE ?
                        OR LOWER(e.employee_code) LIKE ?
                    )
                    """);

            String search = "%" + employeeName.trim().toLowerCase() + "%";
            params.add(search);
            params.add(search);
        }

        if (day != null) {
            sql.append(" AND EXTRACT(DAY FROM a.attendance_date) = ?");
            params.add(day);
        }

        if (month != null) {
            sql.append(" AND EXTRACT(MONTH FROM a.attendance_date) = ?");
            params.add(month);
        }

        if (year != null) {
            sql.append(" AND EXTRACT(YEAR FROM a.attendance_date) = ?");
            params.add(year);
        }

        sql.append("""
                 ORDER BY a.attendance_date DESC, employee_name ASC
                """);

        return jdbc.queryForList(sql.toString(), params.toArray());
    }

    @PostMapping("/clock-in")
    public ResponseEntity<Map<String, Object>> clockIn(
            Authentication authentication) {

        Long employeeId = getEmployeeId(authentication);
        LocalDate today = todayInMalaysia();

        boolean isWeekend = today.getDayOfWeek() == DayOfWeek.SATURDAY
                || today.getDayOfWeek() == DayOfWeek.SUNDAY;

        if (findToday(employeeId, today) != null) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "An attendance record already exists for today.");
        }

        try {
            Map<String, Object> record = jdbc.queryForMap(
                    """
                            INSERT INTO public.attendance_records
                                (employee_id, attendance_date, is_weekend,
                                 check_in_at, is_overtime, created_at, updated_at)
                            VALUES (?, ?, ?, NOW(), FALSE, NOW(), NOW())
                            RETURNING attendance_id, employee_id, attendance_date,
                                      is_weekend, check_in_at, check_out_at, is_overtime,
                                      overtime_id, notes
                            """,
                    employeeId,
                    Date.valueOf(today),
                    isWeekend);

            return ResponseEntity.status(HttpStatus.CREATED).body(record);

        } catch (DuplicateKeyException ex) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "You have already clocked in today.");
        }
    }

    @Transactional
    @PostMapping("/clock-out")

    public ResponseEntity<Map<String, Object>> clockOut(
            Authentication authentication,
            @RequestBody ClockOutRequest body) {

        Long employeeId = getEmployeeId(authentication);
        LocalDate today = todayInMalaysia();

        if (body.assignments() == null || body.assignments().isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Select at least one assignment or Other.");
        }

        Set<Long> selectedIds = new HashSet<>();

        for (WorkAssignment item : body.assignments()) {
            if (item.name() == null || item.name().isBlank()) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Every selected work item must have a name.");
            }

            if (item.assignment_id() == null) {
                if (!"Other".equalsIgnoreCase(item.name())
                        || item.description() == null
                        || item.description().isBlank()) {
                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST,
                            "Please describe Other work.");
                }
            } else {
                selectedIds.add(item.assignment_id());
            }
        }

        if (body.assignment_progress() == null
                || body.assignment_progress().size() != body.assignments().size()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Progress must be provided for every selected work item.");
        }

        for (WorkProgress item : body.assignment_progress()) {
            if (item.progress() < 0 || item.progress() > 100) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Progress must be between 0 and 100.");
            }
        }

        for (Long assignmentId : selectedIds) {
            Integer valid = jdbc.queryForObject("""
                    SELECT COUNT(*)
                    FROM project_assignments a
                    JOIN app_users u ON u.employee_id = a.employee_id
                    WHERE LOWER(u.username) = LOWER(?)
                      AND a.assignment_id = ?
                      AND a.assignment_status <> 'CANCELLED'
                    """, Integer.class, authentication.getName(), assignmentId);

            if (valid == null || valid != 1) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "A selected assignment is not active or does not belong to your account.");
            }
        }

        List<Map<String, Object>> progressHistory = new ArrayList<>();

        for (WorkProgress item : body.assignment_progress()) {

            Map<String, Object> history = new LinkedHashMap<>();

            history.put("assignment_id", item.assignment_id());
            history.put("progress", item.progress());
            history.put("name", item.name());

            // Other work has no linked project assignment.
            if (item.assignment_id() == null) {
                history.put("progress_before", null);
                progressHistory.add(history);
                continue;
            }

            // Capture progress before updating it.
            BigDecimal previousProgress = jdbc.queryForObject("""
                    SELECT assignment_progress
                    FROM project_assignments
                    WHERE assignment_id = ?
                      AND employee_id = ?
                      AND assignment_status <> 'CANCELLED'
                    FOR UPDATE
                    """,
                    BigDecimal.class,
                    item.assignment_id(),
                    employeeId);

            history.put(
                    "progress_before",
                    previousProgress == null ? 0 : previousProgress);

            int updated = jdbc.update("""
                    UPDATE public.project_assignments
                    SET assignment_progress = ?,
                        updated_at = NOW()
                    WHERE assignment_id = ?
                      AND employee_id = ?
                      AND assignment_status <> 'CANCELLED'
                    """,
                    item.progress(),
                    item.assignment_id(),
                    employeeId);

            if (updated != 1) {
                throw new IllegalStateException(
                        "Could not update progress for assignment "
                                + item.assignment_id());
            }

            progressHistory.add(history);
        }

        if (!selectedIds.isEmpty()) {
            Integer validCount = jdbc.queryForObject("""
                    SELECT COUNT(DISTINCT a.assignment_id)
                    FROM project_assignments a
                    JOIN app_users u ON u.employee_id = a.employee_id
                    WHERE LOWER(u.username) = LOWER(?)
                      AND a.assignment_id = ANY (?)
                      AND a.assignment_status <> 'CANCELLED'
                    """,
                    Integer.class,
                    authentication.getName(),
                    jdbc.execute(
                            (org.springframework.jdbc.core.ConnectionCallback<java.sql.Array>) connection -> connection
                                    .createArrayOf(
                                            "int8", selectedIds.toArray())));

            if (validCount == null || validCount != selectedIds.size()) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "One or more selected assignments are not active assignments belonging to your account.");
            }
        }

        final String assignmentsJson;
        final String progressJson;

        assignmentsJson = objectMapper.writeValueAsString(body.assignments());
        progressJson = objectMapper.writeValueAsString(progressHistory);

        List<Map<String, Object>> rows = jdbc.queryForList("""
                                UPDATE public.attendance_records
                SET check_out_at = NOW(),
                    is_weekend = EXTRACT(ISODOW FROM attendance_date) IN (6, 7),
                    assignments = CAST(? AS jsonb),
                    assignment_progress = CAST(? AS jsonb),
                    updated_at = NOW()
                    WHERE employee_id = ?
                        AND attendance_date = ?
                        AND check_in_at IS NOT NULL
                        AND check_out_at IS NULL
                    RETURNING attendance_id, employee_id, attendance_date,
                    is_weekend, check_in_at, check_out_at, is_overtime,
                    overtime_id, assignments, assignment_progress, notes
                                """,
                assignmentsJson,
                progressJson,
                employeeId,
                Date.valueOf(today));

        if (rows.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "There is no active clock-in to clock out from today.");
        }

        return ResponseEntity.ok(rows.get(0));
    }

    public record ClockOutRequest(
            List<WorkAssignment> assignments,
            @com.fasterxml.jackson.annotation.JsonProperty("assignment_progress") List<WorkProgress> assignment_progress) {
    }

    public record WorkAssignment(
            @com.fasterxml.jackson.annotation.JsonProperty("assignment_id") Long assignment_id,
            String name,
            String description) {
    }

    public record WorkProgress(
            @com.fasterxml.jackson.annotation.JsonProperty("assignment_id") Long assignment_id,
            String name,
            String description,
            Integer progress) {
    }
}
