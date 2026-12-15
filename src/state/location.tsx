import { createContext, use, useMemo, useState, type ReactNode } from 'react';

import { isWithin, REVEAL_METRES, type LatLon } from '@/lib/geo';
import { PUBS, type Pub } from '@/lib/pubs';

/**
 * The user's position, held in memory only and never saved or sent anywhere.
 * Secret pubs revealed this session stay revealed until the app closes.
 */
type LocationState = {
  position: LatLon | null;
  setPosition: (p: LatLon | null) => void;
  revealed: ReadonlySet<string>;
};

const LocationContext = createContext<LocationState | null>(null);

export function LocationProvider({ children }: { children: ReactNode }) {
  const [position, setPos] = useState<LatLon | null>(null);
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(new Set());

  const value = useMemo<LocationState>(
    () => ({
      position,
      revealed,
      setPosition: (p) => {
        setPos(p);
        if (!p) return;
        const near = PUBS.filter((pub) => pub.secret && isWithin(p, pub, REVEAL_METRES));
        if (near.length) {
          setRevealed((prev) => {
            if (near.every((n) => prev.has(n.id))) return prev;
            return new Set([...prev, ...near.map((n) => n.id)]);
          });
        }
      },
    }),
    [position, revealed],
  );
  return <LocationContext value={value}>{children}</LocationContext>;
}

export function useLocation() {
  const l = use(LocationContext);
  if (!l) throw new Error('useLocation must be inside LocationProvider');
  return l;
}

/** A pub is known when it is not secret, or it is ticked, or it was revealed nearby. */
export function useIsKnown() {
  const { revealed } = useLocation();
  return (pub: Pub, ticked: boolean) => !pub.secret || ticked || revealed.has(pub.id);
}
