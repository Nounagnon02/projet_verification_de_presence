<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Etudiant;
use Illuminate\Support\Facades\Hash;

/**
 * Tirage et attribution du code d'accès d'un étudiant.
 *
 * Ce code est le seul secret de la connexion étudiante : l'email et
 * l'identifiant unique sont tous deux déterministes (voir IdentifiantService),
 * donc reconstituables par un camarade de promotion.
 *
 * Deux règles tiennent tout le reste :
 *   - le code en clair n'existe que le temps de l'e-mail qui le transporte ;
 *     la base ne conserve que son hachage ;
 *   - il n'est jamais retourné par une API ni écrit dans un journal. Une
 *     réponse HTTP qui le contiendrait le rendrait lisible dans les journaux
 *     du répartiteur, et le rendrait donc public.
 */
class CodeAccesEtudiant
{
    /** Longueur imposée par la saisie mobile : six chiffres, pavé numérique. */
    public const LONGUEUR = 6;

    /**
     * Durée de validité d'un code, en minutes. Le code n'est plus fixe :
     * l'étudiant en demande un à chaque connexion, et un code oublié dans une
     * boîte mail ne doit pas rester utilisable indéfiniment.
     */
    public const DUREE_MINUTES = 2;

    /**
     * Tire un code à six chiffres.
     *
     * random_int et non rand() : le générateur doit être cryptographique, sans
     * quoi les codes d'une même minute sont prédictibles à partir d'un seul.
     * Le pavage à gauche conserve les codes commençant par zéro, qui seraient
     * sinon écartés — un dixième de l'espace de tirage perdu.
     */
    public static function tirer(): string
    {
        return str_pad((string) random_int(0, 999999), self::LONGUEUR, '0', STR_PAD_LEFT);
    }

    /**
     * Attribue un code neuf à l'étudiant et renvoie sa valeur en clair, à
     * l'usage exclusif de l'e-mail d'identifiants.
     *
     * L'appelant ne doit ni la journaliser ni la renvoyer au client.
     */
    public static function attribuer(Etudiant $etudiant): string
    {
        $code = self::tirer();

        $etudiant->forceFill([
            'code_acces'          => Hash::make($code),
            'code_acces_expire_a' => now()->addMinutes(self::DUREE_MINUTES),
        ])->save();

        return $code;
    }

    /**
     * Vrai si le code proposé est celui en cours et n'a pas expiré.
     *
     * Un code sans échéance (attribué avant l'introduction des codes à usage
     * unique) est refusé : il n'y a plus de code fixe.
     */
    public static function verifier(Etudiant $etudiant, string $code): bool
    {
        if (!$etudiant->code_acces || !$etudiant->code_acces_expire_a) {
            return false;
        }

        if ($etudiant->code_acces_expire_a->isPast()) {
            return false;
        }

        return Hash::check($code, $etudiant->code_acces);
    }

    /**
     * Efface le code après une connexion réussie : il ne sert qu'une fois.
     */
    public static function consommer(Etudiant $etudiant): void
    {
        $etudiant->forceFill([
            'code_acces'          => null,
            'code_acces_expire_a' => null,
        ])->save();
    }
}
