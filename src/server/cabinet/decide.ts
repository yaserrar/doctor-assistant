import type { BilanReading } from './bilan';

/** A patient attached to the sender's number, with their current prescription (without the PDF bytes). */
export type CandidatePatient = {
  id: string;
  phone: string;
  prescription: { id: string; fileName: string; sha256: string; authorized: boolean } | null;
};

/** What was received, as far as the decision is concerned. */
export type Received =
  | { kind: 'text' } // a text, a voice note…: anything but a document or a photo
  | { kind: 'document'; isPdf: false }
  | { kind: 'document'; isPdf: true; reading: BilanReading };

export type ReplyOutcome =
  'HELP' | 'NOT_PDF' | 'UNKNOWN_SENDER' | 'UNREADABLE' | 'NOT_LAB_RESULT' | 'PATIENT_MISMATCH' | 'NO_PRESCRIPTION';

export type Decision =
  | {
      action: 'send';
      patient: CandidatePatient & { prescription: NonNullable<CandidatePatient['prescription']> };
    }
  | { action: 'reply'; outcome: ReplyOutcome };

/**
 * Decides, without any side effect, whether this message may receive a prescription. A prescription is sent only
 * when every check passes:
 *  1. the sender's number is attached to at least one active patient (identifies the sender);
 *  2. the PDF names exactly one patient id, on its labelled line;
 *  3. the PDF presents itself as an analysis result;
 *  4. that patient is one of the patients attached to the sender's number (a family may share one number), so a
 *     bilan forwarded from someone else's phone never triggers a send;
 *  5. the doctor has authorised that patient's current prescription.
 * The recipient is always the sender, in the same conversation. Duplicate sends are prevented afterwards, when the
 * send is claimed in the database (see dispatch.ts).
 *
 * `patients` may hold more than the sender's patients: only those with the sender's number are considered.
 */
export function decide(input: { senderWaId: string; received: Received; patients: CandidatePatient[] }): Decision {
  const { senderWaId, received } = input;
  const reply = (outcome: ReplyOutcome): Decision => ({ action: 'reply', outcome });

  if (received.kind === 'text') return reply('HELP');
  if (!received.isPdf) return reply('NOT_PDF');

  const sendersPatients = input.patients.filter((p) => p.phone === senderWaId);
  if (sendersPatients.length === 0) return reply('UNKNOWN_SENDER');

  const { patientIds, looksLikeLabResult } = received.reading;
  if (patientIds.length !== 1) return reply('UNREADABLE');
  if (!looksLikeLabResult) return reply('NOT_LAB_RESULT');

  const patient = sendersPatients.find((p) => p.id === patientIds[0]);
  if (!patient) return reply('PATIENT_MISMATCH');

  const { prescription } = patient;
  if (!prescription?.authorized) return reply('NO_PRESCRIPTION');
  return { action: 'send', patient: { ...patient, prescription } };
}
