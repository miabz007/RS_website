
package com.redstack_api.api.controller;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.MediaType;

import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ContentDisposition;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/leave")
public class LeaveController {

    private final JdbcTemplate jdbc;

    @Value("${app.upload.leave-dir:uploads/leave}")
    private String leaveUploadDirectory;

    private static final long MAX_FILE_SIZE = 10 * 1024 * 1024;

    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            "pdf", "doc", "docx", "xls", "xlsx",
            "jpg", "jpeg", "png");

    private static final Set<String> ALLOWED_CONTENT_TYPES = Set.of(
            "application/pdf",
            "application/msword",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.ms-excel",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "image/jpeg",
            "image/png");

    public LeaveController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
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

    // =========================================================
    // EXISTING LEAVE BALANCE ENDPOINTS
    // =========================================================

    // Employees: view their own leave balances
    @GetMapping("/balances")
    public List<Map<String, Object>> getMyBalances(
            @RequestParam int year,
            Authentication authentication) {

        Long employeeId = getEmployeeId(authentication);

        return jdbc.queryForList(
                """
                        SELECT
                            lt.leave_type_id,
                            lt.leave_type_name,
                            lt.is_paid,
                            COALESCE(lb.entitlement, 0) AS entitlement,
                            COALESCE(lb.adjustment, 0) AS adjustment,
                            COALESCE(lb.taken, 0) AS taken,
                            COALESCE(lb.entitlement + lb.adjustment - lb.taken, 0)
                                AS remaining
                        FROM public.leave_types lt
                        LEFT JOIN public.leave_balances lb
                            ON lb.leave_type_id = lt.leave_type_id
                            AND lb.employee_id = ?
                            AND lb.leave_year = ?
                        WHERE lt.is_active = TRUE
                        ORDER BY lt.leave_type_id
                        """,
                employeeId,
                year);
    }

    // HR/Admin: view all employees' balances
    @PreAuthorize("hasAnyRole('ADMIN', 'HR')")
    @GetMapping("/management/balances")
    public List<Map<String, Object>> getAllBalances(
            @RequestParam int year) {

        return jdbc.queryForList(
                """
                        SELECT
                            e.employee_id,
                            e.first_name,
                            e.last_name,
                            lt.leave_type_id,
                            lt.leave_type_name,
                            lt.is_paid,
                            COALESCE(lb.entitlement, 0) AS entitlement,
                            COALESCE(lb.adjustment, 0) AS adjustment,
                            COALESCE(lb.taken, 0) AS taken,
                            COALESCE(lb.entitlement + lb.adjustment - lb.taken, 0)
                                AS remaining
                        FROM public.employees e
                        CROSS JOIN public.leave_types lt
                        LEFT JOIN public.leave_balances lb
                            ON lb.employee_id = e.employee_id
                            AND lb.leave_type_id = lt.leave_type_id
                            AND lb.leave_year = ?
                        WHERE lt.is_active = TRUE
                        ORDER BY e.first_name, e.last_name, lt.leave_type_id
                        """,
                year);
    }

    // HR/Admin: create or update an employee's leave balance
    @PreAuthorize("hasAnyRole('ADMIN', 'HR')")
    @PutMapping("/management/balances/{employeeId}/{leaveTypeId}/{year}")
    public ResponseEntity<Map<String, Object>> saveBalance(
            @PathVariable Long employeeId,
            @PathVariable Long leaveTypeId,
            @PathVariable int year,
            @RequestBody BalanceRequest body) {

        if (year < 2000 || year > 2100) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid leave year.");
        }

        if (body.entitlement() == null
                || body.adjustment() == null
                || body.entitlement().compareTo(BigDecimal.ZERO) < 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Entitlement must be zero or greater, and adjustment is required.");
        }

        Integer employeeExists = jdbc.queryForObject(
                """
                        SELECT COUNT(*)
                        FROM public.employees
                        WHERE employee_id = ?
                        """,
                Integer.class,
                employeeId);

        Integer leaveTypeExists = jdbc.queryForObject(
                """
                        SELECT COUNT(*)
                        FROM public.leave_types
                        WHERE leave_type_id = ?
                          AND is_active = TRUE
                        """,
                Integer.class,
                leaveTypeId);

        if (employeeExists == null || employeeExists == 0) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Employee not found.");
        }

        if (leaveTypeExists == null || leaveTypeExists == 0) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Active leave type not found.");
        }

        return ResponseEntity.ok(
                jdbc.queryForMap(
                        """
                                INSERT INTO public.leave_balances (
                                    employee_id,
                                    leave_type_id,
                                    leave_year,
                                    entitlement,
                                    adjustment,
                                    taken,
                                    created_at,
                                    updated_at
                                )
                                VALUES (?, ?, ?, ?, ?, 0, NOW(), NOW())
                                ON CONFLICT (employee_id, leave_type_id, leave_year)
                                DO UPDATE SET
                                    entitlement = EXCLUDED.entitlement,
                                    adjustment = EXCLUDED.adjustment,
                                    updated_at = NOW()
                                RETURNING
                                    leave_balance_id,
                                    employee_id,
                                    leave_type_id,
                                    leave_year,
                                    entitlement,
                                    adjustment,
                                    taken,
                                    entitlement + adjustment - taken AS remaining
                                """,
                        employeeId,
                        leaveTypeId,
                        year,
                        body.entitlement(),
                        body.adjustment()));
    }

    // =========================================================
    // LEAVE TYPES
    // =========================================================

    // Get all active leave types for the application form
    @GetMapping("/types")
    public List<Map<String, Object>> getLeaveTypes() {

        return jdbc.queryForList(
                """
                        SELECT
                            leave_type_id,
                            leave_type_name,
                            is_paid,
                            requires_approval
                        FROM public.leave_types
                        WHERE is_active = TRUE
                        ORDER BY leave_type_id
                        """);
    }

    // =========================================================
    // LEAVE DAY CALCULATION
    // =========================================================

    private BigDecimal calculateLeaveDays(
            LocalDate startDate,
            LocalDate endDate,
            boolean halfDay) {

        if (startDate.isAfter(endDate)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "End date cannot be before start date.");
        }

        // First version: keep requests within one calendar year.
        if (startDate.getYear() != endDate.getYear()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "A leave request cannot cross calendar years.");
        }

        if (halfDay && !startDate.equals(endDate)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Half-day leave must have the same start and end date.");
        }

        Integer workingDays = jdbc.queryForObject(
                """
                        SELECT COUNT(*)::integer
                        FROM generate_series(
                            CAST(? AS date),
                            CAST(? AS date),
                            INTERVAL '1 day'
                        ) AS days(day)
                        WHERE EXTRACT(ISODOW FROM day) BETWEEN 1 AND 5
                          AND NOT EXISTS (
                              SELECT 1
                              FROM public.public_holidays h
                              WHERE h.holiday_date = day::date
                                AND (
                                    h.state_or_region IS NULL
                                    OR LOWER(h.state_or_region) = 'selangor'
                                )
                          )
                        """,
                Integer.class,
                startDate,
                endDate);

        int days = workingDays == null ? 0 : workingDays;

        if (days == 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "The selected dates contain no working days.");
        }

        if (halfDay) {
            return new BigDecimal("0.50");
        }

        return BigDecimal.valueOf(days);
    }

    // =========================================================
    // ATTACHMENT VALIDATION AND STORAGE
    // =========================================================

    private void validateAttachment(MultipartFile attachment) {

        if (attachment == null || attachment.isEmpty()) {
            return;
        }

        if (attachment.getSize() > MAX_FILE_SIZE) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Attachment must not exceed 10 MB.");
        }

        String originalName = attachment.getOriginalFilename();

        if (originalName == null || originalName.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid attachment filename.");
        }

        String extension = originalName.contains(".")
                ? originalName.substring(
                        originalName.lastIndexOf(".") + 1).toLowerCase(Locale.ROOT)
                : "";

        if (!ALLOWED_EXTENSIONS.contains(extension)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Unsupported attachment format.");
        }

        String contentType = attachment.getContentType();

        if (contentType == null
                || !ALLOWED_CONTENT_TYPES.contains(
                        contentType.toLowerCase(Locale.ROOT))) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Unsupported attachment content type.");
        }
    }

    private String saveAttachment(MultipartFile attachment) {

        if (attachment == null || attachment.isEmpty()) {
            return null;
        }

        try {
            Path uploadPath = Paths.get(leaveUploadDirectory)
                    .toAbsolutePath()
                    .normalize();

            Files.createDirectories(uploadPath);

            String originalName = attachment.getOriginalFilename();

            String extension = originalName.substring(
                    originalName.lastIndexOf(".")).toLowerCase(Locale.ROOT);

            String storedName = UUID.randomUUID() + extension;

            Path destination = uploadPath.resolve(storedName).normalize();

            if (!destination.startsWith(uploadPath)) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Invalid attachment path.");
            }

            Files.copy(attachment.getInputStream(), destination);

            return destination.toString();

        } catch (IOException ex) {
            throw new ResponseStatusException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Unable to save attachment.",
                    ex);
        }
    }

    private void deleteAttachment(String storagePath) {

        if (storagePath == null) {
            return;
        }

        try {
            Files.deleteIfExists(Paths.get(storagePath));
        } catch (IOException ex) {
            // Keep the database error as the primary error.
            System.err.println(
                    "Unable to delete failed leave attachment: " + ex.getMessage());
        }
    }

    // =========================================================
    // SUBMIT LEAVE REQUEST
    // =========================================================

    @Transactional
    @PostMapping(value = "/requests", consumes = "multipart/form-data")
    public ResponseEntity<Map<String, Object>> submitLeaveRequest(
            @RequestParam("start_date") LocalDate startDate,
            @RequestParam("end_date") LocalDate endDate,
            @RequestParam("leave_type_id") Long leaveTypeId,
            @RequestParam("reason") String reason,
            @RequestParam(value = "half_day", defaultValue = "false") boolean halfDay,
            @RequestParam(value = "attachment", required = false) MultipartFile attachment,
            Authentication authentication) {

        Long employeeId = getEmployeeId(authentication);

        if (reason == null || reason.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Please provide a reason for your leave.");
        }

        if (reason.length() > 5000) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Reason cannot exceed 5000 characters.");
        }

        Integer leaveTypeExists = jdbc.queryForObject(
                """
                        SELECT COUNT(*)
                        FROM public.leave_types
                        WHERE leave_type_id = ?
                          AND is_active = TRUE
                        """,
                Integer.class,
                leaveTypeId);

        if (leaveTypeExists == null || leaveTypeExists == 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Please select a valid active leave type.");
        }

        BigDecimal totalDays = calculateLeaveDays(
                startDate,
                endDate,
                halfDay);

        // Prevent overlapping pending or approved leave requests.
        Integer overlappingRequests = jdbc.queryForObject(
                """
                        SELECT COUNT(*)
                        FROM public.leave_requests
                        WHERE employee_id = ?
                          AND request_status IN ('PENDING', 'APPROVED')
                          AND start_date <= ?
                          AND end_date >= ?
                        """,
                Integer.class,
                employeeId,
                endDate,
                startDate);

        if (overlappingRequests != null && overlappingRequests > 0) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "You already have a pending or approved leave request covering these dates.");
        }

        validateAttachment(attachment);

        String storagePath = saveAttachment(attachment);

        try {
            Long requestId = jdbc.queryForObject(
                    """
                            INSERT INTO public.leave_requests (
                                employee_id,
                                leave_type_id,
                                start_date,
                                end_date,
                                total_days,
                                reason,
                                request_status,
                                half_day,
                                attachment_file_name,
                                attachment_storage_path,
                                attachment_content_type,
                                attachment_size_bytes,
                                created_at,
                                updated_at
                            )
                            VALUES (
                                ?, ?, ?, ?, ?, ?, 'PENDING', ?,
                                ?, ?, ?, ?, NOW(), NOW()
                            )
                            RETURNING leave_request_id
                            """,
                    Long.class,
                    employeeId,
                    leaveTypeId,
                    startDate,
                    endDate,
                    totalDays,
                    reason.trim(),
                    halfDay,
                    attachment == null || attachment.isEmpty()
                            ? null
                            : attachment.getOriginalFilename(),
                    storagePath,
                    attachment == null || attachment.isEmpty()
                            ? null
                            : attachment.getContentType(),
                    attachment == null || attachment.isEmpty()
                            ? null
                            : attachment.getSize());

            return ResponseEntity.status(HttpStatus.CREATED).body(
                    jdbc.queryForMap(
                            """
                                    SELECT
                                        lr.leave_request_id,
                                        lr.employee_id,
                                        lr.leave_type_id,
                                        lt.leave_type_name,
                                        TO_CHAR(lr.start_date, 'YYYY-MM-DD') AS start_date,
                                        TO_CHAR(lr.end_date, 'YYYY-MM-DD') AS end_date,
                                        lr.total_days,
                                        lr.reason,
                                        lr.request_status,
                                        lr.half_day,
                                        lr.attachment_file_name,
                                        lr.attachment_content_type,
                                        lr.attachment_size_bytes,
                                        lr.created_at
                                    FROM public.leave_requests lr
                                    JOIN public.leave_types lt
                                        ON lt.leave_type_id = lr.leave_type_id
                                    WHERE lr.leave_request_id = ?
                                    """,
                            requestId));

        } catch (RuntimeException ex) {
            deleteAttachment(storagePath);
            throw ex;
        }
    }

    // =========================================================
    // EMPLOYEE LEAVE REQUEST HISTORY
    // =========================================================

    @GetMapping("/requests/my")
    public List<Map<String, Object>> getMyLeaveRequests(
            Authentication authentication) {

        Long employeeId = getEmployeeId(authentication);

        return jdbc.queryForList(
                """
                        SELECT
                            lr.leave_request_id,
                            lr.leave_type_id,
                            lt.leave_type_name,
                            TO_CHAR(lr.start_date, 'YYYY-MM-DD') AS start_date,
                            TO_CHAR(lr.end_date, 'YYYY-MM-DD') AS end_date,
                            lr.total_days,
                            lr.reason,
                            lr.request_status,
                            lr.half_day,
                            lr.attachment_file_name,
                            lr.attachment_content_type,
                            lr.attachment_size_bytes,
                            lr.review_comment,
                            lr.reviewed_at,
                            lr.created_at
                        FROM public.leave_requests lr
                        JOIN public.leave_types lt
                            ON lt.leave_type_id = lr.leave_type_id
                        WHERE lr.employee_id = ?
                        ORDER BY lr.created_at DESC
                        """,
                employeeId);
    }

    // =========================================================
    // ADMIN / HR: VIEW ALL LEAVE REQUESTS
    // =========================================================

    @PreAuthorize("hasAnyRole('ADMIN', 'HR')")
    @GetMapping("/management/requests")
    public List<Map<String, Object>> getAllLeaveRequests() {

        return jdbc.queryForList(
                """
                        SELECT
                            lr.leave_request_id,
                            lr.employee_id,
                            e.first_name,
                            e.last_name,
                            lr.leave_type_id,
                            lt.leave_type_name,
                            TO_CHAR(lr.start_date, 'YYYY-MM-DD') AS start_date,
                            TO_CHAR(lr.end_date, 'YYYY-MM-DD') AS end_date,
                            lr.total_days,
                            lr.reason,
                            lr.request_status,
                            lr.half_day,
                            lr.attachment_file_name,
                            lr.attachment_content_type,
                            lr.attachment_size_bytes,
                            lr.review_comment,
                            lr.reviewed_at,
                            lr.created_at
                        FROM public.leave_requests lr
                        JOIN public.employees e
                            ON e.employee_id = lr.employee_id
                        JOIN public.leave_types lt
                            ON lt.leave_type_id = lr.leave_type_id
                        ORDER BY
                            CASE
                                WHEN lr.request_status = 'PENDING' THEN 0
                                ELSE 1
                            END,
                            lr.created_at DESC
                        """);
    }

    // =========================================================
    // ADMIN / HR: VIEW A LEAVE REQUEST ATTACHMENT
    // =========================================================

    @PreAuthorize("hasAnyRole('ADMIN', 'HR')")
    @GetMapping("/management/requests/{requestId}/attachment")
    public ResponseEntity<Resource> viewLeaveAttachment(
            @PathVariable Long requestId) {

        Map<String, Object> request;

        try {
            request = jdbc.queryForMap(
                    """
                            SELECT
                                attachment_storage_path,
                                attachment_file_name,
                                attachment_content_type
                            FROM public.leave_requests
                            WHERE leave_request_id = ?
                            """,
                    requestId);

        } catch (EmptyResultDataAccessException ex) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Leave request not found.");
        }

        String storagePath = (String) request.get("attachment_storage_path");

        String fileName = (String) request.get("attachment_file_name");

        String contentType = (String) request.get("attachment_content_type");

        if (storagePath == null || storagePath.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "This leave request has no attachment.");
        }

        try {
            Path uploadRoot = Paths.get(leaveUploadDirectory)
                    .toAbsolutePath()
                    .normalize();

            Path filePath = Paths.get(storagePath)
                    .toAbsolutePath()
                    .normalize();

            // Ensure the requested file is inside the leave upload folder.
            if (!filePath.startsWith(uploadRoot)) {
                throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "Invalid attachment path.");
            }

            if (!Files.exists(filePath) || !Files.isRegularFile(filePath)) {
                throw new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Attachment file not found.");
            }

            Resource resource = new FileSystemResource(filePath);

            // Only allow the content types accepted during upload.
            if (contentType == null
                    || !ALLOWED_CONTENT_TYPES.contains(
                            contentType.toLowerCase(Locale.ROOT))) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Unsupported attachment content type.");
            }

            String safeFileName = (fileName == null || fileName.isBlank())
                    ? "leave-attachment"
                    : Paths.get(fileName).getFileName().toString();

            HttpHeaders headers = new HttpHeaders();

            headers.setContentType(MediaType.parseMediaType(contentType));
            headers.setContentDisposition(
                    ContentDisposition.inline()
                            .filename(safeFileName)
                            .build());
            headers.setCacheControl("no-store");

            return ResponseEntity.ok()
                    .headers(headers)
                    .contentLength(Files.size(filePath))
                    .body(resource);

        } catch (IOException ex) {
            throw new ResponseStatusException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Unable to read attachment.",
                    ex);
        }
    }

    // =========================================================
    // ADMIN / HR: APPROVE OR REJECT A LEAVE REQUEST
    // =========================================================

    @PreAuthorize("hasAnyRole('ADMIN', 'HR')")
    @PutMapping("/management/requests/{requestId}/review")
    @Transactional
    public Map<String, Object> reviewLeaveRequest(
            @PathVariable Long requestId,
            @RequestBody ReviewRequest body,
            Authentication authentication) {

        if (body.status() == null
                || (!"APPROVED".equals(body.status())
                        && !"REJECTED".equals(body.status()))) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Status must be APPROVED or REJECTED.");
        }

        if (body.comment() != null && body.comment().length() > 5000) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Review comment cannot exceed 5000 characters.");
        }

        // Get the user ID of the HR/Admin reviewing this request.
        Long reviewerId = jdbc.queryForObject(
                """
                        SELECT user_id
                        FROM public.app_users
                        WHERE LOWER(username) = LOWER(?)
                        """,
                Long.class,
                authentication.getName());

        // Lock the request so two reviewers cannot process it simultaneously.
        Map<String, Object> request;

        try {
            request = jdbc.queryForMap(
                    """
                            SELECT
                                leave_request_id,
                                employee_id,
                                leave_type_id,
                                start_date,
                                total_days,
                                request_status
                            FROM public.leave_requests
                            WHERE leave_request_id = ?
                            FOR UPDATE
                            """,
                    requestId);

        } catch (EmptyResultDataAccessException ex) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Leave request not found.");
        }

        if (!"PENDING".equals(request.get("request_status"))) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This leave request has already been reviewed.");
        }

        // Only approved requests affect the employee's leave balance.
        if ("APPROVED".equals(body.status())) {

            Long employeeId = ((Number) request.get("employee_id")).longValue();
            Long leaveTypeId = ((Number) request.get("leave_type_id")).longValue();

            LocalDate startDate = ((java.sql.Date) request.get("start_date"))
                    .toLocalDate();

            BigDecimal totalDays = (BigDecimal) request.get("total_days");

            int leaveYear = startDate.getYear();

            // Create the balance row if it does not exist.
            // Preserve manually entered entitlement and adjustment.
            // Add the approved days to taken.
            jdbc.update(
                    """
                            INSERT INTO public.leave_balances (
                                employee_id,
                                leave_type_id,
                                leave_year,
                                entitlement,
                                adjustment,
                                taken,
                                created_at,
                                updated_at
                            )
                            VALUES (?, ?, ?, 0, 0, ?, NOW(), NOW())
                            ON CONFLICT (employee_id, leave_type_id, leave_year)
                            DO UPDATE SET
                                taken = public.leave_balances.taken
                                    + EXCLUDED.taken,
                                updated_at = NOW()
                            """,
                    employeeId,
                    leaveTypeId,
                    leaveYear,
                    totalDays);
        }

        // Record the review result.
        jdbc.update(
                """
                        UPDATE public.leave_requests
                        SET request_status = ?,
                            reviewed_by = ?,
                            reviewed_at = NOW(),
                            review_comment = ?,
                            updated_at = NOW()
                        WHERE leave_request_id = ?
                        """,
                body.status(),
                reviewerId,
                body.comment() == null || body.comment().isBlank()
                        ? null
                        : body.comment().trim(),
                requestId);

        // Return the updated request.
        return jdbc.queryForMap(
                """
                        SELECT
                            lr.leave_request_id,
                            lr.employee_id,
                            e.first_name,
                            e.last_name,
                            lr.leave_type_id,
                            lt.leave_type_name,
                            TO_CHAR(lr.start_date, 'YYYY-MM-DD') AS start_date,
                            TO_CHAR(lr.end_date, 'YYYY-MM-DD') AS end_date,
                            lr.total_days,
                            lr.reason,
                            lr.request_status,
                            lr.half_day,
                            lr.attachment_file_name,
                            lr.attachment_content_type,
                            lr.attachment_size_bytes,
                            lr.review_comment,
                            lr.reviewed_at,
                            lr.created_at
                        FROM public.leave_requests lr
                        JOIN public.employees e
                            ON e.employee_id = lr.employee_id
                        JOIN public.leave_types lt
                            ON lt.leave_type_id = lr.leave_type_id
                        WHERE lr.leave_request_id = ?
                        """,
                requestId);
    }

     // =========================================================
    // ADMIN / HR: MONTHLY APPROVED ANNUAL LEAVE SCHEDULE
    // =========================================================

    @PreAuthorize("hasAnyRole('ADMIN', 'HR')")
    @GetMapping("/management/annual-leave-schedule")
    public List<Map<String, Object>> getAnnualLeaveSchedule(
            @RequestParam int year,
            @RequestParam int month) {

        if (year < 2000 || year > 2100 || month < 1 || month > 12) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid schedule month or year.");
        }

        LocalDate monthStart = LocalDate.of(year, month, 1);
        LocalDate monthEnd = monthStart.plusMonths(1).minusDays(1);

        return jdbc.queryForList(
                """
                        SELECT
                            TO_CHAR(days.day::date, 'YYYY-MM-DD') AS leave_date,
                            lr.leave_request_id,
                            lr.employee_id,
                            lr.leave_type_id,
                            e.first_name,
                            e.last_name
                        FROM public.leave_requests lr
                        JOIN public.employees e
                            ON e.employee_id = lr.employee_id
                        CROSS JOIN LATERAL generate_series(
                            GREATEST(lr.start_date, CAST(? AS date)),
                            LEAST(lr.end_date, CAST(? AS date)),
                            INTERVAL '1 day'
                        ) AS days(day)
                        JOIN public.leave_types lt
                            ON lt.leave_type_id = lr.leave_type_id
                        WHERE lr.request_status = 'APPROVED'
                          
                          AND lr.start_date <= ?
                          AND lr.end_date >= ?
                          AND EXTRACT(ISODOW FROM days.day) BETWEEN 1 AND 5
                          AND NOT EXISTS (
                              SELECT 1
                              FROM public.public_holidays h
                              WHERE h.holiday_date = days.day::date
                                AND (
                                    h.state_or_region IS NULL
                                    OR LOWER(h.state_or_region) = 'selangor'
                                )
                          )
                        ORDER BY days.day, e.first_name, e.last_name
                        """,
                monthStart,
                monthEnd,
                monthEnd,
                monthStart);
    }

    // =========================================================
    // REQUEST DATA
    // =========================================================

    public record BalanceRequest(
            BigDecimal entitlement,
            BigDecimal adjustment) {
    }

    public record ReviewRequest(
            String status,
            String comment) {
    }

    private void validateMinimumNotice(LocalDate startDate) {
        LocalDate earliestAllowed = LocalDate.now(
                ZoneId.of("Asia/Kuala_Lumpur")).plusDays(7);

        if (startDate.isBefore(earliestAllowed)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Leave applications must be submitted at least 7 calendar days before the start date.");
        }
    }

    @PutMapping(value = "/requests/{requestId}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    public Map<String, Object> updateLeaveRequest(
            @PathVariable Long requestId,
            Authentication authentication,
            @RequestParam("start_date") String startDateText,
            @RequestParam("end_date") String endDateText,
            @RequestParam("leave_type_id") Long leaveTypeId,
            @RequestParam("reason") String reason,
            @RequestParam(value = "half_day", defaultValue = "false") boolean halfDay,
            @RequestParam(value = "attachment", required = false) MultipartFile attachment) throws IOException {

        Long employeeId = getEmployeeId(authentication);

        Map<String, Object> existing;

        try {
            existing = jdbc.queryForMap(
                    """
                            SELECT *
                            FROM public.leave_requests
                            WHERE leave_request_id = ?
                              AND employee_id = ?
                            FOR UPDATE
                            """,
                    requestId,
                    employeeId);
        } catch (org.springframework.dao.EmptyResultDataAccessException ex) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Leave request not found.");
        }

        if (!"PENDING".equals(existing.get("request_status"))) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Only pending leave requests can be edited.");
        }

        LocalDate startDate = LocalDate.parse(startDateText);
        LocalDate endDate = LocalDate.parse(endDateText);

        validateMinimumNotice(startDate);

        if (reason == null || reason.isBlank() || reason.length() > 5000) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Reason is required and must not exceed 5000 characters.");
        }

        jdbc.queryForObject(
                """
                        SELECT leave_type_id
                        FROM public.leave_types
                        WHERE leave_type_id = ?
                          AND is_active = TRUE
                        """,
                Long.class,
                leaveTypeId);

        BigDecimal totalDays = calculateLeaveDays(
                startDate,
                endDate,
                halfDay);

        Integer overlapping = jdbc.queryForObject(
                """
                        SELECT COUNT(*)
                        FROM public.leave_requests
                        WHERE employee_id = ?
                          AND leave_request_id <> ?
                          AND request_status IN ('PENDING', 'APPROVED')
                          AND start_date <= ?
                          AND end_date >= ?
                        """,
                Integer.class,
                employeeId,
                requestId,
                endDate,
                startDate);

        if (overlapping != null && overlapping > 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "These dates overlap with another pending or approved leave request.");
        }

        String fileName = (String) existing.get("attachment_file_name");
        String storagePath = (String) existing.get("attachment_storage_path");
        String contentType = (String) existing.get("attachment_content_type");
        Long fileSize = existing.get("attachment_size_bytes") == null
                ? null
                : ((Number) existing.get("attachment_size_bytes")).longValue();

        String newFilePath = null;

        if (attachment != null && !attachment.isEmpty()) {
            validateAttachment(attachment);

            newFilePath = saveAttachment(attachment);

            fileName = attachment.getOriginalFilename();
            storagePath = newFilePath;
            contentType = attachment.getContentType();
            fileSize = attachment.getSize();
        }

        try {
            jdbc.update(
                    """
                            UPDATE public.leave_requests
                            SET start_date = ?,
                                end_date = ?,
                                leave_type_id = ?,
                                total_days = ?,
                                reason = ?,
                                half_day = ?,
                                attachment_file_name = ?,
                                attachment_storage_path = ?,
                                attachment_content_type = ?,
                                attachment_size_bytes = ?,
                                updated_at = NOW()
                            WHERE leave_request_id = ?
                              AND employee_id = ?
                              AND request_status = 'PENDING'
                            """,
                    startDate,
                    endDate,
                    leaveTypeId,
                    totalDays,
                    reason.trim(),
                    halfDay,
                    fileName,
                    storagePath,
                    contentType,
                    fileSize,
                    requestId,
                    employeeId);

            if (newFilePath != null) {
                String oldPath = (String) existing.get("attachment_storage_path");

                if (oldPath != null && !oldPath.isBlank()) {
                    Files.deleteIfExists(Paths.get(oldPath));
                }
            }

            return jdbc.queryForMap(
                    """
                            SELECT
                                lr.leave_request_id,
                                lr.employee_id,
                                lr.leave_type_id,
                                lt.leave_type_name,
                                TO_CHAR(lr.start_date, 'YYYY-MM-DD') AS start_date,
                                TO_CHAR(lr.end_date, 'YYYY-MM-DD') AS end_date,
                                lr.total_days,
                                lr.reason,
                                lr.request_status,
                                lr.half_day,
                                lr.attachment_file_name,
                                lr.attachment_content_type,
                                lr.attachment_size_bytes,
                                lr.review_comment,
                                lr.reviewed_at,
                                lr.created_at
                            FROM public.leave_requests lr
                            JOIN public.leave_types lt
                              ON lt.leave_type_id = lr.leave_type_id
                            WHERE lr.leave_request_id = ?
                            """,
                    requestId);

        } catch (RuntimeException ex) {
            if (newFilePath != null) {
                deleteAttachment(newFilePath);
            }
            throw ex;
        }
    }

   
}
