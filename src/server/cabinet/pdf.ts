import { createHash } from 'node:crypto';

export const isPdf = (data: Buffer) => data.subarray(0, 5).toString('latin1') === '%PDF-';
export const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('hex');
