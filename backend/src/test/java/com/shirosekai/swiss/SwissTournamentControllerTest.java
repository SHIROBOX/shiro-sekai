package com.shirosekai.swiss;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shirosekai.auth.AppUser;
import com.shirosekai.auth.AuthService;
import com.shirosekai.auth.SecurityConfig;
import com.shirosekai.common.ApiExceptionHandler;
import com.shirosekai.swiss.SwissTournamentDtos.MatchPayload;
import com.shirosekai.swiss.SwissTournamentDtos.PlayerPayload;
import com.shirosekai.swiss.SwissTournamentDtos.RoundPayload;
import com.shirosekai.swiss.SwissTournamentDtos.TournamentDetailDto;
import com.shirosekai.swiss.SwissTournamentDtos.TournamentSummaryDto;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@WebMvcTest(SwissTournamentController.class)
@Import({SecurityConfig.class, ApiExceptionHandler.class})
class SwissTournamentControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private SwissTournamentService tournamentService;

    @MockitoBean
    private AuthService authService;

    @Test
    void rejectsUnauthenticatedRequestsWith401() throws Exception {
        when(authService.resolveAuthenticatedUser(any())).thenReturn(Optional.empty());

        mockMvc.perform(get("/api/swiss/tournaments"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value("AUTHENTICATION_REQUIRED"));
    }

    @Test
    @WithMockUser(username = "shiro01")
    void listsSavesReadsAndDeletesTournamentsForAuthenticatedOwner() throws Exception {
        AppUser owner = new AppUser("shiro01", "hash", "shiro@gmail.com", "Shiro-chan");
        ReflectionTestUtils.setField(owner, "id", 7L);
        when(authService.resolveAuthenticatedUser(any())).thenReturn(Optional.of(owner));

        Instant now = Instant.parse("2027-01-02T13:00:00Z");
        TournamentSummaryDto summary = new TournamentSummaryDto(
                12L, "cup2027a", "SHIRO Cup", "active", 3, 1, 45, 4, 2, 1, null, false, false, now, now);
        TournamentDetailDto detail = new TournamentDetailDto(
                12L,
                "cup2027a",
                "SHIRO Cup",
                "active",
                3,
                1,
                45,
                true,
                "current",
                1800,
                false,
                null,
                true,
                null,
                false,
                false,
                null,
                List.of(new PlayerPayload("p1", "Shiro", null, 1, false)),
                List.of(new RoundPayload(
                        1,
                        45,
                        "running",
                        List.of(new MatchPayload("r1-t1", 1, "p1", "p2", 12, 10, "p1_win", false)))),
                now,
                now);

        when(tournamentService.listByOwner(7L)).thenReturn(List.of(summary));
        when(tournamentService.getById(7L, 12L)).thenReturn(detail);
        when(tournamentService.upsertBySession(eq(7L), eq("cup2027a"), any())).thenReturn(detail);
        doNothing().when(tournamentService).deleteTournament(7L, 12L);

        MvcResult listRes = mockMvc.perform(get("/api/swiss/tournaments"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(12))
                .andExpect(jsonPath("$[0].phase").value("active"))
                .andExpect(jsonPath("$[0].completedMatches").value(1))
                .andReturn();
        Cookie xsrfCookie = listRes.getResponse().getCookie("XSRF-TOKEN");

        String body = """
                {
                  "tournamentName": "SHIRO Cup",
                  "phase": "active",
                  "totalRounds": 3,
                  "roundMinutes": 45,
                  "shuffleRound1": true,
                  "activeTab": "current",
                  "remainingSeconds": 1800,
                  "timerRunning": false,
                  "deadlineMs": null,
                  "soundAlert": true,
                  "championName": null,
                  "players": [{"id":"p1","name":"Shiro","note":null,"seed":1,"dropped":false}],
                  "rounds": [{"roundNumber":1,"durationMinutes":45,"status":"running","matches":[{"id":"r1-t1","tableNumber":1,"player1Id":"p1","player2Id":"p2","score1":12,"score2":10,"outcome":"p1_win","isRematch":false}]}]
                }
                """;

        mockMvc.perform(put("/api/swiss/tournaments/session/cup2027a")
                        .cookie(xsrfCookie)
                        .header("X-XSRF-TOKEN", xsrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sessionCode").value("cup2027a"))
                .andExpect(jsonPath("$.rounds[0].matches[0].score1").value(12));

        mockMvc.perform(get("/api/swiss/tournaments/12"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tournamentName").value("SHIRO Cup"));

        mockMvc.perform(delete("/api/swiss/tournaments/12")
                        .cookie(xsrfCookie)
                        .header("X-XSRF-TOKEN", xsrfCookie.getValue()))
                .andExpect(status().isNoContent());
    }
}
