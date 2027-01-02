package com.shirosekai.swiss;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "swiss_tournaments")
public class SwissTournament {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "owner_user_id", nullable = false)
    private Long ownerUserId;

    @Column(name = "session_code", nullable = false, length = 32)
    private String sessionCode;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(nullable = false, length = 20)
    private String phase = "setup";

    @Column(name = "total_rounds", nullable = false)
    private int totalRounds = 3;

    @Column(name = "round_minutes", nullable = false)
    private int roundMinutes = 45;

    @Column(name = "shuffle_round1", nullable = false)
    private boolean shuffleRound1 = true;

    @Column(name = "active_tab", nullable = false, length = 20)
    private String activeTab = "current";

    @Column(name = "remaining_seconds", nullable = false)
    private int remainingSeconds = 2700;

    @Column(name = "timer_running", nullable = false)
    private boolean timerRunning = false;

    @Column(name = "deadline_ms")
    private Long deadlineMs;

    @Column(name = "sound_alert", nullable = false)
    private boolean soundAlert = true;

    @Column(name = "current_round_number", nullable = false)
    private int currentRoundNumber = 0;

    @Column(name = "champion_name", length = 100)
    private String championName;

    @Column(name = "allow_self_report", nullable = false)
    private boolean allowSelfReport = false;

    @Column(name = "allow_self_register", nullable = false)
    private boolean allowSelfRegister = false;

    @Column(name = "payment_qr_image", columnDefinition = "TEXT")
    private String paymentQrImage;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @OneToMany(mappedBy = "tournament", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("seed ASC, id ASC")
    private List<SwissTournamentPlayer> players = new ArrayList<>();

    @OneToMany(mappedBy = "tournament", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("roundNumber ASC, id ASC")
    private List<SwissRoundEntity> rounds = new ArrayList<>();

    protected SwissTournament() {
    }

    public SwissTournament(Long ownerUserId, String sessionCode, String name) {
        this.ownerUserId = ownerUserId;
        this.sessionCode = sessionCode;
        this.name = name;
    }

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        this.createdAt = now;
        this.updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public void touchUpdatedAt() {
        this.updatedAt = Instant.now();
    }

    public Long getId() { return id; }
    public Long getOwnerUserId() { return ownerUserId; }
    public String getSessionCode() { return sessionCode; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getPhase() { return phase; }
    public void setPhase(String phase) { this.phase = phase; }
    public int getTotalRounds() { return totalRounds; }
    public void setTotalRounds(int totalRounds) { this.totalRounds = totalRounds; }
    public int getRoundMinutes() { return roundMinutes; }
    public void setRoundMinutes(int roundMinutes) { this.roundMinutes = roundMinutes; }
    public boolean isShuffleRound1() { return shuffleRound1; }
    public void setShuffleRound1(boolean shuffleRound1) { this.shuffleRound1 = shuffleRound1; }
    public String getActiveTab() { return activeTab; }
    public void setActiveTab(String activeTab) { this.activeTab = activeTab; }
    public int getRemainingSeconds() { return remainingSeconds; }
    public void setRemainingSeconds(int remainingSeconds) { this.remainingSeconds = remainingSeconds; }
    public boolean isTimerRunning() { return timerRunning; }
    public void setTimerRunning(boolean timerRunning) { this.timerRunning = timerRunning; }
    public Long getDeadlineMs() { return deadlineMs; }
    public void setDeadlineMs(Long deadlineMs) { this.deadlineMs = deadlineMs; }
    public boolean isSoundAlert() { return soundAlert; }
    public void setSoundAlert(boolean soundAlert) { this.soundAlert = soundAlert; }
    public int getCurrentRoundNumber() { return currentRoundNumber; }
    public void setCurrentRoundNumber(int currentRoundNumber) { this.currentRoundNumber = currentRoundNumber; }
    public String getChampionName() { return championName; }
    public void setChampionName(String championName) { this.championName = championName; }
    public boolean isAllowSelfReport() { return allowSelfReport; }
    public void setAllowSelfReport(boolean allowSelfReport) { this.allowSelfReport = allowSelfReport; }
    public boolean isAllowSelfRegister() { return allowSelfRegister; }
    public void setAllowSelfRegister(boolean allowSelfRegister) { this.allowSelfRegister = allowSelfRegister; }
    public String getPaymentQrImage() { return paymentQrImage; }
    public void setPaymentQrImage(String paymentQrImage) { this.paymentQrImage = paymentQrImage; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public List<SwissTournamentPlayer> getPlayers() { return players; }
    public List<SwissRoundEntity> getRounds() { return rounds; }
}
