@component('mail::message')
# Votre code de connexion

Bonjour **{{ $prenom }} {{ $nom }}**,

Voici le code demandé pour vous connecter à UAC Présences avec le matricule **{{ $matricule }}** :

@component('mail::panel')
# {{ $code }}
@endcomponent

Ce code est valable **{{ $duree }} minutes** et ne sert qu'une seule fois.
Ne le communiquez à personne : toute présence validée avec lui vous sera imputée.

Si vous n'avez pas demandé ce code, ignorez simplement ce message.

Cordialement,<br>
{{ config('app.name') }}
@endcomponent
