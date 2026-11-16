
package com.redstack_api.api.config;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@ConditionalOnProperty(
    name = "app.bootstrap-admin.enabled",
    havingValue = "true"
)
public class AdminBootstrap implements ApplicationRunner {

    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwordEncoder;

    public AdminBootstrap(
            JdbcTemplate jdbc,
            PasswordEncoder passwordEncoder) {
        this.jdbc = jdbc;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        Integer count = jdbc.queryForObject(
            "SELECT COUNT(*) FROM app_users",
            Integer.class
        );

        if (count != null && count > 0) {
            System.out.println(
                "Admin bootstrap skipped: accounts already exist."
            );
            return;
        }

        String username = required("BOOTSTRAP_ADMIN_USERNAME");
        String password = required("BOOTSTRAP_ADMIN_PASSWORD");
        String email = required("BOOTSTRAP_ADMIN_EMAIL");
        String code = required("BOOTSTRAP_ADMIN_CODE");
        String firstName = required("BOOTSTRAP_ADMIN_FIRST_NAME");
        String lastName = required("BOOTSTRAP_ADMIN_LAST_NAME");

        if (password.length() < 12) {
            throw new IllegalStateException(
                "Bootstrap password must be at least 12 characters."
            );
        }

        Long employeeId = jdbc.queryForObject("""
            INSERT INTO employees (
                employee_code, first_name, last_name, email,
                department, job_title, employment_status
            )
            VALUES (?, ?, ?, ?, 'Management', 'System Administrator', 'ACTIVE')
            RETURNING employee_id
            """,
            Long.class,
            code, firstName, lastName, email
        );

        jdbc.update("""
            INSERT INTO app_users (
                employee_id, username, password_hash, role, account_status
            )
            VALUES (?, ?, ?, 'ADMIN', 'ACTIVE')
            """,
            employeeId,
            username,
            passwordEncoder.encode(password)
        );

        System.out.println(
            "Initial administrator created. Username: " + username
        );
    }

    private String required(String name) {
        String value = System.getenv(name);

        if (value == null || value.isBlank()) {
            throw new IllegalStateException(
                "Required environment variable is missing: " + name
            );
        }

        return value;
    }
}
