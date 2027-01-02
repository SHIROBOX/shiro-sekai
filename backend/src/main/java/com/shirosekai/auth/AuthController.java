package com.shirosekai.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    public record RegisterRequest(
            @NotBlank @Size(max = 60) String username,
            @NotBlank @Size(max = 100) String password,
            @NotBlank @Size(max = 100) String confirmPassword,
            @NotBlank @Size(max = 180) String email,
            @NotBlank @Size(max = 100) String displayName) {
    }

    public record LoginRequest(
            @NotBlank @Size(max = 180) String identifier,
            @NotBlank @Size(max = 100) String password) {
    }

    public record AuthStatusResponse(boolean authenticated, AuthUserDto user) {
    }

    private final AuthService authService;
    private final SecurityContextRepository securityContextRepository;

    public AuthController(AuthService authService, SecurityContextRepository securityContextRepository) {
        this.authService = authService;
        this.securityContextRepository = securityContextRepository;
    }

    @GetMapping("/me")
    public AuthStatusResponse me(Authentication authentication) {
        return authService.resolveAuthenticatedUser(authentication)
                .map(user -> new AuthStatusResponse(true, AuthUserDto.from(user)))
                .orElseGet(() -> new AuthStatusResponse(false, null));
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public AuthUserDto register(@Valid @RequestBody RegisterRequest request) {
        AppUser created = authService.register(
                request.username(),
                request.password(),
                request.confirmPassword(),
                request.email(),
                request.displayName());
        return AuthUserDto.from(created);
    }

    @PostMapping("/login")
    public AuthStatusResponse login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse) {
        AppUser user = authService.authenticate(request.identifier(), request.password());

        httpRequest.getSession(true);
        httpRequest.changeSessionId();

        AppUserPrincipal principal = new AppUserPrincipal(user.getId(), user.getUsername());
        Authentication auth = new UsernamePasswordAuthenticationToken(
                principal,
                null,
                List.of(new SimpleGrantedAuthority("ROLE_USER")));

        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(auth);
        SecurityContextHolder.setContext(context);
        securityContextRepository.saveContext(context, httpRequest, httpResponse);

        return new AuthStatusResponse(true, AuthUserDto.from(user));
    }

    @PostMapping("/logout")
    public AuthStatusResponse logout(
            HttpServletRequest request,
            HttpServletResponse response,
            Authentication authentication) {
        new SecurityContextLogoutHandler().logout(request, response, authentication);
        return new AuthStatusResponse(false, null);
    }
}
