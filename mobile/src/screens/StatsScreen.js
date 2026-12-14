import { useInitialLoad } from '../hooks/useInitialLoad';
import { garmentImage } from '../demo';
import React, { useState, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Image,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { getWearHistory, todayLocal } from '../services/supabase';
import { computeWardrobeStats } from '../services/stats';
import { CATEGORY_LABELS } from '../theme';

// Gardırop istatistikleri. Geçmiş sekmesinde "İstatistik" bölümü olarak gösterilir.
// props: clothes (gardıroptaki kıyafetler)
export default function StatsScreen({ clothes = [] }) {
  const [wears, setWears] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setWears(await getWearHistory(1000));
      setError(null);
    } catch {
      setError('Giyim geçmişi alınamadı. İnterneti kontrol edip aşağı çekerek yenile.');
    }
  }, []);

  useInitialLoad(() => load().finally(() => setLoading(false)));

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#221C26" />
      </View>
    );
  }

  const s = computeWardrobeStats(clothes, wears);
  const maxCategory = Math.max(1, ...Object.values(s.byCategory));

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {error && <Text style={styles.error}>{error}</Text>}

      <View style={styles.tileRow}>
        <Tile value={s.totalItems} label="Parça" />
        <Tile value={s.wearsLast30} label="Son 30 günde giyim" />
        <Tile value={`%${Math.round(s.notWorn30Ratio * 100)}`} label="30 gündür giyilmeyen" />
      </View>

      {wears.some((w) => w.worn_on === todayLocal()) && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Bugün giydiklerin</Text>
          {wears
            .filter((w) => w.worn_on === todayLocal())
            .map((w) => (
              <View key={w.id} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingTop: 6 }}>
                {(w.outfits?.item_ids || [])
                  .map((id) => clothes.find((c) => c.id === id))
                  .filter(Boolean)
                  .map((c) => (
                    <Image
                      key={c.id}
                      source={garmentImage(c)}
                      accessibilityLabel={c.subcategory}
                      resizeMode="contain"
                      style={{ width: 44, height: 50 }}
                    />
                  ))}
              </View>
            ))}
        </View>
      )}
      {s.totalWearDays === 0 ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Henüz veri yok</Text>
          <Text style={styles.muted}>
            “Bugün giydim” dediğinde en sık kullandığın parçaları burada görebilirsin.
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>En çok giydiklerin</Text>
            {s.mostWorn.map(({ cloth, count }) => (
              <View key={cloth.id} style={styles.itemRow}>
                <Image source={garmentImage(cloth)} style={styles.thumb} resizeMode="contain" />
                <Text style={styles.itemName} numberOfLines={1}>
                  {cloth.subcategory || CATEGORY_LABELS[cloth.category]}
                </Text>
                <Text style={styles.itemCount}>{count} kez</Text>
              </View>
            ))}
          </View>

          {s.topColor && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>En çok tercih ettiğin renk</Text>
              <Text style={styles.bigText}>{s.topColor.name}</Text>
            </View>
          )}
        </>
      )}

      {s.notWorn30.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>30 gündür giymediklerin ({s.notWorn30.length})</Text>
          <Text style={styles.muted}>Son 30 günde eklenenler sayılmaz.</Text>
          <View style={styles.thumbGrid}>
            {s.notWorn30.slice(0, 12).map((c) => (
              <Image key={c.id} source={garmentImage(c)} style={styles.gridThumb} resizeMode="contain" />
            ))}
          </View>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Kategorilere göre</Text>
        {Object.entries(s.byCategory).map(([cat, count]) => (
          <View key={cat} style={styles.barRow}>
            <Text style={styles.barLabel}>{CATEGORY_LABELS[cat] || cat}</Text>
            <View style={styles.barTrack}>
              <View style={[styles.barFill, { width: `${(count / maxCategory) * 100}%` }]} />
            </View>
            <Text style={styles.barValue}>{count}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const Tile = ({ value, label }) => (
  <View style={styles.tile}>
    <Text style={styles.tileValue}>{value}</Text>
    <Text style={styles.tileLabel}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  content: { padding: 16, paddingBottom: 32 },
  error: {
    color: '#B45309',
    backgroundColor: '#FEF3C7',
    padding: 10,
    borderRadius: 14,
    marginBottom: 12,
    fontSize: 13,
  },
  tileRow: { flexDirection: 'row', marginBottom: 12 },
  tile: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#ECE8ED',
    paddingVertical: 14,
    paddingHorizontal: 8,
    marginHorizontal: 4,
    alignItems: 'center',
  },
  tileValue: { fontSize: 22, fontWeight: '800', color: '#221C26' },
  tileLabel: { fontSize: 11, color: '#68606B', marginTop: 4, textAlign: 'center' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#ECE8ED',
    padding: 16,
    marginBottom: 12,
  },
  cardTitle: { fontSize: 15, fontWeight: '700', color: '#111012', marginBottom: 10 },
  muted: { fontSize: 13, color: '#68606B', lineHeight: 18 },
  bigText: { fontSize: 20, fontWeight: '700', color: '#111012' },
  itemRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  thumb: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#F1F0F1', marginRight: 10 },
  itemName: { flex: 1, fontSize: 14, color: '#111012' },
  itemCount: { fontSize: 13, fontWeight: '700', color: '#221C26' },
  thumbGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 },
  gridThumb: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: '#F1F0F1',
    marginRight: 8,
    marginBottom: 8,
  },
  barRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  barLabel: { width: 84, fontSize: 13, color: '#373039' },
  barTrack: {
    flex: 1,
    height: 10,
    backgroundColor: '#F9E9FD',
    borderRadius: 5,
    overflow: 'hidden',
    marginHorizontal: 8,
  },
  barFill: { height: 10, backgroundColor: '#221C26', borderRadius: 5 },
  barValue: { width: 24, fontSize: 13, color: '#373039', textAlign: 'right' },
});
