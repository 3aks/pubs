import { Link, router } from 'expo-router';
import type { Metadata } from 'expo-router/server';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { decodeFriend, type Friend } from '@/lib/friends';
import { PUBS } from '@/lib/pubs';
import { useFriends } from '@/state/friends';

export function generateMetadata(): Metadata {
  return { title: 'Add a friend · Cardiff Pubs' };
}

function onHashChange(cb: () => void) {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
}

/** Opened from a friend link: the friend's name and ticks are after the "#". */
export default function FriendScreen() {
  const { me, addFriend } = useFriends();
  const [done, setDone] = useState<string | null>(null);
  const hash = useSyncExternalStore(onHashChange, () => window.location.hash, () => '');
  const { friend, error } = useMemo((): { friend: Omit<Friend, 'updated'> | null; error: string | null } => {
    if (!hash) return { friend: null, error: done ? null : 'Open a friend link to add them.' };
    try {
      return { friend: decodeFriend(hash, PUBS.map((p) => p.id)), error: null };
    } catch (e) {
      return { friend: null, error: (e as Error).message };
    }
  }, [hash, done]);

  const count = friend ? Object.keys(friend.ticks).length : 0;
  const isMe = friend && me && friend.id === me.id;

  return (
    <Screen tabBar={false}>
      <ThemedText type="title" role="heading" aria-level={1}>
        Add a friend
      </ThemedText>
      {error ? <ThemedText>{error}</ThemedText> : null}
      {friend ? (
        <View style={{ gap: Spacing.three }}>
          <ThemedText>
            {friend.name} has ticked {count} {count === 1 ? 'pub' : 'pubs'}. Their progress will show
            next to yours on the areas and pub pages. It stays on this phone only.
          </ThemedText>
          {isMe ? (
            <ThemedText themeColor="textSecondary">This is your own friend link.</ThemedText>
          ) : done ? (
            <ThemedText role="status">{done}</ThemedText>
          ) : (
            <Button
              kind="primary"
              label={`Add ${friend.name}`}
              onPress={() => {
                const isNew = addFriend(friend);
                setDone(isNew ? `${friend.name} added.` : `${friend.name}'s progress updated.`);

              }}
            />
          )}
        </View>
      ) : null}
      <Button label="Go to the map" onPress={() => router.replace('/')} />
      <Link href="/settings">
        <ThemedText type="small" themeColor="textSecondary">
          Manage friends in You ›
        </ThemedText>
      </Link>
    </Screen>
  );
}
