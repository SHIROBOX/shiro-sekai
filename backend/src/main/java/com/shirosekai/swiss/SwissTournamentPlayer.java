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
@Table(name = "swiss_tournament_players")
public class SwissTournamentPlayer {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "tournament_id", nullable = false)
    private SwissTournament tournament;

    @Column(name = "client_player_id", nullable = false, length = 40)
    private String clientPlayerId;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(length = 120)
    private String note;

    @Column(nullable = false)
    private int seed;

    @Column(nullable = false)
    private boolean dropped = false;

    protected SwissTournamentPlayer() {
    }

    public SwissTournamentPlayer(
            SwissTournament tournament,
            String clientPlayerId,
            String name,
            String note,
            int seed,
            boolean dropped) {
        this.tournament = tournament;
        this.clientPlayerId = clientPlayerId;
        this.name = name;
        this.note = note;
        this.seed = seed;
        this.dropped = dropped;
    }

    public Long getId() { return id; }
    public String getClientPlayerId() { return clientPlayerId; }
    public String getName() { return name; }
    public String getNote() { return note; }
    public int getSeed() { return seed; }
    public boolean isDropped() { return dropped; }
}
