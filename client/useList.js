import { useEffect, useState } from 'react';
import { api } from './api';

export function useList(path, revision) {
  const [items, setItems] = useState(null),
    [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    setItems(null);
    api(path, { signal: controller.signal })
      .then(setItems)
      .catch((err) => {
        if (err.name !== 'AbortError') setError(err.message);
      });
    return () => controller.abort();
  }, [path, revision]);
  return { items, error };
}
