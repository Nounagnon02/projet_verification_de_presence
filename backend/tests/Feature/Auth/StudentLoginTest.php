<?php

namespace Tests\Feature\Auth;

use App\Models\Etudiant;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Connexion étudiante : matricule + code d'accès.
 *
 * Le matricule circule en clair, il ne fait que désigner l'étudiant ; le code
 * d'accès est le seul secret. L'ancien format (email + identifiant unique +
 * code) est retiré : il n'ajoutait aucune protection, l'email et l'identifiant
 * étant déterministes (voir IdentifiantService).
 */
class StudentLoginTest extends TestCase
{
    /**
     * « code_acces » n'est pas dans le $fillable du modèle : ce champ n'est
     * écrit que par forceFill() (voir CodeAccesEtudiant::attribuer(), qui suit
     * le même motif), pour qu'aucune création ou mise à jour en masse ne
     * puisse le fixer à une valeur choisie par l'appelant.
     */
    private function etudiantAvecCode(string $code = '654321'): Etudiant
    {
        $sfx = Str::random(6);
        $etudiant = Etudiant::create([
            'nom' => 'CONNEXION', 'prenom' => $sfx, 'matricule' => 'SL-' . $sfx,
            'filiere_id' => $this->uneFiliere()->id, 'annee_id' => $this->anneeActive()->id,
            'email' => strtolower("sl-{$sfx}@example.test"), 'identifiant_unique' => 'SL_' . $sfx,
        ]);

        $etudiant->forceFill([
            'code_acces'          => Hash::make($code),
            'code_acces_expire_a' => now()->addMinutes(2),
        ])->save();

        return $etudiant;
    }

    private function connecter(Etudiant $etudiant, string $code): \Illuminate\Testing\TestResponse
    {
        return $this->postJson('/api/auth/student/login', [
            'matricule' => $etudiant->matricule,
            'code'      => $code,
        ]);
    }

    public function test_connexion_reussie_avec_le_bon_code(): void
    {
        $etudiant = $this->etudiantAvecCode('111222');

        $reponse = $this->connecter($etudiant, '111222');

        $reponse->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.user.email', $etudiant->email);
        $this->assertNotEmpty($reponse->json('data.token'));

        // Le code ne ressort jamais, ni dans la réponse ni ailleurs.
        $this->assertStringNotContainsString('111222', $reponse->getContent());
    }

    public function test_mauvais_code_est_refuse_avec_le_message_generique(): void
    {
        $etudiant = $this->etudiantAvecCode('111222');

        $this->connecter($etudiant, '999999')
            ->assertStatus(422)
            ->assertJsonPath('message', 'Matricule ou code invalide, ou code expiré. Demandez un nouveau code.');
    }

    public function test_etudiant_sans_code_demande_est_refuse(): void
    {
        $sfx = Str::random(6);
        $etudiant = Etudiant::create([
            'nom' => 'SANSCODE', 'prenom' => $sfx, 'matricule' => 'NC-' . $sfx,
            'filiere_id' => $this->uneFiliere()->id, 'annee_id' => $this->anneeActive()->id,
            'email' => strtolower("nc-{$sfx}@example.test"), 'identifiant_unique' => 'NC_' . $sfx,
        ]);

        $this->connecter($etudiant, '000000')->assertStatus(422);
    }

    public function test_un_code_fixe_sans_echeance_est_refuse(): void
    {
        // Codes attribués avant les codes à usage unique : plus de code fixe.
        $etudiant = $this->etudiantAvecCode('111222');
        $etudiant->forceFill(['code_acces_expire_a' => null])->save();

        $this->connecter($etudiant, '111222')->assertStatus(422);
    }

    public function test_un_code_expire_est_refuse(): void
    {
        $etudiant = $this->etudiantAvecCode('111222');
        $etudiant->forceFill(['code_acces_expire_a' => now()->subMinute()])->save();

        $this->connecter($etudiant, '111222')->assertStatus(422);
    }

    public function test_un_etudiant_connecte_peut_lire_son_profil(): void
    {
        // L'application mobile appelle /api/user à chaque démarrage : la route
        // échouait en 500 pour un jeton étudiant (relation « etablissement »
        // absente du modèle Etudiant), ce qui pouvait déconnecter l'étudiant.
        $etudiant = $this->etudiantAvecCode();
        $token = $etudiant->createToken('mobile')->plainTextToken;

        $this->withToken($token)->getJson('/api/user')
            ->assertOk()
            ->assertJsonPath('matricule', $etudiant->matricule);
    }

    public function test_le_code_ne_sert_qu_une_fois(): void
    {
        $etudiant = $this->etudiantAvecCode('111222');

        $this->connecter($etudiant, '111222')->assertOk();
        $this->connecter($etudiant, '111222')->assertStatus(422);
    }

    public function test_la_connexion_revoque_les_jetons_precedents(): void
    {
        $etudiant = $this->etudiantAvecCode('111222');
        $ancien = $etudiant->createToken('mobile-app', ['etudiant'])->plainTextToken;

        $this->connecter($etudiant, '111222')->assertOk();

        $this->withToken($ancien)->getJson('/api/auth/student/me')->assertStatus(401);
    }

    public function test_le_jeton_emis_porte_la_capacite_etudiant_et_non_admin(): void
    {
        $etudiant = $this->etudiantAvecCode('111222');
        $token = $this->connecter($etudiant, '111222')->json('data.token');

        // Un jeton étudiant ne doit pas franchir une route admin.
        $this->withToken($token)->getJson('/api/admin/dashboard')->assertStatus(403);
    }

    // ------------------------------------------------------------------
    // Connexion courte : matricule + code (format de l'application actuelle)
    // ------------------------------------------------------------------

    public function test_connexion_avec_le_matricule_et_le_code(): void
    {
        $etudiant = $this->etudiantAvecCode('111222');

        $reponse = $this->postJson('/api/auth/student/login', [
            'matricule' => $etudiant->matricule,
            'code'      => '111222',
        ]);

        $reponse->assertOk()->assertJsonPath('data.user.email', $etudiant->email);
        $this->assertNotEmpty($reponse->json('data.token'));
    }

    public function test_le_matricule_ignore_la_casse_et_les_espaces(): void
    {
        $etudiant = $this->etudiantAvecCode('111222');

        $this->postJson('/api/auth/student/login', [
            'matricule' => '  ' . mb_strtolower($etudiant->matricule) . ' ',
            'code'      => '111222',
        ])->assertOk();
    }

    public function test_matricule_avec_mauvais_code_ou_inconnu_donne_le_message_generique(): void
    {
        $etudiant = $this->etudiantAvecCode('111222');

        $this->postJson('/api/auth/student/login', ['matricule' => $etudiant->matricule, 'code' => '999999'])
            ->assertStatus(422)->assertJsonPath('message', 'Matricule ou code invalide, ou code expiré. Demandez un nouveau code.');

        $this->postJson('/api/auth/student/login', ['matricule' => 'INCONNU-' . Str::random(6), 'code' => '111222'])
            ->assertStatus(422)->assertJsonPath('message', 'Matricule ou code invalide, ou code expiré. Demandez un nouveau code.');
    }

    public function test_sans_matricule_est_refuse(): void
    {
        $this->postJson('/api/auth/student/login', ['code' => '111222'])->assertStatus(422);
    }

    public function test_l_ancien_format_email_et_identifiant_est_refuse(): void
    {
        // Retiré : l'email et l'identifiant unique ne doivent plus ouvrir de
        // session, même exacts et accompagnés du bon code.
        $etudiant = $this->etudiantAvecCode('111222');

        $this->postJson('/api/auth/student/login', [
            'email'              => $etudiant->email,
            'identifiant_unique' => $etudiant->identifiant_unique,
            'code'               => '111222',
        ])->assertStatus(422);
    }

    public function test_les_essais_sont_limites_par_matricule(): void
    {
        $etudiant = $this->etudiantAvecCode('111222');

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/auth/student/login', ['matricule' => $etudiant->matricule, 'code' => '000000'])
                ->assertStatus(422);
        }

        // Même compte écrit autrement : la limite porte sur le compte, pas
        // sur la chaîne saisie.
        $this->postJson('/api/auth/student/login', ['matricule' => mb_strtolower($etudiant->matricule), 'code' => '111222'])
            ->assertStatus(429);
    }
}
