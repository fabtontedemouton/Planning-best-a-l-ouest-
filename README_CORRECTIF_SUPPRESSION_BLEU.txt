FAB PLANNING - Correctif suppression et journée bleue

1) Sauvegarder Supabase.
2) Exécuter une seule fois CORRECTIF_SUPPRESSION_EQUIPE_ET_JOURNEE_BLEUE.sql dans Supabase SQL Editor.
3) Remplacer les fichiers du dépôt par le contenu de ce ZIP.
4) Reconstruire l'APK et installer la nouvelle version.

Modifications :
- Tous les membres actifs peuvent supprimer n'importe quel chantier (confirmation conservée).
- Le panneau d'une journée comporte un bouton bleu « Valider la journée ».
- Cette action enregistre le statut personnel 'validated' pour la journée, sans créer de faux chantier.
- La case du calendrier apparaît bleue pour le membre connecté.

Les invitations et leurs réponses individuelles ne sont pas modifiées.
Ne pas réinitialiser Supabase ni supprimer les comptes.
