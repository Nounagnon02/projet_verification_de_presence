@component('mail::message')
# Vos identifiants de connexion - Présence

Bonjour **{{ $prenom }} {{ $nom }}**,

Votre inscription dans le système de gestion de présence a été finalisée.

## Matricule

@component('mail::panel')
**{{ $matricule }}**
@endcomponent

{{-- Le code n'accompagne le matricule que lorsqu'il vient d'être tiré : il
     n'est jamais relu depuis la base, qui n'en garde que le hachage. Un renvoi
     d'identifiants sans nouveau tirage n'a donc rien à afficher ici. --}}
@isset($code)
## Code d'accès

@component('mail::panel')
**{{ $code }}**
@endcomponent

Ce code est **personnel et secret**, valable **{{ \App\Services\CodeAccesEtudiant::DUREE_MINUTES }} minutes** et
utilisable une seule fois. Ne le communiquez à aucun camarade : toute présence
validée avec lui vous sera imputée.
@endisset

**Filière :** {{ $filiere }}<br>
**Année académique :** {{ $annee }}

@isset($code)
Dans l'application, connectez-vous avec votre **matricule** et ce **code** pour
**valider votre présence** aux cours.
@endisset

À chaque connexion, saisissez votre **matricule** puis touchez **« Recevoir mon code »** :
un nouveau code vous est envoyé par e-mail.

@component('mail::button', ['url' => config('app.frontend_url') . '/attendance/validate'])
Valider ma présence
@endcomponent

Cordialement,<br>
**L'équipe Présence**
@endcomponent
