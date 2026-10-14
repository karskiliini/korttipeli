# syntax=docker/dockerfile:1
# Kaksi kohdetta (docker build --target ...):
#   server (oletus, viimeinen vaihe) - pelipalvelin, Node 24 ajaa TypeScriptin suoraan (type stripping), node:sqlite mukana
#   caddy           - Caddy + web/dist, käänteisproxy palvelimelle (/api, /ws), automaattinen TLS

ARG NODE_VERSION=24

# --- web-build: koko työtila (devDependencies mukana) ---
FROM node:${NODE_VERSION}-alpine AS web-build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY engine/package.json engine/
COPY shared/protocol/package.json shared/protocol/
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci
COPY engine engine
COPY shared shared
COPY web web
COPY assets assets
RUN npm run build -w web

# --- prod-deps: vain palvelimen tuotantoriippuvuudet ---
FROM node:${NODE_VERSION}-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY engine/package.json engine/
COPY shared/protocol/package.json shared/protocol/
COPY server/package.json server/
# web-työtilaa ei tarvita, mutta lukkotiedosto viittaa siihen: stub-package.json
COPY web/package.json web/
RUN npm ci --omit=dev -w server

# --- caddy: staattinen web + käänteisproxy ---
FROM caddy:2-alpine AS caddy
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=web-build /app/web/dist /srv

# --- server (viimeinen vaihe = oletuskohde ilman --targetia, esim. Railway) ---
FROM node:${NODE_VERSION}-alpine AS server
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    DB_PATH=/data/korttipeli.sqlite
WORKDIR /app
COPY --from=prod-deps /app/node_modules node_modules
COPY package.json ./
COPY engine engine
COPY shared shared
COPY server/package.json server/
COPY server/src server/src
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server/src/main.ts"]
