<?php

namespace Tests\Feature\Auth;

use App\Models\Etudiant;
use App\Services\CodeAccesEtudiant;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Demande d'un code de connexion à usage unique (POST /auth/student/request-code).
 *
 * Le code part par e-mail, vaut CodeAccesEtudiant::DUREE_MINUTES minutes et ne
 * sert qu'une fois. La réponse ne dit pas si le matricule existe.
 */
class StudentCodeRequestTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        // Transport « array » : les messages restent en mémoire et le test lit
        // le code dans le corps de l'e-mail, comme le ferait l'étudiant.
        config(['mail.default' => 'array']);
    }

    private function etudiant(): Etudiant
    {
        $sfx = Str::random(6);

        return Etudiant::create([
            'nom' => 'CODE', 'prenom' => $sfx, 'matricule' => 'RC-' . $sfx,
            'filiere_id' => $this->uneFiliere()->id, 'annee_id' => $this->anneeActive()->id,
            'email' => strtolower("rc-{$sfx}@example.test"), 'identifiant_unique' => 'RC_' . $sfx,
        ]);
    }

    /** @return list<\Symfony\Component\Mime\Email> */
    private function messagesEnvoyes(): array
    {
        return array_map(
            fn($m) => $m->getOriginalMessage(),
            iterator_to_array(Mail::mailer('array')->getSymfonyTransport()->messages()),
        );
    }

    private function codeDuDernierEmail(): string
    {
        $messages = $this->messagesEnvoyes();
        $this->assertNotEmpty($messages, 'Aucun e-mail envoyé.');
        preg_match('/\b(\d{6})\b/', end($messages)->getTextBody() ?? end($messages)->getHtmlBody(), $m);
        $this->assertNotEmpty($m, 'Code introuvable dans l\'e-mail.');

        return $m[1];
    }

    public function test_le_code_recu_par_email_ouvre_la_session(): void
    {
        $etudiant = $this->etudiant();

        $reponse = $this->postJson('/api/auth/student/request-code', ['matricule' => $etudiant->matricule]);

        $reponse->assertOk()->assertJsonPath('success', true)
            ->assertJsonPath('duree_minutes', CodeAccesEtudiant::DUREE_MINUTES);

        $code = $this->codeDuDernierEmail();
        // Le code ne ressort jamais dans la réponse HTTP.
        $this->assertStringNotContainsString($code, $reponse->getContent());
        $messages = $this->messagesEnvoyes();
        $this->assertSame($etudiant->email, end($messages)->getTo()[0]->getAddress());

        $this->postJson('/api/auth/student/login', ['matricule' => $etudiant->matricule, 'code' => $code])
            ->assertOk()->assertJsonPath('success', true);
    }

    public function test_le_code_expire_apres_la_duree_prevue(): void
    {
        $etudiant = $this->etudiant();
        $this->postJson('/api/auth/student/request-code', ['matricule' => $etudiant->matricule])->assertOk();
        $code = $this->codeDuDernierEmail();

        $this->travel(CodeAccesEtudiant::DUREE_MINUTES * 60 + 1)->seconds();

        $this->postJson('/api/auth/student/login', ['matricule' => $etudiant->matricule, 'code' => $code])
            ->assertStatus(422);
    }

    public function test_un_matricule_inconnu_recoit_la_meme_reponse_sans_email(): void
    {
        $inconnu = $this->postJson('/api/auth/student/request-code', ['matricule' => 'INCONNU-' . Str::random(6)]);

        $inconnu->assertOk()->assertJsonPath('success', true);
        $this->assertEmpty($this->messagesEnvoyes());

        $connu = $this->postJson('/api/auth/student/request-code', ['matricule' => $this->etudiant()->matricule]);
        $this->assertSame($connu->json('message'), $inconnu->json('message'));
    }

    public function test_une_nouvelle_demande_attend_45_secondes(): void
    {
        $etudiant = $this->etudiant();

        $this->postJson('/api/auth/student/request-code', ['matricule' => $etudiant->matricule])->assertOk();
        $this->postJson('/api/auth/student/request-code', ['matricule' => $etudiant->matricule])->assertStatus(429);

        $this->travel(46)->seconds();
        $this->postJson('/api/auth/student/request-code', ['matricule' => $etudiant->matricule])->assertOk();
    }

    public function test_un_nouveau_code_remplace_le_precedent(): void
    {
        $etudiant = $this->etudiant();
        $this->postJson('/api/auth/student/request-code', ['matricule' => $etudiant->matricule]);
        $ancien = $this->codeDuDernierEmail();

        $this->travel(46)->seconds();
        $this->postJson('/api/auth/student/request-code', ['matricule' => $etudiant->matricule]);
        $nouveau = $this->codeDuDernierEmail();

        if ($ancien !== $nouveau) {
            $this->postJson('/api/auth/student/login', ['matricule' => $etudiant->matricule, 'code' => $ancien])
                ->assertStatus(422);
        }
        $this->postJson('/api/auth/student/login', ['matricule' => $etudiant->matricule, 'code' => $nouveau])
            ->assertOk();
    }

    public function test_sans_matricule_est_refuse(): void
    {
        $this->postJson('/api/auth/student/request-code', [])->assertStatus(422);
    }
}
