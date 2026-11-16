package com.redstack_api.api.controller;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api/users")
@PreAuthorize("hasRole('ADMIN')")
public class UserManagementController {

    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwordEncoder;

    private static final Set<String> ALLOWED_ROLES =
        Set.of("ADMIN", "HR", "BIM_LEADER", "BIM_MEMBER");

    public UserManagementController(
            JdbcTemplate jdbc,
            PasswordEncoder passwordEncoder) {
        this.jdbc = jdbc;
        this.passwordEncoder = passwordEncoder;
    }

    // List all user accounts
    @GetMapping
    public List<Map<String, Object>> getUsers() {
        return jdbc.queryForList("""
            SELECT
                u.user_id,
                u.employee_id,
                u.username,
                u.role,
                u.account_status,
                u.created_at,
                e.employee_code,
                e.first_name,
                e.last_name,
                e.email,
                e.department,
                e.job_title,
                e.profile_completed
            FROM public.app_users u
            JOIN public.employees e
                ON e.employee_id = u.employee_id
            ORDER BY u.user_id
            """);
    }

    // Create employee and login account together
    @PostMapping
    @Transactional
    public Map<String, Object> createUser(
            @RequestBody CreateUserRequest body) {

        String firstName = required(body.firstName(), "First name");
        String lastName = required(body.lastName(), "Last name");
        String email = required(body.email(), "Email").toLowerCase();
        String username = required(body.username(), "Username");
        String password = required(body.password(), "Password");
        String role = required(body.role(), "Role").toUpperCase();

        if (!email.contains("@") || email.length() > 255) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Please enter a valid email address.");
        }

        if (username.length() < 3 || username.length() > 100) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Username must be between 3 and 100 characters.");
        }

        if (password.length() < 8 || password.length() > 72) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Password must be between 8 and 72 characters.");
        }

        validateRole(role);

        // Generate employee_id and employee_code together.
        Long employeeId = jdbc.queryForObject("""
            WITH next_id AS (
                SELECT nextval(
                    pg_get_serial_sequence(
                        'public.employees', 'employee_id'
                    )
                ) AS id
            )
            INSERT INTO public.employees (
                employee_id,
                employee_code,
                first_name,
                last_name,
                email,
                employment_status,
                profile_completed
            )
            OVERRIDING SYSTEM VALUE
            SELECT
                id,
                'EMP' || LPAD(id::text, 3, '0'),
                ?,
                ?,
                ?,
                'ACTIVE',
                FALSE
            FROM next_id
            RETURNING employee_id
            """, Long.class, firstName, lastName, email);

        String passwordHash = passwordEncoder.encode(password);

        Long userId = jdbc.queryForObject("""
            INSERT INTO public.app_users (
                employee_id,
                username,
                password_hash,
                role,
                account_status
            )
            VALUES (?, ?, ?, ?, 'ACTIVE')
            RETURNING user_id
            """, Long.class, employeeId, username, passwordHash, role);

        return Map.of(
            "user_id", userId,
            "employee_id", employeeId,
            "username", username,
            "role", role,
            "account_status", "ACTIVE",
            "message", "User created successfully."
        );
    }

    // Admin sets a new password directly
    @PutMapping("/{userId}/password")
    public Map<String, Object> changePassword(
            @PathVariable Long userId,
            @RequestBody PasswordRequest body) {

        String password = required(body.password(), "Password");

        if (password.length() < 8 || password.length() > 72) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Password must be between 8 and 72 characters.");
        }

        int updated = jdbc.update("""
            UPDATE public.app_users
            SET password_hash = ?,
                updated_at = NOW()
            WHERE user_id = ?
            """, passwordEncoder.encode(password), userId);

        if (updated == 0) {
            throw new ResponseStatusException(
                HttpStatus.NOT_FOUND, "User not found.");
        }

        return Map.of("message", "Password changed successfully.");
    }

    // Change user role
    @PutMapping("/{userId}/role")
    @Transactional
    public Map<String, Object> changeRole(
            @PathVariable Long userId,
            @RequestBody RoleRequest body,
            Authentication authentication) {

        String role = required(body.role(), "Role").toUpperCase();
        validateRole(role);

        preventSelfChange(userId, authentication);

        Map<String, Object> target = getTargetUser(userId);

        if ("ADMIN".equals(target.get("role"))
                && !"ADMIN".equals(role)
                && "ACTIVE".equals(target.get("account_status"))) {
            ensureAnotherActiveAdminExists(userId);
        }

        jdbc.update("""
            UPDATE public.app_users
            SET role = ?, updated_at = NOW()
            WHERE user_id = ?
            """, role, userId);

        return Map.of(
            "message", "User role updated successfully.",
            "role", role
        );
    }

    // Enable or disable a user account
    @PatchMapping("/{userId}/status")
    @Transactional
    public Map<String, Object> changeStatus(
            @PathVariable Long userId,
            @RequestBody StatusRequest body,
            Authentication authentication) {

        String status = required(body.status(), "Account status").toUpperCase();

        if (!Set.of("ACTIVE", "DISABLED").contains(status)) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Invalid account status.");
        }

        preventSelfChange(userId, authentication);

        Map<String, Object> target = getTargetUser(userId);

        if ("ADMIN".equals(target.get("role"))
                && "ACTIVE".equals(target.get("account_status"))
                && "DISABLED".equals(status)) {
            ensureAnotherActiveAdminExists(userId);
        }

        jdbc.update("""
            UPDATE public.app_users
            SET account_status = ?, updated_at = NOW()
            WHERE user_id = ?
            """, status, userId);

        return Map.of(
            "message", "Account status updated successfully.",
            "account_status", status
        );
    }

    // "Delete" means disable the login, preserving employee history.
    @DeleteMapping("/{userId}")
    @Transactional
    public Map<String, Object> deleteUser(
            @PathVariable Long userId,
            Authentication authentication) {

        preventSelfChange(userId, authentication);

        Map<String, Object> target = getTargetUser(userId);

        if ("ADMIN".equals(target.get("role"))
                && "ACTIVE".equals(target.get("account_status"))) {
            ensureAnotherActiveAdminExists(userId);
        }

        jdbc.update("""
            UPDATE public.app_users
            SET account_status = 'DISABLED',
                updated_at = NOW()
            WHERE user_id = ?
            """, userId);

        return Map.of(
            "message",
            "User account disabled. Employee records and history were preserved."
        );
    }

    private Map<String, Object> getTargetUser(Long userId) {
        try {
            return jdbc.queryForMap("""
                SELECT user_id, username, role, account_status
                FROM public.app_users
                WHERE user_id = ?
                """, userId);
        } catch (org.springframework.dao.EmptyResultDataAccessException ex) {
            throw new ResponseStatusException(
                HttpStatus.NOT_FOUND, "User not found.");
        }
    }

    private void preventSelfChange(
            Long targetUserId,
            Authentication authentication) {

        Long currentUserId = jdbc.queryForObject("""
            SELECT user_id
            FROM public.app_users
            WHERE LOWER(username) = LOWER(?)
            """, Long.class, authentication.getName());

        if (targetUserId.equals(currentUserId)) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "You cannot change or disable your own account here.");
        }
    }

    private void ensureAnotherActiveAdminExists(Long targetUserId) {
        Integer count = jdbc.queryForObject("""
            SELECT COUNT(*)
            FROM public.app_users u
            JOIN public.employees e
                ON e.employee_id = u.employee_id
            WHERE u.role = 'ADMIN'
              AND u.account_status = 'ACTIVE'
              AND e.employment_status = 'ACTIVE'
              AND u.user_id <> ?
            """, Integer.class, targetUserId);

        if (count == null || count == 0) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "You cannot remove or disable the last active Admin.");
        }
    }

    private String required(String value, String field) {
        if (value == null || value.isBlank()) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, field + " is required.");
        }
        return value.trim();
    }

    private void validateRole(String role) {
        if (!ALLOWED_ROLES.contains(role)) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Invalid user role.");
        }
    }

    public record CreateUserRequest(
        String firstName,
        String lastName,
        String email,
        String username,
        String password,
        String role
    ) {}

    public record PasswordRequest(String password) {}
    public record RoleRequest(String role) {}
    public record StatusRequest(String status) {}
}