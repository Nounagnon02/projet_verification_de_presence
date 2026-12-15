import { useState, useEffect, useRef } from 'react';
import {
  FiCheckCircle,
  FiAlertTriangle,
  FiLoader,
  FiSmartphone,
  FiUser,
  FiArrowRight,
  FiMail,
  FiChevronLeft,
  FiLogOut,
  FiClock,
  FiMapPin,
  FiBookOpen,
} from 'react-icons/fi';
import { MdVerified } from 'react-icons/md';
import { useSearchParams } from 'react-router-dom';
import { recupererCoursParToken } from '../../api/resources/presences';
import apiEtudiant, { enregistrerJetonEtudiant, effacerJetonEtudiant, aUnJetonEtudiant } from '../../api/etudiant';
import { useFingerprint } from '../../hooks/useFingerprint';
import Logo from '../../components/ui/Logo';

/** Longueur exacte du code d'accès tiré et envoyé par l'administration. */
const LONGUEUR_CODE = 6;

// « 08:00:00 » → « 08:00 » : l'API renvoie les secondes, inutiles à l'étudiant.
const heure = (valeur) => (valeur ? String(valeur).slice(0, 5) : '--:--');

const PresenceValidationPage = () => {
  const [searchParams] = useSearchParams();
  const tokenFromUrl = searchParams.get('token') || '';

  const [step, setStep] = useState(tokenFromUrl ? 'scan' : 'idle');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [cours, setCours] = useState(null);
  const [coursLoading, setCoursLoading] = useState(!!tokenFromUrl);
  const inputRef = useRef(null);

  const qrToken = tokenFromUrl;

  // ─── Authentification étudiante ───
  //
  // Le scan exige un jeton étudiant (POST /auth/student/login, matricule +
  // code d'accès) : le matricule circule en clair et ne fait que désigner
  // l'étudiant, le code à 6 chiffres est le seul secret. Le jeton
  // est conservé sous une clé DISTINCTE de celle de l'administrateur
  // (src/api/etudiant.js) : un même navigateur peut servir aux deux sans que
  // l'un n'écrase la session de l'autre.
  const [connecte, setConnecte] = useState(aUnJetonEtudiant());
  const [matricule, setMatricule] = useState('');
  const [code, setCode] = useState('');
  const [loginErrors, setLoginErrors] = useState({});
  const [loginLoading, setLoginLoading] = useState(false);
  // Code à usage unique demandé à chaque connexion : il part par e-mail,
  // vaut 2 minutes, et une nouvelle demande attend 45 s (limite serveur).
  const [etapeLogin, setEtapeLogin] = useState(1);
  const [dureeCode, setDureeCode] = useState(2);
  const [envoiCode, setEnvoiCode] = useState(false);
  const champCode = useRef(null);
  const [attenteCode, setAttenteCode] = useState(0);

  useEffect(() => {
    if (attenteCode <= 0) return undefined;
    const minuterie = setTimeout(() => setAttenteCode((s) => s - 1), 1000);
    return () => clearTimeout(minuterie);
  }, [attenteCode]);

  const demanderCode = async () => {
    if (!matricule.trim()) {
      setLoginErrors({ matricule: 'Le matricule est requis.' });
      return;
    }
    setLoginErrors({});
    setEnvoiCode(true);
    try {
      const { data } = await apiEtudiant.post('/auth/student/request-code', { matricule: matricule.trim() });
      setDureeCode(data?.duree_minutes ?? 2);
      setCode('');
      setAttenteCode(45);
      setEtapeLogin(2);
      setTimeout(() => champCode.current?.focus(), 150);
    } catch (err) {
      setLoginErrors({ general: err.response?.data?.message || "Le code n'a pas pu être envoyé." });
    } finally {
      setEnvoiCode(false);
    }
  };

  // L'empreinte d'appareil sert à la détection d'appareil partagé côté serveur.
  const { visitorId } = useFingerprint();

  // Position de l'appareil. Sans elle, toute salle géolocalisée refuse le scan :
  // le serveur ne recevait aucune coordonnée et répondait « position non
  // transmise ». La page ne demandait pourtant jamais l'autorisation.
  const [position, setPosition] = useState(null);
  const [positionRefusee, setPositionRefusee] = useState(false);

  // Charger les infos du cours depuis le token QR. Annulable : le QR étant
  // renouvelé régulièrement, un étudiant peut rescanner avant la fin de la
  // requête précédente, et c'est la réponse du dernier code scanné qui doit
  // faire foi. Point public : pas besoin d'être connecté pour voir le cours.
  useEffect(() => {
    let annule = false;

    (async () => {
      if (!qrToken) {
        if (!annule) setCoursLoading(false);
        return;
      }

      try {
        const data = await recupererCoursParToken(qrToken);

        if (annule) return;

        if (data.success && data.data) {
          setCours(data.data);
          setStep('scan');
        } else {
          setError('QR Code invalide ou expiré.');
          setStep('error');
        }
      } catch {
        if (!annule) {
          setError('QR Code invalide ou expiré. Veuillez scanner un nouveau code.');
          setStep('error');
        }
      } finally {
        if (!annule) setCoursLoading(false);
      }
    })();

    return () => {
      annule = true;
    };
  }, [qrToken]);

  // Demande de la position, uniquement si la salle du cours l'exige : inutile
  // d'ouvrir une invite d'autorisation quand le serveur n'en fera rien.
  useEffect(() => {
    if (!cours?.verification?.gps_requis || position || positionRefusee) return;
    let annule = false;

    (async () => {
      try {
        if (!navigator.geolocation) throw new Error('geolocalisation indisponible');

        const { coords } = await new Promise((resoudre, rejeter) =>
          navigator.geolocation.getCurrentPosition(resoudre, rejeter, {
            // Haute precision : le rayon de georeperage d'une salle est de
            // l'ordre de 50 m, une position approchee au reseau ne suffit pas.
            enableHighAccuracy: true,
            timeout: 12000,
            maximumAge: 30000,
          }),
        );
        if (!annule) setPosition({ latitude: coords.latitude, longitude: coords.longitude });
      } catch {
        // Autorisation refusee, delai depasse, ou materiel indisponible : le
        // serveur enoncera lui-meme le motif du refus.
        if (!annule) setPositionRefusee(true);
      }
    })();

    return () => {
      annule = true;
    };
  }, [cours, position, positionRefusee]);

  // Focus automatique sur le premier champ pertinent (connexion ou validation).
  useEffect(() => {
    if (step === 'scan' && inputRef.current) {
      inputRef.current.focus();
    }
  }, [step, connecte]);

  const handleLogin = async (e) => {
    e.preventDefault();
    const erreurs = {};
    // Contrôle local : le serveur répond avec un message volontairement
    // générique, qui ne dirait pas à l'étudiant que son code est incomplet.
    if (code.trim().length !== LONGUEUR_CODE) {
      erreurs.code = `Le code comporte ${LONGUEUR_CODE} chiffres.`;
    }
    if (Object.keys(erreurs).length > 0) {
      setLoginErrors(erreurs);
      return;
    }
    setLoginErrors({});
    setLoginLoading(true);

    try {
      const { data } = await apiEtudiant.post('/auth/student/login', {
        matricule: matricule.trim(),
        code: code.trim(),
      });

      if (!data.success) {
        throw Object.assign(new Error(data.message || 'Identifiants invalides.'), {
          response: { data },
        });
      }

      enregistrerJetonEtudiant(data.data.token);
      setConnecte(true);
      setCode('');
    } catch (err) {
      const donnees = err.response?.data;
      setLoginErrors({ general: donnees?.message || 'Code invalide ou expiré. Demandez un nouveau code.' });
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = () => {
    effacerJetonEtudiant();
    setConnecte(false);
    setMatricule('');
    setCode('');
    setEtapeLogin(1);
    setLoginErrors({});
  };

  const modifierMatricule = () => {
    setEtapeLogin(1);
    setCode('');
    setLoginErrors({});
  };

  const etapeUn = (e) => {
    e.preventDefault();
    demanderCode();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    setLoading(true);
    setError('');
    setResult(null);

    try {
      // L'étudiant est désigné par le jeton (apiEtudiant l'injecte) : plus
      // d'identifiant posté dans le corps, et plus de défi anti-fraude, voir
      // le docblock de connexion ci-dessus.
      const { data } = await apiEtudiant.post('/presence/scan', {
        token: qrToken,
        device_fingerprint: visitorId || navigator.userAgent || 'unknown',
        // Omises plutot qu'envoyees a null : le serveur distingue « position
        // absente » de « position hors zone », et les messages diffèrent.
        ...(position ? { latitude: position.latitude, longitude: position.longitude } : {}),
      });

      if (data.success) {
        setResult({
          success: true,
          course: data.data?.cours || cours?.cours || 'Cours',
          time: `${heure(cours?.heure_debut)} - ${heure(cours?.heure_fin)}`,
          message: data.message || 'Présence validée avec succès !',
          student: data.data?.etudiant || '',
        });
        setStep('success');
      } else {
        setError(data.message || 'Erreur de validation.');
        setStep('error');
      }
    } catch (err) {
      const status = err.response?.status;
      const msg = err.response?.data?.message;
      if (status === 401) {
        // Jeton étudiant expiré ou révoqué : retour à l'écran de connexion,
        // pas à celui de l'administrateur : ce sont deux sessions distinctes.
        effacerJetonEtudiant();
        setConnecte(false);
        setError('Votre session a expiré. Reconnectez-vous pour valider votre présence.');
      } else if (status === 410) {
        setError('Session expirée. Veuillez scanner un nouveau QR code.');
      } else if (status === 409) {
        setError('Présence déjà validée pour ce cours.');
      } else if (status === 403) {
        setError(msg || "Vous n'êtes pas inscrit à ce cours ou la fenêtre de validation est fermée.");
      } else {
        setError(msg || 'Erreur lors de la validation. Veuillez réessayer.');
      }
      setStep('error');
    } finally {
      setLoading(false);
    }
  };

  const resetAll = () => {
    setStep('idle');
    setResult(null);
    setError('');
    setCours(null);
  };

  // ─── SCREEN: SUCCÈS ───────────────────────────────────
  if (step === 'success' && result?.success) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-surface to-statut-succes-fond flex flex-col">
        <div className="flex-1 flex flex-col items-center justify-center px-6 py-12">
          {/* Animation check */}
          <div className="relative mb-8">
            <div className="w-24 h-24 bg-surface-container-lowest rounded-full flex items-center justify-center shadow-lg shadow-success/20 animate-[bounce-in_0.5s_ease-out]">
              <MdVerified className="text-success" size={56} />
            </div>
            <div className="absolute -top-1 -right-1 w-8 h-8 bg-success rounded-full flex items-center justify-center animate-[bounce-in_0.6s_ease-out_0.2s_both]">
              <FiCheckCircle className="text-white" size={18} />
            </div>
          </div>

          <h1 className="text-3xl font-bold font-headline text-on-surface mb-2 text-center">Présence validée !</h1>
          <p className="text-on-surface-variant text-center mb-8 max-w-xs">
            Votre présence a été enregistrée avec succès.
          </p>

          {/* Course info card */}
          <div className="w-full max-w-sm bg-surface-container-lowest/80 backdrop-blur-sm rounded-2xl p-5 shadow-sm border border-success/20 mb-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-success/10 rounded-xl flex items-center justify-center">
                <FiBookOpen className="text-success" size={20} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm text-on-surface truncate">{result.course}</p>
                <p className="text-xs text-on-surface-variant">{result.time}</p>
              </div>
            </div>
            {result.student && (
              <div className="bg-success/5 rounded-xl p-3 flex items-center gap-3">
                <FiUser className="text-success shrink-0" size={16} />
                <div>
                  <p className="text-xs text-on-surface-variant">Étudiant</p>
                  <p className="text-sm font-semibold text-on-surface">{result.student}</p>
                </div>
              </div>
            )}
          </div>

          <button
            onClick={resetAll}
            className="btn-primaire w-full max-w-sm py-3.5 shadow-lg shadow-primary/20 active:scale-[0.98]"
          >
            <FiArrowRight size={16} />
            Valider une autre présence
          </button>
        </div>

        <footer className="py-6 text-center">
          <p className="text-[10px] font-technical uppercase tracking-widest text-on-surface-variant">
            Système de Gestion de Présence, UAC
          </p>
        </footer>

        <style>{`
          @keyframes bounce-in {
            0% { transform: scale(0); opacity: 0; }
            50% { transform: scale(1.15); }
            100% { transform: scale(1); opacity: 1; }
          }
        `}</style>
      </div>
    );
  }

  // ─── SCREEN: ERREUR ───────────────────────────────────
  if (step === 'error') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-surface to-statut-erreur-fond flex flex-col">
        <div className="flex-1 flex flex-col items-center justify-center px-6 py-12">
          <div className="w-24 h-24 bg-surface-container-lowest rounded-full flex items-center justify-center shadow-lg shadow-error/20 mb-8">
            <FiAlertTriangle className="text-statut-erreur" size={48} />
          </div>

          <h1 className="text-2xl font-bold font-headline text-on-surface mb-2 text-center">Validation échouée</h1>
          <p className="text-on-surface-variant text-center mb-8 max-w-xs">{error}</p>

          <div className="flex flex-col w-full max-w-sm gap-3">
            <button
              onClick={() => {
                setStep('scan');
                setError('');
              }}
              className="btn-primaire w-full py-3.5 shadow-lg shadow-primary/20 active:scale-[0.98]"
            >
              Réessayer
            </button>
            <button onClick={resetAll} className="btn-secondaire w-full py-3">
              Nouveau scan
            </button>
          </div>
        </div>

        <footer className="py-6 text-center">
          <p className="text-[10px] font-technical uppercase tracking-widest text-on-surface-variant">
            Système de Gestion de Présence, UAC
          </p>
        </footer>
      </div>
    );
  }

  // ─── SCREEN: CHARGEMENT DU QR ─────────────────────────
  if (coursLoading) {
    return (
      <div className="min-h-screen bg-surface flex flex-col items-center justify-center px-6">
        <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mb-6">
          <FiLoader className="animate-spin text-primary" size={32} />
        </div>
        <p className="text-on-surface-variant text-sm">Récupération des informations du cours...</p>
      </div>
    );
  }

  // ─── SCREEN: CONNEXION / SCAN (PRINCIPAL) ─────────────
  return (
    <div className="min-h-screen bg-surface flex flex-col">
      {/* En-tête : le logo seul, centré. Le titre reste pour les lecteurs d'écran. */}
      <header className="sticky top-0 z-50 bg-surface-container-lowest/90 backdrop-blur-md border-b border-outline-variant/10">
        <div className="relative max-w-md mx-auto px-5 py-4 flex items-center justify-center">
          <Logo className="h-8 w-auto" />
          {connecte && (
            <button
              onClick={handleLogout}
              title="Se déconnecter"
              aria-label="Se déconnecter"
              className="absolute right-5 top-1/2 -translate-y-1/2 p-2 rounded-full hover:bg-surface-container-high text-on-surface-variant transition-colors"
            >
              <FiLogOut size={16} />
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-md mx-auto w-full px-5 pt-6 pb-12">
        <h1 className="sr-only">Enregistrement de présence</h1>

        {/* Infos cours */}
        {cours && (
          <div className="mb-6 animate-[fadeIn_0.3s_ease-out]">
            <div className="bg-gradient-to-br from-marque to-marque-fonce rounded-2xl p-5 text-white shadow-lg shadow-primary/20">
              <p className="text-white/70 text-[10px] font-bold uppercase tracking-wider mb-2">Cours en cours</p>
              <h2 className="text-xl font-bold font-headline mb-3">{cours.cours || 'Cours'}</h2>
              <div className="flex flex-wrap items-center gap-4 text-white/80 text-xs">
                {cours.heure_debut && (
                  <span className="flex items-center gap-1.5">
                    <FiClock size={13} />
                    {heure(cours.heure_debut)} - {heure(cours.heure_fin)}
                  </span>
                )}
                {cours.salle && (
                  <span className="flex items-center gap-1.5">
                    <FiMapPin size={13} />
                    {cours.salle}
                  </span>
                )}
                {cours.filiere && (
                  <span className="flex items-center gap-1.5">
                    <FiBookOpen size={13} />
                    {cours.filiere}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="animate-[fadeIn_0.3s_ease-out_0.1s_both]">
          {cours?.verification?.wifi_requis && (
            <div className="bg-warning/10 rounded-xl p-3.5 flex items-start gap-2.5 border border-warning/20 mb-5">
              <FiSmartphone className="text-statut-alerte shrink-0 mt-0.5" size={16} />
              <div className="text-sm text-on-surface">
                <p className="font-semibold">Utilisez l'application mobile</p>
                <p className="text-on-surface-variant text-xs mt-0.5">
                  Cette salle vérifie le Wi-Fi, que le navigateur ne peut pas lire.
                </p>
              </div>
            </div>
          )}

          {/* ─── Étape A : connexion en deux temps, comme l'application mobile ───
              1. le matricule, pour recevoir un code par e-mail ;
              2. le code à 6 chiffres reçu, valable quelques minutes. ─────── */}
          {!connecte && etapeLogin === 1 && (
            <form onSubmit={etapeUn} className="space-y-5">
              <div>
                <p className="text-xs font-semibold tracking-wider text-secondary uppercase">Étape 1 sur 2</p>
                <h2 className="font-headline text-2xl font-bold text-on-surface mt-1">Connexion</h2>
                <p className="text-sm text-on-surface-variant mt-1.5">
                  Saisissez votre matricule. Nous enverrons un code de connexion à l'adresse e-mail liée à votre compte.
                </p>
              </div>

              {loginErrors.general && (
                <div className="bg-error/10 rounded-xl p-3.5 flex items-start gap-2.5 border border-error/10 animate-[shake_0.4s_ease-out]">
                  <FiAlertTriangle className="text-statut-erreur shrink-0 mt-0.5" size={16} />
                  <p className="text-sm text-statut-erreur font-medium">{loginErrors.general}</p>
                </div>
              )}

              <div className="space-y-2">
                <label
                  className="block text-xs font-semibold text-on-surface-variant ml-1 uppercase tracking-wider"
                  htmlFor="matricule"
                >
                  Matricule
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-on-surface-variant">
                    <FiUser size={16} />
                  </div>
                  <input
                    ref={inputRef}
                    id="matricule"
                    type="text"
                    value={matricule}
                    onChange={(e) => setMatricule(e.target.value)}
                    placeholder="Ex. 12345678"
                    disabled={envoiCode}
                    autoComplete="username"
                    autoCapitalize="characters"
                    className="w-full bg-surface-container-lowest border-2 border-outline-variant/20 rounded-xl pl-11 pr-4 py-3.5 text-base font-mono focus:border-primary focus:outline-none transition-all disabled:opacity-60"
                  />
                </div>
                {loginErrors.matricule && <p className="text-xs text-statut-erreur ml-1">{loginErrors.matricule}</p>}
              </div>

              <div className="rounded-xl bg-primary/5 p-3.5 flex items-start gap-2.5">
                <FiMail className="text-primary shrink-0 mt-0.5" size={16} />
                <p className="text-sm text-on-surface">Un nouveau code est envoyé à chaque connexion.</p>
              </div>

              <button
                type="submit"
                disabled={envoiCode}
                className="w-full bg-gradient-to-br from-marque to-marque-fonce text-white py-4 rounded-xl font-headline font-bold text-base shadow-lg shadow-primary/20 active:scale-[0.98] transition-all flex items-center justify-center gap-3 disabled:opacity-70 hover:shadow-xl hover:shadow-primary/30"
              >
                {envoiCode ? <FiLoader className="animate-spin" size={20} /> : null}
                {envoiCode ? 'Envoi du code...' : 'Recevoir mon code'}
                {!envoiCode && <FiArrowRight size={20} />}
              </button>
            </form>
          )}

          {!connecte && etapeLogin === 2 && (
            <form onSubmit={handleLogin} className="space-y-5">
              <button
                type="button"
                onClick={modifierMatricule}
                className="inline-flex items-center gap-1 rounded-full bg-surface-container-lowest px-4 py-2 text-sm font-semibold text-primary shadow-sm"
              >
                <FiChevronLeft size={16} />
                Modifier le matricule
              </button>

              <div>
                <p className="text-xs font-semibold tracking-wider text-secondary uppercase">Étape 2 sur 2</p>
                <h2 className="font-headline text-2xl font-bold text-on-surface mt-1">Vérifiez vos e-mails</h2>
                <p className="text-sm text-on-surface-variant mt-1.5">
                  Code envoyé à l'adresse e-mail liée au matricule{' '}
                  <span className="font-mono text-on-surface">{matricule.trim()}</span>.
                </p>
              </div>

              <div className="space-y-2">
                <label
                  className="block text-xs font-semibold text-on-surface-variant ml-1 uppercase tracking-wider"
                  htmlFor="code"
                >
                  Code de connexion
                </label>
                <div className="relative" onClick={() => champCode.current?.focus()}>
                  <div className="flex gap-2" aria-hidden="true">
                    {Array.from({ length: LONGUEUR_CODE }).map((_, i) => {
                      const rempli = i < code.length;
                      const actif = i === code.length;
                      const bordure = loginErrors.general
                        ? 'border-statut-erreur'
                        : rempli
                          ? 'border-primary'
                          : actif
                            ? 'border-secondary'
                            : 'border-outline-variant/30';
                      return (
                        <div
                          key={i}
                          className={`flex-1 h-14 rounded-xl border-2 bg-surface-container-lowest flex items-center justify-center font-mono text-xl text-on-surface ${bordure}`}
                        >
                          {code[i] ?? ''}
                        </div>
                      );
                    })}
                  </div>
                  {/* Champ réel, transparent : il garde le collage et le
                      remplissage automatique du code reçu par e-mail. */}
                  <input
                    ref={champCode}
                    id="code"
                    type="text"
                    inputMode="numeric"
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, LONGUEUR_CODE))}
                    maxLength={LONGUEUR_CODE}
                    disabled={loginLoading}
                    autoComplete="one-time-code"
                    aria-label="Code de connexion"
                    className="absolute inset-0 w-full h-full opacity-0 cursor-text"
                  />
                </div>
                <p className="text-xs text-on-surface-variant ml-1">
                  Valable {dureeCode} minute{dureeCode > 1 ? 's' : ''}, utilisable une seule fois.
                </p>
                {loginErrors.code && <p className="text-xs text-statut-erreur ml-1">{loginErrors.code}</p>}
                {loginErrors.general && <p className="text-xs text-statut-erreur ml-1">{loginErrors.general}</p>}
              </div>

              <p className="text-sm text-on-surface-variant">
                Rien reçu ? Regardez dans les spams, puis{' '}
                <button
                  type="button"
                  onClick={demanderCode}
                  disabled={envoiCode || attenteCode > 0 || loginLoading}
                  className="font-semibold text-primary underline disabled:text-on-surface-variant disabled:no-underline"
                >
                  {envoiCode
                    ? 'envoi du code...'
                    : attenteCode > 0
                      ? `renvoyer le code dans 0:${String(attenteCode).padStart(2, '0')}`
                      : 'renvoyer le code'}
                </button>
              </p>

              <button
                type="submit"
                disabled={loginLoading}
                className="w-full bg-gradient-to-br from-marque to-marque-fonce text-white py-4 rounded-xl font-headline font-bold text-base shadow-lg shadow-primary/20 active:scale-[0.98] transition-all flex items-center justify-center gap-3 disabled:opacity-70 hover:shadow-xl hover:shadow-primary/30"
              >
                {loginLoading ? <FiLoader className="animate-spin" size={20} /> : null}
                {loginLoading ? 'Connexion...' : 'Se connecter'}
              </button>
            </form>
          )}

          {/* ─── Étape B : validation (connecté) ───────────────────────── */}
          {connecte && (
            <form onSubmit={handleSubmit} className="space-y-5">
              {error && (
                <div className="bg-error/10 rounded-xl p-3.5 flex items-start gap-2.5 border border-error/10 animate-[shake_0.4s_ease-out]">
                  <FiAlertTriangle className="text-statut-erreur shrink-0 mt-0.5" size={16} />
                  <p className="text-sm text-statut-erreur font-medium">{error}</p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-gradient-to-br from-marque to-marque-fonce text-white py-4 rounded-xl font-headline font-bold text-base shadow-lg shadow-primary/20 active:scale-[0.98] transition-all flex items-center justify-center gap-3 disabled:opacity-70 hover:shadow-xl hover:shadow-primary/30"
              >
                {loading ? <FiLoader className="animate-spin" size={20} /> : <FiCheckCircle size={20} />}
                {loading ? 'Validation...' : 'Valider ma présence'}
              </button>
            </form>
          )}
        </div>
      </main>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-4px); }
          75% { transform: translateX(4px); }
        }
      `}</style>
    </div>
  );
};

export default PresenceValidationPage;
