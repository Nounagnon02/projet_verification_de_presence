import { View, Text, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs';
import { ChartBar, Clock, QrCode, MonitorSmartphone, User } from 'lucide-react-native';
import type { ComponentType } from 'react';

/**
 * Barre d'onglets flottante du design B : pilule marine, bouton Scanner rond
 * au centre (action principale de l'application).
 *
 * L'ordre est fixé ici plutôt que par l'ordre de déclaration des écrans :
 * Scanner reste l'onglet d'ouverture mais s'affiche au centre. Un écran dont
 * l'option href vaut null (QR du cours hors responsable) n'apparaît pas.
 */
const ORDRE = ['dashboard', 'history', 'index', 'qrcode', 'profile'] as const;

const ICONES: Record<string, ComponentType<{ size?: number; color?: string; strokeWidth?: number }>> = {
  dashboard: ChartBar,
  history: Clock,
  index: QrCode,
  qrcode: MonitorSmartphone,
  profile: User,
};

const LIBELLES: Record<string, string> = {
  dashboard: 'Stats',
  history: 'Historique',
  index: 'Scanner',
  qrcode: 'QR cours',
  profile: 'Profil',
};

/** Hauteur réservée en bas des écrans pour ne pas passer sous la barre. */
export const ESPACE_BARRE = 120;

export function BarreOnglets({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const ongletActif = state.routes[state.index]?.name;
  // Fond de l'écran derrière le bouton central : sombre sur le scanner.
  const fondEcran = ongletActif === 'index' ? '#0B1220' : '#F4F7F9';

  const routes = ORDRE.map((nom) => state.routes.find((r) => r.name === nom)).filter(
    (r): r is (typeof state.routes)[number] => {
      if (!r) return false;
      const options = descriptors[r.key]?.options as { href?: unknown } | undefined;
      return options?.href !== null;
    },
  );

  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 16, right: 16, bottom: Math.max(insets.bottom, 12) + 8 }}
    >
      <View
        className="h-[68px] flex-row items-center rounded-full bg-[#003366]"
        style={{ elevation: 12, shadowColor: '#011549', shadowOpacity: 0.3, shadowRadius: 15, shadowOffset: { width: 0, height: 10 } }}
      >
        {routes.map((route) => {
          const actif = route.name === ongletActif;
          const Icone = ICONES[route.name] ?? QrCode;
          const libelle = LIBELLES[route.name] ?? route.name;

          const aller = () => {
            const evenement = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!actif && !evenement.defaultPrevented) navigation.navigate(route.name);
          };

          if (route.name === 'index') {
            return (
              <View key={route.key} className="flex-1 items-center">
                <Pressable
                  onPress={aller}
                  accessibilityRole="tab"
                  accessibilityLabel="Scanner"
                  accessibilityState={{ selected: actif }}
                  className="-mt-[30px] h-16 w-16 items-center justify-center rounded-full border-4 bg-[#008751]"
                  style={{ borderColor: actif ? '#FCD116' : fondEcran }}
                >
                  <Icone size={26} color="#ffffff" strokeWidth={2.2} />
                </Pressable>
              </View>
            );
          }

          return (
            <Pressable
              key={route.key}
              onPress={aller}
              accessibilityRole="tab"
              accessibilityLabel={libelle}
              accessibilityState={{ selected: actif }}
              className="flex-1 items-center gap-y-[3px]"
            >
              <Icone size={22} color={actif ? '#ffffff' : '#9FB3CC'} />
              <Text className={`text-[10px] ${actif ? 'font-semibold text-white' : 'font-medium text-[#9FB3CC]'}`}>
                {libelle}
              </Text>
              <View className={`h-1 w-1 rounded-full ${actif ? 'bg-[#FCD116]' : 'bg-transparent'}`} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
