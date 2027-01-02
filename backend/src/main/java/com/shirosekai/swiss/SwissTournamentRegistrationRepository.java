package com.shirosekai.swiss;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SwissTournamentRegistrationRepository extends JpaRepository<SwissTournamentRegistration, Long> {

    List<SwissTournamentRegistration> findByTournamentIdOrderByCreatedAtDescIdDesc(Long tournamentId);

    Optional<SwissTournamentRegistration> findByIdAndTournamentId(Long id, Long tournamentId);
}
