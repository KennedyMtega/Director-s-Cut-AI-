#!/usr/bin/env bash
# Applies the Solitude upgrade to Supabase: migration 006, the solitude-post function, and the cron jobs
# for cross-posting (every 10 min, 5 min after the Instagram job) and Instagram stats (hourly).
# Needs a Supabase access token in SUPABASE_ACCESS_TOKEN (in the cloud session the proxy injects it).
# Safe to re-run. Usage: bash solitude-autopilot/scripts/supabase-upgrade.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
REF=hiqphnqwdsaajzodlose
API="https://api.supabase.com/v1/projects/$REF"
AUTH="Authorization: Bearer ${SUPABASE_ACCESS_TOKEN:-proxy-injected}"
FN="https://$REF.supabase.co/functions/v1/solitude-post"

sql() { python3 -c 'import json,sys; print(json.dumps({"query": sys.stdin.read()}))' | curl -sS -X POST "$API/database/query" -H "$AUTH" -H 'content-type: application/json' --data-binary @-; echo; }
job() { # name, schedule, mode
  sql <<SQL
select cron.schedule('$1', '$2', \$job\$
  select net.http_post(
    url := '$FN',
    headers := jsonb_build_object('content-type', 'application/json',
      'x-solitude-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'solitude_cron_secret')),
    body := '{"mode":"$3"}'::jsonb,
    timeout_milliseconds := 145000)
\$job\$);
SQL
}

echo "== migration 006"; sql < supabase/migrations/006_solitude_upgrade.sql
echo "== deploy solitude-post"
curl -sS -X POST "$API/functions/deploy?slug=solitude-post" -H "$AUTH" \
  -F 'metadata={"entrypoint_path":"index.ts","name":"solitude-post","verify_jwt":false};type=application/json' \
  -F "file=@supabase/functions/solitude-post/index.ts;filename=index.ts" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d.get("slug"), "version", d.get("version"), d.get("status"))'
echo "== cron jobs"; job solitude-xpost '5-59/10 * * * *' xpost; job solitude-stats '25 * * * *' stats
sql <<< "select jobname, schedule, active from cron.job order by jobname"
echo "== check (runs inside Supabase, so no secret is needed here)"
sql <<< "select net.http_post(url := '$FN', headers := jsonb_build_object('content-type','application/json','x-solitude-secret',(select decrypted_secret from vault.decrypted_secrets where name='solitude_cron_secret')), body := '{\"mode\":\"check\"}'::jsonb, timeout_milliseconds := 145000) as id"
sleep 40
sql <<< "select status_code, left(content, 700) as reply from net._http_response order by id desc limit 1"
