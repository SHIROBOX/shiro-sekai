package com.shirosekai.common;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * Deep-link support for the Angular SPA when the frontend is served by Spring Boot.
 * Forwards client-side routes (e.g. /tools/json-formatter) to index.html with HTTP 200,
 * while leaving /api/** and real static assets untouched.
 */
@Controller
public class SpaController {

    @GetMapping({"/snippets", "/feedback", "/login", "/create-user", "/tools/{slug}", "/tools/{slug}/**"})
    public Object forwardToIndex(HttpServletRequest request) {
        String uri = request.getRequestURI();
        String lastSegment = uri.substring(uri.lastIndexOf('/') + 1);
        // Never mask a missing static asset with index.html.
        if (lastSegment.contains(".")) {
            return ResponseEntity.notFound().build();
        }
        return "forward:/index.html";
    }
}
