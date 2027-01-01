import { NextResponse } from 'next/server';
import { authMatches, LearningRecord, listAll, readJson, totalStoreBytes } from '@/lib/learning-store';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  if (!authMatches(request, process.env.LEARNING_ADMIN_TOKEN)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const { blobs, bytes } = await totalStoreBytes();
    const recordBlobs = blobs.filter(blob => blob.pathname.startsWith('learning/records/'));
    const records: LearningRecord[] = [];
    for (const blob of recordBlobs) {
      const record = await readJson<LearningRecord>(blob.pathname);
      if (record) records.push(record);
    }
    const grouped = new Map<string, number>();
    for (const record of records) grouped.set(record.errorCategory, (grouped.get(record.errorCategory) ?? 0) + 1);
    const budgetBytes = Number(process.env.LEARNING_STORAGE_BUDGET_BYTES ?? 500 * 1024 * 1024);
    const utilization = bytes / budgetBytes;
    return NextResponse.json({
      storage: { bytes, blobCount: blobs.length, budgetBytes, utilization, level: utilization >= 0.9 ? 'pause-retention' : utilization >= 0.75 ? 'warning' : utilization >= 0.6 ? 'monitor' : 'normal' },
      corrections: { total: records.length, eligible: records.filter(r => r.status === 'eligible').length, categories: [...grouped].map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count) },
      examples: records.filter(r => r.status === 'eligible').slice(0, 100),
      datasetVersion: (await readJson<{ datasetVersion: string }>('learning/manifests/current.json'))?.datasetVersion ?? null,
      recognitionRequests: null,
      accuracy: null,
      model: process.env.RECOGNITION_MODEL_VERSION ?? 'wei2hu0/screen2tex-student-104m',
      training: { available: false, reason: 'Automatic collection and format screening are active. Model training is blocked because the deployed ONNX artifact has no trainable checkpoint.' },
    });
  } catch (error) {
    console.error('Learning dashboard read failed:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Could not read learning data.' }, { status: 503 });
  }
}
