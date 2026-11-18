---
name: react-codeapp-bestpractices
description: Bonnes pratiques React (standards de la communauté, React 19) appliquées à une Power Apps Code App (`codeapps/<app-name>/`, React + Vite + TypeScript + Power Apps SDK). Couvre l'organisation de `src/` (dont `src/generated/` intouchable, produit par le SDK), react-router, le découpage en composants, hooks, state, effects, l'accès Dataverse via les services générés et TanStack Query, le typage, les formulaires, la performance, l'accessibilité, la sécurité, l'outillage et les tests. À utiliser dès qu'on écrit, revoit ou refactorise du React dans une Code App, ou qu'on hésite sur une pratique idiomatique compatible avec les contraintes du SDK.
---

# React pour Power Apps Code App — bonnes pratiques

Standards React de la communauté (React 19 + Vite + TypeScript) appliqués dans le cadre d'une **Power Apps Code App**, avec les contraintes inhérentes au **Power Apps SDK** : code généré dans `src/generated/` à ne jamais modifier, accès Dataverse/connecteurs exclusivement via les services générés, app hébergée par Power Apps (auth et connexions gérées par l'hôte), déploiement via le CLI (voir les skills du plugin `code-apps-preview`, qui font foi pour tout ce qui touche au SDK).

Chaque app vit dans `codeapps/<app-name>/` (projet Vite indépendant). Les règles React sont génériques ; les règles propres à la Code App sont signalées par **[Code App]**.

**Scaffolding [Code App]** : toute nouvelle app part du template officiel **`starter`** (recommandé par Microsoft), jamais de `npm create vite` ni de création manuelle :
```bash
npx degit microsoft/PowerAppsCodeApps/templates/starter#main codeapps/<app-name>
```
Il pré-installe React 19, Vite, Tailwind v4, shadcn/ui (Radix), React Router, TanStack Query, TanStack Table, Zustand, sonner, date-fns, lucide-react, recharts et le plugin `@microsoft/power-apps-vite`. Ces choix font partie du standard. Le reste du flux (init, data sources, deploy) suit les skills `code-apps-preview` (qui citent le template `vite` minimal : utiliser `starter` à la place).

Références faisant autorité :
- react.dev — « Thinking in React », « You Might Not Need an Effect », « Rules of Hooks », « Escape Hatches », « Preserving and Resetting State ».
- tanstack.com/query (v5) — et les articles « Practical React Query » (TkDodo), référence communautaire.
- reactrouter.com (data router).
- `code-apps-preview` → `add-dataverse/references/dataverse-reference.md` pour les pièges Dataverse.

En cas de doute : react.dev pour React, la doc TanStack pour Query, le plugin `code-apps-preview` pour le SDK.

---

## 0. Organisation de `src/`

Structure issue du template `starter`, enrichie (les dossiers marqués * viennent du template) :

```
src/
├── generated/          # ⛔ [Code App] NE JAMAIS MODIFIER — produit par le SDK (`pa app add data-source`)
│   ├── models/         #    {Table}Model.ts : interfaces, maps de choix, unions de colonnes fichier/image
│   └── services/       #    {Table}Service.ts : create / get / getAll / update / delete (+ fichiers/images)
├── components/         # *
│   ├── ui/             # * Primitives shadcn/ui (button.tsx, dialog.tsx…) — génériques, sans logique métier
│   └── <feature>/      # Composants métier, un sous-dossier PAR FEATURE (pas par page, pas par type technique)
│       ├── sample-table.tsx      # ex. feature samples/
│       ├── sample-form.tsx
│       ├── samples.queries.ts   # query keys + queryOptions + hooks Query de la feature
│       ├── samples.mappers.ts   # mapping modèle généré ⇄ modèle UI (pur)
│       └── types.ts
├── pages/              # * Pages racine, une par route : composent les features, lisent les params, peu de logique
│   ├── _layout.tsx     # * Layout(s) partagé(s) (shell, navigation) rendant <Outlet />
│   └── not-found.tsx   # *
├── providers/          # * query-provider.tsx (QueryClient), theme-provider.tsx, sonner-provider.tsx
├── hooks/              # * Hooks transverses (non spécifiques à une feature)
├── services/           # [Code App] Wrappers AU-DESSUS de generated/services (unwrap, agrégation), sans React
├── stores/             # Stores Zustand (état client global uniquement, cf. §4)
├── lib/                # * utils.ts (cn) + helpers purs, constantes
├── types/              # Types partagés
├── router.tsx          # * Routes + normalisation du basename (ne pas retirer)
├── App.tsx             # * Composition des providers + RouterProvider
└── main.tsx            # *
```

- **Nommage des fichiers** : kebab-case comme le template et shadcn (`sample-form.tsx`, `use-samples.ts`) ; composants exportés en PascalCase (`SampleForm`).
- `components/ui/` est géré par la CLI shadcn (`npx shadcn@latest add <composant>`, alias de `components.json`) : ajouter les primitives par la CLI, puis les adapter si besoin.

### `src/generated/` — interdit de toucher [Code App]

- **Aucune modification manuelle** dans `src/generated/` (ni `.power/`) : régénérés par le SDK, toute édition est écrasée. Seule exception : un correctif connu et documenté par un skill `code-apps-preview` (ex. fix `HttpRequest` d'`add-azuredevops`).
- **Tout accès aux données passe par les services générés** — jamais `fetch`/`axios` pour une source déclarée. Si un besoin n'est pas couvert, (re)générer via `pa app add data-source` plutôt que patcher.
- Les **modèles générés sont la source de vérité des types** : les importer (`import type`), ne pas les redéfinir. Si l'UI a besoin d'une forme différente, écrire un mapper pur.
- Fichiers générés volumineux : les explorer par `grep` (`async \w+`, `interface X`) plutôt que les lire en entier.
- `components/ui/` n'importe jamais `generated/` ; seuls `services/`, `hooks/` et les features l'importent.

### Règles d'organisation

- **Par feature, pas par technique** : pas de `components/forms/`, `components/tables/`, `components/modals/`.
- **Pas par page** : une feature peut servir plusieurs pages ; une page ne possède pas ses composants.
- **Sens des dépendances** : `pages → components/<feature> → components/ui → lib` (et `components/<feature> → services → generated`). Une feature n'importe pas les internes d'une autre feature : passer par `components/ui/`, `hooks/`, `lib/`, ou remonter le partage.
- **Pages fines** : une page compose, lit les params de route et délègue.
- **Promotion** : un composant utilisé par une seule feature reste dans la feature ; partagé et sans logique métier → `components/ui/`.
- Imports via alias (`@/…`) plutôt que `../../../`. Pas de « barrel » `index.ts` géant qui casse le tree-shaking et crée des cycles.

### React Router

- **Data router** : `createBrowserRouter` + `RouterProvider`, comme le template officiel `microsoft/PowerAppsCodeApps/templates/starter`.
- **[Code App]** l'app est servie sous un sous-chemin par l'hôte Power Apps : conserver **tel quel** le bloc de normalisation du template (calcul du `basename` + retrait de `/index.html`) et passer `basename` au routeur :
  ```ts
  // IMPORTANT: Do not remove or modify — normalize basename when hosted in Power Apps
  const BASENAME = new URL(".", location.href).pathname
  if (location.pathname.endsWith("/index.html")) {
    history.replaceState(null, "", BASENAME + location.search + location.hash);
  }
  export const router = createBrowserRouter(routes, { basename: BASENAME })
  ```
  Ne jamais construire d'URL absolue à partir de `window.location.origin` ni de chemins commençant par `/` hors du routeur.
- Routes centralisées dans `router.tsx` ; une route = une page de `pages/`. Chemins en constantes / helpers typés.
- **Layouts via routes imbriquées** + `<Outlet />`.
- **Lazy loading par route** (propriété `lazy` de la route).
- **Préchargement** : dans un `loader`, appeler `queryClient.ensureQueryData(xxxQueryOptions(...))` pour lancer le fetch dès la navigation ; le composant lit ensuite via `useQuery`/`useSuspenseQuery` (le cache reste la source de vérité, pas `useLoaderData`).
- Navigation via `<Link>` / `<NavLink>` / `useNavigate` ; jamais `<a href>` ni `window.location` pour du routage interne.
- **État de vue partageable dans l'URL** (filtres, tri, page, onglet, id sélectionné) via `useSearchParams` / params ; le valider/parser (valeurs par défaut, types) au lieu de le faire confiance.
- Route 404 (`*`) et `errorElement` par route / layout.

---

## 1. Composants — découpage & responsabilité

- **Single Responsibility, pas de god component.** Layout + fetch + logique métier + UI dans un même composant → découper. Séparer composant « container » (hook de données) et composant de présentation (props) quand ça clarifie.
- **Composition > configuration.** `children`, slots, render props plutôt que des dizaines de props booléennes.
- **Un composant par fichier** (fichier kebab-case, composant PascalCase). Helpers purs dans `lib/` ou dans la feature.
- **Jamais de composant défini à l'intérieur d'un autre composant** : nouvelle identité à chaque rendu → démontage/remontage et perte d'état.
- **Pas de logique lourde dans le JSX** ; calculs et handlers avant le `return`.
- **Rendu conditionnel sûr** : `{count > 0 && …}` et non `{count && …}` (affiche `0`). Au-delà d'un ternaire, extraire en variable ou early return.
- **Nommage des événements** : props `onXxx`, handlers internes `handleXxx`.
- **Fonctions composants uniquement** (classe tolérée seulement pour un Error Boundary — préférer `react-error-boundary`).

## 2. Réutiliser & refactoriser les primitives

- Tout nouvel UI passe par les primitives shadcn de `src/components/ui/` (`Button`, `Input`, `Dialog`, `Skeleton`…) ; une primitive manquante s'ajoute via la CLI shadcn plutôt qu'à la main. Icônes : `lucide-react` ; toasts : `sonner` ; tableaux de données : TanStack Table ; dates : `date-fns` ; graphiques : `recharts`. Styles en classes Tailwind, combinées via `cn()` (`lib/utils.ts`).
- Nouvel usage → **faire évoluer la primitive** (variant / size / prop) plutôt que forker un one-off ou ré-écrire un `<button>` brut.
- Primitives : **contrôlables et accessibles** (acceptent `className`, `ref`, props natives via `ComponentProps<'button'>`, `aria-*`).
- Avant de créer un composant, chercher l'existant (`src/components/ui/` puis les features).

## 3. Hooks

- **Rules of Hooks** (non négociable) : top-level uniquement, jamais dans une condition, boucle, après un return anticipé ou dans une fonction imbriquée.
- **Custom hooks** pour toute logique réutilisable. Préfixe `use` ; un hook qui n'appelle aucun hook n'est pas un hook (fonction normale).
- **Dépendances honnêtes** (`useEffect` / `useMemo` / `useCallback`). Ne jamais désactiver `react-hooks/exhaustive-deps` : corriger la cause (sortir la valeur de l'effet, la dériver, utiliser un updater fonctionnel).
- Un hook = une responsabilité ; retour typé et nommé (objet si > 2 valeurs).
- **`useRef`** pour les valeurs qui ne doivent pas déclencher de rendu (id de timer, nœud DOM, valeur précédente). Ne pas lire/écrire `ref.current` pendant le rendu.
- **React 19** : `ref` est une prop ordinaire (plus besoin de `forwardRef`) ; `<MyContext value={…}>` remplace `<MyContext.Provider>` ; `use(context)` peut être appelé conditionnellement.

## 4. State

- **Minimal & dérivé** : ne stocker que la source de vérité ; tout le reste se calcule au rendu. Pas d'état redondant ni contradictoire (préférer `status: 'idle' | 'editing' | 'saving'` à plusieurs booléens).
- **Ne pas copier des props ni des données serveur dans un state** (sauf valeur initiale explicitement nommée `initialXxx`).
- **Réinitialiser un état via `key`** (`<SampleForm key={sampleId} />`) plutôt qu'un effet qui « reset ».
- **Colocaliser** ; ne remonter (« lift state up ») que ce qui est partagé.
- **Immutabilité** : nouvelles références ; updater fonctionnel (`setX(prev => …)`) quand le nouvel état dépend de l'ancien.
- `useReducer` pour les transitions multiples ; `useState` pour le simple.
- **Trois natures d'état, trois outils** :
  - état **serveur** (Dataverse) → TanStack Query (§6) ;
  - état **de vue partageable** → URL (`useSearchParams`) ;
  - état **UI local** → `useState` / `useReducer` ; Context seulement pour du transverse peu changeant (thème, utilisateur courant). Context n'est pas un state manager : découper, mémoïser la `value`.
- **Zustand** (fourni par le template) uniquement pour de l'**état client global** non sérialisable dans l'URL (préférences UI, panier de sélection multi-écrans…). **Jamais pour des données Dataverse** (→ Query). Un store par domaine dans `stores/`, lu via des sélecteurs (`useStore(s => s.x)`) plutôt que le store entier.

## 5. Effects — « You Might Not Need an Effect »

- `useEffect` sert à **synchroniser avec un système externe** : DOM non-React, widget tiers, timers, abonnements, `document.title`. **Pas pour fetcher** (→ TanStack Query), ni réagir à un clic (→ handler), ni calculer une valeur dérivée (→ rendu), ni « chaîner » des setState.
- **Cleanup obligatoire** : `clearTimeout`/`clearInterval`, `removeEventListener`, désabonnements.
- **Compatible StrictMode** (double montage en dev) : effets idempotents et nettoyés. Ne pas « corriger » le double appel avec un flag `useRef` : corriger l'effet.
- Abonnement à une source externe (taille d'écran, `online`, store tiers) → `useSyncExternalStore`.
- Logique déclenchée par une action utilisateur (POST, toast, navigation) → dans le handler / `onSuccess` de mutation, pas dans un effet qui observe un état.

## 6. Données — Dataverse via le SDK + TanStack Query

### 6.1 Contraintes Dataverse / SDK [Code App]

Lire `code-apps-preview` → `dataverse-reference.md` avant d'écrire du code Dataverse. À retenir :

- Les services renvoient un **`IOperationResult<T>`** (`{ success, data, error, skipToken, count, fileName }`) : vérifier `success`, sinon **lever une `Error`**. Un helper unique dans `src/services/` (ex. `unwrap(result)`) évite de dupliquer ce test.
- **`getAll` : toujours un `select`** (colonnes strictement nécessaires), `filter` / `orderBy` / `top` **côté serveur** plutôt que filtrer des milliers de lignes côté client.
- **Ne jamais `select` un champ `VirtualType`** (souvent les `…name`) : erreur OData. Calculer le libellé côté client.
- **Choix (picklist) = entiers**, jamais les libellés : utiliser les maps/constantes des modèles générés, comparer et écrire des nombres.
- **Lookups** : lecture via `_xxx_value` (GUID, lecture seule) ; écriture via `'Xxx@odata.bind': '/entityset(guid)'`.
- **Fichiers / images** : méthodes générées `upload` / `downloadFile` / `downloadImage` / `deleteFileOrImage`, typées par les unions `…FileColumnName` / `…ImageColumnName`.
- **Pagination** : `top` + `skipToken` renvoyé par le SDK.
- Pas de token, MSAL ni appel HTTP manuel vers Dataverse : l'hôte gère l'authentification et les connexions.

### 6.2 TanStack Query — standard pour l'état serveur

Tout accès aux données passe par TanStack Query (v5). Aucun `useEffect` + `useState` de fetch manuel.

**Mise en place**
- Un `QueryClient` unique, créé **hors du rendu**, fourni par `providers/query-provider.tsx` (template). Partir des `defaultOptions` du template — `staleTime` 5 min, `gcTime` 10 min, `retry: false`, `refetchOnWindowFocus: false` — et les surcharger par query quand la donnée l'exige (ex. `staleTime` court pour une donnée très partagée). Si le `queryClient` doit être utilisé hors React (loaders du routeur), l'exporter depuis ce module.
- Éviter le `staleTime` à `0` (défaut TanStack) : il refetch à chaque montage.
- Gestion d'erreur globale via `new QueryCache({ onError })` / `MutationCache({ onError })` (toast `sonner`, log) plutôt que dans chaque composant.
- **Devtools** (`@tanstack/react-query-devtools`) en dev uniquement.
- **Lint** : `@tanstack/eslint-plugin-query` (`exhaustive-deps` des keys, `stable-query-client`, `no-rest-destructuring`…).

**Query keys & `queryOptions`**
- **Key factory par feature**, hiérarchique, dans `<feature>.queries.ts` :
  ```ts
  export const sampleKeys = {
    all: ['samples'] as const,
    lists: () => [...sampleKeys.all, 'list'] as const,
    list: (filters: SampleFilters) => [...sampleKeys.lists(), filters] as const,
    detail: (id: string) => [...sampleKeys.all, 'detail', id] as const,
  };
  ```
- **Toute variable utilisée par le `queryFn` figure dans la key** (filtres, id, page).
- Exposer des **`queryOptions(...)`** (typage partagé entre `useQuery`, `useSuspenseQuery`, `prefetchQuery`, `ensureQueryData`, `getQueryData`) :
  ```ts
  export const sampleListOptions = (filters: SampleFilters) =>
    queryOptions({
      queryKey: sampleKeys.list(filters),
      queryFn: () => samplesService.list(filters), // appelle XxxService.getAll + unwrap
    });
  ```

**Hooks de lecture**
- **Un hook par ressource** (`useSamples(filters)`, `useSample(id)`) qui enveloppe `useQuery(sampleListOptions(filters))`. Les composants n'appellent pas `useQuery` directement.
- **Ne pas copier `data` dans un state** ; dériver au rendu ou via **`select`** (fonction stable : définie hors composant ou `useCallback`).
- Ne pas faire de « rest destructuring » du résultat (`const { data, ...rest }`) : casse le suivi des propriétés et provoque des rendus inutiles.
- Distinguer **`isPending`** (pas encore de données → skeleton) de **`isFetching`** (rafraîchissement en arrière-plan → indicateur discret).
- Requêtes dépendantes : `enabled: !!id`. ⚠️ Ne pas confondre le `skipToken` de TanStack (désactivation typée d'une query) avec le `skipToken` de pagination du SDK.
- Listes paginées/filtrées : `placeholderData: keepPreviousData` pour éviter le clignotement ; pagination infinie via `useInfiniteQuery` avec `getNextPageParam: (last) => last.skipToken ?? undefined`.
- **Suspense** : `useSuspenseQuery` + `<Suspense>` + Error Boundary avec `QueryErrorResetBoundary` quand on veut des états de chargement par zone ; ne pas mélanger les deux styles dans un même écran.

**Mutations**
- `useMutation` dans un hook dédié (`useCreateSample`, `useUpdateSample`).
- **Après succès, invalider** les keys concernées, en **retournant la promesse** pour garder la mutation `pending` jusqu'au refetch :
  ```ts
  onSuccess: () => queryClient.invalidateQueries({ queryKey: sampleKeys.lists() }),
  ```
  ou mettre à jour le cache précisément avec `setQueryData` (immutable) quand la réponse contient l'entité.
- **Optimistic update** seulement si l'UX le justifie : `onMutate` (snapshot + `cancelQueries`), rollback en `onError`, invalidation en `onSettled`. Alternative simple : afficher `mutation.variables` pendant `isPending`.
- Préférer `mutate` (erreurs gérées par Query) à `mutateAsync` (impose un `try/catch`).
- Effets de bord UI (fermer un dialog, toast, navigation) dans les callbacks `onSuccess` passés à `mutate(...)`, pas dans un `useEffect`.
- Désactiver le bouton et afficher l'état pendant `isPending` ; empêcher la double soumission.

**À éviter**
- Query pour de l'état local (ouverture d'un modal, saisie) ; `QueryClient` créé dans un composant ; `refetch()` manuel pour « forcer » après une mutation (→ invalidation) ; keys sous forme de chaînes concaténées ; appeler un service généré depuis un composant.

### 6.3 États asynchrones dans l'UI

- Toujours gérer **chargement / erreur / vide / succès**. Skeleton plutôt que spinner plein écran ; message d'erreur actionnable (bouton « Réessayer » → `refetch`).
- Jamais d'erreur avalée silencieusement ; ne pas afficher le message technique brut à l'utilisateur (le logger).

## 7. Listes & clés

- `key` stable et unique issue de la donnée (GUID Dataverse), jamais l'index si la liste peut être réordonnée / filtrée / modifiée. Jamais `Math.random()`.
- Fragments (`<>…</>`) pour éviter les wrappers DOM inutiles (`<Fragment key>` dans une liste).
- Listes longues (centaines de lignes) : pagination serveur d'abord, virtualisation (`@tanstack/react-virtual`) ensuite.

## 8. Performance (mesurer avant d'optimiser)

- Mesurer avec React DevTools Profiler avant toute optimisation. `memo`, `useMemo`, `useCallback` ont un coût : pas de saupoudrage.
- **React Compiler** (recommandé si activé dans Vite) : code idiomatique, rendu pur ; ne pas ajouter de mémos manuels superflus.
- Réflexes gratuits : état colocalisé, découpage, clés stables, pas de composant défini dans un composant, `select` Query pour ne s'abonner qu'à ce qui est utilisé.
- Saisie réactive coûteuse (recherche, filtre) : `useDeferredValue` ou `useTransition` plutôt qu'un debounce maison ; debounce si chaque frappe déclenche un appel serveur.
- Code-splitting par route (`lazy`) ; surveiller la taille du bundle (`vite build` + analyse) — **[Code App]** le bundle est chargé dans l'hôte Power Apps, garder-le léger.
- Requêtes : `select` de colonnes, `top`, filtre serveur, `staleTime` adapté = moins d'appels connecteur.

## 9. TypeScript & props

- `strict: true` (+ `noUncheckedIndexedAccess` recommandé). Pas de `any` (préférer `unknown` + narrowing) ; pas de `as` pour masquer une erreur, pas de `!` non justifié.
- Props typées explicitement (`type Props = {…}`), minimales et intentionnelles ; étendre les props natives via `ComponentProps<'input'>` pour les primitives.
- **Unions discriminées** pour les variantes d'état et de props.
- `children: ReactNode` quand utilisé ; pas de `React.FC` (inutile).
- `import type { … }` pour les types (`verbatimModuleSyntax`).
- **[Code App]** Types de données = modèles générés ; valeurs de choix = constantes `as const` issues des modèles, pas de nombres magiques.

## 10. Formulaires & inputs

- Contrôlé vs non-contrôlé : choisir explicitement, ne pas mélanger sur un même champ.
- Formulaires non triviaux : **React Hook Form + Zod** (`zodResolver`) — schéma unique pour la validation et le typage (`z.infer`).
- Chaque champ a un `<label htmlFor>` ; erreurs liées au champ (`aria-invalid`, `aria-describedby`) ; focus sur le premier champ en erreur.
- Soumission : désactiver pendant l'envoi, refléter `isPending` de la mutation, empêcher la double soumission.
- Valider côté client pour l'UX, mais **Dataverse reste l'autorité** : afficher proprement les erreurs serveur.
- Réinitialiser un formulaire d'édition via `key={id}` ou `reset(data)` quand l'entité change.
- React 19 : `useActionState`, `useFormStatus`, `useOptimistic` disponibles — à utiliser pour des formulaires simples sans RHF ; ne pas les combiner avec RHF + `useMutation` sur le même formulaire.

## 11. Accessibilité

- HTML sémantique d'abord (`button`, `nav`, `main`, `label`, `table`…). `aria-*` en complément, jamais en remplacement. Pas de `div` cliquable.
- Composants interactifs complexes (menu, dialog, popover, combobox) : primitives accessibles (Radix / shadcn) — ne pas ré-implémenter clavier et focus.
- Tout est utilisable au clavier ; focus visible ; focus déplacé de façon cohérente (ouverture/fermeture de dialog, changement de route).
- Annoncer les changements asynchrones (`aria-live`, `aria-busy`) ; textes alternatifs sur images et icônes porteuses de sens (`aria-label` sur les boutons-icônes).
- Contrastes suffisants ; ne pas véhiculer une information par la couleur seule.

## 12. Robustesse & sécurité

- **Error Boundaries** (`react-error-boundary`) : une à la racine + autour des zones indépendantes, avec reset (lié à `QueryErrorResetBoundary`).
- Rendu pur : mêmes props → même sortie, aucune mutation ni I/O pendant le rendu.
- Nettoyer systématiquement listeners, timers, abonnements.
- **Pas de `dangerouslySetInnerHTML`** sur du contenu Dataverse/utilisateur (sinon sanitiser, ex. DOMPurify).
- **Aucun secret dans le front** : tout le bundle et les variables `VITE_*` sont publics. **[Code App]** pas de clé d'API ni de token : passer par les connecteurs / services générés.
- Les contrôles d'accès côté UI (masquer un bouton) sont du confort : la sécurité réelle est portée par les rôles Dataverse.
- Pas de `console.log` laissé en production ; logger les erreurs de façon centralisée.

## 13. Outillage & qualité

- **ESLint** (flat config, fourni par le template) : `typescript-eslint` (strict), `eslint-plugin-react-hooks` — **monter en v6+** (le template livre la v5) pour bénéficier des règles du React Compiler —, à compléter avec `eslint-plugin-jsx-a11y` et `@tanstack/eslint-plugin-query`. **Prettier** (+ `prettier-plugin-tailwindcss` pour trier les classes). `npm run lint` et `npm run build` (`tsc -b && vite build`) doivent être verts avant commit.
- Exclure `src/generated/` du lint/formatage s'il génère du bruit (sans jamais le modifier).
- `npm run build` vert avant tout déploiement.

## 14. Tests

- **Vitest + React Testing Library** ; tester le comportement visible (rôles, libellés via `getByRole`), pas l'implémentation.
- **[Code App]** Le SDK ne tourne pas hors de l'hôte : **mocker la couche `src/services/`** (ou les services générés) dans les tests, jamais appeler Dataverse.
- Tests de hooks Query avec un `QueryClient` neuf par test (`retry: false`) dans un wrapper.
- Prioriser : mappers et helpers purs (tests unitaires), hooks de données, composants à logique ; pas de snapshots massifs.

---

## Checklist de revue

**Code App / SDK**
- [ ] Aucune modification dans `src/generated/` ; types issus des modèles générés ?
- [ ] Données uniquement via les services générés, `IOperationResult` vérifié (`success`) et erreur levée ?
- [ ] `getAll` avec `select` minimal, filtre/tri/`top` côté serveur, aucun champ virtuel sélectionné ?
- [ ] Choix manipulés en entiers, lookups écrits via `@odata.bind` ?

**TanStack Query**
- [ ] Lecture via un hook + `queryOptions`, keys issues de la factory et contenant toutes les variables ?
- [ ] Mutation → invalidation (promesse retournée) ou `setQueryData` ; pas de `refetch` manuel ni d'effet ?
- [ ] `isPending` / `isFetching` / erreur / vide gérés ; `data` jamais copiée dans un state ?

**Organisation & routing**
- [ ] Fichier au bon endroit (`components/ui/` / `components/<feature>/` / `pages/`), kebab-case, dépendances dans le bon sens ?
- [ ] Route dans `router.tsx`, lazy, layout via `Outlet`, état de vue dans l'URL ?

**React**
- [ ] Composant à responsabilité unique, aucun composant défini dans un autre ?
- [ ] Primitive `components/ui/` réutilisée/étendue plutôt que forkée ?
- [ ] Hooks au top-level, deps exhaustives, lint vert ?
- [ ] State minimal, pas de props/données serveur copiées, reset via `key` ?
- [ ] `useEffect` uniquement pour de la synchro externe, avec cleanup ?
- [ ] `key` stable (GUID) sur les listes ; pas de `{n && …}` ?
- [ ] Pas de mémoïsation superflue ; optimisation mesurée ?
- [ ] Props typées, pas de `any` / `as` abusif, `import type` ?
- [ ] Formulaire labellisé, validé, double soumission impossible ?
- [ ] HTML sémantique, clavier/focus OK, a11y lint vert ?
- [ ] Pas de secret, pas de `dangerouslySetInnerHTML` non sanitisé ?
- [ ] Tests sur le comportement, services mockés ?
