# CP / Metro de Lisboa

Suivez les transports de Lisbonne dans Gladys : l'état du service des quatre lignes du **Metro de Lisboa** et les départs en temps réel des trains **CP** (Comboios de Portugal) dans les gares de votre choix, avec leurs retards et suppressions.

Pas de compte ni de clé d'API : l'intégration lit l'état public du métro et les tableaux de départs en temps réel publiés par Infraestruturas de Portugal (IP), le gestionnaire du réseau ferré, qui portent les trains CP. Elle a besoin d'un accès à Internet.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **CP / Metro de Lisboa** et cliquez sur **Installer**.
3. Attendez que le conteneur démarre : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** de l'intégration :

- **Suivre le Metro de Lisboa** : crée l'appareil _Metro de Lisboa_ (activé par défaut).
- **Gares CP** : les gares à suivre, séparées par des virgules (5 au plus), par leur nom (`Lisboa-Oriente, Sintra`) ou leur identifiant à 7 chiffres (`9431039`). Un doute sur l'orthographe ? Le bouton **Rechercher une gare CP** liste les gares correspondantes avec leur identifiant.
- **Fenêtre des départs** : jusqu'où regardent les tableaux (120 minutes par défaut).
- **Alerte de retard dès** : un train en retard d'au moins ce nombre de minutes déclenche _Train en retard_ dans les scènes (5 minutes par défaut).
- **Intervalle de rafraîchissement** : fréquence de lecture des données, en secondes (120 par défaut, 60 minimum).

Enregistrez, puis utilisez **Tester la connexion** : il indique, pour le métro et pour chaque gare, si le service répond. Les appareils apparaissent ensuite dans l'onglet **Découverte** : ajoutez-les.

## Appareils

- **Metro de Lisboa** : pour chaque ligne (jaune, bleue, verte, rouge), une valeur _disruption_ (0 = service normal, 1 = perturbée) et un texte _status_ (le message de l'exploitant, en portugais), par exemple _Blue line – disruption_.
- **CP _gare_** (une par gare) : _Next train in_ (minutes avant le départ du prochain train, retard compris), _Next train delay_ (retard en minutes) et _Next train_ (ex. `16:53 IC 512 → Lisboa-Apolónia (+11 min)`). Un train supprimé n'est jamais le « prochain train » ; sans train dans la fenêtre, le texte affiche `—`.

## Scènes et tableaux de bord

**Déclencheurs de scène**

- **Ligne de métro perturbée** / **Ligne de métro rétablie** : filtre sur les lignes ; variables : ligne, nom de la ligne, message de l'exploitant.
- **Train en retard** : un train desservant une gare suivie a au moins le retard configuré (une fois par train) ; filtre sur la gare ; variables : gare, numéro du train, service, destination, heure prévue, retard.
- **Train supprimé** : un train attendu dans une gare suivie est supprimé (une fois par train) ; mêmes filtre et variables, sans le retard.

**Actions de scène**

- **Lire l'état d'une ligne de métro** : sorties _perturbée_ (oui/non) et message de l'exploitant — par exemple, vous envoyer un message avant de partir si la ligne bleue est perturbée.
- **Trouver le prochain train CP** : pour une gare, éventuellement vers une destination (`Sintra`) ; sorties train trouvé, numéro, service, destination, heure prévue, minutes avant le départ, retard, nombre de trains supprimés et un résumé prêt à envoyer.

**Widget de tableau de bord**

**Transports de Lisbonne** affiche les prochains trains d'une gare (choisie dans les réglages du widget, sinon la première) avec leurs retards, l'état des quatre lignes du métro et un bouton **Actualiser**.

## Bon à savoir

- Les données viennent des sites publics des exploitants, sans garantie : un changement non annoncé de leur côté peut les interrompre jusqu'à une mise à jour de l'intégration.
- Le site d'IP peut refuser les requêtes venant de certains réseaux : le test de connexion affiche alors `HTTP 403` pour les gares. Le métro continue de fonctionner.

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-cp-metro-de-lisboa/issues).
