# Doctor assistant

One Next.js 16 app is the whole product: Route Handlers under `src/app/api` are the backend, business logic
lives in server-only services, and the React UI calls the API through a typed client.
TypeScript (strict), Tailwind CSS v4, Prisma 7 + PostgreSQL. Created with forge.

## Run it

```bash
npm run db:deploy  # create the database if needed, apply prisma/migrations
npm run dev        # http://localhost:3000
```

Start PostgreSQL first and point `DATABASE_URL` (`.env`) at it.

`.env` holds your local values (git-ignored); `.env.example` is the template to commit. Every variable the server reads is validated at startup in `src/server/config/env.ts`.

## Scripts

- `npm run dev`: dev server (Turbopack) on port 3000
- `npm run build` / `npm run start`: production build and server
- `npm run typecheck`: route types (`next typegen`), then `tsc --noEmit`
- `npm run lint`: ESLint (`eslint-config-next`: core web vitals + TypeScript)
- `npm run format` / `npm run format:check`: Prettier, with Tailwind class sorting
- `npm run test`: Vitest (unit tests)
- `npm run db:migrate -- --name <change>`: after a change to `prisma/schema.prisma`, create and apply a migration (read the SQL before committing it)
- `npm run db:deploy`: apply pending migrations (production, CI)
- `npm run db:generate`: regenerate the client in `src/generated/prisma` (also runs after every install)
- `npm run db:studio`: browse the data

## Structure

```
prisma/                  schema.prisma · migrations/
src/
├── app/                 pages, layouts, SEO files (robots, sitemap, Open Graph image)
│   └── api/             route handlers: thin (parse → one service call → JSON)
├── server/              server-only code (every file imports 'server-only')
│   ├── config/          env.ts (validated env), logger.ts (pino), prisma.ts
│   └── http/            route() wrapper, HttpError helpers
├── types/               DTOs the API returns
├── services/api/        the browser's API calls (client.ts is the only fetch)
├── hooks/               data hooks
├── components/          ui/ (shadcn/ui), layout/, icon.tsx (every iconsax icon)
├── lib/                 utils (cn)
└── constants/           site name and description
```

Data flow, never skipping a layer: component → hook → `services/api/*` → `client.ts` → `/api/*` route → service → Prisma.

## Conventions

- Route handlers go through `route()` (`src/server/http/route.ts`): Zod parses params, query and body; errors become `{ message, code, details?, issues? }` with the right status.
- Services hold the business rules and every Prisma call and return DTOs through presenters, never raw rows.
- Client code never imports `src/server/*` (`server-only` makes that a build error).
- Colors come from the tokens in `src/app/globals.css` (`bg-background`, `text-muted-foreground`, `bg-brand`, …): no hex values in components, and every screen works in light and dark.
- Icons: `iconsax-react` through the wrapper in `src/components/icon.tsx`: `<Icon as={Add} className="size-4" />` with `import { Add } from 'iconsax-react'`. It defaults to the Bulk variant, `currentColor` and 24 px (React 19 ignores iconsax's own `defaultProps`, so a bare `<Add />` renders blank); any prop overrides them. Never render an iconsax icon directly, never lucide.
  `npx shadcn@latest add <component>` writes lucide imports (shadcn has no iconsax option, so `components.json` keeps `lucide`): swap them for iconsax Bulk icons through `<Icon as={…} />` (`grep -rn lucide src`), then `npm uninstall lucide-react`.
- Dates: never `<input type="date">` or `type="time"`; use a Popover + Calendar date picker.
- Dialogs fit at 1280, 768 and 375 px (height capped, content scrolls inside).
