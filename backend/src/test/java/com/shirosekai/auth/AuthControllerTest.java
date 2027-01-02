package com.shirosekai.auth;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shirosekai.common.ApiExceptionHandler;
import jakarta.servlet.http.Cookie;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.web.server.ResponseStatusException;

@WebMvcTest(AuthController.class)
@Import({SecurityConfig.class, ApiExceptionHandler.class})
class AuthControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @MockitoBean
    private AuthService authService;

    @Test
    void registersUserAndLogsInAndOutAcrossSession() throws Exception {
        AppUser savedUser = new AppUser(
                "shiro01",
                passwordEncoder.encode("pass1234"),
                "shiro@gmail.com",
                "Shiro-chan");
        ReflectionTestUtils.setField(savedUser, "id", 5L);

        when(authService.resolveAuthenticatedUser(any())).thenAnswer(inv -> {
            var auth = inv.getArgument(0, org.springframework.security.core.Authentication.class);
            if (auth != null && auth.getPrincipal() instanceof AppUserPrincipal p && p.userId().equals(5L)) {
                return Optional.of(savedUser);
            }
            return Optional.empty();
        });
        when(authService.register("shiro01", "pass1234", "pass1234", "shiro@gmail.com", "Shiro-chan"))
                .thenReturn(savedUser);
        when(authService.authenticate("shiro01", "pass1234")).thenReturn(savedUser);

        // Fetch initial XSRF cookie
        MvcResult meBefore = mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isOk())
                .andExpect(cookie().exists("XSRF-TOKEN"))
                .andExpect(jsonPath("$.authenticated").value(false))
                .andReturn();
        Cookie xsrfCookie = meBefore.getResponse().getCookie("XSRF-TOKEN");

        // Reject POST without CSRF token
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"shiro01\",\"password\":\"pass1234\",\"confirmPassword\":\"pass1234\",\"email\":\"shiro@gmail.com\",\"displayName\":\"Shiro-chan\"}"))
                .andExpect(status().isForbidden());

        // Register user cleanly
        mockMvc.perform(post("/api/auth/register")
                        .cookie(xsrfCookie)
                        .header("X-XSRF-TOKEN", xsrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"shiro01\",\"password\":\"pass1234\",\"confirmPassword\":\"pass1234\",\"email\":\"shiro@gmail.com\",\"displayName\":\"Shiro-chan\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(5))
                .andExpect(jsonPath("$.username").value("shiro01"))
                .andExpect(jsonPath("$.email").value("shiro@gmail.com"))
                .andExpect(jsonPath("$.displayName").value("Shiro-chan"))
                .andExpect(jsonPath("$.passwordHash").doesNotExist());

        // Login and verify session persists into GET /api/auth/me
        MvcResult loginRes = mockMvc.perform(post("/api/auth/login")
                        .cookie(xsrfCookie)
                        .header("X-XSRF-TOKEN", xsrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"identifier\":\"shiro01\",\"password\":\"pass1234\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authenticated").value(true))
                .andExpect(jsonPath("$.user.displayName").value("Shiro-chan"))
                .andReturn();

        MockHttpSession session = (MockHttpSession) loginRes.getRequest().getSession(false);

        mockMvc.perform(get("/api/auth/me").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authenticated").value(true))
                .andExpect(jsonPath("$.user.username").value("shiro01"));

        // Logout clears session
        mockMvc.perform(post("/api/auth/logout")
                        .session(session)
                        .cookie(xsrfCookie)
                        .header("X-XSRF-TOKEN", xsrfCookie.getValue()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authenticated").value(false));
    }

    @Test
    void returnsUnauthorizedDetailOnInvalidCredentials() throws Exception {
        when(authService.authenticate("baduser", "badpass"))
                .thenThrow(new ResponseStatusException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS"));

        MvcResult meRes = mockMvc.perform(get("/api/auth/me")).andReturn();
        Cookie xsrfCookie = meRes.getResponse().getCookie("XSRF-TOKEN");

        mockMvc.perform(post("/api/auth/login")
                        .cookie(xsrfCookie)
                        .header("X-XSRF-TOKEN", xsrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"identifier\":\"baduser\",\"password\":\"badpass\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value("INVALID_CREDENTIALS"));
    }
}
