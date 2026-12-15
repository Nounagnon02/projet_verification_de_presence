<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Échéance du code d'accès : le code de connexion n'est plus fixe.
 *
 * L'étudiant demande un code à chaque connexion (POST
 * /auth/student/request-code). Le code tiré est valable quelques minutes
 * (CodeAccesEtudiant::DUREE_MINUTES) et n'est utilisable qu'une fois : la
 * connexion réussie efface le hachage et l'échéance.
 *
 * Nullable : un code sans échéance — tous ceux attribués avant cette
 * migration — est désormais refusé. L'étudiant concerné demande simplement un
 * nouveau code depuis l'application.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('etudiants', function (Blueprint $table) {
            $table->timestamp('code_acces_expire_a')->nullable()->after('code_acces');
        });
    }

    public function down(): void
    {
        Schema::table('etudiants', function (Blueprint $table) {
            $table->dropColumn('code_acces_expire_a');
        });
    }
};
