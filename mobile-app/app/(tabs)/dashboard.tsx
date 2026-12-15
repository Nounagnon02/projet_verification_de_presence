import { View, Text, ScrollView, RefreshControl, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../src/auth/AuthContext';
import apiClient from '../../src/api/client';
import { ESPACE_BARRE } from '../../src/components/navigation/BarreOnglets';

interface StudentStats {
  total: number;
  validees: number;
  rejetees: number;
  en_attente: number;
  taux_validation: number;
}

function Tuile({ valeur, libelle, fond, couleur, texte }: {
  valeur: number | string;
  libelle: string;
  fond: string;
  couleur: string;
  texte: string;
}) {
  return (
    <View className="flex-1 rounded-[20px] p-4" style={{ backgroundColor: fond, elevation: fond === '#FFFFFF' ? 1 : 0 }}>
      <Text className="font-headline text-[28px] font-bold" style={{ color: couleur }}>
        {valeur}
      </Text>
      <Text className="text-sm" style={{ color: texte }}>
        {libelle}
      </Text>
    </View>
  );
}

export default function DashboardTab() {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();

  const { data: stats, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ['my-stats'],
    queryFn: async () => {
      const { data: body } = await apiClient.get('/presence/my-stats');
      return (body as { success: boolean; data: StudentStats }).data;
    },
    staleTime: 30 * 1000,
  });

  const taux = Math.max(0, Math.min(Math.round(stats?.taux_validation ?? 0), 100));
  const prenom = user?.prenom ?? user?.name ?? 'Étudiant';

  return (
    <ScrollView
      className="flex-1 bg-[#F4F7F9]"
      contentContainerStyle={{ paddingTop: insets.top + 24, paddingHorizontal: 20, paddingBottom: ESPACE_BARRE, gap: 18 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}
    >
      <View>
        <Text className="text-sm text-[#475569]">Bonjour, {prenom}</Text>
        <Text className="mt-0.5 font-headline text-[26px] font-bold text-[#011549]">Mes statistiques</Text>
      </View>

      {isLoading ? (
        <View className="items-center py-16">
          <ActivityIndicator size="large" color="#003366" />
        </View>
      ) : (
        <>
          <View className="gap-y-3.5 rounded-[28px] bg-[#003366] p-[22px]">
            <Text className="text-sm text-[#C7D5EA]">Taux de validation</Text>
            <Text className="font-headline text-[56px] font-bold leading-[60px] text-white">
              {stats ? `${taux} %` : '--'}
            </Text>
            <View className="h-2.5 overflow-hidden rounded-full bg-[#1A4B82]">
              <View className="h-full rounded-full bg-[#10B981]" style={{ width: `${taux}%` }} />
            </View>
            <Text className="text-sm text-[#C7D5EA]">
              {stats
                ? `${stats.validees} présence${stats.validees > 1 ? 's' : ''} validée${stats.validees > 1 ? 's' : ''} sur ${stats.total} scan${stats.total > 1 ? 's' : ''}`
                : 'Statistiques indisponibles. Tirez pour réessayer.'}
            </Text>
          </View>

          <View className="gap-y-2.5">
            <View className="flex-row gap-x-2.5">
              <Tuile valeur={stats?.total ?? '--'} libelle="Scans au total" fond="#FFFFFF" couleur="#011549" texte="#475569" />
              <Tuile valeur={stats?.validees ?? '--'} libelle="Validées" fond="#E6F6EF" couleur="#006D43" texte="#002B19" />
            </View>
            <View className="flex-row gap-x-2.5">
              <Tuile valeur={stats?.rejetees ?? '--'} libelle="Rejetées" fond="#FFDAD6" couleur="#93000A" texte="#93000A" />
              <Tuile valeur={stats?.en_attente ?? '--'} libelle="En attente" fond="#FFF4CE" couleur="#4A3C00" texte="#4A3C00" />
            </View>
          </View>
        </>
      )}
    </ScrollView>
  );
}
