package com.shirosekai.swiss;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.shirosekai.swiss.SwissTournamentDtos.MatchPayload;
import com.shirosekai.swiss.SwissTournamentDtos.PlayerPayload;
import com.shirosekai.swiss.SwissTournamentDtos.RoundPayload;
import com.shirosekai.swiss.SwissTournamentDtos.SaveTournamentRequest;
import com.shirosekai.swiss.SwissTournamentDtos.TournamentDetailDto;
import com.shirosekai.swiss.SwissTournamentDtos.TournamentSummaryDto;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

class SwissTournamentServiceTest {

    private SwissTournamentRepository repository;
    private SwissTournamentRegistrationRepository registrationRepository;
    private SwissTournamentService service;

    @BeforeEach
    void setUp() {
        repository = mock(SwissTournamentRepository.class);
        registrationRepository = mock(SwissTournamentRegistrationRepository.class);
        service = new SwissTournamentService(repository, registrationRepository);
        when(repository.save(any(SwissTournament.class))).thenAnswer(inv -> {
            SwissTournament t = inv.getArgument(0);
            if (t.getId() == null) {
                ReflectionTestUtils.setField(t, "id", 101L);
            }
            return t;
        });
        when(registrationRepository.save(any(SwissTournamentRegistration.class))).thenAnswer(inv -> {
            SwissTournamentRegistration reg = inv.getArgument(0);
            if (reg.getId() == null) {
                ReflectionTestUtils.setField(reg, "id", 201L);
            }
            return reg;
        });
    }

    @Test
    void upsertsTournamentWithPlayersRoundsAndMatchesAndComputesSummaryCounts() {
        when(repository.findByOwnerUserIdAndSessionCode(7L, "cup2027a")).thenReturn(Optional.empty());

        SaveTournamentRequest req = new SaveTournamentRequest(
                "  SHIRO Swiss Cup  ",
                "active",
                3,
                45,
                true,
                "current",
                1800,
                false,
                null,
                true,
                null,
                true,
                false,
                null,
                List.of(
                        new PlayerPayload("p1", "Shiro", "Mint", 1, false),
                        new PlayerPayload("p2", "Kuro", "Shadow", 2, false)),
                List.of(new RoundPayload(
                        1,
                        45,
                        "running",
                        List.of(new MatchPayload("r1-t1", 1, "p1", "p2", 12, 10, "p1_win", false)))));

        TournamentDetailDto detail = service.upsertBySession(7L, "cup2027a", req);

        assertThat(detail.id()).isEqualTo(101L);
        assertThat(detail.tournamentName()).isEqualTo("SHIRO Swiss Cup");
        assertThat(detail.phase()).isEqualTo("active");
        assertThat(detail.currentRoundNumber()).isEqualTo(1);
        assertThat(detail.players()).hasSize(2);
        assertThat(detail.rounds()).hasSize(1);
        assertThat(detail.rounds().get(0).matches().get(0).outcome()).isEqualTo("p1_win");

        SwissTournament savedEntity = new SwissTournament(7L, "cup2027a", "SHIRO Swiss Cup");
        ReflectionTestUtils.setField(savedEntity, "id", 101L);
        savedEntity.setPhase("active");
        savedEntity.setCurrentRoundNumber(1);
        savedEntity.getPlayers().add(new SwissTournamentPlayer(savedEntity, "p1", "Shiro", null, 1, false));
        savedEntity.getPlayers().add(new SwissTournamentPlayer(savedEntity, "p2", "Kuro", null, 2, false));
        SwissRoundEntity r1 = new SwissRoundEntity(savedEntity, 1, 45, "running");
        r1.getMatches().add(new SwissMatchEntity(r1, "r1-t1", 1, "p1", "p2", 12, 10, "p1_win", false));
        r1.getMatches().add(new SwissMatchEntity(r1, "r1-t2", 2, "p3", "p4", null, null, "pending", false));
        savedEntity.getRounds().add(r1);

        when(repository.findByOwnerUserIdOrderByUpdatedAtDescIdDesc(7L)).thenReturn(List.of(savedEntity));
        List<TournamentSummaryDto> summaries = service.listByOwner(7L);

        assertThat(summaries).hasSize(1);
        assertThat(summaries.get(0).playerCount()).isEqualTo(2);
        assertThat(summaries.get(0).totalMatches()).isEqualTo(2);
        assertThat(summaries.get(0).completedMatches()).isEqualTo(1);
    }

    @Test
    void enforcesOwnerIsolationAndRejectsInvalidSessionOrPhase() {
        when(repository.findByIdAndOwnerUserId(99L, 7L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getById(7L, 99L))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));

        SaveTournamentRequest badPhase = new SaveTournamentRequest(
                "Cup", "hacked", 3, 45, true, "current", 2700, false, null, true, null,
                false, false, null, List.of(), List.of());

        assertThatThrownBy(() -> service.upsertBySession(7L, "cup2027a", badPhase))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getReason()).isEqualTo("INVALID_PHASE"));

        assertThatThrownBy(() -> service.upsertBySession(7L, "bad session!", badPhase))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getReason()).isEqualTo("INVALID_SESSION_CODE"));
    }

    @Test
    void handlesSelfRegistrationApprovalAndPublicMatchSelfReporting() {
        SwissTournament setupTournament = new SwissTournament(7L, "adv2027a", "Advanced Cup");
        ReflectionTestUtils.setField(setupTournament, "id", 301L);
        setupTournament.setPhase("setup");
        setupTournament.setAllowSelfRegister(true);
        setupTournament.setAllowSelfReport(true);
        setupTournament.setPaymentQrImage("data:image/png;base64,iVBORw0KGgo=");
        setupTournament.getPlayers().add(new SwissTournamentPlayer(setupTournament, "p1", "Shiro", null, 1, false));

        when(repository.findTopBySessionCodeOrderByUpdatedAtDescIdDesc("adv2027a"))
                .thenReturn(Optional.of(setupTournament));
        when(repository.findByOwnerUserIdAndSessionCode(7L, "adv2027a"))
                .thenReturn(Optional.of(setupTournament));
        when(registrationRepository.findByTournamentIdOrderByCreatedAtDescIdDesc(301L))
                .thenReturn(List.of());

        // Missing slip when payment QR exists -> 400
        assertThatThrownBy(() -> service.submitPublicRegistration(
                "adv2027a",
                new SwissTournamentDtos.PublicSubmitRegistrationRequest("Kuro", "Shadow Deck", null)))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getReason()).isEqualTo("PAYMENT_SLIP_REQUIRED"));

        // Valid slip -> creates pending registration
        SwissTournamentDtos.RegistrationDto submitted = service.submitPublicRegistration(
                "adv2027a",
                new SwissTournamentDtos.PublicSubmitRegistrationRequest(
                        "Kuro",
                        "Shadow Deck",
                        "data:image/png;base64,iVBORw0KGgo="));
        assertThat(submitted.status()).isEqualTo("pending");
        assertThat(submitted.playerName()).isEqualTo("Kuro");

        SwissTournamentRegistration regEntity = new SwissTournamentRegistration(
                setupTournament, "Kuro", "Shadow Deck", "data:image/png;base64,iVBORw0KGgo=");
        ReflectionTestUtils.setField(regEntity, "id", 201L);
        when(registrationRepository.findByIdAndTournamentId(201L, 301L)).thenReturn(Optional.of(regEntity));

        // Approve adds Kuro to tournament players
        SwissTournamentDtos.ReviewRegistrationResult approved =
                service.reviewRegistration(7L, "adv2027a", 201L, "approve");
        assertThat(approved.registration().status()).isEqualTo("approved");
        assertThat(approved.tournament().players()).hasSize(2);
        assertThat(approved.tournament().players().get(1).name()).isEqualTo("Kuro");

        // Self-reporting on active match updates score once and blocks overwrite
        setupTournament.setPhase("active");
        setupTournament.setRoundMinutes(30);
        setupTournament.setRemainingSeconds(1200);
        setupTournament.setTimerRunning(true);
        SwissRoundEntity r1 = new SwissRoundEntity(setupTournament, 1, 30, "running");
        r1.getMatches().add(new SwissMatchEntity(r1, "r1-t1", 1, "p1", "p2", null, null, "pending", false));
        setupTournament.getRounds().add(r1);

        SwissTournamentDtos.PublicBoardDto board = service.submitPublicMatchReport(
                "adv2027a",
                1,
                "r1-t1",
                new SwissTournamentDtos.PublicMatchReportRequest(12, 9, "p1_win"));
        assertThat(board.rounds().get(0).matches().get(0).outcome()).isEqualTo("p1_win");
        assertThat(board.rounds().get(0).matches().get(0).score1()).isEqualTo(12);
        assertThat(board.roundMinutes()).isEqualTo(30);
        assertThat(board.remainingSeconds()).isEqualTo(1200);
        assertThat(board.timerRunning()).isTrue();

        assertThatThrownBy(() -> service.submitPublicMatchReport(
                "adv2027a",
                1,
                "r1-t1",
                new SwissTournamentDtos.PublicMatchReportRequest(8, 12, "p2_win")))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getReason()).isEqualTo("MATCH_ALREADY_REPORTED"));
    }

    @Test
    void deletesOwnedTournament() {
        SwissTournament owned = new SwissTournament(7L, "cup2027a", "Cup");
        ReflectionTestUtils.setField(owned, "id", 55L);
        when(repository.findByIdAndOwnerUserId(55L, 7L)).thenReturn(Optional.of(owned));

        service.deleteTournament(7L, 55L);
        verify(repository).delete(owned);
    }
}
