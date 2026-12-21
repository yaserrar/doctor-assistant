# Assistant ordonnances

WhatsApp bot for a doctor's practice. A patient sends their analysis result (PDF) to the doctor's WhatsApp
number; the bot identifies the sender, finds the prescription the doctor has prepared and authorised for that
patient, and sends the PDF back in the same conversation, once, and only to that patient.

| Piece                                          | Where                                                    | Status                                  |
| ---------------------------------------------- | -------------------------------------------------------- | --------------------------------------- |
| Doctor's configuration (patients, PDFs)        | `config/cabinet.example.yaml`, `config/ordonnances/`     | done, checked by `npm run config:check` |
| Decision rules (who gets what)                 | `src/server/cabinet/decide.ts`                           | done, tested                            |
| Reading the bilan (PDF text, Gemini for scans) | `src/server/cabinet/bilan.ts`, `scan-reader.ts`          | done, tested on the brief's PDFs        |
| Single send (database claim)                   | `src/server/cabinet/dispatch.ts`, `prisma/schema.prisma` | done, tested (concurrent claims too)    |
| WhatsApp webhook and client (documents)        | `src/app/api/whatsapp/webhook/`, `src/server/whatsapp/`  | done                                    |
| Local simulator (no WhatsApp needed)           | `scripts/simulate.mts`                                   | done                                    |
| Live WhatsApp demo                             | a second Meta app / test number                          | waiting for the Meta credentials        |
| Deploy, CI/CD, Terraform                       | shared with Exercise 1                                   | to do                                   |

## How it works

```
patient ──PDF──▶ WhatsApp ──webhook──▶ /api/whatsapp/webhook
                                          │ signature check (X-Hub-Signature-256), stored once per wamid, 200
                                          ▼ (after the response, one conversation at a time)
                                  download the PDF, keep it (attachments)
                                  read its text → patient id on the "Identifiant patient" line
                                          │ (scanned PDF without text → Gemini reads the id, optional)
                                          ▼
                                  decide()  ← config/cabinet.yaml, read again for every message
                                          │
                  ┌───────────────────────┴───────────────────────┐
             refuse with a neutral reply                    claim (patient, sha256 of the PDF)
             (nothing sent)                                 in the database, then send the PDF
                                                            quoting the bilan, to the sender only
```

A prescription is sent only when **all** of these hold (`decide.ts`):

1. the sender's number is attached to a patient in `cabinet.yaml`: this identifies the sender;
2. the PDF names exactly one patient id, read on its labelled line, never from a stray "P01" elsewhere;
3. the PDF presents itself as an analysis result (a prescription sent back is not one);
4. that patient is attached to the sender's number: a bilan forwarded from someone else's phone sends nothing.
   Several patients may share one number (a parent and children); the bilan says which one;
5. the doctor has authorised a prescription for that patient (`autorisee: true`).

The recipient is always the sender, in the conversation the bilan came from, and the number is checked once
more right before sending. Replies never name another patient nor confirm who is on file.

**No multiple sends.** Each send is first claimed in the `dispatches` table, unique per (patient, sha256 of
the prescription file). A webhook Meta delivers twice is ignored (unique `wamid`); the same bilan sent again,
two bilans at once, or two server workers all find the existing claim and send nothing ("votre ordonnance vous
a déjà été envoyée le …"). The rule is **at most once**: a send interrupted by a crash (claim left PENDING) is
never retried automatically, because the PDF may already be on the patient's phone. A send WhatsApp refused
(FAILED, nothing delivered) is retried by the patient's next bilan. To send a new prescription, the doctor drops a
new PDF (or replaces the file's content): each version of a file is sent once.

**Why no AI in the decision.** Who receives a medical document must be predictable and testable, so the
decision is plain code. AI is used only where it is needed: reading the id of a scanned PDF that has no text.
Even then the model only reads; the number check still applies, so a misread can be refused but never sent to
someone else.

## Configuration, without touching the code

| What the doctor changes      | Where                                                                   | Applies                  |
| ---------------------------- | ----------------------------------------------------------------------- | ------------------------ |
| The doctor's WhatsApp number | `.env`: `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, app secret | on restart               |
| Patients and their numbers   | `config/cabinet.yaml`                                                   | next message, no restart |
| Prescription PDFs            | drop the PDF in `config/ordonnances/`, name it in `cabinet.yaml`        | next message             |
| Authorise or hold one        | `autorisee: true / false` in `cabinet.yaml`                             | next message             |

`config/cabinet.yaml` holds real phone numbers, so it is git-ignored; `config/cabinet.example.yaml` is the
committed template. In production `config/` is a mounted volume. `npm run config:check` validates the file and
the PDFs and prints what the bot will do for each patient; errors are in French, with their place in the file.

## Run it

```bash
cp config/cabinet.example.yaml config/cabinet.yaml   # then put real numbers in it
npm run db:deploy        # create the database if needed, apply prisma/migrations
npm run config:check     # validate the configuration
npm run dev              # http://localhost:3001 (Exercise 1 runs on 3000)
```

Try it without WhatsApp, with the real configuration and the dev database:

```bash
npm run simulate -- fixtures/bilan-P01.pdf --from "+33 6 00 00 00 01"   # → ordonnance-P01.pdf
npm run simulate -- fixtures/bilan-P01.pdf --from "+33 6 00 00 00 01"   # → déjà envoyée, nothing sent
npm run simulate -- fixtures/bilan-P02.pdf --from "+33 6 00 00 00 01"   # → refused, not your file
npm run simulate -- --text "Bonjour" --from "+33 6 00 00 00 01"         # → instructions
```

On WhatsApp: expose port 3001 (ngrok, cloudflared), set `https://<tunnel>/api/whatsapp/webhook` and
`WHATSAPP_VERIFY_TOKEN` in Meta → WhatsApp → Configuration, subscribe the `messages` field, and subscribe the
WhatsApp Business Account to the app once (`POST /{WABA_ID}/subscribed_apps`).

## Tested commands

| Command                | What it checks                                                                      |
| ---------------------- | ----------------------------------------------------------------------------------- |
| `npm test`             | 51 tests on a separate `doctor_assistant_test` database, with the brief's four PDFs |
| `npm run lint`         | ESLint, no warning allowed                                                          |
| `npm run typecheck`    | strict TypeScript                                                                   |
| `npm run build`        | production build                                                                    |
| `npm run config:check` | the configuration and its PDFs                                                      |
| `npm run simulate`     | the whole chain without WhatsApp                                                    |

The tests cover: each patient receives their own prescription, quoted under their bilan; a webhook delivered
twice, a bilan sent twice, two bilans at once and three simultaneous claims give one send; a forwarded bilan,
an unknown number, an unauthorised prescription, a broken configuration, a photo or a non-PDF send nothing; a
refused send is retried, an interrupted one is not; a new PDF is sent once; a config change applies to the next
message; a scanned bilan is read by the AI reader and still checked against the number.

TypeScript (strict), Next.js 16 (Route Handlers), Prisma 7 + PostgreSQL, zod, unpdf, pino, vitest. Created
with forge.
