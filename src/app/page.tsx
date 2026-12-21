import { site } from '~/constants/site';

/**
 * Public landing of the service. It shows no patient data: the journal (messages, bilans, prescriptions sent)
 * lives in the database and the logs.
 */
export default function HomePage() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-6 py-16">
      <p className="font-mono text-xs text-muted-foreground">WhatsApp · ordonnances</p>
      <h1 className="mt-3 text-2xl font-medium">{site.name}</h1>
      <p className="mt-3 text-base text-pretty text-muted-foreground">{site.description}</p>
      <dl className="mt-10 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        <dt className="text-muted-foreground">Webhook</dt>
        <dd className="font-mono">/api/whatsapp/webhook</dd>
        <dt className="text-muted-foreground">État</dt>
        <dd className="font-mono">/api/health</dd>
      </dl>
    </main>
  );
}
