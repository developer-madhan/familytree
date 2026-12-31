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
                <a routerLink="/tree" routerLinkActive="on" ariaCurrentWhenActive="page"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4"/></svg>Tree</a>
                <a routerLink="/relation" routerLinkActive="on" ariaCurrentWhenActive="page"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="7" cy="8" r="3"/><circle cx="17" cy="8" r="3"/><path d="M2 20c0-4 2-6 5-6s5 2 5 6M12 20c0-4 2-6 5-6s5 2 5 6"/></svg>Relationship</a>
                <a routerLink="/dates" routerLinkActive="on" ariaCurrentWhenActive="page"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 2v5M16 2v5"/></svg>Dates</a>
                <a routerLink="/photos" routerLinkActive="on" ariaCurrentWhenActive="page"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M4 18l6-6 4 4 3-3 4 4"/></svg>Photos</a>
                <a routerLink="/family" routerLinkActive="on" ariaCurrentWhenActive="page"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l9-8 9 8v10h-6v-6H9v6H3z"/></svg>Family</a>
            </nav>
        </header>
        @if (!store.online()) {
            <div id="notice" class="offline"><p>You are offline. You can look at the family, but changes need internet.</p><button class="btn" (click)="store.refresh()">Try again</button></div>
        } @else if (soon()) {
            <div id="notice"><p><span class="wideonly">{{ soon() }}</span><span class="phoneonly">{{ soonShort() }}</span></p><a class="link" routerLink="/dates">See all<span class="wideonly"> dates</span></a></div>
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

    /** One line for a phone: the next date and how many more are near. */
    protected readonly soonShort = computed(() => {
        const list = this.store.upcoming().filter(e => e.days <= 7);
        return list.length ? `${list[0].title}: ${dayWords(list[0].days).toLowerCase()}` + (list.length > 1 ? ` (+${list.length - 1})` : '') : '';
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
