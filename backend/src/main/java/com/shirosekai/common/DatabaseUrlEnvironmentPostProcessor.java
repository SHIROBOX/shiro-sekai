package com.shirosekai.common;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.env.PropertySource;

/**
 * Normalizes PaaS connection strings such as Railway's DATABASE_URL
 * ({@code postgresql://user:password@host:port/database?params}) into Spring Boot
 * datasource properties.
 *
 * <p>PGJDBC does not accept {@code user:password@} userinfo in a JDBC URL, so the
 * host/path/query are converted to {@code jdbc:postgresql://...} and the decoded
 * credentials are supplied as separate properties.
 */
public class DatabaseUrlEnvironmentPostProcessor implements EnvironmentPostProcessor {

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
        String dbUrl = environment.getProperty("DB_URL");
        String databaseUrl = environment.getProperty("DATABASE_URL");
        if ((dbUrl != null && !dbUrl.isBlank()) || databaseUrl == null || databaseUrl.isBlank()) {
            return;
        }

        URI uri;
        try {
            uri = URI.create(databaseUrl.trim());
        } catch (IllegalArgumentException ex) {
            throw new IllegalStateException("Invalid DATABASE_URL", ex);
        }

        String scheme = uri.getScheme();
        String host = uri.getHost();
        if (host == null || (!"postgresql".equals(scheme) && !"postgres".equals(scheme))) {
            return;
        }

        int port = uri.getPort() > 0 ? uri.getPort() : 5432;
        String path = uri.getRawPath() == null || uri.getRawPath().isBlank() ? "/postgres" : uri.getRawPath();
        StringBuilder jdbcUrl = new StringBuilder("jdbc:postgresql://")
                .append(host).append(':').append(port).append(path);
        String query = uri.getRawQuery();
        if (query != null && !query.isBlank()) {
            jdbcUrl.append('?').append(query);
        }

        Map<String, Object> properties = new LinkedHashMap<>();
        properties.put("spring.datasource.url", jdbcUrl.toString());

        String userInfo = uri.getRawUserInfo();
        if (userInfo != null) {
            String[] parts = userInfo.split(":", 2);
            String username = URLDecoder.decode(parts[0], StandardCharsets.UTF_8);
            if (!username.isBlank()) {
                properties.put("spring.datasource.username", username);
            }
            if (parts.length == 2) {
                properties.put("spring.datasource.password", URLDecoder.decode(parts[1], StandardCharsets.UTF_8));
            }
        }

        PropertySource<?> source = new MapPropertySource("paasDatabaseUrl", properties);
        // Below OS env vars (DB_USER / DB_PASSWORD / SPRING_DATASOURCE_* still win),
        // above application*.yml defaults.
        if (environment.getPropertySources().contains("systemEnvironment")) {
            environment.getPropertySources().addBefore("systemEnvironment", source);
        } else {
            environment.getPropertySources().addFirst(source);
        }
    }
}
