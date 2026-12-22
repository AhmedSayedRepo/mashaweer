# Starts a real Supabase in Docker with our migrations, and stops it when the script that sources this ends.
# Sets API_URL, PUBLISHABLE_KEY and SECRET_KEY. Source it from e2e/, with ROOT set.
mkdir -p .work

# Signing in by phone needs an SMS provider to be on, even for the test numbers. This one can't send.
rm -rf .work/project && mkdir -p .work/project
cp -r "$ROOT/supabase" .work/project/supabase
sed -i '/"twilio": {/,/}/ { s/"enabled": false/"enabled": true/; s/"account_sid": ""/"account_sid": "test"/; s/"message_service_sid": ""/"message_service_sid": "test"/ }' .work/project/supabase/config.jsonc
sed -i 's#"additional_redirect_urls": \[.*\]#"additional_redirect_urls": ["http://127.0.0.1:4603/auth/confirm"]#' .work/project/supabase/config.jsonc
export SUPABASE_AUTH_SMS_TWILIO_AUTH_TOKEN=not-a-token

SB=(npx supabase --workdir .work/project)
"${SB[@]}" stop --no-backup >/dev/null 2>&1 || true
"${SB[@]}" start -x studio,imgproxy,vector,logflare,edge-runtime,supavisor,postgres-meta >.work/start.log 2>&1 || { tail -30 .work/start.log; exit 1; }
trap '"${SB[@]}" stop --no-backup >/dev/null 2>&1 || true' EXIT
eval "$("${SB[@]}" status -o env 2>/dev/null | grep -E '^(API_URL|PUBLISHABLE_KEY|SECRET_KEY)=')"
export API_URL PUBLISHABLE_KEY SECRET_KEY
