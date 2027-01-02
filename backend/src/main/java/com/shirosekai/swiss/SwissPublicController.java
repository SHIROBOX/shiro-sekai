package com.shirosekai.swiss;

import com.shirosekai.swiss.SwissTournamentDtos.PublicBoardDto;
import com.shirosekai.swiss.SwissTournamentDtos.PublicMatchReportRequest;
import com.shirosekai.swiss.SwissTournamentDtos.PublicRegistrationInfoDto;
import com.shirosekai.swiss.SwissTournamentDtos.PublicSubmitRegistrationRequest;
import com.shirosekai.swiss.SwissTournamentDtos.RegistrationDto;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/swiss/public/tournaments/{sessionCode}")
public class SwissPublicController {

    private final SwissTournamentService tournamentService;

    public SwissPublicController(SwissTournamentService tournamentService) {
        this.tournamentService = tournamentService;
    }

    @GetMapping("/registration-info")
    public PublicRegistrationInfoDto getRegistrationInfo(@PathVariable String sessionCode) {
        return tournamentService.getPublicRegistrationInfo(sessionCode);
    }

    @PostMapping("/registrations")
    @ResponseStatus(HttpStatus.CREATED)
    public RegistrationDto submitRegistration(
            @PathVariable String sessionCode,
            @Valid @RequestBody PublicSubmitRegistrationRequest request) {
        return tournamentService.submitPublicRegistration(sessionCode, request);
    }

    @GetMapping("/board")
    public PublicBoardDto getBoard(@PathVariable String sessionCode) {
        return tournamentService.getPublicBoard(sessionCode);
    }

    @PostMapping("/rounds/{roundNumber}/matches/{matchId}/report")
    public PublicBoardDto submitMatchReport(
            @PathVariable String sessionCode,
            @PathVariable int roundNumber,
            @PathVariable String matchId,
            @Valid @RequestBody PublicMatchReportRequest request) {
        return tournamentService.submitPublicMatchReport(sessionCode, roundNumber, matchId, request);
    }
}
