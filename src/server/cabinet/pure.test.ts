import { describe, expect, it } from 'vitest';
import { fixture } from '~/test/cabinet';
import { pdfText, readBilanText, type BilanReading } from './bilan';
import { ConfigError, parseCabinetConfig } from './config';
import { decide, type CandidatePatient, type Received } from './decide';
import { normalizePhone } from './phone';

describe('normalizePhone', () => {
  it('turns any international spelling into WhatsApp digits', () => {
    expect(normalizePhone('+33 6 12 34 56 78')).toBe('33612345678');
    expect(normalizePhone('0033 6.12.34.56.78')).toBe('33612345678');
    expect(normalizePhone('+212-612-345-678')).toBe('212612345678');
  });
});

describe('parseCabinetConfig', () => {
  const yaml = (patients: string) => `cabinet:\n  nom: Cabinet test\npatients:\n${patients}`;

  it('reads patients with normalised numbers and upper-case ids', () => {
    const config = parseCabinetConfig(
      yaml(
        `  - id: p01\n    telephone: '+33 6 00 00 00 01'\n    ordonnance: { fichier: ordonnance-P01.pdf, autorisee: true }`,
      ),
    );
    expect(config.patients[0]).toEqual({
      id: 'P01',
      telephone: '33600000001',
      ordonnance: { fichier: 'ordonnance-P01.pdf', autorisee: true },
    });
    expect(config.cabinet.fuseau_horaire).toBe('Europe/Paris');
  });

  it('accepts a number written without quotes', () => {
    expect(parseCabinetConfig(yaml(`  - id: P01\n    telephone: +33600000001`)).patients[0]?.telephone).toBe(
      '33600000001',
    );
  });

  it('lists every mistake in French, with where it is', () => {
    const run = () =>
      parseCabinetConfig(
        yaml(
          [
            `  - id: P01\n    telephone: '06'`,
            `  - id: P02\n    telephone: '+33600000002'\n    ordonnance: { fichier: ../secret.pdf, autorisee: oui }`,
          ].join('\n'),
        ),
      );
    expect(run).toThrow(ConfigError);
    const message = (() => {
      try {
        run();
      } catch (error) {
        return (error as Error).message;
      }
    })();
    expect(message).toContain('patients.0.telephone');
    expect(message).toContain('patients.1.ordonnance.fichier');
    expect(message).toContain('patients.1.ordonnance.autorisee');
  });

  it('refuses two patients with the same id', () => {
    const two = `  - { id: P01, telephone: '+33600000001' }\n  - { id: p01, telephone: '+33600000002' }`;
    expect(() => parseCabinetConfig(yaml(two))).toThrow(/patients\.1\.id : identifiant P01 en double/);
  });

  it('refuses a file that is not YAML', () => {
    expect(() => parseCabinetConfig('cabinet: [')).toThrow(/illisible/);
  });
});

describe('reading a bilan', () => {
  it('reads the brief’s bilans: one patient id each, recognised as analysis results', async () => {
    for (const id of ['P01', 'P02']) {
      const reading = readBilanText(await pdfText(await fixture(`bilan-${id}.pdf`)));
      expect(reading).toEqual({ patientIds: [id], looksLikeLabResult: true, source: 'text' });
    }
  });

  it('does not take a prescription for an analysis result', async () => {
    const { readFile } = await import('node:fs/promises');
    const text = await pdfText(await readFile('config/ordonnances/ordonnance-P01.pdf'));
    expect(readBilanText(text)).toMatchObject({ patientIds: ['P01'], looksLikeLabResult: false });
  });

  it('reads the id only on its labelled line', () => {
    expect(readBilanText('Bilan\nIdentifiant patient : P07').patientIds).toEqual(['P07']);
    expect(readBilanText('Résultats\nID patient P12').patientIds).toEqual(['P12']);
    expect(readBilanText('Bilan du service P01, voir dossier P02').patientIds).toEqual([]);
  });

  it('reports every distinct id, so a document naming two patients can be refused', () => {
    const text = 'Bilan\nIdentifiant patient / P01\nIdentifiant patient / P02\nIdentifiant patient / P01';
    expect(readBilanText(text).patientIds).toEqual(['P01', 'P02']);
  });

  it('gives no text for something that is not a PDF', async () => {
    expect(await pdfText(Buffer.from('not a pdf'))).toBe('');
    expect(readBilanText('')).toEqual({ patientIds: [], looksLikeLabResult: false, source: 'none' });
  });
});

describe('decide', () => {
  const rx = (id: string, authorized: boolean) => ({
    id: `rx-${id}`,
    fileName: `ordonnance-${id}.pdf`,
    sha256: id,
    authorized,
  });
  const patients: CandidatePatient[] = [
    { id: 'P01', phone: '33600000001', prescription: rx('P01', true) },
    { id: 'P02', phone: '33600000002', prescription: rx('P02', false) },
    { id: 'P03', phone: '33600000001', prescription: rx('P03', true) },
    { id: 'P04', phone: '33600000004', prescription: null },
  ];
  const pdf = (reading: Partial<BilanReading>): Received => ({
    kind: 'document',
    isPdf: true,
    reading: { patientIds: [], looksLikeLabResult: true, source: 'text', ...reading },
  });
  const run = (sender: string, received: Received) => decide({ senderWaId: sender, received, patients });
  const outcome = (sender: string, received: Received) => {
    const d = run(sender, received);
    return d.action === 'send' ? `send ${d.patient.id}` : d.outcome;
  };

  it('sends the patient’s prescription when their own bilan comes from their own number', () => {
    expect(outcome('33600000001', pdf({ patientIds: ['P01'] }))).toBe('send P01');
  });

  it('serves each patient of a shared family number according to the bilan', () => {
    expect(outcome('33600000001', pdf({ patientIds: ['P03'] }))).toBe('send P03');
  });

  it('never sends a prescription to a number that is not the patient’s', () => {
    expect(outcome('33600000001', pdf({ patientIds: ['P02'] }))).toBe('PATIENT_MISMATCH');
    expect(outcome('33600000099', pdf({ patientIds: ['P01'] }))).toBe('UNKNOWN_SENDER');
  });

  it('sends nothing without exactly one readable id', () => {
    expect(outcome('33600000001', pdf({ patientIds: [] }))).toBe('UNREADABLE');
    expect(outcome('33600000001', pdf({ patientIds: ['P01', 'P03'] }))).toBe('UNREADABLE');
  });

  it('sends nothing for a PDF that is not an analysis result', () => {
    expect(outcome('33600000001', pdf({ patientIds: ['P01'], looksLikeLabResult: false }))).toBe('NOT_LAB_RESULT');
  });

  it('sends nothing the doctor has not authorised', () => {
    expect(outcome('33600000002', pdf({ patientIds: ['P02'] }))).toBe('NO_PRESCRIPTION');
    expect(outcome('33600000004', pdf({ patientIds: ['P04'] }))).toBe('NO_PRESCRIPTION');
  });

  it('answers texts and non-PDF documents with instructions', () => {
    expect(outcome('33600000001', { kind: 'text' })).toBe('HELP');
    expect(outcome('33600000001', { kind: 'document', isPdf: false })).toBe('NOT_PDF');
  });
});
