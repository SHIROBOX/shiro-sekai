package com.shirosekai.swiss;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shirosekai.auth.SecurityConfig;
import com.shirosekai.common.ApiExceptionHandler;
import com.shirosekai.swiss.SwissTournamentDtos.MatchPayload;
import com.shirosekai.swiss.SwissTournamentDtos.PlayerPayload;
import com.shirosekai.swiss.SwissTournamentDtos.PublicBoardDto;
import com.shirosekai.swiss.SwissTournamentDtos.PublicRegistrationInfoDto;
import com.shirosekai.swiss.SwissTournamentDtos.RegistrationDto;
import com.shirosekai.swiss.SwissTournamentDtos.RoundPayload;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@WebMvcTest(SwissPublicController.class)
@Import({SecurityConfig.class, ApiExceptionHandler.class})
class SwissPublicControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private SwissTournamentService tournamentService;

    @Test
    void allowsPublicRegistrationAndSelfReportWithCsrfCookie() throws Exception {
        Instant now = Instant.parse("2027-01-02T14:00:00Z");
        when(tournamentService.getPublicRegistrationInfo("adv2027a")).thenReturn(
                new PublicRegistrationInfoDto(
                        "adv2027a",
                        "SHIRO Open",
                        "setup",
                        true,
                        true,
                        "data:image/png;base64,iVBORw0KGgo=",
                        1));
        when(tournamentService.submitPublicRegistration(eq("adv2027a"), any())).thenReturn(
                new RegistrationDto(201L, "Mina", "Team Mint", "data:image/png;base64,iVBORw0KGgo=", "pending", now, null));
        when(tournamentService.submitPublicMatchReport(eq("adv2027a"), eq(1), eq("r1-t1"), any())).thenReturn(
                new PublicBoardDto(
                        "adv2027a",
                        "SHIRO Open",
                        "active",
                        3,
                        1,
                        45,
                        1800,
                        true,
                        1798900000000L,
                        true,
                        List.of(
                                new PlayerPayload("p1", "Shiro", null, 1, false),
                                new PlayerPayload("p2", "Mina", "Team Mint", 2, false)),
                        List.of(new RoundPayload(
                                1,
                                45,
                                "running",
                                List.of(new MatchPayload("r1-t1", 1, "p1", "p2", 12, 8, "p1_win", false)))),
                        now));

        MvcResult infoRes = mockMvc.perform(get("/api/swiss/public/tournaments/adv2027a/registration-info"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.allowSelfRegister").value(true))
                .andExpect(jsonPath("$.hasPaymentQr").value(true))
                .andReturn();
        Cookie xsrfCookie = infoRes.getResponse().getCookie("XSRF-TOKEN");

        mockMvc.perform(post("/api/swiss/public/tournaments/adv2027a/registrations")
                        .cookie(xsrfCookie)
                        .header("X-XSRF-TOKEN", xsrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "playerName": "Mina",
                                  "playerNote": "Team Mint",
                                  "paymentSlipImage": "data:image/png;base64,iVBORw0KGgo="
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("pending"))
                .andExpect(jsonPath("$.playerName").value("Mina"));

        mockMvc.perform(post("/api/swiss/public/tournaments/adv2027a/rounds/1/matches/r1-t1/report")
                        .cookie(xsrfCookie)
                        .header("X-XSRF-TOKEN", xsrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "score1": 12,
                                  "score2": 8,
                                  "outcome": "p1_win"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rounds[0].matches[0].outcome").value("p1_win"));
    }
}
