package com.shirosekai.swiss;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "swiss_rounds")
public class SwissRoundEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "tournament_id", nullable = false)
    private SwissTournament tournament;

    @Column(name = "round_number", nullable = false)
    private int roundNumber;

    @Column(name = "duration_minutes", nullable = false)
    private int durationMinutes;

    @Column(nullable = false, length = 20)
    private String status = "paired";

    @OneToMany(mappedBy = "round", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("tableNumber ASC, id ASC")
    private List<SwissMatchEntity> matches = new ArrayList<>();

    protected SwissRoundEntity() {
    }

    public SwissRoundEntity(SwissTournament tournament, int roundNumber, int durationMinutes, String status) {
        this.tournament = tournament;
        this.roundNumber = roundNumber;
        this.durationMinutes = durationMinutes;
        this.status = status;
    }

    public Long getId() { return id; }
    public int getRoundNumber() { return roundNumber; }
    public int getDurationMinutes() { return durationMinutes; }
    public String getStatus() { return status; }
    public List<SwissMatchEntity> getMatches() { return matches; }
}
