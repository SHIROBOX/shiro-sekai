package com.shirosekai.auth;

import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthService {

    private static final int MIN_PASSWORD_LENGTH = 6;
    private static final int MAX_PASSWORD_LENGTH = 100;
    private static final int MAX_EMAIL_LENGTH = 180;
    private static final int MAX_DISPLAY_NAME_LENGTH = 100;
    private static final Pattern USERNAME_PATTERN = Pattern.compile("^[a-zA-Z0-9._-]{3,60}$");
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");

    private final AppUserRepository repository;
    private final PasswordEncoder passwordEncoder;

    public AuthService(AppUserRepository repository, PasswordEncoder passwordEncoder) {
        this.repository = repository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional
    public AppUser register(
            String rawUsername,
            String rawPassword,
            String rawConfirmPassword,
            String rawEmail,
            String rawDisplayName) {

        String username = normalizeUsername(rawUsername);
        String password = validatePassword(rawPassword, rawConfirmPassword);
        String email = normalizeEmail(rawEmail);
        String displayName = normalizeDisplayName(rawDisplayName);

        if (repository.existsByUsernameIgnoreCase(username)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "USERNAME_ALREADY_EXISTS");
        }
        if (repository.existsByEmailIgnoreCase(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "EMAIL_ALREADY_EXISTS");
        }

        String hash = passwordEncoder.encode(password);
        return repository.save(new AppUser(username, hash, email, displayName));
    }

    @Transactional(readOnly = true)
    public AppUser authenticate(String rawIdentifier, String rawPassword) {
        if (!StringUtils.hasText(rawIdentifier) || !StringUtils.hasText(rawPassword)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS");
        }

        String identifier = rawIdentifier.trim();
        Optional<AppUser> candidate = identifier.contains("@")
                ? repository.findByEmailIgnoreCase(identifier.toLowerCase(Locale.ROOT))
                : repository.findByUsernameIgnoreCase(identifier);

        AppUser user = candidate
                .filter(AppUser::isActive)
                .filter(u -> passwordEncoder.matches(rawPassword, u.getPasswordHash()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS"));

        return user;
    }

    @Transactional(readOnly = true)
    public Optional<AppUser> resolveAuthenticatedUser(Authentication authentication) {
        if (authentication == null
                || !authentication.isAuthenticated()
                || authentication instanceof AnonymousAuthenticationToken) {
            return Optional.empty();
        }
        Object principal = authentication.getPrincipal();
        if (principal instanceof AppUserPrincipal userPrincipal) {
            return repository.findById(userPrincipal.userId()).filter(AppUser::isActive);
        }
        return Optional.empty();
    }

    private static String normalizeUsername(String raw) {
        if (!StringUtils.hasText(raw)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "USERNAME_REQUIRED");
        }
        String trimmed = raw.trim();
        if (!USERNAME_PATTERN.matcher(trimmed).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_USERNAME");
        }
        return trimmed;
    }

    private static String validatePassword(String rawPassword, String rawConfirmPassword) {
        if (!StringUtils.hasText(rawPassword)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "PASSWORD_REQUIRED");
        }
        if (rawPassword.length() < MIN_PASSWORD_LENGTH || rawPassword.length() > MAX_PASSWORD_LENGTH) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_PASSWORD_LENGTH");
        }
        if (!rawPassword.equals(rawConfirmPassword)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "PASSWORD_MISMATCH");
        }
        return rawPassword;
    }

    private static String normalizeEmail(String raw) {
        if (!StringUtils.hasText(raw)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "EMAIL_REQUIRED");
        }
        String normalized = raw.trim().toLowerCase(Locale.ROOT);
        if (normalized.length() > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.matcher(normalized).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_EMAIL");
        }
        return normalized;
    }

    private static String normalizeDisplayName(String raw) {
        if (!StringUtils.hasText(raw)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "DISPLAY_NAME_REQUIRED");
        }
        String trimmed = raw.trim();
        if (trimmed.length() > MAX_DISPLAY_NAME_LENGTH) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "DISPLAY_NAME_TOO_LONG");
        }
        return trimmed;
    }
}
