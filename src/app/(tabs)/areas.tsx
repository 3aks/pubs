import type { Metadata } from 'expo-router/server';
import { Link } from "expo-router";
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { ProgressBar } from "@/components/progress-bar";
import { Screen } from "@/components/screen";
import { ThemedText } from "@/components/themed-text";
import { Radius, Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { areaProgress, cityProgress, countedPubs, type AreaProgress } from "@/lib/progress";
import { AREAS, PUBS, areaSlug } from "@/lib/pubs";
import { useFriends } from "@/state/friends";
import { useTracker } from "@/state/tracker";

export function generateMetadata(): Metadata {
  return { title: 'Areas · Cardiff Pubs' };
}

export default function AreasScreen() {
  const theme = useTheme();
  const { ticks, settings } = useTracker();
  const rows = useMemo(
    () => areaProgress(AREAS, PUBS, ticks, settings.studentMode),
    [ticks, settings.studentMode],
  );
  const city = cityProgress(rows);
  const pct = city.total ? Math.round((city.visited / city.total) * 100) : 0;
  const finished = rows.filter(
    (r) => r.total > 0 && r.visited >= r.total,
  ).length;

  return (
    <Screen
      title="Areas"
      subtitle={settings.studentMode ? "Student mode on" : undefined}
    >
      <View style={[styles.city, { backgroundColor: theme.brand }]}>
        <ThemedText
          type="smallBold"
          style={{ color: theme.onBrand, opacity: 0.85 }}
        >
          All of Cardiff
        </ThemedText>
        <ThemedText style={[styles.big, { color: theme.onBrand }]}>
          {city.visited}
          <ThemedText style={[styles.bigTotal, { color: theme.onBrand }]}>
            {" "}
            / {city.total}
          </ThemedText>
        </ThemedText>
        <ThemedText type="small" style={{ color: theme.onBrand }}>
          {pct}% of pubs · {finished} of{" "}
          {rows.filter((r) => r.total > 0).length} areas finished
        </ThemedText>
      </View>
      <View style={styles.grid}>
        {rows.map((r) => (
          <AreaTile key={r.area} row={r} />
        ))}
      </View>
    </Screen>
  );
}

function AreaTile({ row }: { row: AreaProgress }) {
  const theme = useTheme();
  const { friends } = useFriends();
  const { settings } = useTracker();
  const areaIds = countedPubs(PUBS, settings.studentMode).filter((p) => p.area === row.area).map((p) => p.id);
  const others = friends
    .map((f) => ({ name: f.name, n: areaIds.filter((id) => f.ticks[id]).length }))
    .filter((f) => f.n > 0);
  const done = row.total > 0 && row.visited >= row.total;
  return (
    <View style={styles.link}>
      <Link
        href={{
          pathname: "/area/[slug]",
          params: { slug: areaSlug(row.area) },
        }}
        asChild
      >
        <Pressable
          aria-label={`${row.area}: ${row.visited} of ${row.total} pubs visited${
            row.secretsLeft ? `, ${row.secretsLeft} secret left` : ""
          }`}
          style={{ flex: 1 }}
        >
          <View
            style={[
              styles.tile,
              {
                backgroundColor: done
                  ? theme.visitedSoft
                  : theme.backgroundElement,
                borderColor: done ? theme.visited : theme.border,
              },
            ]}
          >
            <ThemedText
              type="defaultBold"
              numberOfLines={2}
              style={{ minHeight: 44 }}
            >
              {row.area}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {row.total === 0
                ? "No pubs yet"
                : `${row.visited} / ${row.total}${done ? " · done" : ""}`}
            </ThemedText>
            <ProgressBar
              visited={row.visited}
              total={row.total}
              label={`${row.area} progress`}
              height={6}
            />
            {others.length ? (
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
                {others.map((f) => `${f.name} ${f.n}`).join(' · ')}
              </ThemedText>
            ) : null}
            {row.secretsLeft ? (
              <ThemedText type="small" style={{ color: theme.secret }}>
                {row.secretsLeft} secret{" "}
                {row.secretsLeft === 1 ? "pub" : "pubs"} left
              </ThemedText>
            ) : null}
          </View>
        </Pressable>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  city: { borderRadius: Radius.large, padding: Spacing.four, gap: Spacing.one },
  big: { fontSize: 56, lineHeight: 62, fontWeight: 800, letterSpacing: -1 },
  bigTotal: { fontSize: 28, fontWeight: 700 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  link: { flexGrow: 1, flexBasis: 150 },
  tile: {
    flex: 1,
    padding: Spacing.three,
    gap: Spacing.two,
    borderRadius: Radius.medium,
    borderWidth: 1,
  },
});
