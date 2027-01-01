import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { FamilyStore } from '../core/family.store';
import { Quick, Wish } from '../core/quick';

interface Item { name: string; icon: string; page?: string; wish?: Wish; }
/** How far each arc of buttons is from the corner, and where the line behind it is drawn. */
const RINGS = [{ at: 74, edge: 118 }, { at: 160, edge: 206 }, { at: 249, edge: 296 }];

/** The phone's "More" menu: arcs of buttons around the bottom right corner, where the thumb is. */
@Component({
    selector: 'ft-fan-menu',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RouterLink, RouterLinkActive],
    host: { '(document:keydown.escape)': 'closed.emit()' },
    styles: ':host { display: contents; }',
    template: `
<div class="fanshade" (click)="closed.emit()"></div>
<div id="fan" role="group" aria-label="More">
    <svg width="300" height="300" viewBox="-298 -298 300 300" aria-hidden="true">
        @for (e of edges(); track e) { <path [attr.d]="'M' + -e + ' 0A' + e + ' ' + e + ' 0 0 1 0 ' + -e + 'V0Z'" /> }</svg>
    @for (i of items(); track i.name) {
        @if (i.page) {
            <a [routerLink]="i.page" routerLinkActive="on" [style.right.px]="i.right" [style.bottom.px]="i.bottom" [style.animation-delay.ms]="i.ring * 35" (click)="closed.emit()"><svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="i.icon" /></svg>{{ i.name }}</a>
        } @else {
            <button [style.right.px]="i.right" [style.bottom.px]="i.bottom" [style.animation-delay.ms]="i.ring * 35" (click)="ask(i.wish!)"><svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="i.icon" /></svg>{{ i.name }}</button>
        }
    }
</div>`,
})
export class FanMenu {
    readonly closed = output<void>();
    private readonly store = inject(FamilyStore);
    private readonly quick = inject(Quick);

    private readonly rings = computed<Item[][]>(() => {
        const out: Item[][] = [
            [{ name: 'Me', wish: 'me', icon: 'M12 4a4 4 0 1 0 0 8a4 4 0 0 0 0-8M4 21c0-4 3-6.5 8-6.5s8 2.5 8 6.5' }],
            [{ name: 'Relation', page: '/relation', icon: 'M7 5a3 3 0 1 0 0 6a3 3 0 0 0 0-6M17 5a3 3 0 1 0 0 6a3 3 0 0 0 0-6M2 20c0-4 2-6 5-6s5 2 5 6M12 20c0-4 2-6 5-6s5 2 5 6' },
                { name: 'Family', page: '/family', icon: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z' }],
        ];
        if (this.store.canEdit()) out.push([
            { name: 'Add friend', wish: 'friend', icon: 'M10 4a4 4 0 1 0 0 8a4 4 0 0 0 0-8M2 21c0-4 3-6.5 8-6.5 2 0 3.7.4 5 1.2M19 14v7M15.5 17.5h7' },
            { name: 'Add date', wish: 'event', icon: 'M3 6h18v15H3zM3 11h18M8 3v5M16 3v5M12 13.5v5M9.5 16h5' },
            { name: 'Add photo', wish: 'photo', icon: 'M3 7h4l2-3h6l2 3h4v13H3zM12 10v7M8.5 13.5h7' },
        ]);
        return out;
    });
    /** Largest first, so each smaller one is drawn over it. */
    protected readonly edges = computed(() => this.rings().map((_, n) => RINGS[n].edge).reverse());
    protected readonly items = computed(() => this.rings().flatMap((list, ring) => list.map((item, i) => {
        // Spread over the quarter circle, leaving half a button of room at both sides.
        const side = Math.asin(44 / RINGS[ring].at), a = list.length === 1 ? Math.PI / 4 : side + (Math.PI / 2 - side * 2) * i / (list.length - 1);
        return { ...item, ring, right: RINGS[ring].at * Math.cos(a), bottom: RINGS[ring].at * Math.sin(a) };
    })));

    constructor() {
        // The phone's back button closes the menu instead of leaving the page.
        const Watcher = (globalThis as { CloseWatcher?: new () => { onclose: (() => void) | null; destroy(): void } }).CloseWatcher;
        if (!Watcher) return;
        const w = new Watcher();
        w.onclose = () => this.closed.emit();
        inject(DestroyRef).onDestroy(() => { w.onclose = null; w.destroy(); });
    }

    protected ask(w: Wish): void {
        this.closed.emit();
        if (w === 'me' && this.store.data().people.length && !this.store.me()) this.store.say('Open your own card in the tree and choose “This is me” first.');
        this.quick.ask(w);
    }
}
