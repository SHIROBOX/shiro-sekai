package com.shirosekai.swiss;

import com.shirosekai.auth.AppUser;
import com.shirosekai.auth.AuthService;
import com.shirosekai.swiss.SwissTournamentDtos.ApproveAllRegistrationsResult;
import com.shirosekai.swiss.SwissTournamentDtos.RegistrationDto;
import com.shirosekai.swiss.SwissTournamentDtos.ReviewRegistrationRequest;
import com.shirosekai.swiss.SwissTournamentDtos.ReviewRegistrationResult;
import com.shirosekai.swiss.SwissTournamentDtos.SaveTournamentRequest;
import com.shirosekai.swiss.SwissTournamentDtos.TournamentDetailDto;
import com.shirosekai.swiss.SwissTournamentDtos.TournamentSummaryDto;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/swiss/tournaments")
public class SwissTournamentController {

    private final SwissTournamentService tournamentService;
    private final AuthService authService;

    public SwissTournamentController(SwissTournamentService tournamentService, AuthService authService) {
        this.tournamentService = tournamentService;
        this.authService = authService;
    }

    @GetMapping
    public List<TournamentSummaryDto> list(Authentication authentication) {
        AppUser user = requireAuthenticatedUser(authentication);
        return tournamentService.listByOwner(user.getId());
    }

    @GetMapping("/{id}")
    public TournamentDetailDto getById(@PathVariable Long id, Authentication authentication) {
        AppUser user = requireAuthenticatedUser(authentication);
        return tournamentService.getById(user.getId(), id);
    }

    @GetMapping("/session/{sessionCode}")
    public TournamentDetailDto getBySession(
            @PathVariable String sessionCode,
            Authentication authentication) {
        AppUser user = requireAuthenticatedUser(authentication);
        return tournamentService.getBySessionCode(user.getId(), sessionCode);
    }

    @PutMapping("/session/{sessionCode}")
    public TournamentDetailDto saveBySession(
            @PathVariable String sessionCode,
            @Valid @RequestBody SaveTournamentRequest request,
            Authentication authentication) {
        AppUser user = requireAuthenticatedUser(authentication);
        return tournamentService.upsertBySession(user.getId(), sessionCode, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id, Authentication authentication) {
        AppUser user = requireAuthenticatedUser(authentication);
        tournamentService.deleteTournament(user.getId(), id);
    }

    @GetMapping("/session/{sessionCode}/registrations")
    public List<RegistrationDto> listRegistrations(
            @PathVariable String sessionCode,
            Authentication authentication) {
        AppUser user = requireAuthenticatedUser(authentication);
        return tournamentService.listRegistrations(user.getId(), sessionCode);
    }

    @PostMapping("/session/{sessionCode}/registrations/{registrationId}/review")
    public ReviewRegistrationResult reviewRegistration(
            @PathVariable String sessionCode,
            @PathVariable Long registrationId,
            @Valid @RequestBody ReviewRegistrationRequest request,
            Authentication authentication) {
        AppUser user = requireAuthenticatedUser(authentication);
        return tournamentService.reviewRegistration(user.getId(), sessionCode, registrationId, request.action());
    }

    @PostMapping("/session/{sessionCode}/registrations/approve-all")
    public ApproveAllRegistrationsResult approveAllRegistrations(
            @PathVariable String sessionCode,
            Authentication authentication) {
        AppUser user = requireAuthenticatedUser(authentication);
        return tournamentService.approveAllPendingRegistrations(user.getId(), sessionCode);
    }

    private AppUser requireAuthenticatedUser(Authentication authentication) {
        return authService.resolveAuthenticatedUser(authentication)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "AUTHENTICATION_REQUIRED"));
    }
}
