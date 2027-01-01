'use client';

import { useState } from 'react';

type LearningData = {
  storage: { bytes: number; blobCount: number; budgetBytes: number; utilization: number; level: string };
  corrections: { total: number; eligible: number; categories: { category: string; count: number }[] };
  examples: { id: string; initialLatex: string; correctedLatex: string; modelVersion: string; createdAt: string; errorCategory: string }[];
  recognitionRequests: number | null;
  accuracy: number | null;
  model: string;
  training: { available: boolean; reason: string };
};

export default function LearningAdminPage() {
  const [token, setToken] = useState('');
  const [data, setData] = useState<LearningData | null>(null);
  const [images, setImages] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/admin/learning', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not load learning status.');
      setData(result);
      const urls: Record<string, string> = {};
      for (const item of result.examples) {
        const image = await fetch(`/api/admin/image?id=${item.id}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
        if (image.ok) urls[item.id] = URL.createObjectURL(await image.blob());
      }
      setImages(previous => { Object.values(previous).forEach(URL.revokeObjectURL); return urls; });
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load learning status.'); }
    finally { setBusy(false); }
  }

  return <main className="mx-auto max-w-5xl space-y-6 px-5 py-10 text-foreground">
    <header><p className="text-sm font-semibold uppercase tracking-widest text-primary">Write2Math / Admin</p><h1 className="mt-2 font-serif text-3xl">Learning operations</h1><p className="mt-2 text-muted-foreground">Consented corrections are screened and added automatically. The checks catch malformed data, but cannot prove that a correction matches the handwriting.</p></header>
    <form className="flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); void load(); }}>
      <label className="sr-only" htmlFor="admin-token">Admin access token</label>
      <input id="admin-token" type="password" autoComplete="off" value={token} onChange={event => setToken(event.target.value)} placeholder="Admin access token" className="min-w-64 flex-1 rounded border border-border bg-background px-3 py-2" />
      <button disabled={!token || busy} className="rounded bg-primary px-4 py-2 font-medium text-primary-foreground disabled:opacity-50">{busy ? 'Loading…' : 'Load status'}</button>
    </form>
    {error && <p role="alert" className="rounded border border-[#E5383B] bg-[#F5F3F4] p-3 text-[#660708]">{error}</p>}
    {data && <>
      <section className="grid gap-3 sm:grid-cols-3">
        <Metric label="Stored corrections" value={data.corrections.total} />
        <Metric label="Eligible candidates" value={data.corrections.eligible} />
        <Metric label={`Storage (${data.storage.level})`} value={`${(data.storage.bytes / 1024 / 1024).toFixed(1)} / ${(data.storage.budgetBytes / 1024 / 1024).toFixed(0)} MB`} />
        <Metric label="Recognition accuracy" value={data.accuracy === null ? 'Not measured' : `${(data.accuracy * 100).toFixed(1)}%`} />
      </section>
      <section className="rounded border border-border p-4"><h2 className="font-semibold">Live model</h2><p className="mt-1 font-mono text-sm">{data.model}</p><p className="mt-2 text-sm text-muted-foreground">{data.training.reason}</p></section>
      <section><h2 className="mb-3 text-xl font-semibold">Recent automatically screened examples</h2>{data.examples.length === 0 && <p className="text-muted-foreground">No examples shared yet.</p>}
        <div className="space-y-4">{data.examples.map(item => <article key={item.id} className="grid gap-4 rounded border border-border p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>{images[item.id] ? <img src={images[item.id]} alt="User-consented handwriting example" className="max-h-64 w-full bg-white object-contain" /> : <p className="text-sm text-muted-foreground">Image unavailable</p>}</div>
          <div className="min-w-0 space-y-2"><p className="text-xs text-muted-foreground">{new Date(item.createdAt).toLocaleString()} · {item.errorCategory}</p><p className="text-sm"><strong>Prediction:</strong> <code className="break-all">{item.initialLatex}</code></p><p className="text-sm"><strong>User correction:</strong> <code className="break-all">{item.correctedLatex}</code></p></div>
        </article>)}</div>
      </section>
      <section><h2 className="mb-2 text-xl font-semibold">Observed correction categories</h2><ul className="flex flex-wrap gap-2">{data.corrections.categories.map(item => <li key={item.category} className="rounded border border-border px-3 py-2 text-sm">{item.category}: {item.count}</li>)}</ul><p className="mt-2 text-xs text-muted-foreground">Categories are heuristic groupings of edits, not measured symbol-level error rates.</p></section>
    </>}
  </main>;
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return <div className="rounded border border-border p-4"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold">{value}</p></div>;
}
