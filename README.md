# Ciné-Salon 2.0 — POWERED BY BLACK CODEUR 🇸🇳

Watch party avec salons privés, partage d’écran via Jitsi Meet et chat en direct. Hyperbeam et le lecteur MP4 local ne sont plus utilisés.

## Fonctionnalités
- Création de salons avec code unique et lien d’invitation.
- Liste des participants et transfert automatique du rôle d’hôte.
- Chat temps réel via Socket.IO.
- Salle Jitsi Meet intégrée à chaque salon avec partage d’écran.
- Bouton de partage affiché uniquement à l’hôte dans l’interface Ciné-Salon.
- Interface responsive et signature POWERED BY BLACK CODEUR.

## Comment regarder un site web ensemble
1. Rejoins ou crée un salon Ciné-Salon.
2. L’hôte ouvre le site vidéo dans un autre onglet du navigateur.
3. Reviens dans Ciné-Salon et clique sur **Partager mon onglet**.
4. Choisis l’onglet du site vidéo dans la fenêtre du navigateur.
5. Si le navigateur propose l’option, active le partage de l’audio de l’onglet.
6. Les autres participants voient le flux partagé dans la salle Jitsi.

Le partage transmet l’image et, si le navigateur et le site l’autorisent, le son de l’onglet. Il ne synchronise pas automatiquement les commandes du lecteur du site : l’hôte contrôle la lecture dans l’onglet partagé. Les protections DRM de certains services peuvent afficher un écran noir ou bloquer la capture. Respecte les conditions d’utilisation du site et les droits applicables.

## Compatibilité et permissions
- Le partage d’écran nécessite généralement un site servi en HTTPS (ou localhost en développement).
- Utilise de préférence Chrome ou Edge sur ordinateur pour le partage d’un onglet avec audio.
- Les possibilités de partage sont plus limitées sur certains navigateurs mobiles.
- Le navigateur demandera à l’hôte de choisir explicitement l’onglet ou l’écran à partager.
- Jitsi est chargé depuis `meet.jit.si` via son IFrame API. La disponibilité dépend du service Jitsi et de la connexion réseau.

## Installation locale
Node.js 20 ou plus récent :
```bash
npm install
npm start
```
Ouvre `http://localhost:3000`.

## Déploiement Render
- Runtime : Node
- Build Command : `npm install`
- Start Command : `npm start`
- Aucune clé Hyperbeam ni variable API n’est nécessaire.
- `PORT` est fourni automatiquement par Render.

## Limites du MVP
- Les salons et messages sont stockés en mémoire : un redémarrage du serveur les efface.
- Le partage d’écran passe par l’infrastructure publique Jitsi Meet. Pour une utilisation à grande échelle ou des exigences de disponibilité/contrôle, prévoir un déploiement Jitsi dédié ou JaaS.
- Le rôle d’hôte limite le bouton de partage dans l’interface, mais ce MVP ne constitue pas un système complet de modération des permissions dans Jitsi.
- Avant une ouverture publique, ajouter stockage persistant, authentification, modération, limites anti-abus et tests multi-appareils.

## Structure
```text
sunu-cine/
├── index.html
├── style.css
├── app.js
├── server.js
├── package.json
├── README.md
└── .env.example
```


### Partage d’écran : correctif navigateur

Le bouton « Ouvrir le partage » ouvre la même salle Jitsi dans un nouvel onglet. Lance le partage depuis le bouton natif de Jitsi dans cet onglet, puis sélectionne l’onglet du film et active le partage audio si le navigateur le propose. Cette méthode contourne les navigateurs qui bloquent le déclenchement de `getDisplayMedia` depuis une commande envoyée à un iframe. Autorise les pop-ups pour le domaine Ciné-Salon si le nouvel onglet ne s’ouvre pas.
