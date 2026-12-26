import { useEffect, useState } from 'react';

// Same width as the phone rules in styles.css.
const QUERY = '(max-width:800px)';
const match = () => typeof window.matchMedia === 'function' && window.matchMedia(QUERY).matches;

/** True on screens narrow enough for the phone layout. */
export function usePhone() {
  const [phone, setPhone] = useState(match);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia(QUERY);
    const update = () => setPhone(mq.matches);
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return phone;
}
