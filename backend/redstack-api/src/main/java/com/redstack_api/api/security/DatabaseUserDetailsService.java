
package com.redstack_api.api.security;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

@Service
public class DatabaseUserDetailsService implements UserDetailsService {

    private final JdbcTemplate jdbcTemplate;

    public DatabaseUserDetailsService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public UserDetails loadUserByUsername(String username) {
        var users = jdbcTemplate.query("""
            SELECT u.username, u.password_hash, u.role,
                   u.account_status, e.employment_status
            FROM app_users u
            JOIN employees e ON e.employee_id = u.employee_id
            WHERE LOWER(u.username) = LOWER(?)
            """,
            (rs, rowNum) -> new Object[] {
                rs.getString("username"),
                rs.getString("password_hash"),
                rs.getString("role"),
                rs.getString("account_status"),
                rs.getString("employment_status")
            },
            username
        );

        if (users.isEmpty()) {
            throw new UsernameNotFoundException("Invalid username or password");
        }

        Object[] account = users.get(0);

        String storedUsername = (String) account[0];
        String passwordHash = (String) account[1];
        String role = (String) account[2];
        boolean accountActive = "ACTIVE".equals(account[3])
            && "ACTIVE".equals(account[4]);

        return User.withUsername(storedUsername)
            .password(passwordHash)
            .roles(role)
            .disabled(!accountActive)
            .build();
    }
}
