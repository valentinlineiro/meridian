import { ResolveFn, Routes, UrlMatcher, UrlSegment } from '@angular/router';
import { legacyUrlGuard } from './core/legacy-url';
import { GAME_NAMES, gameName } from './core/words';

// Route params must not contain dots: the Worker's SPA fallback treats a dot in the last segment as a file.

/** /languages and /languages/:courseId are ONE route, so choosing a course reuses the view (no reload of the catalogue). */
const languages: UrlMatcher = (segs) =>
  segs[0]?.path === 'languages' && segs.length <= 2 ? { consumed: segs, posParams: (segs[1] ? { courseId: segs[1] } : {}) as Record<string, UrlSegment> } : null;

/** /chess and /chess/partidas are ONE route (the games list is a mode of Ajedrez); any other second segment falls to NotFound. */
export const chessMatcher: UrlMatcher = (segs) =>
  segs[0]?.path === 'chess' && (segs.length === 1 || (segs.length === 2 && segs[1]!.path === 'partidas'))
    ? { consumed: segs, posParams: (segs[1] ? { view: segs[1] } : {}) as Record<string, UrlSegment> } : null;
const chessTitle: ResolveFn<string> = (route) => route.params['view'] ? 'Partidas · Ajedrez · Meridian' : 'Ajedrez · Meridian';

/** /games and /games/:game are ONE route (the report is a mode of Games, as a course is of Idiomas); an unknown key falls to the redirect below. */
const games: UrlMatcher = (segs) =>
  segs[0]?.path === 'games' && (segs.length === 1 || (segs.length === 2 && segs[1]!.path in GAME_NAMES))
    ? { consumed: segs, posParams: (segs[1] ? { game: segs[1] } : {}) as Record<string, UrlSegment> } : null;
const gamesTitle: ResolveFn<string> = (route) => {
  const g = route.params['game'];
  return g ? `${gameName(g)} · Games · Meridian` : 'Games · Meridian';
};

export const routes: Routes = [
  { path: '**', canMatch: [legacyUrlGuard], children: [] }, // legacy #/x and ?course= URLs, first navigation only
  { path: '', pathMatch: 'full', redirectTo: 'overview' },
  { path: 'overview', title: 'Hoy · Meridian', loadComponent: () => import('./features/overview/overview').then((m) => m.Overview) },
  { path: 'actions', title: 'Acciones · Meridian', loadComponent: () => import('./features/actions/actions').then((m) => m.Actions) },
  { path: 'changes', redirectTo: 'overview' },
  { path: 'trajectory', redirectTo: 'overview' },
  { matcher: chessMatcher, title: chessTitle, loadComponent: () => import('./features/chess/chess').then((m) => m.Chess) },
  { matcher: languages, title: 'Idiomas · Meridian', loadComponent: () => import('./features/languages/languages').then((m) => m.Languages) },
  { matcher: games, title: gamesTitle, loadComponent: () => import('./features/games/games').then((m) => m.Games) },
  { path: 'games/:other', redirectTo: 'games' },
  { path: 'profile', title: 'Perfil · Meridian', loadComponent: () => import('./features/chess/chess').then((m) => m.Chess) },
  { path: 'settings', title: 'Configuración · Meridian', loadComponent: () => import('./features/settings/settings').then((m) => m.Settings) },
  { path: '**', title: 'No encontrada · Meridian', loadComponent: () => import('./shell/not-found').then((m) => m.NotFound) },
];
