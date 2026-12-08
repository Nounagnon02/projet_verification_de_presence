import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useColorScheme } from 'nativewind';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { ArrowRight, BadgeCheck, BookOpen, CircleCheck, User } from 'lucide-react-native';

/**
 * Confirmation d'un scan réussi, reprise de la page web de validation
 * (frontend/src/pages/attendance/PresenceValidationPage.jsx) pour que
 * l'étudiant voie le même écran quel que soit le support.
 *
 * Les couleurs sont celles des jetons du thème (global.css et index.css du
 * web) : le dégradé et les opacités ne s'expriment pas avec les classes
 * NativeWind, dont les couleurs sont des variables CSS sans canal alpha.
 */
const PALETTES = {
  light: {
    debut: '#F4F7F9',
    fin: '#E8F5E9',
    succes: '#008751',
    carte: 'rgba(255, 255, 255, 0.8)',
    bordure: 'rgba(0, 135, 81, 0.2)',
    pastille: 'rgba(0, 135, 81, 0.1)',
    encart: 'rgba(0, 135, 81, 0.05)',
    badge: '#ffffff',
    texte: '#1E293B',
    texteSecondaire: '#475569',
    bouton: '#003366',
    texteBouton: '#ffffff',
  },
  dark: {
    debut: '#1e293b',
    fin: '#064e3b',
    succes: '#10b981',
    carte: 'rgba(2, 6, 23, 0.8)',
    bordure: 'rgba(16, 185, 129, 0.2)',
    pastille: 'rgba(16, 185, 129, 0.1)',
    encart: 'rgba(16, 185, 129, 0.05)',
    badge: '#020617',
    texte: '#f1f5f9',
    texteSecondaire: '#94a3b8',
    bouton: '#93c5fd',
    texteBouton: '#001e40',
  },
} as const;

/** Apparition en rebond, comme l'animation « bounce-in » du web. */
function useRebond(delai: number) {
  const echelle = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.delay(delai),
      Animated.spring(echelle, { toValue: 1, friction: 4, tension: 80, useNativeDriver: true }),
    ]).start();
  }, [echelle, delai]);

  return echelle;
}

function texteParam(valeur: string | string[] | undefined): string {
  return (Array.isArray(valeur) ? valeur[0] : valeur) ?? '';
}

export default function PresenceValideeScreen() {
  const params = useLocalSearchParams<{
    cours?: string;
    heure_debut?: string;
    heure_fin?: string;
    etudiant?: string;
  }>();
  const { colorScheme } = useColorScheme();
  const c = PALETTES[colorScheme === 'dark' ? 'dark' : 'light'];

  const badge = useRebond(0);
  const coche = useRebond(200);

  const cours = texteParam(params.cours) || 'Cours';
  const debut = texteParam(params.heure_debut);
  const fin = texteParam(params.heure_fin);
  const etudiant = texteParam(params.etudiant);
  const horaire = debut && fin ? `${debut} - ${fin}` : '';

  // Retour au scanner, d'où vient l'étudiant : un nouvel écran empilerait
  // une caméra de plus à chaque présence validée.
  function validerUneAutre() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  }

  return (
    <View style={styles.racine}>
      <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="fond" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={c.debut} />
            <Stop offset="1" stopColor={c.fin} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#fond)" />
      </Svg>

      <View style={styles.contenu}>
        <View style={styles.zoneBadge}>
          <Animated.View
            style={[
              styles.badge,
              { backgroundColor: c.badge, shadowColor: c.succes, transform: [{ scale: badge }] },
            ]}
          >
            <BadgeCheck size={56} color={c.badge} fill={c.succes} strokeWidth={1.5} />
          </Animated.View>
          <Animated.View
            style={[styles.coche, { backgroundColor: c.succes, transform: [{ scale: coche }] }]}
          >
            <CircleCheck size={18} color="#ffffff" />
          </Animated.View>
        </View>

        <Text style={[styles.titre, { color: c.texte }]}>Présence validée !</Text>
        <Text style={[styles.sousTitre, { color: c.texteSecondaire }]}>
          Votre présence a été enregistrée avec succès.
        </Text>

        <View style={[styles.carte, { backgroundColor: c.carte, borderColor: c.bordure }]}>
          <View style={styles.ligneCours}>
            <View style={[styles.pastille, { backgroundColor: c.pastille }]}>
              <BookOpen size={20} color={c.succes} />
            </View>
            <View style={styles.flexible}>
              <Text style={[styles.cours, { color: c.texte }]} numberOfLines={1}>
                {cours}
              </Text>
              {horaire ? (
                <Text style={[styles.detail, { color: c.texteSecondaire }]}>{horaire}</Text>
              ) : null}
            </View>
          </View>

          {etudiant ? (
            <View style={[styles.encart, { backgroundColor: c.encart }]}>
              <User size={16} color={c.succes} />
              <View>
                <Text style={[styles.detail, { color: c.texteSecondaire }]}>Étudiant</Text>
                <Text style={[styles.etudiant, { color: c.texte }]}>{etudiant}</Text>
              </View>
            </View>
          ) : null}
        </View>

        <Pressable
          onPress={validerUneAutre}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.bouton,
            { backgroundColor: c.bouton, shadowColor: c.bouton, opacity: pressed ? 0.9 : 1 },
          ]}
        >
          <ArrowRight size={16} color={c.texteBouton} />
          <Text style={[styles.texteBouton, { color: c.texteBouton }]}>
            Valider une autre présence
          </Text>
        </Pressable>
      </View>

      <Text style={[styles.pied, { color: c.texteSecondaire }]}>
        SYSTÈME DE GESTION DE PRÉSENCE, UAC
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  racine: { flex: 1 },
  contenu: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 48,
  },
  zoneBadge: { marginBottom: 32 },
  badge: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  coche: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titre: {
    fontFamily: 'Sora',
    fontSize: 30,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 8,
  },
  sousTitre: {
    fontFamily: 'Inter',
    fontSize: 16,
    textAlign: 'center',
    maxWidth: 320,
    marginBottom: 32,
  },
  carte: {
    width: '100%',
    maxWidth: 384,
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    marginBottom: 24,
  },
  ligneCours: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  pastille: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexible: { flex: 1, minWidth: 0 },
  cours: { fontFamily: 'Inter', fontSize: 14, fontWeight: '700' },
  detail: { fontFamily: 'Inter', fontSize: 12 },
  encart: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 12,
    padding: 12,
  },
  etudiant: { fontFamily: 'Inter', fontSize: 14, fontWeight: '600' },
  bouton: {
    width: '100%',
    maxWidth: 384,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    paddingVertical: 14,
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  texteBouton: { fontFamily: 'Inter', fontSize: 16, fontWeight: '600' },
  pied: {
    paddingVertical: 24,
    textAlign: 'center',
    fontFamily: 'JetBrains Mono',
    fontSize: 10,
    letterSpacing: 2,
  },
});
