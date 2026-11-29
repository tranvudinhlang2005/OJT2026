#!/bin/sh
set -eu

# This service exists only in the isolated demo stack.
psql_lab() {
  psql -X -v ON_ERROR_STOP=1 -h db -U lab_schema -d ojt_lab "$@"
}

status=$(psql_lab -Atc "SELECT EXISTS(SELECT 1 FROM users WHERE username = 'admin')")
if [ "$status" = f ]; then
  psql_lab -qf /seed.sql >/dev/null
  echo "Synthetic demo data seeded"
else
  echo "Demo data already present"
fi
