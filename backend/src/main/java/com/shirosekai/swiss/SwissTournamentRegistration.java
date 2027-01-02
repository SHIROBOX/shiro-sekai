package com.shirosekai.swiss;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "swiss_tournament_registrations")
public class SwissTournamentRegistration {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "tournament_id", nullable = false)
    private SwissTournament tournament;

    @Column(name = "player_name", nullable = false, length = 100)
    private String playerName;

    @Column(name = "player_note", length = 120)
    private String playerNote;

    @Column(name = "payment_slip_image", columnDefinition = "TEXT")
    private String paymentSlipImage;

    @Column(nullable = false, length = 20)
    private String status = "pending";

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "reviewed_at")
    private Instant reviewedAt;

    protected SwissTournamentRegistration() {
    }

    public SwissTournamentRegistration(
            SwissTournament tournament,
            String playerName,
            String playerNote,
            String paymentSlipImage) {
        this.tournament = tournament;
        this.playerName = playerName;
        this.playerNote = playerNote;
        this.paymentSlipImage = paymentSlipImage;
        this.status = "pending";
    }

    @PrePersist
    void onCreate() {
        this.createdAt = Instant.now();
    }

    public Long getId() { return id; }
    public SwissTournament getTournament() { return tournament; }
    public String getPlayerName() { return playerName; }
    public String getPlayerNote() { return playerNote; }
    public String getPaymentSlipImage() { return paymentSlipImage; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getReviewedAt() { return reviewedAt; }
    public void setReviewedAt(Instant reviewedAt) { this.reviewedAt = reviewedAt; }
}
