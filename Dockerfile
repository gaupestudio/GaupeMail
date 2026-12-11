FROM oven/bun:1 AS build
WORKDIR /app

COPY package.json bun.lock ./
# postinstall runs `nuxt prepare`, which needs the sources
COPY . .
RUN bun install --frozen-lockfile
RUN bunx prisma generate
RUN bun run build

FROM oven/bun:1
WORKDIR /app
ENV NODE_ENV=production \
    NITRO_HOST=0.0.0.0 \
    NITRO_PORT=3000 \
    NUXT_SPAM_ASSASSIN_FILE="spamc -c"

# Bundled SpamAssassin: spamd runs inside the container, spamc talks to it on localhost.
# Set NUXT_SPAM_ASSASSIN_FILE="" at runtime to disable spam filtering (spamd is then not started).
RUN apt-get update \
 && apt-get install -y --no-install-recommends spamassassin spamd spamc \
 && (sa-update || true) \
 && rm -rf /var/lib/apt/lists/*

# Nitro output is self-contained; prisma CLI + migrations are needed for `migrate deploy`
COPY --from=build /app/.output ./.output
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/prisma.config.ts /app/package.json ./

EXPOSE 3000
# DATABASE_URL and the NUXT_* vars (see .env.example) must be supplied at runtime
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh
CMD ["docker-entrypoint.sh"]
