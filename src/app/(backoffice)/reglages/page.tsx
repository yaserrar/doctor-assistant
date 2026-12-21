import type { Metadata } from 'next';
import { PageHeader, Panel } from '~/components/backoffice/page-header';
import { getWhatsAppNumber } from '~/server/backoffice/queries';
import { getSettings } from '~/server/cabinet/patients';
import { SettingsForm } from './settings-form';

export const metadata: Metadata = { title: 'Réglages' };

export default async function SettingsPage() {
  const [settings, number] = await Promise.all([getSettings(), getWhatsAppNumber()]);
  return (
    <>
      <PageHeader title="Réglages" meta="Le cabinet et son numéro WhatsApp" />
      <div className="grid max-w-[1100px] gap-6 lg:grid-cols-2">
        <Panel title="Cabinet">
          <div className="p-5">
            <SettingsForm settings={settings} />
          </div>
        </Panel>
        <Panel title="Numéro WhatsApp du médecin" className="self-start">
          <div className="flex flex-col gap-4 p-5 text-[14px]">
            <div className="flex flex-col gap-1">
              <span className="tabular font-mono text-[22px] leading-tight">{number.display ?? 'non configuré'}</span>
              {number.id && (
                <span className="font-mono text-xs text-muted-foreground">Phone number ID {number.id}</span>
              )}
            </div>
            <p className="text-subtle-foreground">
              Le numéro est celui de l’application WhatsApp Business du cabinet. Pour en changer, renseignez dans le
              fichier <code className="font-mono text-[13px]">.env</code> du serveur le Phone number ID, le jeton
              d’accès et le secret de l’application, puis redémarrez : aucune modification du code n’est nécessaire.
            </p>
            <p className="text-muted-foreground">
              Ces valeurs donnent accès à la messagerie du cabinet : elles ne sont pas modifiables depuis cette page.
            </p>
          </div>
        </Panel>
      </div>
    </>
  );
}
