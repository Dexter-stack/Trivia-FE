import { useEffect, useState } from 'react';
import { fetchCategories } from '../api/categories';

// One request per page load, shared by every picker (the server caches for a minute too).
let pending = null;

/** For tests. */
export function resetCategoriesCache() {
  pending = null;
}

/**
 * The picker's data. While loading, or if the request fails, `data` is null:
 * the picker then offers Mix only, which always works.
 * @returns {{ data: ReturnType<typeof import('../api/categories').toCategories> | null, status: 'loading' | 'ready' | 'error' }}
 */
export function useCategories(load = fetchCategories) {
  const [state, setState] = useState({ data: null, status: 'loading' });

  useEffect(() => {
    let live = true;
    if (load === fetchCategories) {
      pending ??= fetchCategories().catch((err) => {
        pending = null; // try again next time
        throw err;
      });
    }
    (load === fetchCategories ? pending : load()).then(
      (data) => live && setState({ data, status: 'ready' }),
      () => live && setState({ data: null, status: 'error' }),
    );
    return () => {
      live = false;
    };
  }, [load]);

  return state;
}
