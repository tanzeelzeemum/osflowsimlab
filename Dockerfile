FROM debian:trixie-slim AS build

RUN apt-get update \
    && apt-get install -y --no-install-recommends cmake g++ ninja-build \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /src
COPY CMakeLists.txt ./
COPY include/ include/
COPY src/ src/
COPY frontend/ frontend/
COPY third_party/ third_party/

RUN cmake -S . -B /build -G Ninja -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=OFF \
    && cmake --build /build --target osflow_server --parallel 2 \
    && strip --strip-unneeded /build/osflow_server

FROM debian:trixie-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends libstdc++6 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /opt/osflow
COPY --from=build /build/osflow_server ./
COPY --from=build /build/frontend/ ./frontend/
COPY --from=build /src/third_party/cpp-httplib-LICENSE.txt /src/third_party/nlohmann-json-LICENSE.txt /usr/share/doc/osflow/

ENV OSFLOW_HOST=0.0.0.0
USER 65532:65532
ENTRYPOINT ["/opt/osflow/osflow_server"]
