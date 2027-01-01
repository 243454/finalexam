# Operating guide

## Local path (Node 22)
    npm ci
    npm run check
    npm run build
    npm test
    npm start          # http://127.0.0.1:3000, passwords keeper-local / iris-local / echo-local

## Network path (Docker, PowerShell)
    docker run --rm -v "${PWD}:/w" -w /w node:22-bookworm-slim node scripts/setup.cjs   # once
    docker build -t lucid:local .
    docker compose -p lucid up -d --no-build --wait    # http://127.0.0.1:8080
    docker compose -p lucid down

## Reproductions (build first for the local commands)
- Rehearsal 1: `node scripts/field.cjs data/canal.json bridge` (server on lantern)
- Rehearsal 2: restart with ATLAS_FILE=data/tidal.json and a new DB_FILE, set ATLAS_FILE in the client shell, `node scripts/field.cjs data/tide.json stair`
- Policy comparison: `node scripts/lab.cjs data/lantern.json iris catalogue`
- Keeper comparison: `node scripts/keeper.cjs data/lantern.json`
- Certificate accept: `node scripts/check.cjs data/tidal.json evidence/tidal-iris.json`
- Certificate reject: `node scripts/check.cjs data/tidal.json evidence/tidal-iris-altered.json`
- Disputed transaction (server running): `node scripts/race.cjs`
- Reinterpretation (offline): `node scripts/correct.cjs data/lantern.json evidence/bridge-journal.json evidence/corrections.json 2`
- Generated atlas: `node scripts/generate.cjs 7`

Not provided: automated paired browser experiment and interpretation recovery through projection workers.
