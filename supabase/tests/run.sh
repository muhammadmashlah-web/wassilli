#!/usr/bin/env bash
# Verifies migrations + RLS on a throwaway local PostgreSQL database.
# Usage: DB=wtest bash supabase/tests/run.sh   (needs createdb/psql access)
set -euo pipefail
DB=${DB:-wassilli_test}
cd "$(dirname "$0")/../.."
dropdb --if-exists "$DB"; createdb "$DB"
for f in supabase/tests/supabase_stub.sql supabase/migrations/*.sql supabase/seed.sql supabase/tests/security_test.sql; do
  psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f"
done
