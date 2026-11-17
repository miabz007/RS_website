package com.redstack_api.api.controller;

import java.math.BigDecimal;
import java.sql.Date;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import java.io.ByteArrayOutputStream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import com.redstack_api.api.service.TimesheetExcelService;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/timesheets")
@PreAuthorize("hasAnyRole('ADMIN', 'HR')")
public class TimesheetController {

    private final JdbcTemplate jdbc;
    private final TimesheetExcelService excelService;

    public TimesheetController(
            JdbcTemplate jdbc,
            TimesheetExcelService excelService) {
        this.jdbc = jdbc;
        this.excelService = excelService;
    }

    @GetMapping("/preview")
    public List<Map<String, Object>> getTimesheetPreview(
            @RequestParam String month,
            @RequestParam(required = false) Long employeeId) {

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

        // Retrieve employees.
        String employeeSql = """
                SELECT
                    employee_id,
                    employee_code,
                    first_name,
                    last_name,
                    email,
                    department,
                    job_title
                FROM public.employees
                """ + (employeeId == null
                ? "ORDER BY first_name, last_name"
                : "WHERE employee_id = ? ORDER BY first_name, last_name");

        List<Map<String, Object>> employees = employeeId == null
                ? jdbc.queryForList(employeeSql)
                : jdbc.queryForList(employeeSql, employeeId);

        if (employeeId != null && employees.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Employee not found.");
        }

        List<Map<String, Object>> reports = new ArrayList<>();

        for (Map<String, Object> employee : employees) {

            Long currentEmployeeId = ((Number) employee.get("employee_id")).longValue();

            // Retrieve weekday attendance and calculate normal hours.
            List<Map<String, Object>> attendance = jdbc.queryForList(
                    """
                            SELECT
                                a.attendance_id,
                                TO_CHAR(a.attendance_date, 'YYYY-MM-DD')
                                    AS attendance_date,
                                TO_CHAR(a.attendance_date, 'FMDay')
                                    AS day_name,
                                a.check_in_at,
                                a.check_out_at,
                                a.assignment_progress::text AS assignment_progress,

                                CASE
                                    WHEN a.check_in_at IS NULL
                                      OR a.check_out_at IS NULL
                                    THEN 0.00

                                    ELSE
                                        LEAST(
                                            480,
                                            GREATEST(
                                                0,
                                                FLOOR(
                                                    EXTRACT(
                                                        EPOCH FROM
                                                        (a.check_out_at - a.check_in_at)
                                                    ) / 60
                                                ) - 60
                                            )
                                        ) / 60.0
                                END AS normal_hours,

                                COALESCE(assignment_data.assignments, '[]'::jsonb)::text
                                    AS assignments

                            FROM public.attendance_records a

                            LEFT JOIN LATERAL (
                                SELECT jsonb_agg(
                                    jsonb_build_object(
                                        'assignment_id',
                                            NULLIF(item->>'assignment_id', '')::bigint,
                                        'name',
                                            item->>'name',
                                        'description',
                                            item->>'description',
                                        'file_name',
                                            pa.file_name,
                                        'project_name',
                                            p.project_name,
                                        'assignment_notes',
                                            pa.assignment_notes,
                                        'traits',
                                            pa.traits,
                                        'level',
                                            pa.level
                                    )
                                ) AS assignments

                                FROM jsonb_array_elements(
                                    COALESCE(a.assignments, '[]'::jsonb)
                                ) AS x(item)

                                LEFT JOIN public.project_assignments pa
                                    ON pa.assignment_id =
                                        NULLIF(item->>'assignment_id', '')::bigint

                                LEFT JOIN public.projects p
                                    ON p.project_id = pa.project_id

                            ) assignment_data ON TRUE

                            WHERE a.employee_id = ?
                              AND a.attendance_date >= ?
                              AND a.attendance_date < ?
                              AND EXTRACT(ISODOW FROM a.attendance_date)
                                  BETWEEN 1 AND 5

                            ORDER BY a.attendance_date
                            """,
                    currentEmployeeId,
                    Date.valueOf(start),
                    Date.valueOf(end));

            // Retrieve separate weekday overtime submissions.

            // Retrieve weekday and weekend overtime submissions.

            List<Map<String, Object>> overtime = jdbc.queryForList(
                    """

                            SELECT *
                            FROM (
                                -- Weekday OT comes from overtime_records.
                                SELECT
                                    o.overtime_id,
                                    'OVERTIME' AS ot_source,
                                    TO_CHAR(o.ot_date, 'YYYY-MM-DD') AS ot_date,
                                    TO_CHAR(o.ot_date, 'FMDay') AS day_name,
                                    'WEEKDAY' AS ot_day_type,
                                    o.ot_clock_in::text AS ot_clock_in,
                                    o.ot_clock_out::text AS ot_clock_out,

                                    ROUND(
                                        (
                                            CASE
                                                WHEN o.ot_clock_out >= o.ot_clock_in
                                                THEN EXTRACT(
                                                    EPOCH FROM (o.ot_clock_out - o.ot_clock_in)
                                                ) / 60
                                                ELSE EXTRACT(
                                                    EPOCH FROM (o.ot_clock_out - o.ot_clock_in)
                                                ) / 60 + 1440
                                            END
                                        ) / 60.0,
                                        2
                                    ) AS ot_hours,

                                    (
                                        SELECT COALESCE(
                                            jsonb_agg(
                                                jsonb_build_object(
                                                    'assignment_id',
                                                        NULLIF(item->>'assignment_id', '')::bigint,
                                                    'name', item->>'name',
                                                    'description', item->>'description',
                                                    'file_name', pa.file_name,
                                                    'project_name', p.project_name,
                                                    'assignment_notes', pa.assignment_notes,
                                                    'traits', pa.traits,
                                                    'level', pa.level
                                                )
                                            ),
                                            '[]'::jsonb
                                        )::text
                                        FROM jsonb_array_elements(
                                            COALESCE(o.assignments, '[]'::jsonb)
                                        ) AS x(item)
                                        LEFT JOIN public.project_assignments pa
                                            ON pa.assignment_id =
                                                NULLIF(item->>'assignment_id', '')::bigint
                                        LEFT JOIN public.projects p
                                            ON p.project_id = pa.project_id
                                    ) AS assignments,

                                    o.assignment_progress::text AS assignment_progress

                                FROM public.overtime_records o

                                WHERE o.employee_id = ?
                                  AND o.ot_date >= ?
                                  AND o.ot_date < ?
                                  AND EXTRACT(ISODOW FROM o.ot_date) BETWEEN 1 AND 5

                                UNION ALL

                                -- Weekend OT comes from attendance_records.
                                SELECT
                                    a.attendance_id AS overtime_id,
                                    'ATTENDANCE' AS ot_source,
                                    TO_CHAR(a.attendance_date, 'YYYY-MM-DD') AS ot_date,
                                    TO_CHAR(a.attendance_date, 'FMDay') AS day_name,
                                    'WEEKEND' AS ot_day_type,
                                    a.check_in_at::text AS ot_clock_in,
                                    a.check_out_at::text AS ot_clock_out,

                                    ROUND(
                                        CASE
                                            WHEN a.check_in_at IS NULL
                                              OR a.check_out_at IS NULL
                                            THEN 0
                                            ELSE GREATEST(
                                                0,
                                                EXTRACT(
                                                    EPOCH FROM (a.check_out_at - a.check_in_at)
                                                ) / 3600.0
                                            )
                                        END,
                                        2
                                    ) AS ot_hours,

                                    (
                                        SELECT COALESCE(
                                            jsonb_agg(
                                                jsonb_build_object(
                                                    'assignment_id',
                                                        NULLIF(item->>'assignment_id', '')::bigint,
                                                    'name', item->>'name',
                                                    'description', item->>'description',
                                                    'file_name', pa.file_name,
                                                    'project_name', p.project_name,
                                                    'assignment_notes', pa.assignment_notes,
                                                    'traits', pa.traits,
                                                    'level', pa.level
                                                )
                                            ),
                                            '[]'::jsonb
                                        )::text
                                        FROM jsonb_array_elements(
                                            COALESCE(a.assignments, '[]'::jsonb)
                                        ) AS x(item)
                                        LEFT JOIN public.project_assignments pa
                                            ON pa.assignment_id =
                                                NULLIF(item->>'assignment_id', '')::bigint
                                        LEFT JOIN public.projects p
                                            ON p.project_id = pa.project_id
                                    ) AS assignments,

                                    a.assignment_progress::text AS assignment_progress

                                FROM public.attendance_records a

                                WHERE a.employee_id = ?
                                  AND a.attendance_date >= ?
                                  AND a.attendance_date < ?
                                  AND a.is_weekend = TRUE

                            ) AS combined_overtime

                            ORDER BY ot_date, ot_clock_in

                                                        """,
                    currentEmployeeId,
                    Date.valueOf(start),
                    Date.valueOf(end),
                    currentEmployeeId,
                    Date.valueOf(start),
                    Date.valueOf(end));

            // Calculate monthly totals.
            BigDecimal totalNormalHours = BigDecimal.ZERO;
            BigDecimal totalOvertimeHours = BigDecimal.ZERO;

            for (Map<String, Object> record : attendance) {
                Object hours = record.get("normal_hours");

                if (hours instanceof Number number) {
                    totalNormalHours = totalNormalHours.add(
                            BigDecimal.valueOf(number.doubleValue()));
                }
            }

            for (Map<String, Object> record : overtime) {
                Object hours = record.get("ot_hours");

                if (hours instanceof Number number) {
                    totalOvertimeHours = totalOvertimeHours.add(
                            BigDecimal.valueOf(number.doubleValue()));
                }
            }

            Map<String, Object> report = new LinkedHashMap<>();

            report.put("employee", employee);
            report.put("month", month);
            report.put("attendance", attendance);
            report.put("overtime", overtime);
            report.put(
                    "total_normal_hours",
                    totalNormalHours.setScale(2,
                            java.math.RoundingMode.HALF_UP));
            report.put(
                    "total_overtime_hours",
                    totalOvertimeHours.setScale(2,
                            java.math.RoundingMode.HALF_UP));
            report.put(
                    "total_hours",
                    totalNormalHours.add(totalOvertimeHours).setScale(
                            2, java.math.RoundingMode.HALF_UP));

            reports.add(report);
        }

        return reports;
    }


@GetMapping("/export/daily")
public ResponseEntity<byte[]> exportDailyTimesheet(
        @RequestParam String month,
        @RequestParam(required = false) Long employeeId) {

    return exportExcel(month, employeeId, false);
}

@GetMapping("/export/overtime")
public ResponseEntity<byte[]> exportDailyOvertime(
        @RequestParam String month,
        @RequestParam(required = false) Long employeeId) {

    return exportExcel(month, employeeId, true);
}

private ResponseEntity<byte[]> exportExcel(
        String month,
        Long employeeId,
        boolean overtime) {

    try {
        List<Map<String, Object>> reports =
                getTimesheetPreview(month, employeeId);

        if (reports.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "No employees found.");
        }

        String reportType = overtime ? "Daily_OT" : "Daily_Timesheet";

        // Individual employee: return one Excel workbook.
        if (employeeId != null) {

            byte[] file = excelService.generate(
                    reports.get(0), overtime);

            String employeeCode = String.valueOf(
                    reports.get(0).get("employee") instanceof Map<?, ?> emp
                            ? emp.get("employee_code")
                            : "Employee");

            String filename = reportType + "_"
                    + employeeCode + "_" + month + ".xlsx";

            return ResponseEntity.ok()
                    .header(
                            HttpHeaders.CONTENT_DISPOSITION,
                            "attachment; filename=\"" + filename + "\"")
                    .contentType(MediaType.parseMediaType(
                            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                    .body(file);
        }

        // All employees: return a ZIP containing individual workbooks.
        ByteArrayOutputStream zipOutput = new ByteArrayOutputStream();

        try (ZipOutputStream zip = new ZipOutputStream(zipOutput)) {

            for (Map<String, Object> report : reports) {

                byte[] file = excelService.generate(report, overtime);

                @SuppressWarnings("unchecked")
                Map<String, Object> employee =
                        (Map<String, Object>) report.get("employee");

                String employeeCode = String.valueOf(
                        employee.get("employee_code"));

                String employeeName =
                        employee.get("first_name") + "_"
                        + employee.get("last_name");

                String filename = reportType + "_"
                        + employeeCode + "_" + employeeName
                        + "_" + month + ".xlsx";

                // Avoid invalid filename characters.
                filename = filename.replaceAll("[^a-zA-Z0-9._-]", "_");

                zip.putNextEntry(new ZipEntry(filename));
                zip.write(file);
                zip.closeEntry();
            }
        }

        return ResponseEntity.ok()
                .header(
                        HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"" + reportType
                                + "_" + month + ".zip\"")
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .body(zipOutput.toByteArray());

    } catch (ResponseStatusException ex) {
        throw ex;
    } catch (Exception ex) {
        throw new ResponseStatusException(
                HttpStatus.INTERNAL_SERVER_ERROR,
                "Unable to generate Excel report.",
                ex);
    }
}

}