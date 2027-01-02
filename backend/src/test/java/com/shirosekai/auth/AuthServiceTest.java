package com.shirosekai.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

class AuthServiceTest {

    private AppUserRepository repository;
    private PasswordEncoder passwordEncoder;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        repository = mock(AppUserRepository.class);
        passwordEncoder = new BCryptPasswordEncoder();
        authService = new AuthService(repository, passwordEncoder);
        when(repository.save(any(AppUser.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    @Test
    void registersUserWithHashedPasswordAndNormalizedFields() {
        when(repository.existsByUsernameIgnoreCase("shiro_01")).thenReturn(false);
        when(repository.existsByEmailIgnoreCase("shiro@gmail.com")).thenReturn(false);

        AppUser saved = authService.register(
                " shiro_01 ",
                "secret123",
                "secret123",
                " SHIRO@Gmail.com ",
                "  Shiro-chan  ");

        assertThat(saved.getUsername()).isEqualTo("shiro_01");
        assertThat(saved.getEmail()).isEqualTo("shiro@gmail.com");
        assertThat(saved.getDisplayName()).isEqualTo("Shiro-chan");
        assertThat(saved.getPasswordHash()).isNotEqualTo("secret123");
        assertThat(passwordEncoder.matches("secret123", saved.getPasswordHash())).isTrue();
    }

    @Test
    void rejectsPasswordMismatchShortPasswordAndInvalidUsername() {
        assertThatThrownBy(() -> authService.register("ab", "secret123", "secret123", "a@b.com", "A"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getReason()).isEqualTo("INVALID_USERNAME"));

        assertThatThrownBy(() -> authService.register("shiro_01", "123", "123", "a@b.com", "A"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getReason()).isEqualTo("INVALID_PASSWORD_LENGTH"));

        assertThatThrownBy(() -> authService.register("shiro_01", "secret123", "other123", "a@b.com", "A"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getReason()).isEqualTo("PASSWORD_MISMATCH"));
    }

    @Test
    void rejectsDuplicateUsernameOrEmail() {
        when(repository.existsByUsernameIgnoreCase("shiro_01")).thenReturn(true);

        assertThatThrownBy(() -> authService.register("shiro_01", "secret123", "secret123", "a@b.com", "A"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> {
                    ResponseStatusException rse = (ResponseStatusException) ex;
                    assertThat(rse.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(rse.getReason()).isEqualTo("USERNAME_ALREADY_EXISTS");
                });

        when(repository.existsByUsernameIgnoreCase("kuro_02")).thenReturn(false);
        when(repository.existsByEmailIgnoreCase("kuro@gmail.com")).thenReturn(true);

        assertThatThrownBy(() -> authService.register("kuro_02", "secret123", "secret123", "kuro@gmail.com", "Kuro"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> {
                    ResponseStatusException rse = (ResponseStatusException) ex;
                    assertThat(rse.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(rse.getReason()).isEqualTo("EMAIL_ALREADY_EXISTS");
                });
    }

    @Test
    void authenticatesWithUsernameOrEmailAndRejectsWrongPassword() {
        AppUser user = new AppUser(
                "shiro_01",
                passwordEncoder.encode("secret123"),
                "shiro@gmail.com",
                "Shiro-chan");
        ReflectionTestUtils.setField(user, "id", 10L);

        when(repository.findByUsernameIgnoreCase("shiro_01")).thenReturn(Optional.of(user));
        when(repository.findByEmailIgnoreCase("shiro@gmail.com")).thenReturn(Optional.of(user));

        assertThat(authService.authenticate("shiro_01", "secret123").getId()).isEqualTo(10L);
        assertThat(authService.authenticate("SHIRO@gmail.com", "secret123").getId()).isEqualTo(10L);

        assertThatThrownBy(() -> authService.authenticate("shiro_01", "wrongpass"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> {
                    ResponseStatusException rse = (ResponseStatusException) ex;
                    assertThat(rse.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
                    assertThat(rse.getReason()).isEqualTo("INVALID_CREDENTIALS");
                });
    }
}
