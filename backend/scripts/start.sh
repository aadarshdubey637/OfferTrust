#!/bin/sh
# Apply migrations, optionally seed demo data, then start the API. Works locally, in Docker Compose and on Render ($PORT is injected).
set -e
python -m alembic upgrade head
if [ "$SEED_DEMO" = "true" ]; then
  # DEMO ONLY: public demo accounts. The seed script refuses production, so it runs with its own ENVIRONMENT override;
  # the API process below still runs with your real ENVIRONMENT.
  ENVIRONMENT=development python scripts/seed_demo.py || echo "demo seed skipped"
fi
exec python -m uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" --proxy-headers --forwarded-allow-ips="*"
