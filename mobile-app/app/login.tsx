import { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight, ChevronLeft, Mail } from 'lucide-react-native';
import { useAuth } from '../src/auth/AuthContext';
import { showToast } from '../src/utils/toast-config';
import { CoinsQr, Logo } from '../src/components/ui/Marque';

/**
 * Connexion en deux étapes, sans code fixe.
 *
 *   1. l'étudiant saisit son matricule et demande un code ;
 *   2. il saisit le code à 6 chiffres reçu par e-mail, valable quelques
 *      minutes et utilisable une seule fois.
 *
 * Le délai avant « Renvoyer le code » reprend la limite du serveur
 * (une demande toutes les 45 s par matricule).
 */
const LONGUEUR_CODE = 6;
const DELAI_RENVOI_S = 45;

export default function LoginScreen() {
  const { login, demanderCode, isAuthenticated } = useAuth();
  const [etape, setEtape] = useState<1 | 2>(1);
  const [matricule, setMatricule] = useState('');
  const [code, setCode] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [connexion, setConnexion] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [dureeMinutes, setDureeMinutes] = useState(2);
  const [attente, setAttente] = useState(0);
  const champCode = useRef<TextInput>(null);
  // Le bouton du bas ne doit pas passer sous la barre de navigation Android.
  const insets = useSafeAreaInsets();

  // Hauteur du clavier : en plein écran (Android récent), la vue n'est pas
  // réduite, et le bouton du bas resterait caché derrière le clavier.
  const [clavier, setClavier] = useState(0);
  useEffect(() => {
    const ouvre = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      (e) => setClavier(e.endCoordinates.height),
    );
    const ferme = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setClavier(0),
    );
    return () => {
      ouvre.remove();
      ferme.remove();
    };
  }, []);

  // Compte à rebours avant de pouvoir redemander un code.
  useEffect(() => {
    if (attente <= 0) return;
    const minuterie = setTimeout(() => setAttente((s) => s - 1), 1000);
    return () => clearTimeout(minuterie);
  }, [attente]);

  // Session ouverte (ou connexion réussie) : on quitte l'écran. Naviguer
  // dans un effet, et non pendant le rendu, évite l'avertissement React
  // « Cannot update a component while rendering a different component ».
  useEffect(() => {
    if (isAuthenticated) router.replace('/(tabs)');
  }, [isAuthenticated]);

  if (isAuthenticated) return null;

  async function recevoirCode() {
    if (!matricule.trim()) {
      setErreur('Le matricule est requis.');
      return;
    }
    setErreur(null);
    setEnvoi(true);
    try {
      const { dureeMinutes: duree } = await demanderCode(matricule.trim());
      setDureeMinutes(duree);
      setCode('');
      setAttente(DELAI_RENVOI_S);
      setEtape(2);
      setTimeout(() => champCode.current?.focus(), 300);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Le code n'a pas pu être envoyé.";
      showToast('error', 'Envoi impossible', message);
    } finally {
      setEnvoi(false);
    }
  }

  async function seConnecter() {
    if (code.length !== LONGUEUR_CODE) {
      setErreur(`Le code comporte ${LONGUEUR_CODE} chiffres.`);
      return;
    }
    setErreur(null);
    setConnexion(true);
    try {
      // La redirection est faite par l'effet ci-dessus, dès que la session existe.
      await login(matricule.trim(), code);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Code invalide ou expiré.';
      setErreur(message);
    } finally {
      setConnexion(false);
    }
  }

  const occupe = envoi || connexion;
  const minutes = Math.floor(attente / 60);
  const secondes = String(attente % 60).padStart(2, '0');

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-[#F4F7F9]"
    >
      <CoinsQr />
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingTop: Math.max(insets.top, 24) + 32, paddingBottom: 16 }}
        keyboardShouldPersistTaps="handled"
      >
        {etape === 1 ? (
          <Logo />
        ) : (
          <Pressable
            onPress={() => {
              setEtape(1);
              setErreur(null);
            }}
            accessibilityRole="button"
            className="h-10 flex-row items-center self-start rounded-full bg-white pl-2 pr-4"
            style={{ elevation: 2 }}
          >
            <ChevronLeft size={18} color="#003366" />
            <Text className="ml-1 text-sm font-semibold text-[#003366]">Modifier le matricule</Text>
          </Pressable>
        )}

        <Text className="mt-16 text-[13px] font-semibold tracking-wide text-[#006D43]">
          {etape === 1 ? 'ÉTAPE 1 SUR 2' : 'ÉTAPE 2 SUR 2'}
        </Text>
        <Text className="mt-1.5 font-headline text-[30px] font-bold leading-9 text-[#011549]">
          {etape === 1 ? 'Connexion' : 'Vérifiez vos e-mails'}
        </Text>

        {etape === 1 ? (
          <>
            <Text className="mt-2.5 text-[15px] leading-[22px] text-[#475569]">
              Saisissez votre matricule. Nous enverrons un code de connexion à l&apos;adresse
              e-mail liée à votre compte.
            </Text>

            <Text className="mb-2 mt-8 text-sm font-semibold text-[#1E293B]">Matricule</Text>
            <TextInput
              value={matricule}
              onChangeText={(t) => {
                setMatricule(t);
                if (erreur) setErreur(null);
              }}
              placeholder="Ex. 12345678"
              placeholderTextColor="#94A3B8"
              autoCapitalize="characters"
              autoCorrect={false}
              returnKeyType="send"
              onSubmitEditing={recevoirCode}
              accessibilityLabel="Matricule"
              className={`h-14 rounded-2xl border-2 bg-white px-[18px] font-mono text-[17px] text-[#1E293B] ${
                erreur ? 'border-[#E8112D]' : matricule ? 'border-[#003366]' : 'border-[#CBD5E1]'
              }`}
            />
            {erreur && <Text className="mt-1.5 text-[13px] text-[#B00020]">{erreur}</Text>}

            <View className="mt-5 flex-row items-start gap-x-3 rounded-2xl bg-[#E3ECF7] px-4 py-3.5">
              <Mail size={20} color="#003366" />
              <Text className="flex-1 text-sm leading-5 text-[#1A3355]">
                Un nouveau code est envoyé à chaque connexion.
              </Text>
            </View>
          </>
        ) : (
          <>
            <Text className="mt-2.5 text-[15px] leading-[22px] text-[#475569]">
              Code envoyé à l&apos;adresse e-mail liée au matricule{' '}
              <Text className="font-mono text-[#1E293B]">{matricule.trim()}</Text>.
            </Text>

            <Text className="mb-2.5 mt-8 text-sm font-semibold text-[#1E293B]">
              Code de connexion
            </Text>
            <Pressable
              onPress={() => champCode.current?.focus()}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              className="flex-row gap-x-2"
            >
              {Array.from({ length: LONGUEUR_CODE }).map((_, i) => {
                const rempli = i < code.length;
                const actif = i === code.length;
                const bordure = erreur
                  ? 'border-[#E8112D]'
                  : rempli
                    ? 'border-[#003366]'
                    : actif
                      ? 'border-[#008751]'
                      : 'border-[#CBD5E1]';
                return (
                  <View
                    key={i}
                    className={`h-[58px] flex-1 items-center justify-center rounded-[14px] border-2 bg-white ${bordure}`}
                  >
                    <Text className="font-mono text-[22px] text-[#011549]">{code[i] ?? ''}</Text>
                  </View>
                );
              })}
            </Pressable>
            {/* Champ réel, invisible : il garde le collage et le remplissage
                automatique du code reçu par e-mail. */}
            <TextInput
              ref={champCode}
              value={code}
              onChangeText={(t) => {
                setCode(t.replace(/\D/g, '').slice(0, LONGUEUR_CODE));
                if (erreur) setErreur(null);
              }}
              keyboardType="number-pad"
              maxLength={LONGUEUR_CODE}
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              returnKeyType="done"
              onSubmitEditing={seConnecter}
              accessibilityLabel="Code de connexion"
              testID="champ-code"
              caretHidden
              style={{ position: 'absolute', opacity: 0, height: 1, width: 1 }}
            />
            <Text className="mt-2.5 text-[13px] text-[#475569]">
              Valable {dureeMinutes} minute{dureeMinutes > 1 ? 's' : ''}, utilisable une seule fois.
            </Text>
            {erreur && <Text className="mt-1.5 text-[13px] text-[#B00020]">{erreur}</Text>}

            <View className="mt-6 flex-row flex-wrap items-center">
              <Text className="text-sm text-[#475569]">Rien reçu ? Regardez dans les spams, puis </Text>
              {attente <= 0 ? (
                <Pressable onPress={recevoirCode} disabled={envoi} accessibilityRole="button" hitSlop={8}>
                  <Text className="text-sm font-semibold text-[#003366] underline">renvoyer le code</Text>
                </Pressable>
              ) : (
                <Text className="text-sm font-semibold text-[#64748B]">
                  renvoyer le code dans{' '}
                  <Text className="font-mono">
                    {minutes}:{secondes}
                  </Text>
                </Text>
              )}
            </View>
          </>
        )}

      </ScrollView>
      <View style={{ paddingHorizontal: 24, paddingTop: 12, paddingBottom: (Platform.OS === 'android' && clavier > 0 ? clavier + insets.bottom : insets.bottom) + 16 }}>
      <Pressable
        onPress={etape === 1 ? recevoirCode : seConnecter}
        disabled={occupe}
        accessibilityRole="button"
        accessibilityLabel={etape === 1 ? 'Recevoir mon code' : 'Se connecter'}
        className={`h-[58px] flex-row items-center justify-center gap-x-2.5 rounded-full bg-[#003366] active:bg-[#1A4B82] ${
          occupe ? 'opacity-70' : ''
        }`}
      >
        {occupe ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <>
            <Text className="text-[17px] font-semibold text-white">
              {etape === 1 ? 'Recevoir mon code' : 'Se connecter'}
            </Text>
            {etape === 1 && <ArrowRight size={20} color="#ffffff" />}
          </>
        )}
      </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
