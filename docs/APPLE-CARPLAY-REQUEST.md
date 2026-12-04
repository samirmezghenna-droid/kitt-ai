# Dossier préparatoire — demande d’autorisation Apple CarPlay pour KITT AI

Date de préparation : 4 décembre 2026  
Dépôt : https://github.com/samirmezghenna-droid/kitt-ai

> Ce document prépare les informations à saisir dans le formulaire Apple. Il ne constitue pas une demande envoyée et ne signifie pas qu’Apple a accordé l’autorisation.

## 1. Catégorie demandée

**CarPlay Voice-Based Conversation App**

Entitlement demandé :

`com.apple.developer.carplay-voice-based-conversation`

Cette catégorie correspond à une application qui répond à des questions ou demandes et effectue des actions. KITT ne doit pas demander l’entitlement Navigation : il ne calcule pas d’itinéraires ni ne fournit de guidage virage par virage. Il peut, après une demande explicite, transmettre une destination à l’application Waze installée sur l’iPhone.

## 2. Présentation courte de l’application

**Nom :** KITT AI  
**Description proposée :**

KITT AI est un assistant vocal en français destiné à aider le conducteur à effectuer des demandes simples sans manipuler son téléphone. L’utilisateur formule une demande à la voix ; KITT répond oralement et peut effectuer des actions limitées, par exemple donner une information simple ou transmettre une destination à une application de navigation compatible installée sur l’iPhone. L’expérience CarPlay sera conçue autour de l’interaction vocale et des interfaces système autorisées, avec un minimum d’informations à l’écran.

## 3. Fonctions prévues dans CarPlay

- Démarrer une interaction vocale à partir d’une action explicite et autorisée par l’interface CarPlay.
- Comprendre des demandes courtes en français.
- Répondre par une voix française masculine.
- Fournir des informations simples lorsque la source est disponible.
- Confirmer une destination comprise avant de la transmettre à Waze.
- Annoncer clairement lorsqu’une demande ne peut pas être exécutée, notamment en cas d’absence de réseau.

Les fonctions exactes seront limitées à celles autorisées par Apple pour cette catégorie et par les API disponibles. Aucune écoute permanente en arrière-plan ne sera promise.

## 4. Exemples de scénarios à présenter à Apple

1. **Question simple** — Le conducteur demande « KITT, quelle heure est-il ? ». KITT répond oralement sans exiger de lecture prolongée de l’écran.
2. **Demande d’information** — Le conducteur pose une question courte. KITT répond brièvement ou indique qu’il ne peut pas répondre.
3. **Destination** — Le conducteur demande « Conduis-moi à Montpellier ». KITT répète la destination comprise, puis propose de passer le relais à Waze. La navigation et le guidage sont assurés par Waze, pas par KITT.
4. **Indisponibilité** — Si le réseau ou le service vocal est indisponible, KITT l’annonce brièvement et n’invente pas de réponse.

## 5. Sécurité et conduite

- Utiliser les templates CarPlay fournis par Apple ; ne pas afficher une page web libre ou un tableau de bord HTML arbitraire.
- Privilégier la voix et des choix courts, avec de grandes zones tactiles si une action à l’écran est autorisée.
- Ne pas afficher de texte long, de clavier libre, de publicité, de vidéo ou d’animation décorative.
- Ne pas demander au conducteur de lire ou de saisir une destination en roulant.
- Faire confirmer oralement la destination lorsque la reconnaissance est incertaine.
- Laisser Waze assurer la navigation ; KITT ne présente pas d’instructions de guidage concurrentes.
- Gérer les interruptions audio, les appels, la perte de réseau et la reprise de session sans démarrer le microphone de façon inattendue.
- Prévoir un comportement sûr en cas d’erreur : annoncer l’échec et ne pas lancer d’action ambiguë.

## 6. État actuel et transparence

La version actuellement publiée est une **PWA** sur GitHub Pages. Elle fonctionne sur iPhone via Safari et peut être ajoutée à l’écran d’accueil. Elle n’est pas une application iOS native et n’apparaît pas dans CarPlay.

La version CarPlay nécessitera une application iOS native intégrant le framework CarPlay, une scène CarPlay et les templates autorisés. L’entitlement doit être accordé par Apple puis activé sur l’identifiant d’application et le profil de provisionnement. Une compilation macOS à distance pourra être étudiée pour éviter de posséder un Mac, mais elle ne supprime pas les exigences de signature et de compte Apple.

## 7. Informations à compléter par le titulaire du compte

Ne pas inventer ces informations dans le formulaire Apple :

- Nom légal du titulaire ou de l’organisation :
- Pays / région :
- Adresse e-mail du compte Apple Developer :
- Type de compte (individuel ou organisation) :
- Identifiant de bundle envisagé :
- URL de l’application ou du site de présentation :
- Version iOS minimale visée :
- Véhicules / équipements de test disponibles :

Le formulaire Apple peut demander des informations complémentaires sur l’organisation et le produit. Le titulaire du compte devra les saisir et accepter lui-même les conditions.

## 8. Texte bref pour le champ « Description / Use case » (anglais)

KITT AI is a French-language voice assistant designed to answer short spoken requests and perform limited actions while the driver remains focused on the road. The planned CarPlay experience will use Apple's approved CarPlay templates and voice interaction patterns. KITT can provide concise spoken responses and, after confirming the recognized destination, hand the destination off to the Waze app installed on the user's iPhone. KITT does not provide turn-by-turn navigation and is not requesting the navigation entitlement. The app will avoid free-form text entry, long on-screen content, distracting animations, and unsolicited microphone activation. If speech recognition, network access, or the assistant service is unavailable, KITT will provide a brief spoken fallback and will not perform an ambiguous action.

## 9. Étapes après la demande

1. Le titulaire du compte examine et envoie lui-même le formulaire Apple : https://developer.apple.com/contact/carplay
2. Attendre la décision d’Apple sur l’entitlement Voice-Based Conversation.
3. En parallèle, préparer le squelette iOS natif et définir un contrat de commandes partagé avec `core.js`.
4. Après accord, configurer l’identifiant d’application, les capacités et les profils de signature nécessaires.
5. Implémenter les scènes CarPlay avec les templates réellement autorisés pour cette catégorie.
6. Tester sur simulateur puis sur un véhicule compatible ; vérifier les interruptions, la perte réseau et les erreurs vocales.
7. Vérifier les exigences de compte, de signature et de distribution avant toute dépense. Ne souscrire à aucun abonnement payant sans décision explicite du propriétaire du projet.

## 10. Références Apple

- Demande d’entitlement CarPlay : https://developer.apple.com/contact/carplay
- Préparer une application iOS pour CarPlay : https://developer.apple.com/documentation/carplay/preparing-your-ios-app-for-carplay-development
- Documentation CarPlay : https://developer.apple.com/documentation/carplay/
- Entitlement Voice-Based Conversation : https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.developer.carplay-voice-based-conversation
- Templates et interface initiale : https://developer.apple.com/documentation/carplay/building-your-apps-initial-carplay-interface
