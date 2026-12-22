# Assistant ordonnances

WhatsApp bot and back-office for a doctor's practice. A patient sends their analysis result (PDF) to the doctor's
WhatsApp number; the bot identifies the sender, finds the prescription the doctor has prepared and authorised for
that patient, and sends the PDF back in the same conversation, once, and only to that patient. The practice
follows everything, manages patients and uploads prescriptions in a back-office.

- **Demo video:** https://drive.google.com/file/d/1GTmPtznMOG-WBehzHDe0e36gngvOnX91/view (6 min 32, recorded on the
  deployed version: bilan → prescription, no second send, another patient's bilan refused, configuration changed in
  the back-office)
- **Live:** https://ordonnances.asrar.software · WhatsApp number **+1 555-655-4765** (Meta test number: it answers
  only the numbers added as test recipients)

| Piece                                          | Where                                                               | Status                               |
| ---------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------ |
| Decision rules (who gets what)                 | `src/server/cabinet/decide.ts`                                      | done, tested                         |
| Reading the bilan (PDF text, Gemini for scans) | `src/server/cabinet/bilan.ts`, `scan-reader.ts`                     | done, tested on the brief's PDFs     |
| Single send (database claim)                   | `src/server/cabinet/dispatch.ts`                                    | done, tested (concurrent claims too) |
| Delivery tracking (sent, delivered, read)      | `src/server/whatsapp/delivery.ts`                                   | done, tested                         |
| WhatsApp webhook and client (documents)        | `src/app/api/whatsapp/webhook/`, `src/server/whatsapp/`             | done, tested live on WhatsApp        |
| Back-office (bilans and sends, patients)       | `src/app/(backoffice)/`, `src/app/login/`, `src/server/backoffice/` | done                                 |
| Initial import (patients, PDFs)                | `config/cabinet.example.yaml`, `prisma/seed.mts`                    | done                                 |
| Local simulator (no WhatsApp needed)           | `scripts/simulate.mts`                                              | done                                 |
| Docker, CI/CD, Terraform                       | `Dockerfile`, `.github/workflows/ci.yml`, `infra/main.tf`           | see below                            |

## How it works

```
patient ──PDF──▶ WhatsApp ──webhook──▶ /api/whatsapp/webhook
                                          │ signature check (X-Hub-Signature-256), stored once per wamid, 200
                                          ▼ (after the response, one conversation at a time)
                                  download the PDF, keep it (attachments)
                                  read its text → patient id on the "Identifiant patient" line
                                          │ (scanned PDF without text → Gemini reads the id, optional)
                                          ▼
                                  decide()  ← patients and prescriptions, read from the database
                                          │   for every message (back-office changes apply at once)
                  ┌───────────────────────┴───────────────────────┐
             refuse with a neutral reply                    claim (patient, sha256 of the PDF)
             (nothing sent)                                 in the database, then send the PDF
                                                            quoting the bilan, to the sender only
                                                                  │
                                    WhatsApp status webhooks ─────┘ sent → delivered → read (or failed)
```

A prescription is sent only when **all** of these hold (`decide.ts`):

1. the sender's number is attached to an active patient: this identifies the sender;
2. the PDF names exactly one patient id, read on its labelled line, never from a stray "P01" elsewhere;
3. the PDF presents itself as an analysis result (a prescription sent back is not one);
4. that patient is attached to the sender's number: a bilan forwarded from someone else's phone sends nothing.
   Several patients may share one number (a parent and children); the bilan says which one;
5. the doctor has authorised that patient's current prescription.

The recipient is always the sender, in the conversation the bilan came from, and the number is checked once more
right before sending. Replies never name another patient nor confirm who is on file.

**No multiple sends.** Each send is first claimed in the `dispatches` table, unique per (patient, sha256 of the
prescription). A webhook Meta delivers twice is ignored (unique `wamid`); the same bilan sent again, two bilans at
once, or two server workers all find the existing claim and send nothing ("votre ordonnance vous a déjà été
envoyée le …"). The rule is **at most once**: a send interrupted by a crash (claim left PENDING) is never retried
automatically, because the PDF may already be on the patient's phone; the back-office flags it. A send WhatsApp
refused, or later reported undeliverable by a status webhook, is marked FAILED and retried by the patient's next
bilan. A new prescription (a new PDF uploaded in the back-office) is sent once, even if an older one was.

**Why no AI in the decision.** Who receives a medical document must be predictable and testable, so the decision
is plain code. AI is used only where it is needed: reading the id of a scanned PDF that has no text. Even then the
model only reads; the number check still applies, so a misread can be refused but never sent to someone else.

## Back-office

`http://localhost:3001` (login first). For the doctor and the practice's secretary:

- **Bilans et envois**: every message received, the patient id read, what the bot decided, the prescription sent
  and its delivery (one tick sent, two delivered, two ink ticks read). "À vérifier" lists what needs the practice:
  unknown number, unreadable id, a bilan from another patient, no authorised prescription, a failed send
- **Patients**: id (as printed on the bilans), name, WhatsApp number, current prescription with an
  "Autorisée / Retenue" switch, last send. A patient page shows the prescription itself, lets the doctor upload a
  new version, and lists the sends and bilans. Patients are archived, never deleted
- **Réglages**: the practice's name (used in the messages) and time zone; the doctor's WhatsApp number as Meta
  reports it

Bilans and prescriptions are served from the database by `/fichiers/…`, behind the login, never cached.
Login: `BACKOFFICE_USER` / `BACKOFFICE_PASSWORD`, session in an httpOnly cookie signed with
`BACKOFFICE_SESSION_SECRET` (12 h), checked in `src/proxy.ts`. The webhook and `/api/health` stay public (Meta
authenticates with its signature).

## Configuration, without touching the code

| What the doctor changes      | Where                                                                              | Applies      |
| ---------------------------- | ---------------------------------------------------------------------------------- | ------------ |
| The doctor's WhatsApp number | `.env`: `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET` | on restart   |
| Patients and their numbers   | back-office → Patients                                                             | next message |
| Prescription PDFs            | back-office → patient → Nouvelle ordonnance                                        | next message |
| Authorise or hold one        | back-office → Autoriser / Retenir                                                  | next message |
| Practice name, time zone     | back-office → Réglages                                                             | next message |

The number stays in `.env` on purpose: the token gives access to the practice's messages, so it is not editable
from a web page. `config/cabinet.yaml` (git-ignored, template `config/cabinet.example.yaml`) is only the initial
import, run by `npm run db:seed`; it creates or updates, never deletes.

## Run it

```bash
cp .env.example .env                                  # fill in the values
cp config/cabinet.example.yaml config/cabinet.yaml    # patients and prescriptions to import
npm run db:deploy        # create the database if needed, apply prisma/migrations
npm run db:seed          # import config/cabinet.yaml and config/ordonnances/
npm run dev              # http://localhost:3001 (Exercise 1 runs on 3000)
```

Try it without WhatsApp, against the dev database (use a number that is not a real patient's, or the result is
recorded in their conversation):

```bash
npm run simulate -- fixtures/bilan-P01.pdf --from "+33 6 00 00 00 01"   # → ordonnance-P01.pdf
npm run simulate -- fixtures/bilan-P01.pdf --from "+33 6 00 00 00 01"   # → déjà envoyée, nothing sent
npm run simulate -- fixtures/bilan-P02.pdf --from "+33 6 00 00 00 01"   # → refused, not your file
```

On WhatsApp: expose port 3001 (ngrok, cloudflared), set `https://<tunnel>/api/whatsapp/webhook` and
`WHATSAPP_VERIFY_TOKEN` in Meta → WhatsApp → Configuration, subscribe the `messages` field, and subscribe the
WhatsApp Business Account to the app once (`POST /{WABA_ID}/subscribed_apps`).

## Tested commands

| Command             | What it checks                                                                      |
| ------------------- | ----------------------------------------------------------------------------------- |
| `npm test`          | 69 tests on a separate `doctor_assistant_test` database, with the brief's four PDFs |
| `npm run lint`      | ESLint, no warning allowed                                                          |
| `npm run typecheck` | strict TypeScript                                                                   |
| `npm run build`     | production build                                                                    |
| `npm run db:seed`   | the import, run twice (creates, then updates)                                       |
| `npm run simulate`  | the whole chain without WhatsApp                                                    |

Also tested by hand: the live WhatsApp flow on a Meta test number (text → instructions, bilan-P01 →
ordonnance-P01 quoted under the bilan, a prescription sent back → refused), and every back-office form in a
browser (validation errors, new patient with PDF, hold/authorise, non-PDF refused, archive), light and dark.

The tests cover: each patient receives their own prescription, quoted under their bilan; a webhook delivered
twice, a bilan sent twice, two bilans at once and three simultaneous claims give one send; a forwarded bilan, an
unknown number, an archived patient, an unauthorised prescription, an unset practice, a photo or a non-PDF send
nothing; a refused send is retried, an interrupted one is not; a new PDF is sent once; a back-office change
applies to the next message; a scanned bilan is read by the AI reader and still checked against the number;
delivery reports move forward only, and an undeliverable prescription becomes retryable.

## Delivery: what was run, what is proposed

| Deliverable  | File                       | Run here                                                                      | Proposed (not run)                                                 |
| ------------ | -------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| App, tests   | `src/`, `npm test`         | yes, see Tested commands                                                      |                                                                    |
| CI/CD        | `.github/workflows/ci.yml` | `actionlint` passes                                                           | the workflow itself, on GitHub                                     |
| Docker image | `Dockerfile`               | yes: built on the server, and by the CI `image` job                           |                                                                    |
| Production   | `docker-compose.prod.yml`  | yes: https://ordonnances.asrar.software, deployed with the commands below     | automatic deploy from CI (needs `DEPLOY_HOST` and the SSH secrets) |
| Google Cloud | `infra/main.tf`            | `terraform fmt -check`, `terraform init -backend=false`, `terraform validate` | `terraform plan` / `apply`                                         |

**CI/CD** (`.github/workflows/ci.yml`). Triggers: pull requests, pushes on `main`, manual runs.

1. `check`: `npm ci`, typecheck, lint, format check, migrations applied to a PostgreSQL service container and
   compared with the schema (`prisma migrate diff --exit-code`), the 69 tests, production build.
2. `image` (needs `check`): builds the production image with the repository's Dockerfile; nothing is pushed.
3. `deploy` (needs `image`, `main` only, and only once `DEPLOY_HOST` is set): over SSH, fast-forwards the server
   to the tested commit and runs `docker compose -f docker-compose.prod.yml up -d --build` (migrations run in
   their own container before the new web container starts), then calls `/api/health` until it answers.

Any red step stops everything after it: a failing test never builds an image, a failing image never deploys.
Pull requests stop after `image`. Deploys never overlap (`concurrency: deploy-production`).

**Production (run).** Live at https://ordonnances.asrar.software. On a server with Traefik and the shared PostgreSQL (`proxy` and `data` networks):

```bash
git clone git@github.com:yaserrar/doctor-assistant.git /root/doctor-assistant && cd /root/doctor-assistant
cp .env.example .env            # production values (APP_URL = the public https URL)
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml run --rm seed     # first time: import config/cabinet.yaml
```

Then set `https://ordonnances.asrar.software/api/whatsapp/webhook` as the webhook in Meta.

**Google Cloud (proposed, `infra/main.tf`).** Parameters: `project_id`, `region` (default `europe-west9`,
Paris), `image`. Declared: the Cloud Run service, its runtime service account (`doctor-assistant-run`) and the
link between them (`template.service_account`), one Secret Manager secret per sensitive variable with read
access granted to that account only, Artifact Registry for the image, public invoker access (Meta must reach
the webhook). Described in comments: Cloud SQL with a private IP, the migration job, the CI identity through
Workload Identity Federation, the domain mapping and monitoring. Cloud Run is pinned to one always-on instance:
the per-conversation queue is in memory, and the reply is sent after the webhook's 200.

TypeScript (strict), Next.js 16 (Route Handlers, Server Components and Actions), Prisma 7 + PostgreSQL, zod,
unpdf, pino, vitest. Created with forge.
