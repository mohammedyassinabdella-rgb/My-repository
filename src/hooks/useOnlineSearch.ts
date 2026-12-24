import { useCallback, useRef, useState } from 'react';
import type { SearchOutcome } from '../types';
import { getSearchErrorMessage } from '../lib/api';

export interface OnlineSearchController<F extends string> {
  query: string;
  setQuery: (q: string) => void;
  submitted: string;
  outcome: SearchOutcome | null;
  loading: boolean;
  error: string | null;
  run: (q: string, opts?: { fresh?: boolean; filterOverride?: F }) => Promise<void>;
  clear: () => void;
  retry: () => void;
}

/**
 * Small state machine for the "search the web" boxes on the Books & Screen pages.
 * Keeps the latest request only and ignores stale responses.
 */
export function useOnlineSearch<F extends string>(
  searchFn: (query: string, filter: F, opts?: { fresh?: boolean }) => Promise<SearchOutcome>,
  filter: F,
): OnlineSearchController<F> {
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [outcome, setOutcome] = useState<SearchOutcome | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reqRef = useRef(0);
  const searchRef = useRef(searchFn);
  searchRef.current = searchFn;
  const filterRef = useRef(filter);
  filterRef.current = filter;

  const run = useCallback(async (raw: string, opts?: { fresh?: boolean; filterOverride?: F }) => {
    const clean = raw.trim();
    if (clean.length < 2) {
      reqRef.current += 1;
      setSubmitted('');
      setOutcome(null);
      setError(null);
      setLoading(false);
      return;
    }
    const id = ++reqRef.current;
    setSubmitted(clean);
    setLoading(true);
    setError(null);
    try {
      const res = await searchRef.current(clean, opts?.filterOverride ?? filterRef.current, { fresh: opts?.fresh });
      if (id !== reqRef.current) return;
      setOutcome(res);
    } catch (err) {
      if (id !== reqRef.current) return;
      setOutcome(null);
      setError(getSearchErrorMessage(err));
    } finally {
      if (id === reqRef.current) setLoading(false);
    }
  }, []);

  const clear = useCallback(() => {
    reqRef.current += 1;
    setQuery('');
    setSubmitted('');
    setOutcome(null);
    setError(null);
    setLoading(false);
  }, []);

  const retry = useCallback(() => {
    if (submitted) void run(submitted, { fresh: true });
  }, [run, submitted]);

  return { query, setQuery, submitted, outcome, loading, error, run, clear, retry };
}
