import { ApiStatus } from '~/components/api-status';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { site } from '~/constants/site';

const STACK = [
  'Next.js 16 App Router: Route Handlers are the API',
  'route() wrapper: Zod parsing, one error contract',
  'Prisma 7 + PostgreSQL, migrations included',
  'shadcn/ui on Tailwind CSS v4',
  'Vitest, ESLint, Prettier, strict TypeScript',
];

export default function HomePage() {
  return (
    <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-12 sm:py-20">
      <section className="max-w-2xl">
        <p className="text-sm font-medium text-brand">Next.js full stack</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{site.name}</h1>
        <p className="mt-3 text-base text-pretty text-muted-foreground">{site.description}</p>
      </section>

      <section aria-label="Status" className="mt-12 grid items-start gap-4 md:grid-cols-2">
        <ApiStatus />
        <Card>
          <CardHeader>
            <CardTitle>What’s inside</CardTitle>
            <CardDescription>Start editing in src/app/page.tsx.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-2 text-sm">
              {STACK.map((item) => (
                <li key={item} className="flex gap-2">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" aria-hidden />
                  <span className="min-w-0">{item}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </section>
    </main>
  );
}
