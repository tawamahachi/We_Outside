import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { ChevronLeft, Check, X } from 'lucide-react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useTheme } from '@/context/ThemeContext';
import { listPendingRestaurantPhotos, moderateRestaurantPhoto, type RestaurantPhoto } from '@/lib/photos';

export default function AdminPhotoModerationScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [photos, setPhotos] = useState<RestaurantPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  useEffect(() => {
    loadPhotos();
  }, []);

  async function loadPhotos() {
    setLoading(true);
    try {
      const rows = await listPendingRestaurantPhotos();
      setPhotos(rows);
    } finally {
      setLoading(false);
    }
  }

  async function handleModeration(photoId: string, status: 'approved' | 'rejected') {
    setProcessingId(photoId);
    try {
      await moderateRestaurantPhoto(photoId, status);
      await loadPhotos();
    } finally {
      setProcessingId(null);
    }
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 20, marginTop: 6 }}>
        <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 12, padding: 10, borderWidth: 1, borderColor: colors.border }}>
          <ChevronLeft size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.textPrimary, fontSize: 24, fontWeight: '800' }}>Photo Queue</Text>
          <Text style={{ color: colors.textSecondary, marginTop: 4 }}>Approve or reject uploaded photos before they show up in the app.</Text>
        </View>
      </View>

      {loading ? (
        <View style={{ alignItems: 'center', paddingVertical: 48 }}>
          <ActivityIndicator color={colors.textPrimary} />
        </View>
      ) : photos.length === 0 ? (
        <View style={{ borderWidth: 1, borderColor: colors.border, padding: 24, alignItems: 'center' }}>
          <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '700', marginBottom: 6 }}>Queue is clear</Text>
          <Text style={{ color: colors.textSecondary, textAlign: 'center' }}>No pending uploads right now.</Text>
        </View>
      ) : (
        <View style={{ gap: 16 }}>
          {photos.map((photo) => (
            <View key={photo.id} style={{ borderWidth: 1, borderColor: colors.border, padding: 14 }}>
              <Image source={{ uri: photo.image_url }} style={{ width: '100%', height: 220, marginBottom: 12 }} contentFit="cover" />
              <Text style={{ color: colors.textPrimary, fontSize: 17, fontWeight: '700' }}>
                {photo.restaurants?.name ?? 'Restaurant'}
              </Text>
              <Text style={{ color: colors.textSecondary, marginTop: 6 }}>
                {photo.kind.toUpperCase()}{photo.menu_item_name ? ` · ${photo.menu_item_name}` : ''}
              </Text>
              {photo.caption ? (
                <Text style={{ color: colors.textSecondary, marginTop: 8, lineHeight: 20 }}>
                  {photo.caption}
                </Text>
              ) : null}

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                <TouchableOpacity
                  onPress={() => handleModeration(photo.id, 'approved')}
                  disabled={processingId === photo.id}
                  style={{ flex: 1, borderWidth: 1, borderColor: colors.textPrimary, backgroundColor: colors.textPrimary, paddingVertical: 12, alignItems: 'center' }}
                >
                  {processingId === photo.id ? (
                    <ActivityIndicator color={colors.background} />
                  ) : (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Check size={14} color={colors.background} />
                      <Text style={{ color: colors.background, fontWeight: '800' }}>APPROVE</Text>
                    </View>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handleModeration(photo.id, 'rejected')}
                  disabled={processingId === photo.id}
                  style={{ flex: 1, borderWidth: 1, borderColor: '#ef4444', paddingVertical: 12, alignItems: 'center' }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <X size={14} color="#ef4444" />
                    <Text style={{ color: '#ef4444', fontWeight: '800' }}>REJECT</Text>
                  </View>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}
