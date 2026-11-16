
package com.redstack_api.api.config;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

public class TestPasswordGenerator {
    public static void main(String[] args) {
        BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

        System.out.println("LEADER_HASH=" +
            encoder.encode("TestLeader#2026!"));

        System.out.println("MEMBER1_HASH=" +
            encoder.encode("TestMember1#2026!"));

        System.out.println("MEMBER2_HASH=" +
            encoder.encode("TestMember2#2026!"));
    }
}
