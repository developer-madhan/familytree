import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';

export type Wish = 'me' | 'photo' | 'event' | 'friend';
const PAGE: Record<Wish, string> = { me: '/tree', photo: '/photos', event: '/dates', friend: '/friends' };

/** Lets one page or the phone menu start something on another page. */
@Injectable({ providedIn: 'root' })
export class Quick {
    private readonly router = inject(Router);
    private readonly wish = signal<{ w: Wish; id: string } | null>(null);

    /** id: what to open; without it something new is added. */
    ask(w: Wish, id = ''): void { this.wish.set({ w, id }); void this.router.navigateByUrl(PAGE[w]); }

    /** Called by a page while it is being made: runs "fn" now or later, each time this is asked for. */
    on(w: Wish, fn: (id: string) => void): void {
        effect(() => {
            const now = this.wish();
            if (now?.w !== w) return;
            untracked(() => { this.wish.set(null); fn(now.id); });
        });
    }
}
