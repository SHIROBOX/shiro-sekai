package com.shirosekai.auth;

import java.time.Instant;

public record AuthUserDto(
        Long id,
        String username,
        String email,
        String displayName,
        Instant createdAt) {

    public static AuthUserDto from(AppUser user) {
        return new AuthUserDto(
                user.getId(),
                user.getUsername(),
                user.getEmail(),
                user.getDisplayName(),
                user.getCreatedAt());
    }
}
