import { useCallback } from 'react';
import { useRouter } from 'expo-router';
import { useScan } from '../../src/hooks/useScan';
import { QRScanner } from '../../src/components/scanner/QRScanner';
import { useAuth } from '../../src/auth/AuthContext';

export default function ScannerTab() {
  const { submitScan, scanning } = useScan();
  const { isAuthenticated } = useAuth();
  const router = useRouter();

  const handleScan = useCallback(
    async (data: string) => {
      try {
        const result = await submitScan(data, { confirmationEcran: true });
        // Écran de confirmation identique à celui de la page web de validation.
        if (result.success) {
          router.push({
            pathname: '/presence-validee',
            params: {
              cours: result.data?.cours ?? '',
              heure_debut: result.data?.heure_debut ?? '',
              heure_fin: result.data?.heure_fin ?? '',
              etudiant: result.data?.etudiant ?? '',
            },
          });
        }
      } catch {
        // useScan affiche déjà le toast d'erreur
      }
    },
    [submitScan, router],
  );

  // Si l'utilisateur n'est pas connecté, le redirect de app/index.tsx
  // devrait déjà l'avoir envoyé vers /login. Ce garde est une sécurité.
  if (!isAuthenticated) return null;

  return <QRScanner onScan={handleScan} scanning={scanning} />;
}