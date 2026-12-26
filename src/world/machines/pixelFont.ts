import { useEffect, useState } from 'react';

const PROBE = '24px';

export function usePixelFont(): string | null {
  const [family, setFamily] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const name = getComputedStyle(document.documentElement).getPropertyValue('--font-minecraft').trim() || 'monospace';
    document.fonts
      .load(`${PROBE} ${name}`)
      .catch(() => undefined)
      .then(() => {
        if (!cancelled) setFamily(name);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return family;
}
