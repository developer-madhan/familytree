import { ChangeDetectionStrategy, Component, HostListener, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { FamilyStore } from './core/family.store';
import { InstallService } from './core/install.service';
import { dayWords } from './core/dates';
import { LoginPage } from './pages/login';
import { NewFamily } from './shared/new-family';

@Component({
    selector: 'ft-root',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RouterOutlet, RouterLink, RouterLinkActive, LoginPage, NewFamily],
    template: `
@switch (store.state()) {
    @case ('starting') { <main class="login" aria-busy="true"><p style="color:#fff" role="status">Opening your family tree…</p></main> }
    @case ('login') { <main><ft-login /></main> }
    @case ('no-family') { <main class="login"><div class="box">
        <h2>Start your family tree</h2>
        <p class="hint">Logged in as {{ store.account()?.email }}. If a relative already has a tree, ask them to invite this email address, then reload this page.</p>
        <ft-new-family />
        <button class="btn" (click)="logout()">Log out</button></div></main> }
    @case ('unreachable') { <main class="login"><div class="box"><h2>The site could not be reached</h2>
        <p>Check your internet connection, then try again.</p><button class="btn main" (click)="store.start()">Try again</button></div></main> }
    @case ('ready') {
        <header>
            <h1>🌳 {{ store.family()?.name }}</h1>
            <nav aria-label="Main">
                <a routerLink="/tree" routerLinkActive="on" ariaCurrentWhenActive="page">Tree</a>
                <a routerLink="/relation" routerLinkActive="on" ariaCurrentWhenActive="page">Relationship</a>
                <a routerLink="/dates" routerLinkActive="on" ariaCurrentWhenActive="page">Dates</a>
                <a routerLink="/photos" routerLinkActive="on" ariaCurrentWhenActive="page">Photos</a>
                <a routerLink="/family" routerLinkActive="on" ariaCurrentWhenActive="page">Family</a>
            </nav>
        </header>
        @if (!store.online()) {
            <div id="notice" class="offline"><p>You are offline. You can look at the family, but changes need internet.</p><button class="btn" (click)="store.refresh()">Try again</button></div>
        } @else if (soon()) {
            <div id="notice"><p>{{ soon() }}</p><a class="link" routerLink="/dates">See all dates</a></div>
        }
        <main><router-outlet /></main>
    }
}
@if (store.toast(); as t) {
    <div id="toast" role="status"><span>{{ t.text }}</span>@if (t.undo) { <button (click)="store.undo()">Undo</button> }</div>
}`,
})
export class App {
    protected readonly store = inject(FamilyStore);
    protected readonly soon = computed(() => {
        const list = this.store.upcoming().filter(e => e.days <= 7);
        const more = list.length > 3 ? ` and ${list.length - 3} more` : '';
        return list.slice(0, 3).map(e => `${e.title}: ${dayWords(e.days).toLowerCase()}`).join(' · ') + more;
    });

    constructor() {
        inject(InstallService);
        inject(SwUpdate).versionUpdates.subscribe(e => {
            if (e.type === 'VERSION_READY') this.store.say('A new version is ready. Reload the page to use it.');
        });
        void this.store.start();
    }

    @HostListener('window:focus') @HostListener('window:online')
    protected back(): void { void this.store.refresh(); }

    @HostListener('window:offline')
    protected lost(): void { this.store.online.set(false); }

    protected logout(): void { this.store.logout().catch(e => this.store.sayError(e)); }
}
