import { createHash } from 'node:crypto';
import { del, get, list, put } from '@vercel/blob';

export const MODEL_VERSION = process.env.RECOGNITION_MODEL_VERSION ?? 'wei2hu0/screen2tex-student-104m';
export const PREPROCESSING_VERSION = 'page-lines-v1';
export const UNVERIFIED_RETENTION_DAYS = Number(process.env.LEARNING_PENDING_RETENTION_DAYS ?? 30);
export const STORAGE_BUDGET_BYTES = Number(process.env.LEARNING_STORAGE_BUDGET_BYTES ?? 500 * 1024 * 1024);

export type LearningRecord = {
  id: string;
  ownerHash: string;
  imageHash: string;
  initialLatex: string;
  correctedLatex: string;
  modelVersion: string;
  preprocessingVersion: string;
  createdAt: string;
  expiresAt: string;
  status: 'eligible';
  feedbackStatus: 'modified';
  errorCategory: string;
  confidence: null;
};

export function sha256(value: string | Uint8Array) {
  return createHash('sha256').update(value).digest('hex');
}

export function validateLatexCandidate(source: string) {
  const latex = source.trim();
  if (!latex || latex.length > 10_000 || /<unk>|\\x[0-9A-Fa-f]{2}/.test(latex)) return false;

  let braceDepth = 0;
  let escaped = false;
  const delimiters: string[] = [];
  const closing: Record<string, string> = { ')': '(', ']': '[' };
  for (const char of latex) {
    if (escaped) { escaped = false; continue; }
    if (char === '\\') { escaped = true; continue; }
    if (char === '{') braceDepth += 1;
    if (char === '}' && --braceDepth < 0) return false;
    if (char === '(' || char === '[') delimiters.push(char);
    if (char === ')' || char === ']') {
      if (delimiters.pop() !== closing[char]) return false;
    }
  }
  if (braceDepth !== 0 || delimiters.length) return false;

  const environments: string[] = [];
  for (const match of latex.matchAll(/\\(begin|end)\{([^{}]+)\}/g)) {
    if (match[1] === 'begin') environments.push(match[2]);
    else if (environments.pop() !== match[2]) return false;
  }
  return environments.length === 0;
}

export function validateImageSignature(mime: string, bytes: Uint8Array) {
  if (bytes.byteLength < 12) return false;
  if (mime === 'image/png') {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  }
  if (mime === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === 'image/webp') return String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP';
  return false;
}

export function categorizeCorrection(before: string, after: string) {
  const a = before.replace(/\s/g, '');
  const b = after.replace(/\s/g, '');
  if (/[_^]/.test(a) !== /[_^]/.test(b)) return 'scripts';
  if (/\\(alpha|beta|gamma|theta|pi|lambda|mu|sigma|phi|omega)/i.test(a + b)) return 'greek-symbols';
  if (/\\(frac|dfrac|tfrac)/.test(a + b) || a.includes('/') !== b.includes('/')) return 'fractions';
  if (/\\int|∫/.test(a + b)) return 'integrals';
  if (/\\(begin\{(matrix|pmatrix|bmatrix)|end\{(matrix|pmatrix|bmatrix))/.test(a + b)) return 'matrices';
  if (/[xX×]/.test(a + b) && /[xX×]/.test(a) !== /[xX×]/.test(b)) return 'x-versus-multiplication (heuristic)';
  if (/[+\-=<>]/.test(a + b)) return 'operators';
  if (/[()[\]{}]/.test(a + b)) return 'grouping';
  return 'other (heuristic)';
}

export async function listAll(prefix: string) {
  const items: Awaited<ReturnType<typeof list>>['blobs'] = [];
  let cursor: string | undefined;
  do {
    const result = await list({ prefix, cursor, limit: 1000 });
    items.push(...result.blobs);
    cursor = result.cursor;
  } while (cursor);
  return items;
}

export async function readJson<T>(pathname: string): Promise<T | null> {
  const result = await get(pathname, { access: 'private' });
  if (!result || result.statusCode !== 200 || !result.stream) return null;
  const chunks: Uint8Array[] = [];
  const reader = result.stream.getReader();
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    chunks.push(part.value);
  }
  const length = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const data = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { data.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder().decode(data)) as T;
}

export async function putJson(pathname: string, value: unknown) {
  return put(pathname, JSON.stringify(value), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json; charset=utf-8',
  });
}

export async function totalStoreBytes() {
  const blobs = await listAll('learning/');
  return { blobs, bytes: blobs.reduce((sum, blob) => sum + blob.size, 0) };
}

export async function removeUnreferencedImages(records: LearningRecord[]) {
  const used = new Set(records.map(record => record.imageHash));
  const images = await listAll('learning/images/');
  const stale = images.filter(image => !used.has(image.pathname.split('/').at(-1)?.replace(/\.[^.]+$/, '') ?? ''));
  for (const image of stale) await del(image.url);
  return stale.length;
}

export async function refreshDatasetManifest() {
  const recordBlobs = await listAll('learning/records/');
  const records: LearningRecord[] = [];
  for (const blob of recordBlobs) {
    const record = await readJson<LearningRecord>(blob.pathname);
    if (record?.status === 'eligible') records.push(record);
  }
  records.sort((a, b) => a.id.localeCompare(b.id));
  const version = sha256(records.map(record => record.id).join('\n'));
  const manifest = {
    schemaVersion: 1,
    datasetVersion: version,
    generatedAt: new Date().toISOString(),
    candidateCount: records.length,
    examples: records.map(record => ({
      recordId: record.id,
      imageHash: record.imageHash,
      initialLatex: record.initialLatex,
      correctedLatex: record.correctedLatex,
      modelVersion: record.modelVersion,
      preprocessingVersion: record.preprocessingVersion,
      errorCategory: record.errorCategory,
    })),
  };
  await putJson('learning/manifests/current.json', manifest);
  return manifest;
}

export function authMatches(request: Request, secret: string | undefined) {
  return !!secret && request.headers.get('authorization') === `Bearer ${secret}`;
}
