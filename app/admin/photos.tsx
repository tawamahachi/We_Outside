import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Check, ImageOff, X } from 'lucide-react-native';
import { Image } from 'expo-image';
import { useTheme } from '@/context/ThemeContext';
import { serif, sans, RADIUS } from '@/lib/design';
import { AdminCard, AdminColumn, Badge, Btn, EmptyState, LoadingState, PageHeader, useAdminTheme } from '@/components/admin/ui';
import { listPendingRestaurantPhotos, moderateRestaurantPhoto, type RestaurantPhoto } from '@/lib/photos';

export default function AdminPhotoModerationScreen() {
  const { colors } = useTheme();
  const admin = useAdminTheme();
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

  if (loading) return <LoadingState label="Loading photo queue…" />;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
      <AdminColumn>
        <PageHeader
          title="Photo queue"
          subtitle="Approve or reject uploaded photos before they show up in the app."
        />

        {photos.length === 0 ? (
          <AdminCard>
            <EmptyState
              icon={<ImageOff size={36} color={colors.textSemi} />}
              title="Queue is clear"
              message="No pending uploads right now."
            />
          </AdminCard>
        ) : (
          <View style={{ gap: 16 }}>
            {photos.map((photo) => (
              <AdminCard key={photo.id} padded={false}>
                <Image source={{ uri: photo.image_url }} style={{ width: '100%', height: 220 }} contentFit="cover" />
                <View style={{ padding: 16 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <Text style={{ fontFamily: serif, color: colors.textPrimary, fontSize: 18, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                      {photo.restaurants?.name ?? 'Restaurant'}
                    </Text>
                    <Badge label={photo.kind} tone="green" />
                  </View>
                  {photo.menu_item_name ? (
                    <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 13, marginTop: 5 }}>
                      {photo.menu_item_name}
                    </Text>
                  ) : null}
                  {photo.caption ? (
                    <Text style={{ fontFamily: sans, color: colors.textSecondary, fontSize: 13, marginTop: 8, lineHeight: 20 }}>
                      {photo.caption}
                    </Text>
                  ) : null}

                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                    <Btn
                      label="Approve"
                      onPress={() => handleModeration(photo.id, 'approved')}
                      loading={processingId === photo.id}
                      disabled={processingId === photo.id}
                      icon={<Check size={15} color="#FBFAF5" />}
                      style={{ flex: 1, borderRadius: RADIUS.soft }}
                    />
                    <Btn
                      label="Reject"
                      kind="danger"
                      onPress={() => handleModeration(photo.id, 'rejected')}
                      disabled={processingId === photo.id}
                      icon={<X size={15} color={admin.danger} />}
                      style={{ flex: 1, borderRadius: RADIUS.soft }}
                    />
                  </View>
                </View>
              </AdminCard>
            ))}
          </View>
        )}
      </AdminColumn>
    </ScrollView>
  );
}
