import { ChangeDetectionStrategy, Component, HostListener, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { FamilyStore } from './core/family.store';
import { InstallService } from './core/install.service';
import { dayWords } from './core/dates';
import { LoginPage } from './pages/login';
import { FanMenu } from './shared/fan-menu';
import { NewFamily } from './shared/new-family';

@Component({
    selector: 'ft-root',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RouterOutlet, RouterLink, RouterLinkActive, LoginPage, NewFamily, FanMenu],
    template: `
@switch (store.state()) {
    @case ('starting') { <main class="login" aria-busy="true"><p role="status">Opening your family tree…</p></main> }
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
                <a class="wideonly more" routerLink="/relation" routerLinkActive="on" ariaCurrentWhenActive="page"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="7" cy="8" r="3"/><circle cx="17" cy="8" r="3"/><path d="M2 20c0-4 2-6 5-6s5 2 5 6M12 20c0-4 2-6 5-6s5 2 5 6"/></svg>Relationship</a>
                <a routerLink="/dates" routerLinkActive="on" ariaCurrentWhenActive="page"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 2v5M16 2v5"/></svg>Dates</a>
                <a routerLink="/photos" routerLinkActive="on" ariaCurrentWhenActive="page"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M4 18l6-6 4 4 3-3 4 4"/></svg>Photos</a>
                <a routerLink="/friends" routerLinkActive="on" ariaCurrentWhenActive="page"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H11l-5 4v-4H4z"/><path d="M12 13.2l-2.6-2.5a1.6 1.6 0 0 1 2.6-1.8 1.6 1.6 0 0 1 2.6 1.8z"/></svg>Friends</a>
                <a class="wideonly more" routerLink="/family" routerLinkActive="on" ariaCurrentWhenActive="page"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l9-8 9 8v10h-6v-6H9v6H3z"/></svg>Family</a>
                <button class="phoneonly" aria-controls="fan" [attr.aria-expanded]="more()" (click)="more.set(!more())"><svg viewBox="0 0 24 24" aria-hidden="true">@if (more()) { <path d="M6 6l12 12M18 6L6 18"/> } @else { <path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="4"/> }</svg>{{ more() ? 'Close' : 'More' }}</button>
            </nav>
            @if (more()) { <ft-fan-menu (closed)="more.set(false)" /> }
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
} @else if (fresh()) {
    <div id="toast" role="status"><span>A new version is ready.</span><button (click)="reload()">Update</button></div>
}`,
})
export class App {
    protected readonly store = inject(FamilyStore);
    /** The phone's fan menu is open. */
    protected readonly more = signal(false);
    /** A new version has been downloaded. An installed app has no reload button of its own, so the app shows one. */
    protected readonly fresh = signal(false);
    private readonly updates = inject(SwUpdate);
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
        this.updates.versionUpdates.subscribe(e => { if (e.type === 'VERSION_READY') this.fresh.set(true); });
        void this.store.start();
    }

    @HostListener('window:focus') @HostListener('window:online')
    protected back(): void {
        void this.store.refresh();
        // An installed app can stay open for days, so look for a new version whenever someone returns to it.
        if (this.updates.isEnabled) this.updates.checkForUpdate().catch(() => false);
    }
    protected reload(): void { location.reload(); }

    @HostListener('window:offline')
    protected lost(): void { this.store.online.set(false); }

    protected logout(): void { this.store.logout().catch(e => this.store.sayError(e)); }
}
