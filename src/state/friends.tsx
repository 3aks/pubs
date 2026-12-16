import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { today } from '@/lib/backup';
import { cleanName, newId, type Friend, type Me } from '@/lib/friends';
import { load, save } from '@/lib/storage';

type Friends = {
  me: Me | null;
  friends: Friend[];
  setMyName: (name: string) => void;
  /** Adds the friend, or updates them if they shared before. Returns true when new. */
  addFriend: (f: Omit<Friend, 'updated'>) => boolean;
  removeFriend: (id: string) => void;
};

const FriendsContext = createContext<Friends | null>(null);

export function FriendsProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [friends, setFriends] = useState<Friend[]>([]);

  useEffect(() => {
    Promise.all([load<Me>('me'), load<Friend[]>('friends')]).then(([m, f]) => {
      const mine = m ?? { id: newId(), name: '' };
      if (!m) save('me', mine);
      setMe(mine);
      if (f) setFriends(f);
    });
  }, []);

  const setMyName = useCallback((name: string) => {
    setMe((prev) => {
      const next = { id: prev?.id ?? newId(), name: cleanName(name) };
      save('me', next);
      return next;
    });
  }, []);

  const addFriend = useCallback(
    (f: Omit<Friend, 'updated'>) => {
      const isNew = !friends.some((x) => x.id === f.id);
      setFriends((prev) => {
        const next = [...prev.filter((x) => x.id !== f.id), { ...f, updated: today() }].sort((a, b) =>
          a.name.localeCompare(b.name),
        );
        save('friends', next);
        return next;
      });
      return isNew;
    },
    [friends],
  );

  const removeFriend = useCallback((id: string) => {
    setFriends((prev) => {
      const next = prev.filter((x) => x.id !== id);
      save('friends', next);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ me, friends, setMyName, addFriend, removeFriend }),
    [me, friends, setMyName, addFriend, removeFriend],
  );
  return <FriendsContext value={value}>{children}</FriendsContext>;
}

export function useFriends() {
  const f = use(FriendsContext);
  if (!f) throw new Error('useFriends must be inside FriendsProvider');
  return f;
}
