import type { Metadata } from 'expo-router/server';
import { useState, useSyncExternalStore } from 'react';
import { Platform, Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { ExternalLink } from '@/components/external-link';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useThemePref } from '@/hooks/use-color-scheme';
import { setThemePref } from '@/lib/theme-pref';
import { Chip } from '@/components/chip';
import { makeBackup, readBackup, today } from '@/lib/backup';
import { PUBS } from '@/lib/pubs';
import { decodeTicks, encodeTicks } from '@/lib/qr-backup';
import { makeQrCard, pickQrImage, saveQrCard } from '@/lib/qr-card';
import { pickBackupFile, saveBackupFile } from '@/lib/backup-file';
import { canPromptInstall, isIOS, isStandalone, onInstallAvailable, promptInstall } from '@/lib/install';
import { useTracker } from '@/state/tracker';
import { useFriends } from '@/state/friends';
import { BASE_URL } from '@/lib/base';
import { decodeFriend, encodeFriend, friendLink, MAX_NAME } from '@/lib/friends';

const noop = () => () => {};

function ago(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  return `${Math.floor(days / 7)} weeks ago`;
}

export function generateMetadata(): Metadata {
  return { title: 'You · Cardiff Pubs' };
}

export default function SettingsScreen() {
  const theme = useTheme();
  const themePref = useThemePref();
  const { ticks, settings, setStudentMode, restore, lastBackup, markBackedUp } = useTracker();
  const [status, setStatus] = useState<string | null>(null);
  // Server render assumes "installed" so the install box never flashes on first paint.
  const installable = useSyncExternalStore(onInstallAvailable, canPromptInstall, () => false);
  const standalone = useSyncExternalStore(noop, isStandalone, () => true);
  const count = Object.keys(ticks).length;
  const { me, friends, setMyName, addFriend, removeFriend } = useFriends();
  const [name, setName] = useState<string | null>(null);
  const [friendStatus, setFriendStatus] = useState<string | null>(null);
  const myName = name ?? me?.name ?? '';

  function myLink() {
    if (!me) throw new Error('Still loading, try again.');
    if (!myName.trim()) throw new Error('Add your name first, so friends know who you are.');
    return friendLink(window.location.origin, BASE_URL, encodeFriend({ ...me, name: myName }, ticks));
  }

  async function onShareLink() {
    try {
      const url = myLink();
      if (navigator.share) {
        await navigator.share({ title: 'Cardiff Pubs', text: `My Cardiff pub progress: ${count} pubs`, url });
      } else {
        await navigator.clipboard.writeText(url);
        setFriendStatus('Link copied. Send it to a friend.');
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setFriendStatus((e as Error).message);
    }
  }

  async function onFriendPicture() {
    try {
      const date = today();
      const card = await makeQrCard(myLink(), count, date, {
        heading: `${myName.trim()}: ${count} ${count === 1 ? 'pub' : 'pubs'}`,
        footer: 'Scan with your camera to add me as a friend',
      });
      await saveQrCard(card, date, `cardiff-pubs-friend-${date}.png`);
      setFriendStatus('Friend picture saved. Friends scan it with their camera.');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setFriendStatus((e as Error).message);
    }
  }

  async function onAddFromPicture() {
    try {
      const f = decodeFriend(await pickQrImage(), PUBS.map((p) => p.id));
      if (f.id === me?.id) throw new Error('That is your own friend code.');
      const isNew = addFriend(f);
      setFriendStatus(isNew ? `${f.name} added.` : `${f.name}'s progress updated.`);
    } catch (e) {
      setFriendStatus((e as Error).message);
    }
  }

  async function onSave() {
    try {
      await saveBackupFile(makeBackup(ticks, settings));
      markBackedUp();
      setStatus(`Backup saved with ${count} ${count === 1 ? 'pub' : 'pubs'}.`);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setStatus((e as Error).message);
    }
  }

  async function onSavePicture() {
    try {
      const date = today();
      await saveQrCard(await makeQrCard(encodeTicks(ticks), count, date), date);
      markBackedUp();
      setStatus(`Backup picture saved with ${count} ${count === 1 ? 'pub' : 'pubs'}.`);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setStatus((e as Error).message);
    }
  }

  async function onRestorePicture() {
    try {
      const restored = decodeTicks(await pickQrImage(), PUBS.map((p) => p.id));
      restore(makeBackup(restored, settings));
      const n = Object.keys(restored).length;
      setStatus(`Restored ${n} ${n === 1 ? 'pub' : 'pubs'} from the picture. Nothing was removed.`);
    } catch (e) {
      setStatus((e as Error).message);
    }
  }

  async function onRestore() {
    try {
      const backup = readBackup(await pickBackupFile());
      restore(backup);
      setStatus(`Restored ${Object.keys(backup.ticks).length} pubs. Nothing was removed.`);
    } catch (e) {
      setStatus((e as Error).message);
    }
  }

  return (
    <Screen title="You" subtitle={`${count} ${count === 1 ? 'pub' : 'pubs'} visited`}>
      {Platform.OS === 'web' && !standalone ? (
        <Section title="Install">
          <ThemedText>
            Add Cardiff Pubs to your home screen. It opens like an app, works offline, and keeps
            your ticks safe.
          </ThemedText>
          {installable ? (
            <Button
              kind="primary"
              label="Install app"
              onPress={promptInstall}
            />
          ) : isIOS() ? (
            <ThemedText themeColor="textSecondary">
              In Safari, tap Share, then Add to Home Screen. On iPhone this also stops Safari
              clearing your ticks after 7 days away.
            </ThemedText>
          ) : (
            <ThemedText themeColor="textSecondary">
              Use your browser menu and choose Install app or Add to Home screen.
            </ThemedText>
          )}
        </Section>
      ) : null}

      <Section title="Appearance">
        <View role="group" aria-label="Theme" style={styles.chips}>
          {THEMES.map(([value, label]) => (
            <Chip key={value} label={label} selected={themePref === value} onPress={() => setThemePref(value)} />
          ))}
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          System follows your phone&apos;s setting. The map switches with it.
        </ThemedText>
      </Section>

      <Section title="Counting">
        <View style={styles.row}>
          <View style={{ flex: 1, gap: 2 }}>
            <ThemedText type="defaultBold" nativeID="student-label">
              Student mode
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Also count bars only students can walk into, like union bars. Your ticks are kept
              when you switch it off.
            </ThemedText>
          </View>
          <Switch
            value={settings.studentMode}
            onValueChange={setStudentMode}
            aria-labelledby="student-label"
            trackColor={{ true: theme.brand, false: theme.border }}
            thumbColor="#FFFFFF"
          />
        </View>
      </Section>

      <Section title="Friends">
        <ThemedText themeColor="textSecondary">
          Share your progress with a link or a QR picture. Friends who open it see your ticks next to
          theirs. No account: the ticks travel inside the link, and you share again to update them.
        </ThemedText>
        <TextInput
          value={myName}
          onChangeText={setName}
          onBlur={() => setMyName(myName)}
          placeholder="Your name"
          placeholderTextColor={theme.textSecondary}
          aria-label="Your name, shown to friends"
          maxLength={MAX_NAME}
          autoComplete="given-name"
          enterKeyHint="done"
          style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.border }]}
        />
        <Button kind="primary" label="Share my friend link" onPress={onShareLink} />
        <Button label="Save my friend picture" onPress={onFriendPicture} />
        <Button
          label="Add a friend from a picture"
          onPress={onAddFromPicture}
          accessibilityHint="Pick a friend's QR picture or a photo of it."
        />
        {friends.map((f) => (
          <View key={f.id} style={styles.friendRow}>
            <View style={{ flex: 1 }}>
              <ThemedText type="defaultBold">{f.name}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {Object.keys(f.ticks).length} pubs · updated {ago(f.updated)}
              </ThemedText>
            </View>
            <Pressable
              role="button"
              aria-label={`Remove ${f.name}`}
              onPress={() => removeFriend(f.id)}
              style={[styles.remove, { borderColor: theme.border }]}>
              <ThemedText type="small">Remove</ThemedText>
            </Pressable>
          </View>
        ))}
        <ThemedText type="small" role="status" aria-live="polite">
          {friendStatus ?? ''}
        </ThemedText>
      </Section>

      <Section title="Backup">
        <ThemedText themeColor="textSecondary">
          Your ticks live only on this phone. No account, nothing uploaded. Save a backup picture
          now and then: it says how many pubs you&apos;ve saved, with a QR code under it. Keep it in
          your photos, and restore by picking it, or a photo of it, on any phone.
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Last backup: {lastBackup ? ago(lastBackup) : 'never'}
        </ThemedText>
        <Button kind="primary" label="Save backup picture" onPress={onSavePicture} />
        <Button
          label="Restore from picture"
          onPress={onRestorePicture}
          accessibilityHint="Pick the backup picture or take a photo of its QR code. Adds ticks; nothing is removed."
        />
        <Button label="Save backup file" onPress={onSave} />
        <Button label="Restore backup file" onPress={onRestore} accessibilityHint="Adds ticks from a backup file. Nothing is removed." />
        {/* Always mounted so screen readers announce each new message. */}
        <ThemedText type="small" role="status" aria-live="polite">
          {status ?? ''}
        </ThemedText>
      </Section>

      <Section title="Drink responsibly">
        <ThemedText themeColor="textSecondary">
          This app counts pubs, never drinks. There is no prize for speed: take your time.
        </ThemedText>
        <ExternalLink href="https://www.drinkaware.co.uk/">
          <ThemedText type="defaultBold" style={{ color: theme.brand }}>
            Drinkaware ›
          </ThemedText>
        </ExternalLink>
      </Section>

      <Section title="About">
        <ThemedText type="small" themeColor="textSecondary">
          Pub data © OpenStreetMap contributors, available under the Open Database Licence. Map
          tiles from OpenFreeMap. Licensed premises data from the Food Standards Agency under the
          Open Government Licence. Each place is checked against our pub rules: anyone can walk in,
          you order at the bar, and beer on tap is the main event. Chain logos come from Wikimedia
          Commons, only where the file is public domain or freely licensed; they belong to their
          owners and do not mean the app is endorsed by them.
        </ThemedText>
        <ExternalLink href="https://www.openstreetmap.org/copyright">
          <ThemedText type="small" style={{ color: theme.brand }}>
            OpenStreetMap copyright ›
          </ThemedText>
        </ExternalLink>
      </Section>
    </Screen>
  );
}

const THEMES = [
  ['system', 'System'],
  ['light', 'Light'],
  ['dark', 'Dark'],
] as const;

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  input: { minHeight: 48, borderRadius: Radius.medium, borderWidth: 1, paddingHorizontal: Spacing.three, fontSize: 16 },
  friendRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  remove: { minHeight: 44, minWidth: 44, paddingHorizontal: Spacing.three, borderRadius: Radius.medium, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
