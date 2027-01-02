package com.shirosekai.swiss;

import com.shirosekai.swiss.SwissTournamentDtos.ApproveAllRegistrationsResult;
import com.shirosekai.swiss.SwissTournamentDtos.MatchPayload;
import com.shirosekai.swiss.SwissTournamentDtos.PlayerPayload;
import com.shirosekai.swiss.SwissTournamentDtos.PublicBoardDto;
import com.shirosekai.swiss.SwissTournamentDtos.PublicMatchReportRequest;
import com.shirosekai.swiss.SwissTournamentDtos.PublicRegistrationInfoDto;
import com.shirosekai.swiss.SwissTournamentDtos.PublicSubmitRegistrationRequest;
import com.shirosekai.swiss.SwissTournamentDtos.RegistrationDto;
import com.shirosekai.swiss.SwissTournamentDtos.ReviewRegistrationResult;
import com.shirosekai.swiss.SwissTournamentDtos.RoundPayload;
import com.shirosekai.swiss.SwissTournamentDtos.SaveTournamentRequest;
import com.shirosekai.swiss.SwissTournamentDtos.TournamentDetailDto;
import com.shirosekai.swiss.SwissTournamentDtos.TournamentSummaryDto;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SwissTournamentService {

    private static final Pattern SESSION_CODE_PATTERN = Pattern.compile("^[a-zA-Z0-9_-]{3,32}$");
    private static final Pattern IMAGE_DATA_URI_PATTERN =
            Pattern.compile("^data:image/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\\r\\n]+$");
    private static final Set<String> ALLOWED_PHASES = Set.of("setup", "active", "summary");
    private static final Set<String> ALLOWED_TABS = Set.of("current", "standings", "history", "roster");
    private static final Set<String> ALLOWED_ROUND_STATUS = Set.of("paired", "running", "completed");
    private static final Set<String> ALLOWED_OUTCOMES = Set.of("pending", "p1_win", "p2_win", "draw", "bye");
    private static final Set<String> PUBLIC_REPORT_OUTCOMES = Set.of("p1_win", "p2_win", "draw");

    private final SwissTournamentRepository repository;
    private final SwissTournamentRegistrationRepository registrationRepository;

    public SwissTournamentService(
            SwissTournamentRepository repository,
            SwissTournamentRegistrationRepository registrationRepository) {
        this.repository = repository;
        this.registrationRepository = registrationRepository;
    }

    @Transactional(readOnly = true)
    public List<TournamentSummaryDto> listByOwner(Long ownerUserId) {
        return repository.findByOwnerUserIdOrderByUpdatedAtDescIdDesc(ownerUserId).stream()
                .map(TournamentSummaryDto::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public TournamentDetailDto getById(Long ownerUserId, Long tournamentId) {
        SwissTournament tournament = repository.findByIdAndOwnerUserId(tournamentId, ownerUserId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "TOURNAMENT_NOT_FOUND"));
        return TournamentDetailDto.from(tournament);
    }

    @Transactional(readOnly = true)
    public TournamentDetailDto getBySessionCode(Long ownerUserId, String rawSessionCode) {
        String sessionCode = normalizeSessionCode(rawSessionCode);
        SwissTournament tournament = repository.findByOwnerUserIdAndSessionCode(ownerUserId, sessionCode)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "TOURNAMENT_NOT_FOUND"));
        return TournamentDetailDto.from(tournament);
    }

    @Transactional
    public TournamentDetailDto upsertBySession(Long ownerUserId, String rawSessionCode, SaveTournamentRequest req) {
        String sessionCode = normalizeSessionCode(rawSessionCode);
        String phase = validateEnum(req.phase(), ALLOWED_PHASES, "INVALID_PHASE");
        String activeTab = validateEnum(req.activeTab(), ALLOWED_TABS, "INVALID_TAB");
        String name = trimToLimit(req.tournamentName(), 150, "SHIRO SEKAI Swiss Cup");
        String paymentQrImage = validateOptionalImageDataUri(req.paymentQrImage());

        SwissTournament tournament = repository.findByOwnerUserIdAndSessionCode(ownerUserId, sessionCode)
                .orElseGet(() -> new SwissTournament(ownerUserId, sessionCode, name));

        tournament.setName(name);
        tournament.setPhase(phase);
        tournament.setTotalRounds(req.totalRounds());
        tournament.setRoundMinutes(req.roundMinutes());
        tournament.setShuffleRound1(req.shuffleRound1());
        tournament.setActiveTab(activeTab);
        tournament.setRemainingSeconds(req.remainingSeconds());
        tournament.setTimerRunning(req.timerRunning());
        tournament.setDeadlineMs(req.deadlineMs());
        tournament.setSoundAlert(req.soundAlert());
        tournament.setCurrentRoundNumber(req.rounds().size());
        tournament.setChampionName(trimNullable(req.championName(), 100));
        tournament.setAllowSelfReport(Boolean.TRUE.equals(req.allowSelfReport()));
        tournament.setAllowSelfRegister(Boolean.TRUE.equals(req.allowSelfRegister()));
        tournament.setPaymentQrImage(paymentQrImage);
        tournament.touchUpdatedAt();

        tournament.getPlayers().clear();
        for (PlayerPayload p : req.players()) {
            tournament.getPlayers().add(new SwissTournamentPlayer(
                    tournament,
                    p.id().trim(),
                    trimToLimit(p.name(), 100, "Player"),
                    trimNullable(p.note(), 120),
                    p.seed(),
                    p.dropped()));
        }

        tournament.getRounds().clear();
        for (RoundPayload r : req.rounds()) {
            String roundStatus = validateEnum(r.status(), ALLOWED_ROUND_STATUS, "INVALID_ROUND_STATUS");
            SwissRoundEntity roundEntity = new SwissRoundEntity(
                    tournament,
                    r.roundNumber(),
                    r.durationMinutes(),
                    roundStatus);
            for (MatchPayload m : r.matches()) {
                String outcome = validateEnum(m.outcome(), ALLOWED_OUTCOMES, "INVALID_MATCH_OUTCOME");
                roundEntity.getMatches().add(new SwissMatchEntity(
                        roundEntity,
                        m.id().trim(),
                        m.tableNumber(),
                        m.player1Id().trim(),
                        trimNullable(m.player2Id(), 40),
                        m.score1(),
                        m.score2(),
                        outcome,
                        m.isRematch()));
            }
            tournament.getRounds().add(roundEntity);
        }

        SwissTournament saved = repository.save(tournament);
        return TournamentDetailDto.from(saved);
    }

    @Transactional
    public void deleteTournament(Long ownerUserId, Long tournamentId) {
        SwissTournament tournament = repository.findByIdAndOwnerUserId(tournamentId, ownerUserId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "TOURNAMENT_NOT_FOUND"));
        repository.delete(tournament);
    }

    @Transactional(readOnly = true)
    public List<RegistrationDto> listRegistrations(Long ownerUserId, String rawSessionCode) {
        SwissTournament tournament = findOwnedBySession(ownerUserId, rawSessionCode);
        return registrationRepository.findByTournamentIdOrderByCreatedAtDescIdDesc(tournament.getId()).stream()
                .map(RegistrationDto::from)
                .toList();
    }

    @Transactional
    public ReviewRegistrationResult reviewRegistration(
            Long ownerUserId,
            String rawSessionCode,
            Long registrationId,
            String action) {
        SwissTournament tournament = findOwnedBySession(ownerUserId, rawSessionCode);
        SwissTournamentRegistration registration = registrationRepository
                .findByIdAndTournamentId(registrationId, tournament.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "REGISTRATION_NOT_FOUND"));

        String normalizedAction = validateEnum(action, Set.of("approve", "reject"), "INVALID_REVIEW_ACTION");
        Instant now = Instant.now();

        if ("approve".equals(normalizedAction)) {
            registration.setStatus("approved");
            registration.setReviewedAt(now);
            appendApprovedPlayerIfMissing(tournament, registration.getPlayerName(), registration.getPlayerNote());
            tournament.touchUpdatedAt();
            repository.save(tournament);
        } else {
            registration.setStatus("rejected");
            registration.setReviewedAt(now);
        }

        SwissTournamentRegistration savedReg = registrationRepository.save(registration);
        return new ReviewRegistrationResult(RegistrationDto.from(savedReg), TournamentDetailDto.from(tournament));
    }

    @Transactional
    public ApproveAllRegistrationsResult approveAllPendingRegistrations(Long ownerUserId, String rawSessionCode) {
        SwissTournament tournament = findOwnedBySession(ownerUserId, rawSessionCode);
        List<SwissTournamentRegistration> regs =
                registrationRepository.findByTournamentIdOrderByCreatedAtDescIdDesc(tournament.getId());

        Instant now = Instant.now();
        int approvedCount = 0;
        for (int i = regs.size() - 1; i >= 0; i--) {
            SwissTournamentRegistration reg = regs.get(i);
            if ("pending".equals(reg.getStatus())) {
                reg.setStatus("approved");
                reg.setReviewedAt(now);
                registrationRepository.save(reg);
                appendApprovedPlayerIfMissing(tournament, reg.getPlayerName(), reg.getPlayerNote());
                approvedCount++;
            }
        }
        if (approvedCount > 0) {
            tournament.touchUpdatedAt();
            repository.save(tournament);
        }
        List<RegistrationDto> updatedList = regs.stream().map(RegistrationDto::from).toList();
        return new ApproveAllRegistrationsResult(approvedCount, updatedList, TournamentDetailDto.from(tournament));
    }

    @Transactional(readOnly = true)
    public PublicRegistrationInfoDto getPublicRegistrationInfo(String rawSessionCode) {
        SwissTournament tournament = findPublicBySession(rawSessionCode);
        boolean open = tournament.isAllowSelfRegister() && "setup".equals(tournament.getPhase());
        String qr = open ? tournament.getPaymentQrImage() : null;
        return new PublicRegistrationInfoDto(
                tournament.getSessionCode(),
                tournament.getName(),
                tournament.getPhase(),
                open,
                StringUtils.hasText(tournament.getPaymentQrImage()),
                qr,
                tournament.getPlayers().size());
    }

    @Transactional
    public RegistrationDto submitPublicRegistration(
            String rawSessionCode,
            PublicSubmitRegistrationRequest req) {
        SwissTournament tournament = findPublicBySession(rawSessionCode);
        if (!tournament.isAllowSelfRegister() || !"setup".equals(tournament.getPhase())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "SELF_REGISTRATION_CLOSED");
        }

        String playerName = trimToLimit(req.playerName(), 100, "");
        if (!StringUtils.hasText(playerName)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "PLAYER_NAME_REQUIRED");
        }

        String lowerName = playerName.toLowerCase();
        boolean existsInRoster = tournament.getPlayers().stream()
                .anyMatch(p -> p.getName().trim().toLowerCase().equals(lowerName));
        List<SwissTournamentRegistration> existingRegs =
                registrationRepository.findByTournamentIdOrderByCreatedAtDescIdDesc(tournament.getId());
        boolean existsInRegs = existingRegs.stream()
                .filter(r -> !"rejected".equals(r.getStatus()))
                .anyMatch(r -> r.getPlayerName().trim().toLowerCase().equals(lowerName));

        if (existsInRoster || existsInRegs) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "PLAYER_ALREADY_REGISTERED");
        }

        String paymentSlip = validateOptionalImageDataUri(req.paymentSlipImage());
        if (StringUtils.hasText(tournament.getPaymentQrImage()) && !StringUtils.hasText(paymentSlip)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "PAYMENT_SLIP_REQUIRED");
        }

        SwissTournamentRegistration registration = new SwissTournamentRegistration(
                tournament,
                playerName,
                trimNullable(req.playerNote(), 120),
                paymentSlip);
        return RegistrationDto.from(registrationRepository.save(registration));
    }

    @Transactional(readOnly = true)
    public PublicBoardDto getPublicBoard(String rawSessionCode) {
        SwissTournament tournament = findPublicBySession(rawSessionCode);
        return PublicBoardDto.from(tournament);
    }

    @Transactional
    public PublicBoardDto submitPublicMatchReport(
            String rawSessionCode,
            int roundNumber,
            String clientMatchId,
            PublicMatchReportRequest req) {
        SwissTournament tournament = findPublicBySession(rawSessionCode);
        if (!tournament.isAllowSelfReport()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "SELF_REPORT_DISABLED");
        }
        if (!"active".equals(tournament.getPhase())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "TOURNAMENT_NOT_ACTIVE");
        }

        String outcome = validateEnum(req.outcome(), PUBLIC_REPORT_OUTCOMES, "INVALID_MATCH_OUTCOME");
        SwissRoundEntity targetRound = tournament.getRounds().stream()
                .filter(r -> r.getRoundNumber() == roundNumber)
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "ROUND_NOT_FOUND"));

        if ("completed".equals(targetRound.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "ROUND_ALREADY_COMPLETED");
        }

        String normalizedMatchId = clientMatchId == null ? "" : clientMatchId.trim();
        SwissMatchEntity targetMatch = targetRound.getMatches().stream()
                .filter(m -> m.getClientMatchId().equals(normalizedMatchId))
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "MATCH_NOT_FOUND"));

        if (targetMatch.getPlayer2ClientId() == null || "bye".equals(targetMatch.getOutcome())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "BYE_MATCH_NOT_EDITABLE");
        }
        if (!"pending".equals(targetMatch.getOutcome())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "MATCH_ALREADY_REPORTED");
        }

        targetMatch.setScore1(req.score1());
        targetMatch.setScore2(req.score2());
        targetMatch.setOutcome(outcome);
        tournament.touchUpdatedAt();
        SwissTournament saved = repository.save(tournament);
        return PublicBoardDto.from(saved);
    }

    private SwissTournament findOwnedBySession(Long ownerUserId, String rawSessionCode) {
        String sessionCode = normalizeSessionCode(rawSessionCode);
        return repository.findByOwnerUserIdAndSessionCode(ownerUserId, sessionCode)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "TOURNAMENT_NOT_FOUND"));
    }

    private SwissTournament findPublicBySession(String rawSessionCode) {
        String sessionCode = normalizeSessionCode(rawSessionCode);
        return repository.findTopBySessionCodeOrderByUpdatedAtDescIdDesc(sessionCode)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "TOURNAMENT_NOT_FOUND"));
    }

    private static void appendApprovedPlayerIfMissing(SwissTournament tournament, String playerName, String playerNote) {
        String lower = playerName.trim().toLowerCase();
        boolean duplicate = tournament.getPlayers().stream()
                .anyMatch(p -> p.getName().trim().toLowerCase().equals(lower));
        if (duplicate) {
            return;
        }
        Set<String> usedIds = new HashSet<>();
        int maxSeed = 0;
        for (SwissTournamentPlayer p : tournament.getPlayers()) {
            usedIds.add(p.getClientPlayerId());
            if (p.getSeed() > maxSeed) {
                maxSeed = p.getSeed();
            }
        }
        int seq = tournament.getPlayers().size() + 1;
        while (usedIds.contains("p" + seq)) {
            seq++;
        }
        tournament.getPlayers().add(new SwissTournamentPlayer(
                tournament,
                "p" + seq,
                trimToLimit(playerName, 100, "Player"),
                trimNullable(playerNote, 120),
                maxSeed + 1,
                false));
    }

    private static String validateOptionalImageDataUri(String raw) {
        if (!StringUtils.hasText(raw)) {
            return null;
        }
        String cleaned = raw.trim();
        if (cleaned.length() > SwissTournamentDtos.MAX_IMAGE_DATA_URI_LENGTH) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "IMAGE_TOO_LARGE");
        }
        if (!IMAGE_DATA_URI_PATTERN.matcher(cleaned).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_IMAGE_FORMAT");
        }
        return cleaned.replace("\r", "").replace("\n", "");
    }

    private static String normalizeSessionCode(String raw) {
        if (!StringUtils.hasText(raw)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_SESSION_CODE");
        }
        String trimmed = raw.trim();
        if (!SESSION_CODE_PATTERN.matcher(trimmed).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_SESSION_CODE");
        }
        return trimmed;
    }

    private static String validateEnum(String value, Set<String> allowed, String errorCode) {
        if (!StringUtils.hasText(value) || !allowed.contains(value.trim())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, errorCode);
        }
        return value.trim();
    }

    private static String trimToLimit(String raw, int maxLen, String fallback) {
        if (!StringUtils.hasText(raw)) {
            return fallback;
        }
        String trimmed = raw.trim();
        return trimmed.length() > maxLen ? trimmed.substring(0, maxLen) : trimmed;
    }

    private static String trimNullable(String raw, int maxLen) {
        if (!StringUtils.hasText(raw)) {
            return null;
        }
        String trimmed = raw.trim();
        return trimmed.length() > maxLen ? trimmed.substring(0, maxLen) : trimmed;
    }
}
