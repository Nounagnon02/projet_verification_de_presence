import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, Share, RefreshControl, Pressable, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';
import { useFocusEffect } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { QrCode as QrCodeIcon, RefreshCw, CheckCircle2, Share2 } from 'lucide-react-native';
import apiClient from '../../src/api/client';
import { useAuth } from '../../src/auth/AuthContext';
import { useScan } from '../../src/hooks/useScan';
import { showToast } from '../../src/utils/toast-config';
import { ESPACE_BARRE } from '../../src/components/navigation/BarreOnglets';

/**
 * Onglet réservé à l'étudiant responsable de la promotion.
 *
 * Le responsable affiche et partage le QR Code que le serveur a produit ; il ne
 * peut pas en déclencher la génération. L'écran interroge donc uniquement un
 * endpoint de lecture, et se rafraîchit plus vite que la rotation du token pour
 * ne jamais afficher un code périmé.
 */

/** Rafraîchissement plus court que la rotation serveur (60 s nominales). */
const INTERVALLE_RAFRAICHISSEMENT_MS = 20_000;

interface CreneauQr {
  token: string;
  svg: string;
  url: string;
  expires_in: number;
  evenement: {
    id: number;
    cours: string | null;
    code: string | null;
    salle: string | null;
    heure_debut: string;
    heure_fin: string;
    ferme_a: string;
  };
}

function BoutonPilule({ libelle, onPress, variante, chargement, icone }: {
  libelle: string;
  onPress: () => void;
  variante: 'plein' | 'contour';
  chargement?: boolean;
  icone?: React.ReactNode;
}) {
  const plein = variante === 'plein';
  return (
    <Pressable
      onPress={onPress}
      disabled={chargement}
      accessibilityRole="button"
      className={`flex-row items-center justify-center gap-x-2 rounded-full ${
        plein ? 'h-14 bg-[#008751] active:bg-[#006D43]' : 'h-[52px] border-[1.5px] border-[#003366] bg-white active:bg-[#E3ECF7]'
      } ${chargement ? 'opacity-70' : ''}`}
    >
      {chargement ? (
        <ActivityIndicator color={plein ? '#ffffff' : '#003366'} />
      ) : (
        <>
          {icone}
          <Text className={`font-semibold ${plein ? 'text-base text-white' : 'text-[15px] text-[#003366]'}`}>
            {libelle}
          </Text>
        </>
      )}
    </Pressable>
  );
}

/** Durée restante lisible : « 0:42 », « 12:05 » ou « 1:02:05 ». */
function formaterDuree(total: number): string {
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export default function QrCodeTab() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [creneau, setCreneau] = useState<CreneauQr | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [chargement, setChargement] = useState(true);
  const [rafraichissement, setRafraichissement] = useState(false);
  const [secondes, setSecondes] = useState(0);
  const monte = useRef(true);

  // Le responsable ne peut pas scanner l'écran qu'il présente lui-même. Il
  // détient déjà le token : sa présence s'enregistre par le même chemin que
  // celui d'un scan (mêmes contrôles GPS, Wi-Fi, empreinte côté serveur).
  const { submitScan, scanning } = useScan();

  // Rattaché à l'identifiant de la séance : la confirmation ne doit pas survivre
  // au passage au cours suivant, que le rafraîchissement périodique amène.
  const [valideePourEvenement, setValideePourEvenement] = useState<number | null>(null);
  const [heureEnregistrement, setHeureEnregistrement] = useState<string | null>(null);

  const charger = useCallback(async () => {
    try {
      const { data } = await apiClient.get('/student/qrcode/current');
      if (!monte.current) return;
      setCreneau(data.data);
      setSecondes(Math.max(0, Math.floor(data.data?.expires_in ?? 0)));
      setMessage(null);
    } catch (error: any) {
      if (!monte.current) return;
      setCreneau(null);
      // 404 et 403 portent un message explicite du serveur.
      setMessage(
        error?.response?.data?.message
          ?? "Impossible de récupérer le QR Code du cours. Vérifiez votre connexion.",
      );
    } finally {
      if (monte.current) {
        setChargement(false);
        setRafraichissement(false);
      }
    }
  }, []);

  // Rafraîchissement seulement quand l'onglet est affiché : un onglet reste
  // monté en arrière-plan, et le minuteur continuait d'interroger le serveur
  // depuis les autres onglets, voire après la déconnexion.
  useFocusEffect(
    useCallback(() => {
      monte.current = true;
      charger();
      const minuterie = setInterval(charger, INTERVALLE_RAFRAICHISSEMENT_MS);
      return () => {
        monte.current = false;
        clearInterval(minuterie);
      };
    }, [charger]),
  );

  // Compte à rebours local, purement indicatif : la source de vérité reste
  // l'expiration renvoyée par le serveur à chaque rafraîchissement.
  useEffect(() => {
    if (!creneau) return;
    const tic = setInterval(() => setSecondes((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(tic);
  }, [creneau]);

  async function validerMaPresence() {
    if (!creneau) return;
    try {
      const resultat = await submitScan(creneau.token);
      if (!monte.current) return;
      setValideePourEvenement(creneau.evenement.id);
      // Heure du serveur, pas celle de l'appareil.
      setHeureEnregistrement(resultat.data?.heure?.slice(0, 5) ?? null);
      queryClient.invalidateQueries({ queryKey: ['my-stats'] });
      queryClient.invalidateQueries({ queryKey: ['my-presences'] });
      // Un scan réussi fait tourner le token côté serveur (CDC 9.2.1).
      charger();
    } catch (error: any) {
      if (!monte.current) return;
      // 409 : présence déjà enregistrée, l'objectif est atteint.
      if (error?.response?.status === 409) {
        setValideePourEvenement(creneau.evenement.id);
        setHeureEnregistrement(null);
      }
    }
  }

  async function partager() {
    if (!creneau) return;
    try {
      await Share.share({
        message: `Présence — ${creneau.evenement.cours ?? 'cours'} : ${creneau.url}`,
      });
    } catch {
      showToast('error', 'Partage impossible', 'Réessayez dans un instant.');
    }
  }

  const ev = creneau?.evenement;
  const details = ev
    ? [ev.code, ev.salle, `${ev.heure_debut} – ${ev.heure_fin}`].filter(Boolean).join(' · ')
    : '';

  return (
    <ScrollView
      className="flex-1 bg-[#F4F7F9]"
      contentContainerStyle={{ paddingTop: insets.top + 24, paddingHorizontal: 20, paddingBottom: ESPACE_BARRE, gap: 16 }}
      refreshControl={
        <RefreshControl
          refreshing={rafraichissement}
          onRefresh={() => {
            setRafraichissement(true);
            charger();
          }}
        />
      }
    >
      <View className="flex-row items-center justify-between">
        <Text className="font-headline text-[26px] font-bold text-[#011549]">QR du cours</Text>
        {user?.est_responsable && (
          <View className="rounded-full bg-[#FCD116] px-3 py-1.5">
            <Text className="text-[13px] font-semibold text-[#4A3C00]">Espace responsable</Text>
          </View>
        )}
      </View>

      {chargement ? (
        <View className="items-center py-16">
          <ActivityIndicator size="large" color="#003366" />
        </View>
      ) : !creneau || !ev ? (
        <View className="items-center rounded-[28px] bg-white px-6 py-8" style={{ elevation: 2 }}>
          <View className="mb-4 h-16 w-16 items-center justify-center rounded-full bg-[#E3ECF7]">
            <QrCodeIcon size={32} color="#003366" />
          </View>
          <Text className="mb-2 text-center font-headline text-lg font-bold text-[#011549]">
            Aucun QR Code à afficher
          </Text>
          <Text className="text-center text-sm text-[#475569]">{message}</Text>
          <View className="mt-5 w-full">
            <BoutonPilule
              libelle="Réessayer"
              variante="contour"
              onPress={() => {
                setRafraichissement(true);
                charger();
              }}
            />
          </View>
        </View>
      ) : (
        <>
          <View className="items-center gap-y-4 rounded-[28px] bg-white p-5" style={{ elevation: 3 }}>
            <View className="self-stretch">
              <Text className="font-headline text-[17px] font-semibold text-[#011549]">
                {ev.cours ?? 'Cours'}
              </Text>
              <Text className="mt-0.5 text-[13px] text-[#475569]">{details}</Text>
            </View>
            <View className="rounded-[20px] bg-white p-3.5" style={{ borderWidth: 1, borderColor: '#E2E8F0' }}>
              <SvgXml xml={creneau.svg} width={230} height={230} />
            </View>
            <View className="flex-row items-center justify-between self-stretch">
              <View className="flex-row items-center gap-x-2">
                <RefreshCw size={16} color="#475569" />
                <Text className="text-sm text-[#475569]">
                  {secondes > 0 ? 'Nouveau code dans' : 'Renouvellement en cours…'}
                </Text>
              </View>
              {secondes > 0 && (
                <View className="rounded-full bg-[#E6F6EF] px-3 py-1">
                  <Text className="font-mono text-sm text-[#006D43]">{formaterDuree(secondes)}</Text>
                </View>
              )}
            </View>
            <Text className="-mt-1.5 self-stretch text-[13px] text-[#475569]">
              Présence ouverte jusqu&apos;à {ev.ferme_a}
            </Text>
          </View>

          {valideePourEvenement === ev.id ? (
            <View className="flex-row items-center gap-x-3 rounded-[20px] bg-[#E6F6EF] px-4 py-3.5">
              <CheckCircle2 size={22} color="#008751" />
              <View className="flex-1">
                <Text className="text-sm font-semibold text-[#006D43]">Votre présence est enregistrée</Text>
                <Text className="mt-0.5 text-[13px] text-[#1E5A40]">
                  {heureEnregistrement
                    ? `à ${heureEnregistrement} — ${ev.cours ?? 'ce cours'}`
                    : `pour ${ev.cours ?? 'ce cours'}`}
                </Text>
              </View>
            </View>
          ) : (
            <BoutonPilule libelle="Valider ma présence" variante="plein" onPress={validerMaPresence} chargement={scanning} />
          )}

          <BoutonPilule
            libelle="Partager le lien de présence"
            variante="contour"
            onPress={partager}
            icone={<Share2 size={18} color="#003366" />}
          />
        </>
      )}
    </ScrollView>
  );
}
