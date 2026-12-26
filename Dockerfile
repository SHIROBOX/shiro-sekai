# syntax=docker/dockerfile:1

# Stage 1: build Angular SPA (production)
FROM node:22-alpine AS frontend-build
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# Stage 2: build Spring Boot executable jar
FROM maven:3.9-eclipse-temurin-21 AS backend-build
WORKDIR /build/backend
COPY backend/pom.xml ./
COPY backend/src ./src
RUN mvn -B -ntp package -DskipTests

# Stage 3: single runtime container serving both API and SPA
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

ENV SPRING_PROFILES_ACTIVE=prod \
    ANGULAR_DIST=/app/static \
    PORT=8080 \
    JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75.0"

COPY --from=backend-build /build/backend/target/*.jar /app/app.jar
COPY --from=frontend-build /build/frontend/dist/frontend/browser/ /app/static/
COPY docker/entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh

EXPOSE 8080
ENTRYPOINT ["/app/entrypoint.sh"]
