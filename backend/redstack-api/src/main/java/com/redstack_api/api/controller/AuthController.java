
package com.redstack_api.api.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthenticationManager authenticationManager;
    private final JdbcTemplate jdbcTemplate;

    private final SecurityContextRepository contextRepository =
        new HttpSessionSecurityContextRepository();

    public AuthController(
            AuthenticationManager authenticationManager,
            JdbcTemplate jdbcTemplate) {
        this.authenticationManager = authenticationManager;
        this.jdbcTemplate = jdbcTemplate;
    }

    @GetMapping("/csrf")
    public Map<String, String> csrf(CsrfToken csrfToken) {
        return Map.of("token", csrfToken.getToken());
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(
            @RequestBody LoginRequest body,
            HttpServletRequest request,
            HttpServletResponse response) {

        try {
            Authentication authentication =
                authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(
                        body.username(), body.password()
                    )
                );

            SecurityContext context =
                SecurityContextHolder.createEmptyContext();

            context.setAuthentication(authentication);
            SecurityContextHolder.setContext(context);

            // Prevent session fixation and save authentication in session.
            request.getSession(true);
            request.changeSessionId();
            contextRepository.saveContext(context, request, response);

            return ResponseEntity.ok(getProfile(authentication.getName()));

        } catch (org.springframework.security.core.AuthenticationException ex) {
            SecurityContextHolder.clearContext();

            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(Map.of(
                    "error", "INVALID_CREDENTIALS",
                    "message", "Invalid username or password, or account disabled."
                ));
        }
    }

    @GetMapping("/me")
    public Map<String, Object> me(Authentication authentication) {
        return getProfile(authentication.getName());
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
            HttpServletRequest request,
            HttpServletResponse response) throws Exception {

        request.getSession(false);

        SecurityContextHolder.clearContext();
        contextRepository.saveContext(
            SecurityContextHolder.createEmptyContext(),
            request,
            response
        );

        var session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }

        var cookie = new jakarta.servlet.http.Cookie("JSESSIONID", "");
        cookie.setPath("/");
        cookie.setMaxAge(0);
        cookie.setHttpOnly(true);
        response.addCookie(cookie);

        return ResponseEntity.noContent().build();
    }

    private Map<String, Object> getProfile(String username) {
        return jdbcTemplate.queryForMap("""
            SELECT u.user_id, u.username, u.role,
                   e.employee_id, e.first_name, e.last_name,
                   e.department, e.job_title
            FROM app_users u
            JOIN employees e ON e.employee_id = u.employee_id
            WHERE u.username = ?
            """, username);
    }

    public record LoginRequest(String username, String password) {}
}
