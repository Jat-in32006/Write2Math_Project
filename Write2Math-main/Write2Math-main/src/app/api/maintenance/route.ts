import { NextResponse } from 'next/server';
import { del } from '@vercel/blob';
import { authMatches, LearningRecord, listAll, putJson, readJson, refreshDatasetManifest, removeUnreferencedImages, totalStoreBytes } from '@/lib/learning-store';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!authMatches(request, process.env.CRON_SECRET)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!process.env.BLOB_READ_WRITE_TOKEN) return NextResponse.json({ error: 'Private learning storage is not configured.' }, { status: 503 });
  try {
    const recordBlobs = await listAll('learning/records/');
    const records: LearningRecord[] = [];
    const expiredPaths: string[] = [];
    const expiredIds = new Set<string>();
    const now = Date.now();
    for (const blob of recordBlobs) {
      const record = await readJson<LearningRecord>(blob.pathname);
      if (!record) { expiredPaths.push(blob.url); continue; }
      records.push(record);
      if (Date.parse(record.expiresAt) <= now) { expiredPaths.push(blob.url); expiredIds.add(record.id); }
    }
    if (expiredPaths.length) await del(expiredPaths);
    const removedImages = await removeUnreferencedImages(records.filter(record => !expiredIds.has(record.id)));
    const manifest = await refreshDatasetManifest();
    const usage = await totalStoreBytes();
    const summary = {
      runAt: new Date().toISOString(),
      deletedExpiredCandidates: expiredPaths.length,
      removedOrphanImages: removedImages,
      retainedEligibleCandidates: records.filter(record => record.status === 'eligible' && !expiredIds.has(record.id)).length,
      storageBytes: usage.bytes,
      blobCount: usage.blobs.length,
      budgetBytes: Number(process.env.LEARNING_STORAGE_BUDGET_BYTES ?? 500 * 1024 * 1024),
      datasetVersion: manifest.datasetVersion,
    };
    await putJson('learning/maintenance/latest.json', summary);
    return NextResponse.json(summary);
  } catch (error) {
    console.error('Scheduled learning maintenance failed:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Maintenance failed.' }, { status: 503 });
  }
}
