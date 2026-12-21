import type { Outcome } from '~/generated/prisma/enums';

/**
 * Every text the bot sends, written by code (no AI), in French with "vous". A reply never names another patient
 * nor says which check failed beyond what the sender needs: the bot must not reveal who is on file.
 */

export const prescriptionCaption = (cabinet: string) =>
  `${cabinet} : votre résultat d'analyse a bien été reçu. Voici l'ordonnance que votre médecin a préparée pour vous.`;

export function replyText(
  outcome: Exclude<Outcome, 'PRESCRIPTION_SENT'>,
  ctx: { cabinet: string; sentAt?: Date; timeZone?: string },
): string {
  switch (outcome) {
    case 'HELP':
      return `Bonjour, vous êtes en contact avec le ${ctx.cabinet}. Pour recevoir votre ordonnance, envoyez votre résultat d'analyse au format PDF dans cette conversation.`;
    case 'NOT_PDF':
      return "Ce document n'est pas au format PDF. Merci d'envoyer votre résultat d'analyse en PDF, tel que vous l'avez reçu du laboratoire.";
    case 'UNKNOWN_SENDER':
      return "Votre document a bien été reçu. Ce numéro n'est associé à aucun dossier du cabinet : aucune ordonnance ne peut être envoyée. Le cabinet vous recontactera.";
    case 'UNREADABLE':
      return "Votre document a bien été reçu, mais l'identifiant patient n'a pas pu y être lu. Le cabinet va le vérifier et vous recontactera.";
    case 'NOT_LAB_RESULT':
      return "Ce document ne semble pas être un résultat d'analyse. Le cabinet va le vérifier et vous recontactera.";
    case 'PATIENT_MISMATCH':
      return "Ce résultat d'analyse ne correspond pas au dossier associé à votre numéro. Pour protéger les données des patients, aucune ordonnance n'a été envoyée. Le cabinet va vérifier.";
    case 'NO_PRESCRIPTION':
      return "Votre résultat d'analyse a bien été reçu et transmis au médecin. Aucune ordonnance n'est encore disponible pour vous : le cabinet vous recontactera.";
    case 'ALREADY_SENT':
      return `Votre résultat d'analyse a bien été reçu. Votre ordonnance vous a déjà été envoyée${
        ctx.sentAt ? ` le ${formatDate(ctx.sentAt, ctx.timeZone)}` : ''
      } : elle n'est pas renvoyée une seconde fois. Retrouvez-la plus haut dans cette conversation.`;
    case 'SEND_IN_DOUBT':
      return "Votre résultat d'analyse a bien été reçu. Un envoi de votre ordonnance est déjà en cours de vérification par le cabinet : il ne sera pas renvoyé en double.";
    case 'SEND_FAILED':
      return "Votre résultat d'analyse a bien été reçu, mais l'envoi de l'ordonnance a échoué. Renvoyez votre résultat dans quelques minutes ; le cabinet est prévenu.";
    case 'CONFIG_ERROR':
      return 'Votre message a bien été reçu, mais le service est momentanément indisponible. Le cabinet vous recontactera.';
  }
}

function formatDate(date: Date, timeZone = 'Europe/Paris') {
  const day = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone }).format(date);
  const time = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone }).format(date);
  return `${day} à ${time}`;
}
