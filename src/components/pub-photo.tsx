import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { ExternalLink } from '@/components/external-link';
import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
import photos from '@/data/photos.json';
import { BASE_URL } from '@/lib/base';

type Photo = { title: string; page: string; artist: string; license: string; licenseUrl: string };

/** A freely licensed photo of the pub from Wikimedia Commons, credited underneath. */
export function PubPhoto({ pubId, height = 180 }: { pubId: string; height?: number }) {
  const photo = (photos as Record<string, Photo>)[pubId];
  if (!photo) return null;
  return (
    <View style={styles.wrap}>
      <Image
        source={{ uri: `${BASE_URL}/photos/${pubId}.jpg` }}
        style={[styles.image, { height }]}
        contentFit="cover"
        transition={0}
        accessibilityLabel={`Outside ${photo.title.replace(/\.(jpe?g|png)$/i, '')}`}
      />
      <ExternalLink href={photo.page as never}>
        <ThemedText type="small" themeColor="textSecondary">
          Photo: {photo.artist}, {photo.license}, via Wikimedia Commons
        </ThemedText>
      </ExternalLink>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 4 },
  image: { width: '100%', borderRadius: Radius.medium },
});
