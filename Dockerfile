# Build the C++ REST server with the repository's pinned CMake dependencies.
FROM debian:bookworm-slim AS build

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       build-essential \
       ca-certificates \
       cmake \
       git \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /src
COPY CMakeLists.txt ./
COPY backend/ ./backend/
COPY docs/original-source.c++ ./docs/original-source.c++
COPY frontend/ ./frontend/

RUN cmake -S . -B /build \
      -DCMAKE_BUILD_TYPE=Release \
      -DBUILD_TESTING=OFF \
    && cmake --build /build --parallel

# Keep only the executable, runtime libraries, and static frontend in production.
FROM debian:bookworm-slim AS runtime

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system app \
    && useradd --system --gid app --home-dir /nonexistent --shell /usr/sbin/nologin app

WORKDIR /app
COPY --from=build /build/transportation-server /usr/local/bin/transportation-server
COPY --chown=app:app frontend/ /app/frontend/

ENV PORT=10000

USER app
EXPOSE 10000
ENTRYPOINT ["/usr/local/bin/transportation-server"]
CMD ["--web-root", "/app/frontend"]
