import { useEffect, useRef, useState } from 'react';

import { isE2EMode } from '../utils/e2eMode';
import {
  getHideShapeCueSeen,
  setHideShapeCueSeen,
} from '../utils/storageDatum';

export type HideShapeCueGate = 'pending' | 'play' | 'off';

type HideShapeCueGateInput = {
  active: boolean;
  seen: boolean;
};

export function resolveHideShapeCueGate({
  active,
  seen,
}: HideShapeCueGateInput): 'play' | 'off' {
  if (!active) return 'off';
  return seen ? 'off' : 'play';
}

export default function useHideShapeCueOnce(modeActive: boolean): HideShapeCueGate {
  const [gate, setGate] = useState<HideShapeCueGate>('pending');

  const startedRef = useRef(false);
  const latchedRef = useRef(false);
  const wasActiveRef = useRef(false);

  useEffect(() => {
    // E2E: hard off, no storage touch at all.
    if (isE2EMode()) return undefined;
    const wasActive = wasActiveRef.current;
    wasActiveRef.current = modeActive;

    if (!modeActive) {
      // The initial false before the first activation is not a true→false transition.
      if (wasActive && startedRef.current) {
        latchedRef.current = true;
        setGate('off');
      }
      return undefined;
    }

    if (startedRef.current) return undefined;
    startedRef.current = true;

    let cancelled = false;

    void (async () => {
      let seen = false;
      try {
        seen = await getHideShapeCueSeen();
      } catch {
        // fail-open: a failed flag read must not block the cue
        seen = false;
      }

      if (cancelled || latchedRef.current) return;
      if (resolveHideShapeCueGate({ active: modeActive, seen }) === 'off') {
        setGate('off');
        return;
      }

      try {
        await setHideShapeCueSeen(true);
      } catch {
        // fail-open: a failed flag write must not block the cue
      }
      // Write-then-show: the gate flips only once the write settled, and a
      // latch that fired mid-write keeps 'off' (a stale 'play' is overwritten
      // by the latch effect; a later one is ignored via cancelled || latched).
      if (cancelled || latchedRef.current) return;
      setGate('play');
    })();

    return () => {
      cancelled = true;
    };
  }, [modeActive]);

  if (isE2EMode()) return 'off';
  return gate;
}
