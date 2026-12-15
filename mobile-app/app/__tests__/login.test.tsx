import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import LoginScreen from '../login';
import { AuthProvider } from '../../src/auth/AuthContext';
import apiClient from '../../src/api/client';
import { showToast } from '../../src/utils/toast-config';
import { getToken } from '../../src/utils/token-storage';
import * as SecureStore from 'expo-secure-store';

/**
 * Écran de connexion étudiant, en deux étapes et sans code fixe :
 * le matricule désigne l'étudiant, puis le code à 6 chiffres envoyé par
 * e-mail à sa demande (valable 2 minutes, usage unique) le prouve.
 */

jest.mock('../../src/api/client', () => ({
  __esModule: true,
  default: { post: jest.fn(), get: jest.fn() },
}));

// L'écran lit les marges de zone sûre : mock fourni par la bibliothèque.
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

jest.mock('../../src/utils/toast-config', () => ({
  showToast: jest.fn(),
  toastConfig: {},
}));

const clientMock = apiClient as unknown as { post: jest.Mock; get: jest.Mock };
const toastMock = showToast as unknown as jest.Mock;

const EMAIL = 'jean.doe@uac.bj';
const MATRICULE = '22A1234';

const monter = () => render(
  <AuthProvider>
    <LoginScreen />
  </AuthProvider>,
);

const REFUS = 'Matricule ou code invalide, ou code expiré. Demandez un nouveau code.';

/** Réponses du serveur selon la route appelée. */
const serveur = (login: () => Promise<unknown>) => {
  clientMock.post.mockImplementation((url: string) => {
    if (url === '/auth/student/request-code') {
      return Promise.resolve({ data: { success: true, message: 'ok', duree_minutes: 2 } });
    }
    return login();
  });
};

/** Étape 1 : matricule puis « Recevoir mon code ». */
const demanderLeCode = async () => {
  await fireEvent.changeText(screen.getByPlaceholderText('Ex. 12345678'), ` ${MATRICULE} `);
  await fireEvent.press(screen.getByText('Recevoir mon code'));
  await screen.findByText('Vérifiez vos e-mails');
};

const saisirCode = async (code: string) => {
  await fireEvent.changeText(screen.getByTestId('champ-code'), code);
};

const soumettre = async () => {
  await fireEvent.press(screen.getByText('Se connecter'));
};

/** Erreur axios minimale : seule la forme `response` est lue. */
const erreurHttp = (status: number, corps: Record<string, unknown>) =>
  Object.assign(new Error(`Request failed with status code ${status}`), {
    response: { status, data: corps },
  });

beforeEach(() => {
  jest.clearAllMocks();
  clientMock.get.mockResolvedValue({ data: {} });
  // Le jeton écrit par un test de connexion réussie persistait dans le
  // SecureStore simulé (partagé entre tests, voir jest.setup.js) : le test
  // suivant restaurait cette session au montage et l'écran de connexion
  // rendait « null » au lieu du formulaire.
  (SecureStore as unknown as { __coffre: Map<string, string> }).__coffre.clear();
});

describe('Écran de connexion : étape 1, demande du code', () => {
  it('exige_le_matricule_sans_appeler_le_serveur', async () => {
    await monter();
    await fireEvent.press(screen.getByText('Recevoir mon code'));

    expect(await screen.findByText('Le matricule est requis.')).toBeTruthy();
    expect(clientMock.post).not.toHaveBeenCalled();
  });

  it('demande_le_code_pour_le_matricule_nettoye_puis_passe_a_l_etape_2', async () => {
    serveur(() => Promise.reject(new Error('inattendu')));
    await monter();
    await demanderLeCode();

    expect(clientMock.post).toHaveBeenCalledWith('/auth/student/request-code', { matricule: MATRICULE });
    expect(screen.getByText(/Valable 2 minutes/)).toBeTruthy();
    // Le renvoi n'est pas proposé tout de suite (limite serveur de 45 s).
    expect(screen.getByText(/renvoyer le code dans/)).toBeTruthy();
  });

  it('affiche_le_refus_du_serveur_quand_la_demande_est_trop_rapprochee', async () => {
    clientMock.post.mockRejectedValue(
      erreurHttp(429, { success: false, message: 'Un code vient déjà d\'être envoyé.' }),
    );
    await monter();
    await fireEvent.changeText(screen.getByPlaceholderText('Ex. 12345678'), MATRICULE);
    await fireEvent.press(screen.getByText('Recevoir mon code'));

    await waitFor(() =>
      expect(toastMock).toHaveBeenCalledWith('error', 'Envoi impossible', 'Un code vient déjà d\'être envoyé.'),
    );
    expect(screen.queryByText('Vérifiez vos e-mails')).toBeNull();
  });
});

describe('Écran de connexion : étape 2, code reçu par e-mail', () => {
  it('le_champ_code_est_numerique_et_ne_garde_que_les_chiffres', async () => {
    serveur(() => Promise.reject(new Error('inattendu')));
    await monter();
    await demanderLeCode();

    const champ = screen.getByTestId('champ-code');
    expect(champ.props.keyboardType).toBe('number-pad');
    expect(champ.props.maxLength).toBe(6);

    await saisirCode(' 48 29-13 ');
    expect(screen.getByTestId('champ-code').props.value).toBe('482913');
  });

  it('refuse_localement_un_code_incomplet_sans_appeler_la_connexion', async () => {
    serveur(() => Promise.reject(new Error('inattendu')));
    await monter();
    await demanderLeCode();
    await saisirCode('123');
    await soumettre();

    expect(await screen.findByText(/6 chiffres/)).toBeTruthy();
    expect(clientMock.post).toHaveBeenCalledTimes(1);
  });

  it('transmet_matricule_et_code_puis_ouvre_l_application', async () => {
    serveur(() =>
      Promise.resolve({
        data: {
          success: true,
          message: 'Connexion réussie',
          data: {
            token: 'jeton-etudiant',
            user: { id: 7, email: EMAIL, role: 'etudiant', matricule: MATRICULE },
          },
        },
      }),
    );

    await monter();
    await demanderLeCode();
    await saisirCode('482913');
    await soumettre();

    await waitFor(() =>
      expect(clientMock.post).toHaveBeenCalledWith('/auth/student/login', {
        matricule: MATRICULE,
        code: '482913',
      }),
    );
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/(tabs)'));
    expect(await getToken()).toBe('jeton-etudiant');
  });

  it('422_affiche_le_message_unique_du_serveur', async () => {
    // Message unique : il ne dit pas si le matricule existe.
    serveur(() => Promise.reject(erreurHttp(422, { success: false, message: REFUS })));

    await monter();
    await demanderLeCode();
    await saisirCode('000000');
    await soumettre();

    // Le message n'est affiché qu'une fois, sous les cases : pas de bandeau en double.
    expect(await screen.findByText(REFUS)).toBeTruthy();
    expect(toastMock).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });
});
