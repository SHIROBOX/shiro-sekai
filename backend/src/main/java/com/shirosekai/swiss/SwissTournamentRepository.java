package com.shirosekai.swiss;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SwissTournamentRepository extends JpaRepository<SwissTournament, Long> {

    List<SwissTournament> findByOwnerUserIdOrderByUpdatedAtDescIdDesc(Long ownerUserId);

    Optional<SwissTournament> findByIdAndOwnerUserId(Long id, Long ownerUserId);

    Optional<SwissTournament> findByOwnerUserIdAndSessionCode(Long ownerUserId, String sessionCode);

    Optional<SwissTournament> findTopBySessionCodeOrderByUpdatedAtDescIdDesc(String sessionCode);
}
