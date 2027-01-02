FROM node:18-slim

ENV DEBIAN_FRONTEND=noninteractive \
    HOME=/data \
    HOST=0.0.0.0 \
    PORT=3000

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates ffmpeg python3 python3-pip \
    && python3 -m pip install --break-system-packages --no-cache-dir gallery-dl yt-dlp \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY web ./web

RUN mkdir -p /data/Downloads /data/.config

EXPOSE 3000

CMD ["node", "web/server.js"]
