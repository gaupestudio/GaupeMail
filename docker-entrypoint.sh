#!/bin/sh
set -e

# Start the bundled SpamAssassin daemon when spam filtering is enabled.
# It listens on localhost only; `spamc -c` connects to it by default.
if [ -n "$NUXT_SPAM_ASSASSIN_FILE" ]; then
  spamd --daemonize --listen 127.0.0.1:783 --allowed-ips=127.0.0.1 \
        --username debian-spamd --max-children 2 --pidfile /tmp/spamd.pid --syslog=stderr
fi

bunx prisma migrate deploy
exec bun .output/server/index.mjs
