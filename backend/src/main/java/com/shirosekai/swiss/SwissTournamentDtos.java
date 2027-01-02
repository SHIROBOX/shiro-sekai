package com.shirosekai.swiss;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

public final class SwissTournamentDtos {

    public static final int MAX_IMAGE_DATA_URI_LENGTH = 3_000_000;

    private SwissTournamentDtos() {
    }

    public record PlayerPayload(
            @NotBlank @Size(max = 40) String id,
            @NotBlank @Size(max = 100) String name,
            @Size(max = 120) String note,
            @Min(1) @Max(5000) int seed,
            boolean dropped) {
    }

    public record MatchPayload(
            @NotBlank @Size(max = 40) String id,
            @Min(1) @Max(5000) int tableNumber,
            @NotBlank @Size(max = 40) String player1Id,
            @Size(max = 40) String player2Id,
            @Min(0) @Max(100000) Integer score1,
            @Min(0) @Max(100000) Integer score2,
            @NotBlank @Size(max = 20) String outcome,
            boolean isRematch) {
    }

    public record RoundPayload(
            @Min(1) @Max(50) int roundNumber,
            @Min(1) @Max(360) int durationMinutes,
            @NotBlank @Size(max = 20) String status,
            @NotNull @Valid List<MatchPayload> matches) {
    }

    public record SaveTournamentRequest(
            @NotBlank @Size(max = 150) String tournamentName,
            @NotBlank @Size(max = 20) String phase,
            @Min(1) @Max(20) int totalRounds,
            @Min(1) @Max(180) int roundMinutes,
            boolean shuffleRound1,
            @NotBlank @Size(max = 20) String activeTab,
            @Min(0) @Max(86400) int remainingSeconds,
            boolean timerRunning,
            Long deadlineMs,
            boolean soundAlert,
            @Size(max = 100) String championName,
            Boolean allowSelfReport,
            Boolean allowSelfRegister,
            @Size(max = MAX_IMAGE_DATA_URI_LENGTH) String paymentQrImage,
            @NotNull @Valid List<PlayerPayload> players,
            @NotNull @Valid List<RoundPayload> rounds) {
    }

    public record TournamentSummaryDto(
            Long id,
            String sessionCode,
            String tournamentName,
            String phase,
            int totalRounds,
            int currentRoundNumber,
            int roundMinutes,
            int playerCount,
            int totalMatches,
            int completedMatches,
            String championName,
            boolean allowSelfReport,
            boolean allowSelfRegister,
            Instant createdAt,
            Instant updatedAt) {

        public static TournamentSummaryDto from(SwissTournament t) {
            int totalMatches = 0;
            int completedMatches = 0;
            for (SwissRoundEntity r : t.getRounds()) {
                for (SwissMatchEntity m : r.getMatches()) {
                    totalMatches++;
                    if (!"pending".equals(m.getOutcome())) {
                        completedMatches++;
                    }
                }
            }
            return new TournamentSummaryDto(
                    t.getId(),
                    t.getSessionCode(),
                    t.getName(),
                    t.getPhase(),
                    t.getTotalRounds(),
                    t.getCurrentRoundNumber(),
                    t.getRoundMinutes(),
                    t.getPlayers().size(),
                    totalMatches,
                    completedMatches,
                    t.getChampionName(),
                    t.isAllowSelfReport(),
                    t.isAllowSelfRegister(),
                    t.getCreatedAt(),
                    t.getUpdatedAt());
        }
    }

    public record TournamentDetailDto(
            Long id,
            String sessionCode,
            String tournamentName,
            String phase,
            int totalRounds,
            int currentRoundNumber,
            int roundMinutes,
            boolean shuffleRound1,
            String activeTab,
            int remainingSeconds,
            boolean timerRunning,
            Long deadlineMs,
            boolean soundAlert,
            String championName,
            boolean allowSelfReport,
            boolean allowSelfRegister,
            String paymentQrImage,
            List<PlayerPayload> players,
            List<RoundPayload> rounds,
            Instant createdAt,
            Instant updatedAt) {

        public static TournamentDetailDto from(SwissTournament t) {
            return new TournamentDetailDto(
                    t.getId(),
                    t.getSessionCode(),
                    t.getName(),
                    t.getPhase(),
                    t.getTotalRounds(),
                    t.getCurrentRoundNumber(),
                    t.getRoundMinutes(),
                    t.isShuffleRound1(),
                    t.getActiveTab(),
                    t.getRemainingSeconds(),
                    t.isTimerRunning(),
                    t.getDeadlineMs(),
                    t.isSoundAlert(),
                    t.getChampionName(),
                    t.isAllowSelfReport(),
                    t.isAllowSelfRegister(),
                    t.getPaymentQrImage(),
                    mapPlayers(t),
                    mapRounds(t),
                    t.getCreatedAt(),
                    t.getUpdatedAt());
        }
    }

    public record RegistrationDto(
            Long id,
            String playerName,
            String playerNote,
            String paymentSlipImage,
            String status,
            Instant createdAt,
            Instant reviewedAt) {

        public static RegistrationDto from(SwissTournamentRegistration r) {
            return new RegistrationDto(
                    r.getId(),
                    r.getPlayerName(),
                    r.getPlayerNote(),
                    r.getPaymentSlipImage(),
                    r.getStatus(),
                    r.getCreatedAt(),
                    r.getReviewedAt());
        }
    }

    public record ReviewRegistrationRequest(
            @NotBlank @Size(max = 20) String action) {
    }

    public record ReviewRegistrationResult(
            RegistrationDto registration,
            TournamentDetailDto tournament) {
    }

    public record ApproveAllRegistrationsResult(
            int approvedCount,
            List<RegistrationDto> registrations,
            TournamentDetailDto tournament) {
    }

    public record PublicRegistrationInfoDto(
            String sessionCode,
            String tournamentName,
            String phase,
            boolean allowSelfRegister,
            boolean hasPaymentQr,
            String paymentQrImage,
            int currentPlayerCount) {
    }

    public record PublicSubmitRegistrationRequest(
            @NotBlank @Size(max = 100) String playerName,
            @Size(max = 120) String playerNote,
            @Size(max = MAX_IMAGE_DATA_URI_LENGTH) String paymentSlipImage) {
    }

    public record PublicBoardDto(
            String sessionCode,
            String tournamentName,
            String phase,
            int totalRounds,
            int currentRoundNumber,
            int roundMinutes,
            int remainingSeconds,
            boolean timerRunning,
            Long deadlineMs,
            boolean allowSelfReport,
            List<PlayerPayload> players,
            List<RoundPayload> rounds,
            Instant updatedAt) {

        public static PublicBoardDto from(SwissTournament t) {
            return new PublicBoardDto(
                    t.getSessionCode(),
                    t.getName(),
                    t.getPhase(),
                    t.getTotalRounds(),
                    t.getCurrentRoundNumber(),
                    t.getRoundMinutes(),
                    t.getRemainingSeconds(),
                    t.isTimerRunning(),
                    t.getDeadlineMs(),
                    t.isAllowSelfReport(),
                    mapPlayers(t),
                    mapRounds(t),
                    t.getUpdatedAt());
        }
    }

    public record PublicMatchReportRequest(
            @NotNull @Min(0) @Max(100000) Integer score1,
            @NotNull @Min(0) @Max(100000) Integer score2,
            @NotBlank @Size(max = 20) String outcome) {
    }

    static List<PlayerPayload> mapPlayers(SwissTournament t) {
        return t.getPlayers().stream()
                .map(p -> new PlayerPayload(
                        p.getClientPlayerId(),
                        p.getName(),
                        p.getNote(),
                        p.getSeed(),
                        p.isDropped()))
                .toList();
    }

    static List<RoundPayload> mapRounds(SwissTournament t) {
        return t.getRounds().stream()
                .map(r -> new RoundPayload(
                        r.getRoundNumber(),
                        r.getDurationMinutes(),
                        r.getStatus(),
                        r.getMatches().stream()
                                .map(m -> new MatchPayload(
                                        m.getClientMatchId(),
                                        m.getTableNumber(),
                                        m.getPlayer1ClientId(),
                                        m.getPlayer2ClientId(),
                                        m.getScore1(),
                                        m.getScore2(),
                                        m.getOutcome(),
                                        m.isRematch()))
                                .toList()))
                .toList();
    }
}
