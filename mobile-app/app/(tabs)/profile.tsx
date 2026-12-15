import { View, Text, ScrollView, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { LogOut } from 'lucide-react-native';
import { useAuth } from '../../src/auth/AuthContext';
import { showToast } from '../../src/utils/toast-config';
import { ESPACE_BARRE } from '../../src/components/navigation/BarreOnglets';

function Info({ libelle, valeur, mono, derniere }: {
  libelle: string;
  valeur: string;
  mono?: boolean;
  derniere?: boolean;
}) {
  return (
    <View className={`flex-row justify-between gap-x-3 py-[11px] ${derniere ? '' : 'border-b border-[#E2E8F0]'}`}>
      <Text className="text-sm text-[#475569]">{libelle}</Text>
      <Text
        className={`flex-shrink text-right text-sm text-[#1E293B] ${mono ? 'font-mono' : 'font-medium'}`}
        // Deux lignes : l'identifiant unique dépasse souvent 40 caractères.
        numberOfLines={2}
        selectable
      >
        {valeur}
      </Text>
    </View>
  );
}

export default function ProfileTab() {
  const { user, logout } = useAuth();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();

  async function handleLogout() {
    try {
      await logout();
      // Téléphone partagé : l'étudiant suivant ne doit pas voir, même un
      // instant, les statistiques ou l'historique du précédent.
      queryClient.clear();
      router.replace('/login');
    } catch {
      showToast('error', 'Erreur', 'Impossible de se déconnecter.');
    }
  }

  const nomComplet = [user?.prenom, user?.nom ?? user?.name].filter(Boolean).join(' ') || 'Étudiant';
  const initiales =
    [user?.prenom, user?.nom ?? user?.name]
      .filter(Boolean)
      .map((m) => String(m).trim().charAt(0).toUpperCase())
      .join('')
      .slice(0, 2) || 'É';
  const version = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <ScrollView
      className="flex-1 bg-[#F4F7F9]"
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: ESPACE_BARRE, gap: 14 }}
    >
      <View className="items-center gap-y-2">
        <View className="h-20 w-20 items-center justify-center rounded-full bg-[#003366]">
          <Text className="font-headline text-[26px] font-bold text-white">{initiales}</Text>
        </View>
        <Text className="mt-1 text-center font-headline text-2xl font-bold text-[#011549]">{nomComplet}</Text>
        <View className="flex-row gap-x-2">
          <View className="rounded-full bg-[#E3ECF7] px-3 py-[5px]">
            <Text className="text-xs font-semibold text-[#003366]">Étudiant</Text>
          </View>
          {user?.est_responsable && (
            <View className="rounded-full bg-[#FFF4CE] px-3 py-[5px]">
              <Text className="text-xs font-semibold text-[#4A3C00]">Responsable</Text>
            </View>
          )}
        </View>
      </View>

      <View className="rounded-3xl bg-white px-4 py-1.5" style={{ elevation: 1 }}>
        <Text className="mb-0.5 mt-2.5 text-[13px] font-semibold uppercase tracking-wide text-[#475569]">
          Mes informations
        </Text>
        <Info libelle="E-mail" valeur={user?.email ?? '—'} />
        <Info libelle="Matricule" valeur={user?.matricule ?? '—'} mono />
        <Info libelle="Identifiant" valeur={user?.identifiant_unique ?? '—'} mono derniere />
      </View>

      <Pressable
        onPress={handleLogout}
        accessibilityRole="button"
        className="h-[52px] flex-row items-center justify-center gap-x-2 rounded-full border-[1.5px] border-[#F3B1B8] bg-white active:bg-[#FFF1F2]"
      >
        <LogOut size={18} color="#B00020" />
        <Text className="text-[15px] font-semibold text-[#B00020]">Déconnexion</Text>
      </Pressable>

      <Text className="text-center font-mono text-[11px] text-[#64748B]">UAC Présences v{version}</Text>
    </ScrollView>
  );
}
