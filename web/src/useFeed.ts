import { useCallback, useEffect, useRef, useState } from 'react';
import type { EventSummary } from '../../shared/types';
import { api } from './api';

const FRESH_MS = 1200;

/**
 * Keeps the event list in sync over SSE. The payload search runs on the server,
 * so every change refetches; live arrivals are also flagged for the sonar ping.
 */
export function useFeed(search: string, ready: boolean) {
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Bumped on every server notification so dependent views can reload. */
  const [revision, setRevision] = useState(0);
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const ticket = ++latest.current;
    try {
      const next = await api.events(search);
      // A slower, older response must not overwrite a newer one.
      if (ticket === latest.current) {
        setEvents(next);
        setError(null);
      }
    } catch (failure) {
      if (ticket === latest.current) setError((failure as Error).message);
    }
  }, [search]);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => void refresh(), 150);
    return () => clearTimeout(timer);
  }, [ready, refresh, revision]);

  useEffect(() => {
    if (!ready) return;
    const source = new EventSource('/api/stream');
    const bump = () => setRevision((value) => value + 1);
    source.onopen = () => {
      setConnected(true);
      bump();
    };
    source.onerror = () => setConnected(false);
    source.addEventListener('captured', (message: MessageEvent<string>) => {
      const { id } = JSON.parse(message.data) as EventSummary;
      setFresh((current) => new Set(current).add(id));
      setTimeout(() => {
        setFresh((current) => {
          const next = new Set(current);
          next.delete(id);
          return next;
        });
      }, FRESH_MS);
      bump();
    });
    source.addEventListener('updated', bump);
    source.addEventListener('reset', bump);
    return () => source.close();
  }, [ready]);

  return { events, fresh, connected, error, revision };
}
