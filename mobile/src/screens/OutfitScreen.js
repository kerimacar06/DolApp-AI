import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
} from 'react-native';
import {
  CloudSun,
  Bookmark,
  Ruler,
  RefreshCw,
  Check,
  CalendarPlus,
  X,
  ThumbsUp,
  ThumbsDown,
  ChevronDown,
} from 'lucide-react-native';
import { Round, display, ink, lilac } from '../components/StyleKit';
import Avatar from '../avatar/Avatar';
import LookStudio from '../components/LookStudio';
import PlanOutfitModal from '../components/PlanOutfitModal';
import { todayLocal, getPlanForDate } from '../services/supabase';

export default function OutfitScreen(props) {
  const {
    weather,
    profile,
    editProfile,
    loadingWeather,
    onRetryWeather,
    recommendedOutfit: look,
    loadingOutfit,
    clothes,
    actionLoading,
    isConfigured,
    isOutfitFavorite,
    wornToday,
    onGenerateOutfit,
    onToggleWornToday,
    onToggleFavorite,
    onNavigateToAdd,
    ensureOutfitSaved,
    onLoadPlannedOutfit,
    onFeedback,
    outfitFeedback,
    explanationUpdating,
  } = props;
  const [details, setDetails] = useState(false),
    [plan, setPlan] = useState(false),
    [scheduled, setScheduled] = useState(null);
  useEffect(() => {
    if (isConfigured)
      getPlanForDate(todayLocal())
        .then(setScheduled)
        .catch(() => {});
  }, [isConfigured, plan]);
  const items = look?.selectedItems || [];
  const busy = actionLoading || loadingOutfit;
  return (
    <View style={s.page}>
      <View style={s.row}>
        <View style={{ flex: 1 }}>
          <Text style={[display, { fontSize: 29 }]}>Kombinim</Text>
          <TouchableOpacity
            style={{ flexDirection: 'row', gap: 5, alignItems: 'center', paddingVertical: 5 }}
            onPress={() => setDetails(true)}
          >
            <CloudSun size={17} color={ink} />
            <Text style={s.small}>
              {weather
                ? weather.temperature + '° · ' + weather.label
                : loadingWeather
                  ? 'Hava yükleniyor'
                  : 'Hava durumu'}{' '}
            </Text>
            <ChevronDown size={15} color={ink} />
          </TouchableOpacity>
        </View>
        <Round icon={Ruler} label="Ölçülerim" onPress={editProfile} />
        <Round
          icon={Bookmark}
          label={isOutfitFavorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}
          active={isOutfitFavorite}
          onPress={() => !busy && items.length && onToggleFavorite()}
        />
      </View>
      {scheduled && scheduled.outfit_id !== props.savedOutfitId && (
        <TouchableOpacity onPress={() => onLoadPlannedOutfit(scheduled)}>
          <Text>Bugünkü planımı aç →</Text>
        </TouchableOpacity>
      )}
      {loadingOutfit || (!look && (loadingWeather || props.loadingClothes)) ? (
        <View style={{ flex: 1, paddingVertical: 22, gap: 10 }}>
          <Avatar profile={profile} items={items} />
          <ActivityIndicator color={ink} />
          <Text style={{ textAlign: 'center' }}>Kombinin hazırlanıyor</Text>
        </View>
      ) : look ? (
        <LookStudio {...props} items={items} profile={profile} />
      ) : (
        <View style={s.center}>
          <Text style={[display, { fontSize: 25 }]}>Gardırobuna parça ekle</Text>
          <TouchableOpacity onPress={onNavigateToAdd} style={s.wear}>
            <Text>İlk kıyafetimi ekle</Text>
          </TouchableOpacity>
        </View>
      )}
      {look && (
        <View style={[s.row, { paddingTop: 10 }]}>
          <TouchableOpacity
            style={s.refresh}
            disabled={busy || !clothes.length}
            onPress={onGenerateOutfit}
            accessibilityLabel="Yeniden öner"
          >
            <RefreshCw color={ink} size={20} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[s.wear, { flex: 1, backgroundColor: wornToday ? ink : lilac }]}
            disabled={busy || !items.length}
            onPress={onToggleWornToday}
          >
            <Check color={wornToday ? 'white' : ink} size={18} />
            <Text style={{ fontWeight: '700', color: wornToday ? 'white' : ink }}>
              {wornToday ? 'Bugün giyildi' : 'Bugün giydim'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.refresh} onPress={() => setDetails(true)}>
            <Text style={{ fontSize: 12, fontWeight: '600' }}>
              {look.source === 'ai' ? 'AI önerisi' : 'Detay'}
            </Text>
          </TouchableOpacity>
        </View>
      )}
      <Modal transparent animationType="slide" visible={details} onRequestClose={() => setDetails(false)}>
        <View style={s.overlay}>
          <View style={s.panel}>
            <ScrollView contentContainerStyle={{ gap: 14 }}>
              <View style={s.row}>
                <Text style={[display, { fontSize: 26, flex: 1 }]}>{look?.title || 'Bugün'}</Text>
                <Round icon={X} label="Kapat" onPress={() => setDetails(false)} />
              </View>
              <Text style={s.small}>
                {look?.source === 'ai'
                  ? 'Gemini önerisi'
                  : look?.isEdited
                    ? 'Senin seçimin'
                    : 'Yerel öneri'}{' '}
                · 3D görünüm yaklaşık bir önizlemedir.
              </Text>
              <TouchableOpacity onPress={onRetryWeather}>
                <Text style={{ fontWeight: '700' }}>
                  {weather
                    ? weather.city + ' · ' + weather.temperature + '° · ' + weather.label
                    : 'Hava durumunu yenile'}{' '}
                  ↻
                </Text>
              </TouchableOpacity>
              {!!weather?.laterToday?.summary && <Text>{weather.laterToday.summary}</Text>}
              {explanationUpdating ? (
                <ActivityIndicator />
              ) : (
                [look?.weather_reasoning, look?.color_reasoning, look?.styling_tips]
                  .filter(Boolean)
                  .map((v, i) => (
                    <Text style={{ lineHeight: 21, color: '#504654' }} key={i}>
                      {v}
                    </Text>
                  ))
              )}
              {look && (
                <View style={s.row}>
                  <Round
                    icon={ThumbsUp}
                    label="Beğendim"
                    active={outfitFeedback === 'liked'}
                    onPress={() => onFeedback('liked')}
                  />
                  <Round
                    icon={ThumbsDown}
                    label="Beğenmedim"
                    active={outfitFeedback === 'disliked'}
                    onPress={() => onFeedback('disliked')}
                  />
                  {isConfigured && (
                    <TouchableOpacity
                      style={[s.wear, { flex: 1 }]}
                      onPress={() => {
                        setDetails(false);
                        setTimeout(() => setPlan(true), 400);
                      }}
                    >
                      <CalendarPlus size={18} color={ink} />
                      <Text>Planla</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
      {plan && (
        <PlanOutfitModal
          visible
          onClose={() => setPlan(false)}
          outfit={look}
          clothes={clothes}
          ensureOutfitSaved={ensureOutfitSaved}
          coords={weather?.latitude != null ? weather : null}
        />
      )}
    </View>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: 14, paddingTop: 5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  small: { fontSize: 13, color: '#574F5A' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 15 },
  wear: {
    borderRadius: 30,
    height: 49,
    backgroundColor: lilac,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 14,
  },
  refresh: {
    height: 49,
    minWidth: 50,
    paddingHorizontal: 12,
    backgroundColor: 'white',
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlay: { flex: 1, backgroundColor: '#0005', justifyContent: 'flex-end' },
  panel: {
    maxHeight: '78%',
    backgroundColor: 'white',
    padding: 24,
    paddingBottom: 42,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
  },
});
