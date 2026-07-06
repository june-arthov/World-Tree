# World-Tree OS — self-host image (SN4, plan 56). Runs the PUBLIC node ONLY: server.js + server/ + public/.
# Deliberately does NOT include: web/ (the separate SvelteKit stack), the ttyd devterm ROOT shell, or any
# host systemd/nginx. A self-hoster gets the metaverse node, not the prod box's admin surfaces.
# Build context is the repo ROOT (see docker-compose.yml). Explicit COPYs = no web/, data/, .git, secrets.
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production

# native deps for ws/node-pty-style modules on alpine
RUN apk add --no-cache python3 make g++ tini

# prod deps only (package-lock is gitignored → install, not ci)
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force

# only the public node's code — never web/, never data/, never .env
COPY server.js ./
COPY server/ ./server/
COPY public/ ./public/

# runtime data (rooms, uploads, aggregates) lives on a mounted volume, not baked in
RUN mkdir -p /app/data /app/game-workspace && addgroup -S wt && adduser -S wt -G wt \
    && chown -R wt:wt /app
USER wt

EXPOSE 3000
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "server.js"]
