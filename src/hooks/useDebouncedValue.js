import { useEffect, useState } from 'react';

/**
 * Значение, которое меняется только после паузы. Нужно для поиска: без него
 * один запрос уходил бы на каждое нажатие, а сервер получал бы строки-полуфабрикаты.
 */
export default function useDebouncedValue(value, delay = 200) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}