# EventCampus

## Présentation

EventCampus est une application web de gestion d'événements étudiants.

L'objectif est de permettre aux étudiants de créer, consulter et rejoindre des événements tout en facilitant leur gestion et leur modération.

## Équipe

Projet réalisé par une équipe de 3 étudiants.

## Technologies

- HTML
- CSS
- JavaScript
- Java
- Spring Boot
- Maven
- MySQL
- SQL
- JUnit
- Mockito
- Git
- GitHub

## Fonctionnalités principales

- Création de compte et connexion
- Création d'événements
- Consultation des événements
- Recherche et filtres
- Inscription aux événements
- Gestion des participants
- QR Code pour la présence
- Système de modération
- Historique des événements
- Espace personnel

## Organisation du projet

- `frontend/` : partie interface utilisateur
- `backend/` : partie serveur et API

## Configuration et lancement

Le profil `dev` conserve les valeurs locales de WAMP (MySQL sur `localhost`,
utilisateur `root` sans mot de passe par défaut). Utilise-le uniquement en
développement :

```powershell
Set-Location backend
mvn spring-boot:run "-Dspring-boot.run.profiles=dev"
```

Le profil `prod` ne fournit aucun identifiant de base par défaut. Configure
`DB_URL`, `DB_USER` et `DB_PASSWORD` dans l'environnement avant de démarrer
l'application avec `SPRING_PROFILES_ACTIVE=prod`. Le cookie de session y est
marqué `Secure` : le site doit être servi en HTTPS.

En développement, le backend écoute sur le port `8080`. Les pages frontend
chargent `js/api.js` comme point d'entrée commun aux appels API. Utilise
`window.EventCampusApi.fetch(...)` pour conserver les cookies de session et
transmettre le jeton CSRF sur les requêtes de modification. Les signalements
restent indisponibles jusqu'à l'ajout de leurs routes dans le backend.

`frontend/css/espace.css` reste le point d'entrée des styles d'espace ; il
importe les modules de base, composants, compte et responsive dans cet ordre.
