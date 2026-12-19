# syntax=docker/dockerfile:1

# ---------- Build stage ----------
# Intentionally untagged to a specific minor version: dependencies occasionally
# bump their minimum-supported Rust version (edition2024, stabilized in Rust
# 1.85, is a recent example), so building against whatever is currently
# "latest stable" avoids the build breaking on an old pinned toolchain.
FROM rust:slim-bookworm AS builder
WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends pkg-config \
    && rm -rf /var/lib/apt/lists/*

# Cache dependency compilation separately from application code so that
# editing src/*.rs doesn't force every crate to rebuild.
COPY Cargo.toml Cargo.lock* ./
RUN mkdir src && echo "fn main() {}" > src/main.rs \
    && cargo build --release \
    && rm -rf src

COPY src ./src
RUN touch src/main.rs && cargo build --release

# ---------- Runtime stage ----------
FROM debian:bookworm-slim AS runtime

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates wget \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system --gid 1000 appuser \
    && useradd --system --uid 1000 --gid appuser --home-dir /app --shell /usr/sbin/nologin appuser

WORKDIR /app
COPY --from=builder /app/target/release/home-fileserver /app/home-fileserver
COPY static ./static

# /data is the mount point for the folder you choose to share; it is
# created here so the image also runs without an explicit bind mount
# (e.g. for a quick local test), but in normal use docker-compose.yml
# mounts your real folder over it.
RUN mkdir -p /data /app/logs /app/config && chown -R appuser:appuser /app /data

USER appuser
ENV ROOT_DIR=/data
ENV LOG_DIR=/app/logs
ENV CONFIG_DIR=/app/config
ENV STATIC_DIR=/app/static
ENV PORT=8080
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -q --spider http://127.0.0.1:8080/api/session || exit 1

ENTRYPOINT ["/app/home-fileserver"]
