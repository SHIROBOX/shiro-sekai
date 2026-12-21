package com.shirosekai.snippet;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SnippetRepository extends JpaRepository<Snippet, Long> {

    List<Snippet> findTop200ByOrderByCreatedAtDesc();
}
