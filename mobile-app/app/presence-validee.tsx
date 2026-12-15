import { useEffect, useRef } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Check, QrCode } from 'lucide-react-native';

/**
 * Confirmation d'un scan réussi (design B).
 *
 * N'affiche que ce que renvoie POST /presence/scan : cours, horaires,
 * étudiant, matricule et heure d'enregistrement horodatée par le serveur.
 */

function texteParam(valeur: string | string[] | undefined): string {
  return (Array.isArray(valeur) ? valeur[0] : valeur) ?? '';
}

/** Apparition en rebond de la coche. */
function useRebond() {
  const echelle = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(echelle, { toValue: 1, friction: 4, tension: 80, useNativeDriver: true }).start();
  }, [echelle]);
  return echelle;
}

function Champ({ libelle, valeur, mono }: { libelle: string; valeur: string; mono?: boolean }) {
  return (
    <View className="w-1/2 pb-3.5 pr-3">
      <Text className="text-xs text-[#64748B]">{libelle}</Text>
      <Text className={`mt-0.5 text-sm text-[#1E293B] ${mono ? 'font-mono' : 'font-semibold'}`}>{valeur}</Text>
    </View>
  );
}

export default function PresenceValideeScreen() {
  const params = useLocalSearchParams<{
    cours?: string;
    heure_debut?: string;
    heure_fin?: string;
    etudiant?: string;
    matricule?: string;
    heure?: string;
  }>();
  const insets = useSafeAreaInsets();
  const echelle = useRebond();

  const cours = texteParam(params.cours) || 'Cours';
  const debut = texteParam(params.heure_debut);
  const fin = texteParam(params.heure_fin);
  const etudiant = texteParam(params.etudiant);
  const matricule = texteParam(params.matricule);
  const heure = texteParam(params.heure).slice(0, 5);

  function validerUneAutre() {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  }

  return (
    <View className="flex-1 bg-[#F4F7F9]" style={{ paddingTop: insets.top + 56 }}>
      <View
        pointerEvents="none"
        className="absolute rounded-full bg-[#E6F6EF]"
        style={{ top: -140, left: -60, width: 510, height: 360 }}
      />

      <View className="items-center px-5">
        <Animated.View
          className="h-24 w-24 items-center justify-center rounded-full bg-[#008751]"
          style={{ transform: [{ scale: echelle }], borderWidth: 12, borderColor: 'rgba(0,135,81,0.15)' }}
        >
          <Check size={44} color="#ffffff" strokeWidth={2.6} />
        </Animated.View>
        <Text className="mt-7 text-center font-headline text-[30px] font-bold text-[#011549]">
          Présence validée !
        </Text>
        <Text className="mt-2 text-center text-[15px] text-[#475569]">
          Votre présence a bien été enregistrée.
        </Text>

        <View className="mt-7 w-full rounded-3xl bg-white" style={{ elevation: 3 }}>
          <View className="px-5 pb-[18px] pt-5">
            <Text className="text-xs font-semibold tracking-wide text-[#006D43]">COURS</Text>
            <Text className="mt-1 font-headline text-xl font-bold text-[#011549]" numberOfLines={2}>
              {cours}
            </Text>
            {debut && fin ? (
              <Text className="mt-1.5 text-sm text-[#475569]">
                {debut} – {fin}
              </Text>
            ) : null}
          </View>
          <View className="mx-5 border-t-2 border-dashed border-[#CBD5E1]" />
          <View className="flex-row flex-wrap px-5 pt-4">
            {etudiant ? <Champ libelle="Étudiant" valeur={etudiant} /> : null}
            {matricule ? <Champ libelle="Matricule" valeur={matricule} mono /> : null}
            {heure ? <Champ libelle="Enregistrée à" valeur={heure} /> : null}
          </View>
        </View>
      </View>

      <View className="absolute left-5 right-5 items-center gap-y-3.5" style={{ bottom: insets.bottom + 28 }}>
        <Pressable
          onPress={validerUneAutre}
          accessibilityRole="button"
          className="h-14 w-full flex-row items-center justify-center gap-x-2 rounded-full bg-[#003366] active:bg-[#1A4B82]"
        >
          <QrCode size={20} color="#ffffff" />
          <Text className="text-base font-semibold text-white">Valider une autre présence</Text>
        </Pressable>
        <Pressable
          onPress={() => router.replace('/(tabs)/history')}
          accessibilityRole="link"
          hitSlop={8}
        >
          <Text className="text-[15px] font-semibold text-[#003366]">Voir mon historique</Text>
        </Pressable>
        <Text className="mt-1.5 font-mono text-[10px] tracking-widest text-[#64748B]">
          SYSTÈME DE GESTION DE PRÉSENCE, UAC
        </Text>
      </View>
    </View>
  );
}
