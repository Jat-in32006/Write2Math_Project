'use client';

import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import {
  ALL_MATH_SYMBOLS,
  FREQUENT_SYMBOL_IDS,
  MATH_SYMBOL_CATEGORIES,
  searchMathSymbols,
  type MathSymbol,
} from '@/lib/mathSymbols';

const RECENT_STORAGE_KEY = 'write2math.math-symbols.recent.v1';
const USAGE_STORAGE_KEY = 'write2math.math-symbols.usage.v1';

interface MathSymbolPickerProps {
  onInsert: (symbol: MathSymbol) => void;
}

export function MathSymbolPicker({ onInsert }: MathSymbolPickerProps) {
  const [category, setCategory] = useState('frequent');
  const [query, setQuery] = useState('');
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [usage, setUsage] = useState<Record<string, number>>({});

  useEffect(() => {
    try {
      const recent = JSON.parse(localStorage.getItem(RECENT_STORAGE_KEY) || '[]');
      const counts = JSON.parse(localStorage.getItem(USAGE_STORAGE_KEY) || '{}');
      if (Array.isArray(recent)) setRecentIds(recent.filter((id): id is string => typeof id === 'string'));
      if (counts && typeof counts === 'object' && !Array.isArray(counts)) setUsage(counts);
    } catch {
      setRecentIds([]);
      setUsage({});
    }
  }, []);

  const symbols = useMemo(() => {
    if (query.trim()) return searchMathSymbols(query);
    if (category === 'recent') {
      const byId = new Map(ALL_MATH_SYMBOLS.map((symbol) => [symbol.id, symbol]));
      return recentIds.map((id) => byId.get(id)).filter((symbol): symbol is MathSymbol => !!symbol);
    }
    if (category === 'frequent') {
      const byId = new Map(ALL_MATH_SYMBOLS.map((symbol) => [symbol.id, symbol]));
      const used = Object.entries(usage)
        .filter(([id, count]) => count > 0 && byId.has(id))
        .sort((a, b) => b[1] - a[1])
        .map(([id]) => id);
      const ids = [...new Set([...used, ...FREQUENT_SYMBOL_IDS])];
      return ids.map((id) => byId.get(id)).filter((symbol): symbol is MathSymbol => !!symbol);
    }
    return MATH_SYMBOL_CATEGORIES.find((item) => item.id === category)?.symbols ?? [];
  }, [category, query, recentIds, usage]);

  const recordUse = (symbol: MathSymbol) => {
    const nextRecent = [symbol.id, ...recentIds.filter((id) => id !== symbol.id)].slice(0, 16);
    const nextUsage = { ...usage, [symbol.id]: (usage[symbol.id] ?? 0) + 1 };
    setRecentIds(nextRecent);
    setUsage(nextUsage);
    try {
      localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(nextRecent));
      localStorage.setItem(USAGE_STORAGE_KEY, JSON.stringify(nextUsage));
    } catch {
      // The picker remains usable if browser storage is unavailable.
    }
    onInsert(symbol);
  };

  const tabs = [
    { id: 'frequent', title: 'Frequent' },
    { id: 'recent', title: 'Recent' },
    ...MATH_SYMBOL_CATEGORIES.map(({ id, title }) => ({ id, title })),
  ];

  return (
    <section className="math-symbol-picker" aria-label="Mathematical symbol keyboard">
      <div className="symbol-picker-heading">
        <label className="text-sm font-medium text-foreground" htmlFor="math-symbol-search">Insert a symbol</label>
        <div className="symbol-search-wrap">
          <Search className="h-4 w-4" aria-hidden="true" />
          <input
            id="math-symbol-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search symbols or LaTeX"
            autoComplete="off"
          />
        </div>
      </div>

      <div className="symbol-tabs" role="tablist" aria-label="Symbol categories">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={!query && category === tab.id}
            aria-controls="math-symbol-results"
            onClick={() => {
              setQuery('');
              setCategory(tab.id);
            }}
            className="symbol-tab"
          >
            {tab.title}
          </button>
        ))}
      </div>

      <div id="math-symbol-results" role="tabpanel" className="symbol-results" aria-label={query ? 'Search results' : `${tabs.find((tab) => tab.id === category)?.title ?? 'Symbol'} symbols`}>
        {symbols.length ? (
          <div className="symbol-grid">
            {symbols.map((symbol) => (
              <button
                key={symbol.id}
                type="button"
                className="symbol-key"
                title={`${symbol.name} — ${symbol.latex.trim()}`}
                aria-label={`Insert ${symbol.name}, LaTeX ${symbol.latex.trim()}`}
                onClick={() => recordUse(symbol)}
              >
                <span className="symbol-key-display" aria-hidden="true">{symbol.display || ' '}</span>
                <span className="symbol-key-name">{symbol.name}</span>
              </button>
            ))}
          </div>
        ) : (
          <p className="symbol-empty-state">
            {query ? 'No matching symbols. Try a symbol name or LaTeX command.' : 'Symbols you use will appear here.'}
          </p>
        )}
        <p className="sr-only" aria-live="polite">{symbols.length} symbols available</p>
      </div>
    </section>
  );
}
