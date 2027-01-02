package com.shirosekai.auth;

import java.io.Serial;
import java.io.Serializable;

public record AppUserPrincipal(Long userId, String username) implements Serializable {
    @Serial
    private static final long serialVersionUID = 1L;
}
