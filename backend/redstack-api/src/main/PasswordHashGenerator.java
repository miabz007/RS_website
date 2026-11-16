package com.redstack.api;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

public class PasswordHashGenerator {

    public static void main(String[] args) {
        if (args.length == 0 || args[0].isBlank()) {
            throw new IllegalArgumentException(
                "Provide a password as the program argument."
            );
        }

        System.out.println(
            new BCryptPasswordEncoder().encode(args[0])
        );
    }
}
