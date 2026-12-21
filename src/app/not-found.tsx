import Link from 'next/link';
import { buttonVariants } from '~/components/ui/button';

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-start gap-3 px-4 py-16">
      <p className="font-mono text-sm text-muted-foreground">404</p>
      <h1 className="text-2xl font-semibold tracking-tight">Cette page n’existe pas</h1>
      <p className="text-muted-foreground">Le lien est peut-être incorrect.</p>
      <Link href="/" className={buttonVariants({ variant: 'outline', className: 'mt-2' })}>
        Retour à l’accueil
      </Link>
    </main>
  );
}
