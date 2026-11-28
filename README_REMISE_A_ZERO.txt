FAB PLANNING — REMISE A ZERO

Compte Fabien conserve : 1cdccd72-80b9-4a5f-af03-412cc361609e

IMPORTANT :
- Le script REMISE_A_ZERO_EQUIPE.sql efface les donnees applicatives de test : chantiers, invitations/participations, disponibilites, commentaires et profils d'equipe sauf Fabien.
- Il ne supprime pas les utilisateurs dans Authentication > Users. C'est volontaire : le SQL public ne doit pas manipuler auth.users directement.
- Faire une sauvegarde avant execution.

ORDRE :
1. Supabase > SQL Editor > New query.
2. Ouvrir REMISE_A_ZERO_EQUIPE.sql, copier tout le contenu et Run une seule fois.
3. Verifier que le controle final affiche un seul profil : Fabien, et 0 ligne dans les quatre tables de donnees.
4. Supabase > Authentication > Users : supprimer les anciens comptes anonymes de test sauf le compte conserve de Fabien (UID ci-dessus). Ne jamais supprimer le compte Fabien.
5. Sur le telephone de Fabien, garder la session existante et ouvrir l'application.
6. Sur le telephone de Laurent : ouvrir l'application, saisir Laurent et PIN 1234, puis creer son profil.
7. Sur le telephone de Kiki : ouvrir l'application, saisir Kiki et PIN 0000, puis creer son profil.

NOTE SUR LES PIN : dans la version actuelle du code, le PIN est conserve localement sur chaque telephone (localStorage) et n'est pas stocke/valide dans Supabase. Il ne constitue donc pas une authentification centralisee ni une recuperation de compte. Chaque collegue doit creer son profil depuis son propre telephone.
