#!/bin/sh
set -eu

# Railway's DATABASE_URL (postgresql://user:pass@host:port/db) is converted by
# DatabaseUrlEnvironmentPostProcessor into Spring Boot datasource properties.
# DB_USER / DB_PASSWORD can be used to override credentials from the URL.
if [ -n "${DB_USER:-}" ]; then
  SPRING_DATASOURCE_USERNAME="$DB_USER"
  export SPRING_DATASOURCE_USERNAME
fi

if [ -n "${DB_PASSWORD:-}" ]; then
  SPRING_DATASOURCE_PASSWORD="$DB_PASSWORD"
  export SPRING_DATASOURCE_PASSWORD
fi

exec java ${JAVA_OPTS:-} -jar /app/app.jar
