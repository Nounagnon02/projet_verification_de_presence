<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Etudiant;
use App\Services\CodeAccesEtudiant;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Validator;

class StudentAuthController extends Controller
{
    /**
     * Message unique de refus. Distinguer « matricule inconnu » et « code
     * erroné » transformerait la connexion en oracle : le premier message
     * dirait quel étudiant existe. Un seul et même texte pour les deux.
     */
    private const REFUS = 'Matricule ou code invalide, ou code expiré. Demandez un nouveau code.';

    /**
     * Authentifie un étudiant avec son matricule et son code d'accès.
     *
     * Le code d'accès est le seul secret : le matricule figure sur la carte
     * d'étudiant et circule en clair. Demander en plus l'email et l'identifiant
     * unique n'ajoutait aucune protection (tous deux sont déterministes, voir
     * IdentifiantService) mais allongeait la saisie : la sécurité repose sur
     * le code et sur la limite d'essais par compte (AppServiceProvider).
     *
     * POST /api/auth/student/login
     */
    public function login(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'matricule' => 'required|string|max:64',
            'code'      => 'required|string',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => self::REFUS,
                'errors'  => $validator->errors(),
            ], 422);
        }

        // Casse et espaces ignorés : un matricule tapé au clavier du téléphone
        // arrive souvent avec une majuscule ou un espace en trop.
        $etudiant = Etudiant::whereRaw('LOWER(matricule) = ?', [mb_strtolower(trim((string) $request->input('matricule')))])
            ->first();

        if (!$etudiant) {
            return response()->json([
                'success' => false,
                'message' => self::REFUS,
            ], 422);
        }

        // Code demandé, non expiré, et utilisé une seule fois : il n'y a plus
        // de code fixe. Un code absent, expiré ou faux reçoit le même refus
        // générique ; l'écran invite à redemander un code.
        if (!CodeAccesEtudiant::verifier($etudiant, (string) $request->input('code'))) {
            return response()->json([
                'success' => false,
                'message' => self::REFUS,
            ], 422);
        }

        CodeAccesEtudiant::consommer($etudiant);

        // Révoquer les anciens tokens de cet étudiant
        $etudiant->tokens()->delete();

        // Capacité explicite « etudiant ». Sans elle, le token porterait « * » et
        // franchirait les contrôles des routes d'administration : auth:sanctum
        // authentifie indifféremment un utilisateur et un étudiant.
        $token = $etudiant->createToken('mobile-app', ['etudiant'])->plainTextToken;

        return response()->json([
            'success' => true,
            'message' => 'Connecté avec succès.',
            'data'    => [
                'user'  => [
                    'id'                 => $etudiant->id,
                    'nom'                => $etudiant->nom,
                    'prenom'             => $etudiant->prenom,
                    'email'              => $etudiant->email,
                    'matricule'          => $etudiant->matricule,
                    'identifiant_unique' => $etudiant->identifiant_unique,
                    'role'               => 'etudiant',
                    'est_responsable'    => (bool) $etudiant->est_responsable,
                    'filiere_id'         => $etudiant->filiere_id,
                    'annee_id'           => $etudiant->annee_id,
                ],
                'token' => $token,
            ],
        ]);
    }

    /**
     * Envoie un code de connexion à usage unique à l'e-mail de l'étudiant.
     *
     * La réponse est la même que le matricule existe ou non : elle ne doit pas
     * servir à vérifier qui est inscrit. Le code n'apparaît ni dans la réponse
     * ni dans les journaux. Le rythme des demandes est limité par matricule
     * et par adresse IP (« student-code », AppServiceProvider).
     *
     * POST /api/auth/student/request-code
     */
    public function requestCode(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'matricule' => 'required|string|max:64',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Le matricule est requis.',
                'errors'  => $validator->errors(),
            ], 422);
        }

        $reponse = response()->json([
            'success'       => true,
            'message'       => "Si ce matricule est inscrit, un code a été envoyé à l'adresse e-mail associée.",
            'duree_minutes' => CodeAccesEtudiant::DUREE_MINUTES,
        ]);

        $etudiant = Etudiant::whereRaw('LOWER(matricule) = ?', [mb_strtolower(trim((string) $request->input('matricule')))])
            ->first();

        if (!$etudiant || !$etudiant->email) {
            return $reponse;
        }

        $code = CodeAccesEtudiant::attribuer($etudiant);

        try {
            // Envoi immédiat, hors file d'attente : l'étudiant attend son code
            // devant l'écran, un passage différé du worker le ferait patienter.
            Mail::send('emails.code-connexion', [
                'nom'       => $etudiant->nom,
                'prenom'    => $etudiant->prenom,
                'matricule' => $etudiant->matricule,
                'code'      => $code,
                'duree'     => CodeAccesEtudiant::DUREE_MINUTES,
            ], function ($message) use ($etudiant) {
                $message->to($etudiant->email)
                    ->subject('Votre code de connexion - UAC Présences');
            });
        } catch (\Throwable $e) {
            // Jamais le code dans le journal : seulement l'étudiant et l'erreur.
            Log::error("Envoi du code de connexion impossible pour {$etudiant->matricule} : " . $e->getMessage());

            return response()->json([
                'success' => false,
                'message' => "L'e-mail n'a pas pu être envoyé. Réessayez dans un instant.",
            ], 503);
        }

        return $reponse;
    }

    /**
     * Retourne l'étudiant connecté via son token.
     *
     * GET /api/auth/student/me
     */
    public function me(Request $request): JsonResponse
    {
        // L'authentification est faite par le middleware auth:sanctum, qui
        // vérifie le hash du token. Ne jamais résoudre un token par son seul
        // ID : l'ID est public et la partie secrète ne serait pas contrôlée.
        $etudiant = $request->user();

        if (!$etudiant instanceof Etudiant) {
            return response()->json([
                'success' => false,
                'message' => 'Token invalide ou expiré.',
            ], 401);
        }

        return response()->json([
            'success' => true,
            'message' => 'Profil récupéré.',
            'data'    => [
                'id'                 => $etudiant->id,
                'nom'                => $etudiant->nom,
                'prenom'             => $etudiant->prenom,
                'email'              => $etudiant->email,
                'matricule'          => $etudiant->matricule,
                'identifiant_unique' => $etudiant->identifiant_unique,
                'role'               => 'etudiant',
                'est_responsable'    => (bool) $etudiant->est_responsable,
                'filiere_id'         => $etudiant->filiere_id,
                'annee_id'           => $etudiant->annee_id,
            ],
        ]);
    }

    /**
     * Déconnecte l'étudiant (révoque le token).
     *
     * POST /api/auth/student/logout
     */
    public function logout(Request $request): JsonResponse
    {
        // Ne révoque que le token présenté, après vérification par Sanctum.
        $request->user()?->currentAccessToken()?->delete();

        return response()->json([
            'success' => true,
            'message' => 'Déconnecté avec succès.',
        ]);
    }
}
