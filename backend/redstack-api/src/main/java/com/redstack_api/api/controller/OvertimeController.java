package com.redstack_api.api.controller;

import java.sql.Date;
import java.sql.Time;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.YearMonth;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import java.util.ArrayList;
import java.util.LinkedHashMap;

import tools.jackson.databind.json.JsonMapper;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import org.springframework.security.access.prepost.PreAuthorize;

@RestController
@RequestMapping("/api/overtime")
public class OvertimeController {

        private final JdbcTemplate jdbc;
        private final JsonMapper objectMapper;

        public OvertimeController(
                        JdbcTemplate jdbc,
                        JsonMapper objectMapper) {
                this.jdbc = jdbc;
                this.objectMapper = objectMapper;
        }

        private Long getEmployeeId(Authentication authentication) {
                Long employeeId = jdbc.queryForObject(
                                """
                                                SELECT employee_id
                                                FROM public.app_users
                                                WHERE LOWER(username) = LOWER(?)
                                                """,
                                Long.class,
                                authentication.getName());

                if (employeeId == null) {
                        throw new ResponseStatusException(
                                        HttpStatus.FORBIDDEN,
                                        "Your account is not linked to an employee record.");
                }

                return employeeId;
        }

        // Submit a new OT record.

        @Transactional
        @PostMapping
        public ResponseEntity<Map<String, Object>> submitOvertime(
                        Authentication authentication,
                        @RequestBody OvertimeRequest body) {

                Long employeeId = getEmployeeId(authentication);

                if (body.ot_date() == null
                                || body.ot_clock_in() == null
                                || body.ot_clock_out() == null) {
                        throw new ResponseStatusException(
                                        HttpStatus.BAD_REQUEST,
                                        "OT date, clock-in and clock-out are required.");
                }

                if (body.ot_clock_in().equals(body.ot_clock_out())) {
                        throw new ResponseStatusException(
                                        HttpStatus.BAD_REQUEST,
                                        "OT clock-in and clock-out cannot be the same.");
                }

                if (body.assignments() == null || body.assignments().isEmpty()) {
                        throw new ResponseStatusException(
                                        HttpStatus.BAD_REQUEST,
                                        "Select at least one assignment or Other.");
                }

                if (body.assignment_progress() == null
                                || body.assignment_progress().size() != body.assignments().size()) {
                        throw new ResponseStatusException(
                                        HttpStatus.BAD_REQUEST,
                                        "Progress must be provided for every selected work item.");
                }

                // Validate selected work items and collect their IDs.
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

                                if (!selectedIds.add(null)) {
                                        throw new ResponseStatusException(
                                                        HttpStatus.BAD_REQUEST,
                                                        "Other work can only be selected once.");
                                }

                        } else if (!selectedIds.add(item.assignment_id())) {
                                throw new ResponseStatusException(
                                                HttpStatus.BAD_REQUEST,
                                                "An assignment cannot be selected more than once.");
                        }
                }

                // Validate progress entries and collect their IDs.
                Set<Long> progressIds = new HashSet<>();

                // Store progress history for this OT submission.
                List<Map<String, Object>> progressHistory = new ArrayList<>();

                for (WorkProgress item : body.assignment_progress()) {

                        if (item.progress() == null
                                        || item.progress() < 0
                                        || item.progress() > 100) {
                                throw new ResponseStatusException(
                                                HttpStatus.BAD_REQUEST,
                                                "Progress must be between 0 and 100.");
                        }

                        if (!progressIds.add(item.assignment_id())) {
                                throw new ResponseStatusException(
                                                HttpStatus.BAD_REQUEST,
                                                "An assignment progress entry cannot be duplicated.");
                        }

                        Map<String, Object> history = new LinkedHashMap<>();

                        history.put("assignment_id", item.assignment_id());
                        history.put("name", item.name());
                        history.put("progress", item.progress());

                        // Other work has no linked project assignment.
                        if (item.assignment_id() == null) {
                                history.put("progress_before", null);
                                progressHistory.add(history);
                                continue;
                        }

                        // Check ownership and lock the assignment row.
                        List<Integer> currentRows = jdbc.query(
                                        """
                                                        SELECT assignment_progress
                                                        FROM public.project_assignments
                                                        WHERE assignment_id = ?
                                                          AND employee_id = ?
                                                          AND assignment_status <> 'CANCELLED'
                                                        FOR UPDATE
                                                        """,
                                        (rs, rowNum) -> rs.getInt("assignment_progress"),
                                        item.assignment_id(),
                                        employeeId);

                        if (currentRows.isEmpty()) {
                                throw new ResponseStatusException(
                                                HttpStatus.BAD_REQUEST,
                                                "A selected assignment is not active or does not belong to your account.");
                        }

                        int currentProgress = currentRows.get(0);

                        // Prevent progress from going backwards.
                        if (item.progress() < currentProgress) {
                                throw new ResponseStatusException(
                                                HttpStatus.BAD_REQUEST,
                                                "Assignment progress cannot be lower than its current database value of "
                                                                + currentProgress + "%.");
                        }

                        // Capture progress before this OT submission.
                        history.put("progress_before", currentProgress);

                        // Update assignment progress.
                        int updated = jdbc.update(
                                        """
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

                // Ensure progress entries match selected work items.
                if (!selectedIds.equals(progressIds)) {
                        throw new ResponseStatusException(
                                        HttpStatus.BAD_REQUEST,
                                        "Assignment progress does not match the selected assignments.");
                }

                // Convert assignment information into JSON.
                final String assignmentsJson;
                final String progressJson;

                try {
                        assignmentsJson = objectMapper.writeValueAsString(body.assignments());
                        progressJson = objectMapper.writeValueAsString(progressHistory);
                } catch (Exception ex) {
                        throw new ResponseStatusException(
                                        HttpStatus.BAD_REQUEST,
                                        "Unable to process the OT assignment information.");
                }

                // Insert the overtime record.
                Map<String, Object> record = jdbc.queryForMap(
                                """
                                                INSERT INTO public.overtime_records
                                                    (
                                                        employee_id,
                                                        ot_date,
                                                        ot_clock_in,
                                                        ot_clock_out,
                                                        assignments,
                                                        assignment_progress
                                                    )
                                                VALUES (?, ?, ?, ?, CAST(? AS jsonb), CAST(? AS jsonb))
                                                RETURNING
                                                    overtime_id,
                                                    employee_id,
                                                    submitted_at,
                                                    ot_date,
                                                    ot_clock_in,
                                                    ot_clock_out,
                                                    assignments::text AS assignments,
                                                    assignment_progress::text AS assignment_progress
                                                """,
                                employeeId,
                                Date.valueOf(body.ot_date()),
                                Time.valueOf(body.ot_clock_in()),
                                Time.valueOf(body.ot_clock_out()),
                                assignmentsJson,
                                progressJson);

                return ResponseEntity.status(HttpStatus.CREATED).body(record);
        }

        // Retrieve OT records for a month or a specific date.
        @GetMapping
        public List<Map<String, Object>> getOvertime(
                        @RequestParam(required = false) String month,
                        @RequestParam(required = false) String date,
                        Authentication authentication) {

                Long employeeId = getEmployeeId(authentication);

                if ((month == null && date == null)
                                || (month != null && date != null)) {
                        throw new ResponseStatusException(
                                        HttpStatus.BAD_REQUEST,
                                        "Provide either month (YYYY-MM) or date (YYYY-MM-DD).");
                }

                if (date != null) {
                        final LocalDate selectedDate;

                        try {
                                selectedDate = LocalDate.parse(date);
                        } catch (Exception ex) {
                                throw new ResponseStatusException(
                                                HttpStatus.BAD_REQUEST,
                                                "Date must use YYYY-MM-DD format.");
                        }

                        return jdbc.queryForList(
                                        """
                                                        SELECT
                                                            overtime_id,
                                                            employee_id,
                                                            submitted_at,
                                                            TO_CHAR(ot_date, 'YYYY-MM-DD') AS ot_date,
                                                            ot_clock_in,
                                                            ot_clock_out,
                                                            assignments::text AS assignments,
                                                            assignment_progress::text AS assignment_progress
                                                        FROM public.overtime_records
                                                        WHERE employee_id = ?
                                                          AND ot_date = ?
                                                        ORDER BY submitted_at DESC
                                                        """,
                                        employeeId,
                                        Date.valueOf(selectedDate));
                }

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
                                                    overtime_id,
                                                    employee_id,
                                                    submitted_at,
                                                    ot_date,
                                                    ot_clock_in,
                                                    ot_clock_out,
                                                    assignments::text AS assignments,
                                                    assignment_progress::text AS assignment_progress
                                                FROM public.overtime_records
                                                WHERE employee_id = ?
                                                  AND ot_date >= ?
                                                  AND ot_date < ?
                                                ORDER BY ot_date DESC, submitted_at DESC
                                                """,
                                employeeId,
                                Date.valueOf(start),
                                Date.valueOf(end));
        }

        @GetMapping("/tracker")
        @PreAuthorize("hasAnyRole('ADMIN', 'HR')")
        public List<Map<String, Object>> getOvertimeForTracker(
                        @RequestParam Long employeeId,
                        @RequestParam String date) {

                final LocalDate selectedDate;

                try {
                        selectedDate = LocalDate.parse(date);
                } catch (Exception ex) {
                        throw new ResponseStatusException(
                                        HttpStatus.BAD_REQUEST,
                                        "Date must use YYYY-MM-DD format.");
                }

                return jdbc.queryForList(
                                """
                                                SELECT
                                                    overtime_id,
                                                    employee_id,
                                                    submitted_at,
                                                    TO_CHAR(ot_date, 'YYYY-MM-DD') AS ot_date,
                                                    ot_clock_in,
                                                    ot_clock_out,
                                                    assignments::text AS assignments,
                                                    assignment_progress::text AS assignment_progress
                                                FROM public.overtime_records
                                                WHERE employee_id = ?
                                                  AND ot_date = ?
                                                ORDER BY submitted_at DESC
                                                """,
                                employeeId,
                                Date.valueOf(selectedDate));
        }

        public record OvertimeRequest(
                        LocalDate ot_date,
                        LocalTime ot_clock_in,
                        LocalTime ot_clock_out,
                        List<WorkAssignment> assignments,
                        List<WorkProgress> assignment_progress) {
        }

        public record WorkAssignment(
                        Long assignment_id,
                        String name,
                        String description) {
        }

        public record WorkProgress(
                        Long assignment_id,
                        String name,
                        String description,
                        Integer progress) {
        }
}