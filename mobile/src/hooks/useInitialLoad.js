import { useEffect, useEffectEvent } from 'react';

// Let navigation paint the new screen before starting its initial requests or permission prompts.
export function useInitialLoad(load) {
  const start = useEffectEvent(load);
  useEffect(() => {
    const frame = requestAnimationFrame(() => start());
    return () => cancelAnimationFrame(frame);
  }, []);
}
