'use client';

import { useActionState } from 'react';
import { login, type LoginState } from './actions';

const field =
  'h-10 w-full rounded-lg border border-input bg-card px-3 text-[15px] transition-colors duration-150 ease-out-quint outline-none placeholder:text-muted-foreground focus-visible:border-brand focus-visible:ring-3 focus-visible:ring-ring/40 aria-invalid:border-danger';

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, { error: null, user: '' });

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      <label className="flex flex-col gap-2">
        <span className="text-sm text-subtle-foreground">Identifiant</span>
        <input
          name="user"
          autoComplete="username"
          autoFocus
          required
          defaultValue={state.user}
          aria-invalid={Boolean(state.error)}
          className={field}
        />
      </label>
      <label className="flex flex-col gap-2">
        <span className="text-sm text-subtle-foreground">Mot de passe</span>
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={Boolean(state.error)}
          className={field}
        />
      </label>
      <p role="alert" aria-live="polite" className="-mt-1 min-h-5 text-sm text-danger">
        {state.error}
      </p>
      <button
        type="submit"
        disabled={pending}
        className="h-11 rounded-lg bg-brand text-[15px] font-medium text-brand-foreground transition-[background-color,transform] duration-150 ease-out-quint hover:bg-brand/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none active:scale-[0.98] disabled:opacity-60"
      >
        {pending ? 'Connexion…' : 'Se connecter'}
      </button>
    </form>
  );
}
