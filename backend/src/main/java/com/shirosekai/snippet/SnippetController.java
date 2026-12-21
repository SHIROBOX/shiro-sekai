package com.shirosekai.snippet;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/snippets")
public class SnippetController {

    public record SnippetRequest(
            @NotBlank @Size(max = 60) String toolSlug,
            @NotBlank @Size(max = 120) String title,
            @NotBlank @Size(max = 100_000) String content) {
    }

    public record SnippetResponse(Long id, String toolSlug, String title, String content, Instant createdAt) {
        static SnippetResponse from(Snippet s) {
            return new SnippetResponse(s.getId(), s.getToolSlug(), s.getTitle(), s.getContent(), s.getCreatedAt());
        }
    }

    private final SnippetRepository repository;

    public SnippetController(SnippetRepository repository) {
        this.repository = repository;
    }

    @GetMapping
    public List<SnippetResponse> list() {
        return repository.findTop200ByOrderByCreatedAtDesc().stream().map(SnippetResponse::from).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public SnippetResponse create(@Valid @RequestBody SnippetRequest request) {
        Snippet saved = repository.save(new Snippet(request.toolSlug(), request.title(), request.content()));
        return SnippetResponse.from(saved);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        if (!repository.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Snippet not found");
        }
        repository.deleteById(id);
    }
}
