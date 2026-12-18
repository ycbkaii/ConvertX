# Rapport VV

## Auteurs : Guillaume BARON et Yanis CHIOUAR 

## Description du projet

### Qu'est ce que c'est ?

ConvertX est un outil self-hosted (déstiné à l'auto hébergement personnel). Cet outil est un convertisseur de fichiers qui se veut le plus exhaustif possible (+ de 1000 extensions de fichiers [documents, images, vidéos]).

Cet outil a une interface web et est protégé par un login / mot de passe, si on veut garder un historique de nos fichiers de conversion.

### Pourquoi est-il utilisé ?

Cet outil est utile dans l'objectif d'éviter d'utiliser des services tiers sur des serveurs inconnus sur le web sans savoir ce qu'il font avec nos fichiers (la vie privée). Et l'outil permet de facilement convertir un grand nombre de fichiers sans avoir à se renseigner sur les commandes spécifiques adapter pour chaque convertisseur

### En quoi il est intéressant ?

Ce projet est intéressant car il est relativement populaire sur GitHUb (**20k stars**), et nous espérons apporter une contribution en effectuant une analyse sur la vérification et la validation logiciel avec une analyse des tests et une contribution sur des tests qu'on pourrait trouvé qui pourraient améliorer la qualité du logiciel.

Le Self Hosted devient de plus en plus utilisé, et donc la fiabilité de ce genre de projet est très important.

### Structure et langages

Le langage principale c'est du TypeScript (backend / front-end) utilisant une base de données SQLITE. La conversion de fichier s'appuie sur des outils reconnus comme ffmpeg par exemple (Les outils sont listés dans le Readme.md).
Le projet est distribué sous la forme d'une image docker hebergé sur le github.

## Identifier et analyser les méthodes de vérification mises en place dans ce projet

Dans le projet, les contributeurs ont effectués différents types de tests, qu'on peut retrouver dans le dossier **``tests/``**

On retrouve un code coverage total de 99,6% des fonctions / 97,22% des lignes dans le projet
![1794839592402](image/RAPPORT_VV/1794839592402.png)

### Tests Unitaires

Nous pouvons observer qu'il y a différents cas de Tests unitaires, qui suivent le modèle AAA (Arrange - Act - Assert).
Les tests unitaires sont effectués sur tout ce qui concerne les convertisseurs entre les différents fichiers, ainsi que sur la connexion / inscription de compte, on voit aussi des TU sur l'initialisation de la BDD

### Tests d'intégrations

Il y a des tests d'intégrations pour vérifier si l'utilisateur a bien toutes les dépendances nécessaires pour faire tourner l'outil

## Proposer des méthodes permettant d'étendre la couverture des différents aspects à vérifier et valider

Malgré une couverture de 97 % des lignes, les tests existants vérifient surtout que les commandes des convertisseurs sont bien construites (`execFile` est simulé par un mock). Aucun vrai fichier n'est converti, et les routes HTTP (téléchargement, archive, suppression) ne sont presque pas testées

Nous avons donc ajouté trois types de tests, dans le dossier **`tests_vv/`**, soit 63 tests au total :

- **Tests unitaires** (`tests_vv/test_unitaires_comp/`) : 18 tests, 1 bug trouvé
- **Tests métamorphiques** (`tests_vv/tests_metamorphiques/`) : 22 tests, 1 bug trouvé
- **Tests d'intégration** (`tests_vv/tests_integration/`) : 23 tests, 1 bug trouvé

Les tests qui mettent un bug en évidence sont marqués `test.failing`, en gros Ils décrivent le comportement attendu et échouent tant que le bug existe. La suite reste ainsi verte tout en gardant une trace du bug

### Test unitaire : renommage du fichier de sortie

`handleConvert` (`src/converters/main.ts`) calcule le nom du fichier converti, par exemple `photo.png` → `photo.pdf`. Nous testons ce calcul sur :

- des cas normaux ;
- des cas limites : fichier sans extension, double extension (`archive.tar.gz`), extension répétée (`png.png`), majuscules, accents.

**Bug trouvé :** l'extension est insérée telle quelle dans une expression régulière, sans être échappée. Un fichier `notes.c++` ou `photo.(` fait planter la conversion, et le job reste bloqué en `pending`.

### Tests métamorphiques

Pour une conversion, on ne connaît pas le fichier de sortie exact attendu : il n'y a pas d'*oracle*. On vérifie donc des relations entre plusieurs exécutions 

- **R1** : permuter les contacts d'un `.vcf` doit donner les mêmes colonnes et les mêmes lignes dans le CSV.
- **R2** : concaténer deux `.vcf` doit donner l'union des contacts des deux fichiers.
- **R3** : renommer le fichier d'entrée ne doit pas changer le contenu de la sortie.
- **R4** : écrire l'extension `jpg`, `JPG`, `jpeg` ou `jfif` doit proposer les mêmes conversions.
- **R5** : un aller-retour PNG → JPG → PNG avec ffmpeg doit conserver les dimensions de l'image.
- **R6** : une conversion audio avec ffmpeg doit conserver la durée, à 0,15 s près.

R5 et R6 utilisent le vrai ffmpeg. Les images et les sons de test sont générés au moment du test

**Bug trouvé (R1) :** le CSV prend ses colonnes uniquement du premier contact. Si le premier contact n'a pas d'email, les emails de tous les autres contacts disparaissent

### Tests d'intégration

Ces tests passent par les vraies routes HTTP de l'application, avec une vraie base SQLite et de vrais fichiers sur le disque :

- **Archive** (`/archive/:jobId`) : le `.tar` contient exactement les fichiers convertis du job, avec leur contenu intact, et ne s'inclut pas lui-même quand on le redemande, Un job inexistant ou une requête sans connexion sont refusés.
- **Suppression automatique** des jobs de plus de 24 h : la ligne en base et les dossiers sont supprimés, et les jobs récents sont conservés.
- **Isolation entre utilisateurs** : un utilisateur ne peut ni télécharger, ni archiver, ni consulter, ni supprimer le job d'un autre. Nous avons aussi testé une tentative de path traversal (`../`), un jeton signé avec un autre secret et un jeton modifié à la main

**Bug trouvé :** la suppression automatique retire le job de la table `jobs`, mais pas ses lignes dans `file_names`. La base accumule donc des lignes orphelines.

## Regard critique sur ce qui a été réalisé

### Les objectifs ont-ils été atteints ?

En grande partie, oui. Nous avons analysé les tests existants et ajouté trois types de tests complémentaires. Nous avons aussi trouvé **trois bugs réels**, dans du code pourtant déjà couvert par les tests du projet. Cela montre concrètement que le taux de couverture ne suffit pas à mesurer la qualité des tests.

### Qu'est-ce que ça apporte à la qualité du projet ?

- **Des bugs identifiés et reproductibles :** chacun a un test qui le met en évidence. Ce test servira aussi de test de non-régression une fois le bug corrigé.
- **Les tests métamorphiques** permettent de tester les vraies conversions sans connaître le résultat exact. Ils couvrent ce que les tests avec mocks ne voient pas.
- **Les tests d'intégration** vérifient la sécurité (isolation entre utilisateurs, jetons falsifiés). C'est essentiel pour un outil auto-hébergé, qui manipule des fichiers personnels.

### Que faire différemment ?

- **Commencer par les tests d'intégration et les tests métamorphiques.** Ce sont eux qui ont trouvé les bugs, alors que le code testé était déjà couvert à 97 %.
- **Rendre le code plus facile à tester.** Les dossiers `./data/` sont codés en dur, `clearJobs` n'est pas exportée, et importer une page démarre tout le serveur (import circulaire avec `index.tsx`). Nous avons dû contourner ces points dans les tests. Il serait plus propre de modifier le code pour pouvoir injecter ces dépendances.
- **Faire tourner R5 et R6 dans la CI.** Ces tests dépendent de ffmpeg et sont ignorés automatiquement s'il n'est pas installé. Ils devraient tourner dans l'image Docker du projet.

### Prochaine étape

1. **Corriger les trois bugs**, puis retirer les `test.failing` correspondants.
2. **Proposer ces tests et ces corrections au projet** via une pull request sur le repo du github qu'on a trouvé.

## Lancer les tests

Depuis la racine du projet :

```bash
# Tous nos tests
bun test ./tests_vv/

# Par type de test
bun test ./tests_vv/test_unitaires_comp/
bun test ./tests_vv/tests_metamorphiques/
bun test ./tests_vv/tests_integration/
```
