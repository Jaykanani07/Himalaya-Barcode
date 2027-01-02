"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DocumentData, QueryDocumentSnapshot } from "firebase/firestore";

type Cursor = QueryDocumentSnapshot<DocumentData> | null;

interface Page<T> {
  items: T[];
  hasMore: boolean;
  lastDoc: Cursor;
}

/**
 * Loads a list one page at a time as it is scrolled. A new `key` starts again
 * from the top; a null key loads nothing.
 */
export function usePagedList<T>(
  key: string | null,
  fetchPage: (cursor: Cursor) => Promise<Page<T>>,
  onError: (error: unknown) => void
) {
  const [state, setState] = useState<Page<T> & { key: string | null }>({
    key: null,
    items: [],
    hasMore: false,
    lastDoc: null,
  });
  const [loadingMore, setLoadingMore] = useState(false);
  const fetchRef = useRef(fetchPage);
  const errorRef = useRef(onError);
  const keyRef = useRef(key);

  useEffect(() => {
    fetchRef.current = fetchPage;
    errorRef.current = onError;
    keyRef.current = key;
  });

  useEffect(() => {
    if (key === null) return;
    let active = true;
    fetchRef
      .current(null)
      .then((page) => active && setState({ key, ...page }))
      .catch((error) => {
        if (!active) return;
        setState({ key, items: [], hasMore: false, lastDoc: null });
        errorRef.current(error);
      });
    return () => {
      active = false;
    };
  }, [key]);

  const loading = state.key !== key;

  const loadMore = useCallback(() => {
    const from = state.key;
    setLoadingMore(true);
    fetchRef
      .current(state.lastDoc)
      .then((page) => {
        if (keyRef.current !== from) return;
        setState((prev) => ({ ...page, key: from, items: [...prev.items, ...page.items] }));
      })
      .catch((error) => {
        setState((prev) => ({ ...prev, hasMore: false }));
        errorRef.current(error);
      })
      .finally(() => setLoadingMore(false));
  }, [state.key, state.lastDoc]);

  return {
    items: loading ? [] : state.items,
    hasMore: !loading && state.hasMore,
    loading,
    loadingMore,
    loadMore,
  };
}
