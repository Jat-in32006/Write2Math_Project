import { get } from '@vercel/blob';
import { NextResponse } from 'next/server';
import { authMatches, LearningRecord, listAll, readJson } from '@/lib/learning-store';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  if (!authMatches(request, process.env.LEARNING_ADMIN_TOKEN)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const id = new URL(request.url).searchParams.get('id') ?? '';
  if (!/^[a-f0-9]{64}$/.test(id)) return new Response('Invalid id', { status: 400 });
  try {
    const record = await readJson<LearningRecord>(`learning/records/${id}.json`);
    if (!record) return new Response('Not found', { status: 404 });
    const images = await listAll('learning/images/');
    const image = images.find(blob => blob.pathname.split('/').at(-1)?.startsWith(`${record.imageHash}.`));
    if (!image) return new Response('Not found', { status: 404 });
    const result = await get(image.pathname, { access: 'private' });
    if (!result || result.statusCode !== 200 || !result.stream) return new Response('Not found', { status: 404 });
    return new Response(result.stream, { headers: { 'Content-Type': result.blob.contentType, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch {
    return new Response('Unable to read image', { status: 503 });
  }
}
