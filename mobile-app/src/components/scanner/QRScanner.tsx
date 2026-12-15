import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from 'expo-camera';
import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCallback, useRef, useState } from 'react';
import * as Network from 'expo-network';
import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { CameraOff, Check, Clock, X } from 'lucide-react-native';
import { CONFIG } from '../../constants/config';
import { useLocation } from '../../hooks/useLocation';
import { useFingerprint } from '../../hooks/useFingerprint';

interface QRScannerProps {
  onScan: (data: string) => void;
  scanning: boolean;
}

type EtatControle = 'ok' | 'attente' | 'absent';

/**
 * Pastille d'un contrôle envoyé avec chaque scan (position, Wi-Fi, empreinte
 * de l'appareil). Elle dit à l'étudiant, avant de scanner, ce qui manque.
 */
function Controle({ libelle, etat }: { libelle: string; etat: EtatControle }) {
  const styles = {
    ok: { fond: '#0F3D2B', texte: '#6EE7B7', Icone: Check },
    attente: { fond: '#3D3300', texte: '#FCD116', Icone: Clock },
    absent: { fond: '#4A1520', texte: '#FDA4AF', Icone: X },
  }[etat];
  const { Icone } = styles;
  return (
    <View
      className="h-8 flex-row items-center gap-x-1.5 rounded-full px-3"
      style={{ backgroundColor: styles.fond }}
      accessibilityLabel={`${libelle} : ${etat === 'ok' ? 'disponible' : etat === 'attente' ? 'en cours' : 'indisponible'}`}
    >
      <Icone size={14} color={styles.texte} strokeWidth={3} />
      <Text className="text-[13px] font-semibold" style={{ color: styles.texte }}>
        {libelle}
      </Text>
    </View>
  );
}

const TAILLE_CADRE = 280;

export function QRScanner({ onScan, scanning }: QRScannerProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const insets = useSafeAreaInsets();
  const lastScanTime = useRef(0);
  const lastScanData = useRef<string | null>(null);
  const [cooldown, setCooldown] = useState(false);

  // Fond sombre : heure et icônes de la barre d'état en clair, tant que
  // l'onglet Scanner est affiché (les autres écrans sont sur fond clair).
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
      return () => setStatusBarStyle('dark');
    }, []),
  );

  const position = useLocation();
  const reseau = Network.useNetworkState();
  const { fingerprint, loading: empreinteEnCours } = useFingerprint();

  const etatPosition: EtatControle = position.loading ? 'attente' : position.permissionGranted ? 'ok' : 'absent';
  const etatWifi: EtatControle =
    reseau.type === undefined ? 'attente' : reseau.type === Network.NetworkStateType.WIFI ? 'ok' : 'absent';
  const etatAppareil: EtatControle = empreinteEnCours ? 'attente' : fingerprint ? 'ok' : 'absent';

  const handleBarcodeScanned = useCallback(
    (result: BarcodeScanningResult) => {
      const now = Date.now();

      // Anti-spam : cooldown entre deux scans
      if (now - lastScanTime.current < CONFIG.QR_SCAN_COOLDOWN) return;
      // Éviter les scans répétés du même contenu
      if (result.data === lastScanData.current) return;

      lastScanTime.current = now;
      lastScanData.current = result.data;
      setCooldown(true);

      onScan(result.data);

      setTimeout(() => setCooldown(false), CONFIG.QR_SCAN_COOLDOWN);
    },
    [onScan],
  );

  if (!permission) {
    return (
      <View className="flex-1 items-center justify-center bg-[#0B1220]">
        <ActivityIndicator color="#ffffff" />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View className="flex-1 items-center justify-center bg-[#0B1220] px-8">
        <CameraOff size={56} color="#CBD5E1" />
        <Text className="mt-4 text-center font-headline text-xl font-bold text-white">
          Accès à la caméra requis
        </Text>
        <Text className="mt-2 text-center text-[15px] leading-[22px] text-[#CBD5E1]">
          Autorisez la caméra pour scanner le QR code de présence affiché en salle.
        </Text>
        <Pressable
          onPress={requestPermission}
          accessibilityRole="button"
          className="mt-6 h-[52px] items-center justify-center rounded-full bg-[#008751] px-7 active:opacity-90"
        >
          <Text className="text-base font-semibold text-white">Autoriser la caméra</Text>
        </Pressable>
      </View>
    );
  }

  const isActive = !scanning && !cooldown;

  return (
    <View className="flex-1 bg-[#0B1220]">
      <CameraView
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={isActive ? handleBarcodeScanned : undefined}
      />
      {/* Voile sombre : le cadre ressort et le texte reste lisible. */}
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(11, 18, 32, 0.55)' }} />

      <View pointerEvents="none" style={{ position: 'absolute', left: 24, top: insets.top + 24 }}>
        <Text className="font-headline text-[26px] font-bold text-white">Scanner</Text>
      </View>

      <View pointerEvents="none" className="flex-1 items-center justify-center" style={{ paddingBottom: 40 }}>
        <View
          className="rounded-[36px] border-2 border-[#334155]"
          style={{ width: TAILLE_CADRE, height: TAILLE_CADRE }}
        >
          <View className="absolute -left-0.5 -top-0.5 h-14 w-14 rounded-tl-[36px] border-l-[6px] border-t-[6px] border-white" />
          <View className="absolute -right-0.5 -top-0.5 h-14 w-14 rounded-tr-[36px] border-r-[6px] border-t-[6px] border-white" />
          <View className="absolute -bottom-0.5 -left-0.5 h-14 w-14 rounded-bl-[36px] border-b-[6px] border-l-[6px] border-white" />
          <View className="absolute -bottom-0.5 -right-0.5 h-14 w-14 rounded-br-[36px] border-b-[6px] border-r-[6px] border-white" />
          <View
            className="absolute h-[3px] rounded-full bg-[#10B981]"
            style={{ left: 28, right: 28, top: TAILLE_CADRE / 2 - 2, elevation: 6 }}
          />
        </View>

        <View className="mt-8 items-center gap-y-3.5">
          {scanning ? (
            <View className="flex-row items-center gap-x-2 rounded-full bg-[#003366] px-5 py-2.5">
              <ActivityIndicator size="small" color="#ffffff" />
              <Text className="font-semibold text-white">Validation en cours…</Text>
            </View>
          ) : (
            <Text className="text-[15px] text-[#E2E8F0]">Placez le QR code dans le cadre</Text>
          )}
          <View className="flex-row gap-x-2">
            <Controle libelle="Position" etat={etatPosition} />
            <Controle libelle="Wi-Fi" etat={etatWifi} />
            <Controle libelle="Appareil" etat={etatAppareil} />
          </View>
        </View>
      </View>
    </View>
  );
}
