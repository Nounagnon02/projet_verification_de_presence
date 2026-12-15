import { Tabs } from 'expo-router';
import { useAuth } from '../../src/auth/AuthContext';
import { BarreOnglets } from '../../src/components/navigation/BarreOnglets';

export default function TabLayout() {
  const { user } = useAuth();

  // L'onglet du responsable est masqué pour les autres étudiants, plutôt que
  // présent et affichant un refus.
  const estResponsable = Boolean(user?.est_responsable);

  return (
    <Tabs
      // Barre flottante du design B : l'ordre affiché (Stats, Historique,
      // Scanner au centre, QR cours, Profil) est fixé dans BarreOnglets.
      // Scanner reste l'onglet d'ouverture : il est déclaré en premier.
      tabBar={(props) => <BarreOnglets {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index" options={{ title: 'Scanner' }} />
      <Tabs.Screen name="dashboard" options={{ title: 'Statistiques' }} />
      <Tabs.Screen
        name="qrcode"
        options={{ title: 'QR du cours', href: estResponsable ? undefined : null }}
      />
      <Tabs.Screen name="history" options={{ title: 'Historique' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profil' }} />
    </Tabs>
  );
}
