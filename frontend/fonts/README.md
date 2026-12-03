# Polices EventCampus

Les tokens préparent Space Grotesk pour les titres et Inter pour le corps.
Les polices ne sont pas embarquées dans cette phase : le téléchargement des
sources officielles était inaccessible dans l'environnement d'exécution.
La galerie utilise donc Arial pour les titres et Segoe UI / Arial pour le corps.
Elle fonctionne hors ligne et ne contacte aucun CDN.

Pour une intégration ultérieure : récupérer les fichiers depuis les dépôts
officiels Google Fonts (`ofl/spacegrotesk`, `ofl/inter`), vérifier la licence
SIL Open Font License de chaque famille, conserver les licences dans ce dossier,
puis ajouter des déclarations `@font-face` avec `font-display: swap` dans
`base.css`. Éviter les sources `local()` afin de garder une démonstration
reproductible d'une machine à l'autre. Ne pas ajouter de référence à un fichier
absent.
