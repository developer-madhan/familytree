import { Routes } from '@angular/router';

export const routes: Routes = [
    { path: 'tree', loadComponent: () => import('./pages/tree').then(m => m.TreePage) },
    { path: 'relation', loadComponent: () => import('./pages/relation').then(m => m.RelationPage) },
    { path: 'dates', loadComponent: () => import('./pages/dates').then(m => m.DatesPage) },
    { path: 'photos', loadComponent: () => import('./pages/photos').then(m => m.PhotosPage) },
    { path: 'friends', loadComponent: () => import('./pages/friends').then(m => m.FriendsPage) },
    { path: 'family', loadComponent: () => import('./pages/family').then(m => m.FamilyPage) },
    { path: '**', redirectTo: 'tree' },
];
