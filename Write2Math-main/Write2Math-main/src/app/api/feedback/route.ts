import { NextResponse } from 'next/server';
import { get, put, del } from '@vercel/blob';
import { z } from 'zod';
import {
  LearningRecord, MODEL_VERSION, PREPROCESSING_VERSION, STORAGE_BUDGET_BYTES,
  UNVERIFIED_RETENTION_DAYS, categorizeCorrection, listAll, putJson, readJson, refreshDatasetManifest,
  removeUnreferencedImages, sha256, totalStoreBytes, validateImageSignature, validateLatexCandidate,
} from '@/lib/learning-store';

export const runtime = 'nodejs';
export const maxDuration = 30;

const schema = z.object({
  consent: z.literal(true),
  ownerId: z.string().uuid(),
  photoDataUri: z.string().max(4_200_000),
  initialLatex: z.string().min(1).max(10_000),
  correctedLatex: z.string().min(1).max(10_000),
});

function getImage(dataUri: string) {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUri);
  if (!match) return null;
  const bytes = Buffer.from(match[2], 'base64');
  if (!bytes.length || bytes.length > 3 * 1024 * 1024) return null;
  const extension = match[1] === 'image/jpeg' ? 'jpg' : match[1].split('/')[1];
  return { bytes, extension, mime: match[1] };
}

function storageUnavailable() {
  return NextResponse.json({ success: false, message: 'Private learning storage is not available. Your correction remains only in this browser.' }, { status: 503 });
}

export async function POST(request: Request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return storageUnavailable();
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ success: false, message: 'Valid explicit consent, an image, and both LaTeX expressions are required.' }, { status: 400 });
  const { ownerId, initialLatex, correctedLatex, photoDataUri } = parsed.data;
  if (initialLatex.trim() === correctedLatex.trim()) return NextResponse.json({ success: false, message: 'There is no correction to share.' }, { status: 400 });
  const image = getImage(photoDataUri);
  if (!image) return NextResponse.json({ success: false, message: 'Use a PNG, JPEG, or WebP image smaller than 3 MB.' }, { status: 400 });
  if (!validateImageSignature(image.mime, image.bytes)) return NextResponse.json({ success: false, message: 'The image data does not match its declared image format.' }, { status: 400 });
  if (!validateLatexCandidate(correctedLatex)) return NextResponse.json({ success: false, message: 'The corrected LaTeX has unbalanced braces, brackets, or environments. Fix it before sharing.' }, { status: 400 });

  try {
    const imageHash = sha256(image.bytes);
    const ownerHash = sha256(ownerId);
    const recordId = sha256(`${ownerHash}\n${imageHash}\n${initialLatex.trim()}\n${correctedLatex.trim()}`);
    const recordPath = `learning/records/${recordId}.json`;
    if (await readJson<LearningRecord>(recordPath)) {
      return NextResponse.json({ success: true, duplicate: true, message: 'This correction was already shared.' });
    }

    const imagePath = `learning/images/${imageHash}.${image.extension}`;
    const imageExists = await get(imagePath, { access: 'private' });
    const usage = await totalStoreBytes();
    if (usage.bytes >= STORAGE_BUDGET_BYTES * 0.9) {
      return NextResponse.json({ success: false, message: 'Shared learning storage reached its 90% safety threshold. New retention is paused until daily cleanup removes expired data or the budget is reviewed.' }, { status: 507 });
    }
    if (usage.bytes + (imageExists ? 0 : image.bytes.byteLength) > STORAGE_BUDGET_BYTES) {
      return NextResponse.json({ success: false, message: 'Shared learning storage is at its configured limit. No image or correction was retained.' }, { status: 507 });
    }
    if (!imageExists) {
      await put(imagePath, image.bytes, { access: 'private', addRandomSuffix: false, contentType: `image/${image.extension === 'jpg' ? 'jpeg' : image.extension}` });
    }
    const now = new Date();
    const record: LearningRecord = {
      id: recordId,
      ownerHash,
      imageHash,
      initialLatex: initialLatex.trim(),
      correctedLatex: correctedLatex.trim(),
      modelVersion: MODEL_VERSION,
      preprocessingVersion: PREPROCESSING_VERSION,
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + UNVERIFIED_RETENTION_DAYS * 86_400_000).toISOString(),
      status: 'eligible',
      feedbackStatus: 'modified',
      errorCategory: categorizeCorrection(initialLatex, correctedLatex),
      confidence: null,
    };
    await putJson(recordPath, record);
    const manifest = await refreshDatasetManifest();
    return NextResponse.json({ success: true, duplicate: false, datasetVersion: manifest.datasetVersion, message: 'Automatically screened and added to the private candidate dataset. This does not change the live model.' });
  } catch (error) {
    console.error('Feedback storage failed:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ success: false, message: 'Could not store the correction. No model update was made.' }, { status: 503 });
  }
}

const deleteSchema = z.object({ ownerId: z.string().uuid() });

export async function DELETE(request: Request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return storageUnavailable();
  const parsed = deleteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ success: false, message: 'The browser deletion key is missing or invalid.' }, { status: 400 });
  try {
    const ownerHash = sha256(parsed.data.ownerId);
    const recordBlobs = await listAll('learning/records/');
    const allRecords: LearningRecord[] = [];
    const owned: typeof recordBlobs = [];
    for (const blob of recordBlobs) {
      const record = await readJson<LearningRecord>(blob.pathname);
      if (!record) continue;
      allRecords.push(record);
      if (record.ownerHash === ownerHash) owned.push(blob);
    }
    if (owned.length) await del(owned.map(blob => blob.url));
    const remaining = allRecords.filter(record => record.ownerHash !== ownerHash);
    const removedImages = await removeUnreferencedImages(remaining);
    await refreshDatasetManifest();
    return NextResponse.json({ success: true, deletedRecords: owned.length, removedImages, message: 'Your shared examples and any images used only by them were deleted.' });
  } catch (error) {
    console.error('Feedback deletion failed:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ success: false, message: 'Deletion failed. Please retry.' }, { status: 503 });
  }
}
