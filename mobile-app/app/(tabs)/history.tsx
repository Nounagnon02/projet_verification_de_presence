import { View, Text, SectionList, RefreshControl, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Clock } from 'lucide-react-native';
import apiClient from '../../src/api/client';
import type { Presence } from '../../src/types';
import { ESPACE_BARRE } from '../../src/components/navigation/BarreOnglets';

const STATUTS: Record<Presence['statut'], { libelle: string; fond: string; texte: string }> = {
  valide: { libelle: 'Validé', fond: '#E6F6EF', texte: '#006D43' },
  rejete: { libelle: 'Rejeté', fond: '#FFDAD6', texte: '#93000A' },
  suspect: { libelle: 'Suspect', fond: '#FFF4CE', texte: '#4A3C00' },
  en_attente: { libelle: 'En attente', fond: '#E2E8F0', texte: '#334155' },
  invalide: { libelle: 'Invalide', fond: '#FFDAD6', texte: '#93000A' },
};

/** Lundi 00:00 de la semaine de la date donnée. */
function debutSemaine(d: Date): Date {
  const l = new Date(d);
  l.setHours(0, 0, 0, 0);
  l.setDate(l.getDate() - ((l.getDay() + 6) % 7));
  return l;
}

function titreSemaine(lundi: Date): string {
  const cetteSemaine = debutSemaine(new Date()).getTime();
  const semaine = 7 * 24 * 3600 * 1000;
  if (lundi.getTime() === cetteSemaine) return 'Cette semaine';
  if (lundi.getTime() === cetteSemaine - semaine) return 'Semaine dernière';
  return `Semaine du ${lundi.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`;
}

function grouperParSemaine(presences: Presence[]) {
  const groupes = new Map<number, Presence[]>();
  const triees = [...presences].sort(
    (a, b) => new Date(b.heure_scan).getTime() - new Date(a.heure_scan).getTime(),
  );
  for (const p of triees) {
    const cle = debutSemaine(new Date(p.heure_scan)).getTime();
    groupes.set(cle, [...(groupes.get(cle) ?? []), p]);
  }
  return [...groupes.entries()].map(([cle, data]) => ({ title: titreSemaine(new Date(cle)), data }));
}

function Ligne({ presence }: { presence: Presence }) {
  const date = new Date(presence.heure_scan);
  const s = STATUTS[presence.statut] ?? STATUTS.en_attente;
  const jour = date.toLocaleDateString('fr-FR', { weekday: 'long' });
  const heure = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

  return (
    <View className="mb-2.5 flex-row items-center gap-x-3 rounded-[20px] bg-white p-3.5" style={{ elevation: 1 }}>
      <View className="h-11 w-11 items-center justify-center rounded-full" style={{ backgroundColor: s.fond }}>
        <Text className="font-headline text-[15px] font-bold" style={{ color: s.texte }}>
          {date.getDate()}
        </Text>
      </View>
      <View className="min-w-0 flex-1">
        <Text className="text-[15px] font-semibold text-[#1E293B]" numberOfLines={1}>
          {presence.evenement?.ec?.intitule ??
            presence.evenement?.titre ??
            presence.evenement?.nom ??
            'Cours'}
        </Text>
        <Text className="mt-0.5 text-[13px] text-[#475569]">
          {jour.charAt(0).toUpperCase() + jour.slice(1)} · {heure}
        </Text>
      </View>
      <View className="rounded-full px-2.5 py-[5px]" style={{ backgroundColor: s.fond }}>
        <Text className="text-xs font-semibold" style={{ color: s.texte }}>
          {s.libelle}
        </Text>
      </View>
    </View>
  );
}

export default function HistoryTab() {
  const insets = useSafeAreaInsets();
  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ['my-presences'],
    queryFn: async () => {
      const { data: body } = await apiClient.get('/presence/my-history');
      // Laravel paginator : { data: [...], current_page, ... }
      return ((body as Record<string, unknown>).data ?? body ?? []) as Presence[];
    },
    staleTime: 30 * 1000,
  });

  const sections = grouperParSemaine(Array.isArray(data) ? data : []);

  return (
    <SectionList
      className="flex-1 bg-[#F4F7F9]"
      sections={sections}
      keyExtractor={(item) => String(item.id)}
      stickySectionHeadersEnabled={false}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}
      contentContainerStyle={{ paddingTop: insets.top + 24, paddingHorizontal: 20, paddingBottom: ESPACE_BARRE, flexGrow: 1 }}
      ListHeaderComponent={
        <Text className="mb-3.5 font-headline text-[26px] font-bold text-[#011549]">Historique</Text>
      }
      renderSectionHeader={({ section }) => (
        <Text className="mb-2.5 mt-1 text-[13px] font-semibold uppercase tracking-wide text-[#475569]">
          {section.title}
        </Text>
      )}
      renderItem={({ item }) => <Ligne presence={item} />}
      ListEmptyComponent={
        isLoading ? (
          <View className="items-center py-16">
            <ActivityIndicator size="large" color="#003366" />
          </View>
        ) : (
          <View className="flex-1 items-center justify-center px-6 py-16">
            <Clock size={48} color="#64748B" />
            <Text className="mt-4 text-center text-base text-[#475569]">
              Aucun scan enregistré.{'\n'}Scannez un QR code pour valider votre première présence.
            </Text>
          </View>
        )
      }
    />
  );
}
