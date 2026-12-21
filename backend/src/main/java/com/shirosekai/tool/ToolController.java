package com.shirosekai.tool;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/tools")
public class ToolController {

    public record ToolResponse(String slug, String name, String description, String category) {
        static ToolResponse from(Tool t) {
            return new ToolResponse(t.getSlug(), t.getName(), t.getDescription(), t.getCategory());
        }
    }

    private final ToolRepository repository;

    public ToolController(ToolRepository repository) {
        this.repository = repository;
    }

    @GetMapping
    public List<ToolResponse> list() {
        return repository.findAllByOrderBySortOrderAsc().stream().map(ToolResponse::from).toList();
    }
}
