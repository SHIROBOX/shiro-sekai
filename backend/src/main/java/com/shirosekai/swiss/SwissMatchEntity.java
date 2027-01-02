package com.shirosekai.swiss;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "swiss_matches")
public class SwissMatchEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "round_id", nullable = false)
    private SwissRoundEntity round;

    @Column(name = "client_match_id", nullable = false, length = 40)
    private String clientMatchId;

    @Column(name = "table_number", nullable = false)
    private int tableNumber;

    @Column(name = "player1_client_id", nullable = false, length = 40)
    private String player1ClientId;

    @Column(name = "player2_client_id", length = 40)
    private String player2ClientId;

    @Column
    private Integer score1;

    @Column
    private Integer score2;

    @Column(nullable = false, length = 20)
    private String outcome = "pending";

    @Column(name = "is_rematch", nullable = false)
    private boolean rematch = false;

    protected SwissMatchEntity() {
    }

    public SwissMatchEntity(
            SwissRoundEntity round,
            String clientMatchId,
            int tableNumber,
            String player1ClientId,
            String player2ClientId,
            Integer score1,
            Integer score2,
            String outcome,
            boolean rematch) {
        this.round = round;
        this.clientMatchId = clientMatchId;
        this.tableNumber = tableNumber;
        this.player1ClientId = player1ClientId;
        this.player2ClientId = player2ClientId;
        this.score1 = score1;
        this.score2 = score2;
        this.outcome = outcome;
        this.rematch = rematch;
    }

    public Long getId() { return id; }
    public String getClientMatchId() { return clientMatchId; }
    public int getTableNumber() { return tableNumber; }
    public String getPlayer1ClientId() { return player1ClientId; }
    public String getPlayer2ClientId() { return player2ClientId; }
    public Integer getScore1() { return score1; }
    public void setScore1(Integer score1) { this.score1 = score1; }
    public Integer getScore2() { return score2; }
    public void setScore2(Integer score2) { this.score2 = score2; }
    public String getOutcome() { return outcome; }
    public void setOutcome(String outcome) { this.outcome = outcome; }
    public boolean isRematch() { return rematch; }
}
