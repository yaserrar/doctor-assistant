import type { CabinetConfig, PatientConfig } from './config';
import type { BilanReading } from './bilan';

/** What was received, as far as the decision is concerned. */
export type Received =
  | { kind: 'text' } // a text, an image, a voice note…: anything but a document
  | { kind: 'document'; isPdf: false }
  | { kind: 'document'; isPdf: true; reading: BilanReading };

export type Decision =
  | { action: 'send'; patient: PatientConfig & { ordonnance: { fichier: string; autorisee: true } } }
  | { action: 'reply'; outcome: ReplyOutcome };

export type ReplyOutcome =
  'HELP' | 'NOT_PDF' | 'UNKNOWN_SENDER' | 'UNREADABLE' | 'NOT_LAB_RESULT' | 'PATIENT_MISMATCH' | 'NO_PRESCRIPTION';

/**
 * Decides, without any side effect, whether this message may receive a prescription. A prescription is sent only
 * when every check passes:
 *  1. the sender's number is attached to at least one patient in cabinet.yaml (identifies the sender);
 *  2. the PDF names exactly one patient id, on its labelled line;
 *  3. the PDF presents itself as an analysis result;
 *  4. that patient is one of the patients attached to the sender's number (a family may share one number), so a
 *     bilan forwarded from someone else's phone never triggers a send;
 *  5. the doctor has authorised a prescription for that patient.
 * The recipient is always the sender, in the same conversation. Duplicate sends are prevented afterwards, when the
 * send is claimed in the database (see dispatch.ts).
 */
export function decide(input: { senderWaId: string; received: Received; config: CabinetConfig }): Decision {
  const { senderWaId, received, config } = input;
  const reply = (outcome: ReplyOutcome): Decision => ({ action: 'reply', outcome });

  if (received.kind === 'text') return reply('HELP');
  if (!received.isPdf) return reply('NOT_PDF');

  const sendersPatients = config.patients.filter((p) => p.telephone === senderWaId);
  if (sendersPatients.length === 0) return reply('UNKNOWN_SENDER');

  const { patientIds, looksLikeLabResult } = received.reading;
  if (patientIds.length !== 1) return reply('UNREADABLE');
  if (!looksLikeLabResult) return reply('NOT_LAB_RESULT');

  const patient = sendersPatients.find((p) => p.id === patientIds[0]);
  if (!patient) return reply('PATIENT_MISMATCH');

  const { ordonnance } = patient;
  if (!ordonnance?.autorisee) return reply('NO_PRESCRIPTION');
  return { action: 'send', patient: { ...patient, ordonnance: { fichier: ordonnance.fichier, autorisee: true } } };
}
