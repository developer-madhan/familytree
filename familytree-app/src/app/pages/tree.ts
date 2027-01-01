import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, Injector, afterNextRender, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { FamilyStore } from '../core/family.store';
import { nameKin } from '../core/family-graph';
import { BOTH, CH, CW, Card, Fold, SIBS, bothFor, layoutTree } from '../core/tree-layout';
import { Quick } from '../core/quick';
import { Avatar } from '../shared/avatar';
import { PersonForm, Relation } from '../shared/person-form';
import { PersonPanel } from '../shared/person-panel';

/** Room above the first generation for the title, and its widest size: see .title in styles.css. */
const TITLE = { h: 128, w: 540, phone: 340 };
/** A4 on its side, in CSS pixels (96 to the inch), and the empty edge around the printed tree. A3 has the same shape. */
const PAPER = { long: 1122, short: 793, edge: 34 };
const LANG = 'family-tree.lang';
interface Finger { x: number; y: number; sx: number; sy: number; }

@Component({
    selector: 'ft-tree',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Avatar, PersonForm, PersonPanel],
    template: `
@if (!store.data().people.length) {
    <div class="page"><div class="wrap"><div class="empty"><h2>{{ store.canEdit() ? 'Start with yourself' : 'No one is added yet' }}</h2>
        @if (store.canEdit()) {
            <p>Add your own details first. Then add your parents, spouse, children, brothers and sisters from your card.</p>
            <button class="btn main" (click)="form.set({ relation: 'me' })">Add yourself</button>
        }</div></div></div>
} @else {
<div id="tree">
    <div class="toolbar">
        <div class="field line" [class.single]="lines().length < 2"><select aria-label="Family line to show" (change)="showLine($any($event.target).value)">
            @for (l of lines(); track l.id) { <option [value]="l.id" [selected]="l.id === line()">{{ l.name }}</option> }</select></div>
        <div class="field"><select #find aria-label="Find a person" (change)="goTo(find.value); find.value = ''"><option value="">Find</option>
            @for (p of store.sorted(); track p.id) { <option [value]="p.id">{{ p.name }}</option> }</select></div>
        <span class="spacer"></span>
        <div class="seg" role="group" aria-label="Language of the relationship on each card">
            <button lang="ta" [attr.aria-pressed]="lang() === 'ta'" aria-label="தமிழ்" (click)="setLang('ta')"><span class="wideonly">தமிழ்</span><span class="phoneonly">அ</span></button>
            <button [attr.aria-pressed]="lang() === 'en'" aria-label="English" (click)="setLang('en')"><span class="wideonly">English</span><span class="phoneonly">A</span></button></div>
    </div>
    <div id="stagewrap">
        <div id="view" #view [class.drag]="moving()" (pointerdown)="down($event)" (focusin)="focused($event)">
            <div id="stage" [style.width.px]="tree().w" [style.height.px]="tree().h" [style.transform]="transform()" [style.--poster]="poster().transform">
                <h2 class="title">Our Family Tree</h2>
                <svg [attr.width]="tree().w" [attr.height]="tree().h" aria-hidden="true">
                    @for (l of tree().lines; track $index) { <path [attr.d]="l" /> }</svg>
                @for (c of cards(); track $index) {
                    <div class="person" [class.sel]="c.p.id === selected()" [class.me]="c.p.id === store.me()" [class.gone]="c.p.gone" [class.flip]="c.flip" [style.left.px]="c.x" [style.top.px]="c.y">
                        <button class="open" [attr.data-id]="c.p.id" (click)="select(c.p.id)"><ft-avatar [person]="c.p" />
                            <span class="who"><b>{{ c.name }}</b><span [attr.lang]="lang()" [class.long]="c.kin.length > 22">{{ c.kin }}</span><span>{{ c.life }}</span></span></button>
                        @if (c.up) { <button class="up" (click)="showLine(c.up)" [attr.aria-label]="'Show the parents and family of ' + c.p.name">↑ Parents</button> }
                    </div>
                }
                @for (f of tree().folds; track f.id) {
                    <button class="fold" [style.left.px]="f.x" [style.top.px]="f.y" [attr.aria-expanded]="!f.shut" [attr.aria-label]="foldName(f)" (click)="f.line ? showLine(f.line) : fold(f)">{{ f.shut ? '+' + f.n : '−' }}</button>
                }
            </div>
            <div id="zoom"><button class="btn" aria-label="Print the tree or save it as a PDF" (click)="print()">PDF</button><button class="btn" aria-label="Zoom out" (click)="zoom(.8)">−</button><button class="btn" aria-label="Zoom in" (click)="zoom(1.25)">+</button><button class="btn" (click)="fit(false)">Fit</button></div>
        </div>
        @if (person(); as p) { <ft-person-panel [person]="p" (closed)="selected.set('')" (goTo)="goTo($event)" (edit)="form.set({ edit: true })" (add)="form.set({ relation: $event })" /> }
    </div>
</div>
}
@if (form(); as f) {
    <ft-person-form [edit]="f.edit ? person() : null" [base]="f.relation ? person() : null" [relation]="f.relation ?? null" (closed)="form.set(null)" (saved)="saved($event, f.relation)" />
}`,
})
export class TreePage {
    protected readonly store = inject(FamilyStore);
    protected readonly form = signal<{ edit?: boolean; relation?: Relation } | null>(null);
    protected readonly selected = signal('');
    protected readonly lang = signal<'ta' | 'en'>(localStorage.getItem(LANG) === 'en' ? 'en' : 'ta');
    protected readonly moving = signal(false);
    private readonly wantedLine = signal('');
    private readonly folded = signal<ReadonlySet<string>>(new Set());
    private readonly cam = signal({ x: 0, y: 0, k: 1 });
    private readonly view = viewChild<ElementRef<HTMLElement>>('view');
    private readonly fingers = new Map<number, Finger>();

    protected readonly person = computed(() => this.store.graph().get(this.selected()) ?? null);
    protected readonly line = computed(() => {
        const g = this.store.graph();
        const want = this.wantedLine(), me = this.store.me() || g.data.people[0]?.id || '';
        if (want.startsWith(BOTH)) return bothFor(g, want.slice(BOTH.length)) || g.topOf(me);
        return g.get(want)?.id ?? (bothFor(g, me) || g.topOf(me));
    });
    protected readonly lines = computed(() => {
        const g = this.store.graph(), ids = g.lines();
        if (g.get(this.line()) && !ids.includes(this.line())) ids.unshift(this.line());
        // First the view of both sides: for "me", and for the person it is showing now.
        const both = [...new Set([bothFor(g, this.store.me()), this.line()])].filter(id => id.startsWith(BOTH));
        return [...both.map(id => ({ id, name: `Both sides of ${g.get(id.slice(BOTH.length))!.name}` })), ...ids.map(id => ({ id, name: g.coupleName(id) }))];
    });
    protected readonly tree = computed(() => layoutTree(this.store.graph(), this.line(), this.folded()));
    protected readonly cards = computed(() => {
        const g = this.store.graph(), me = g.get(this.store.me()), paths = g.pathsFrom(this.store.me()), ta = this.lang() === 'ta';
        const both = this.line().startsWith(BOTH), shown = new Set(this.tree().cards.map(c => c.id));
        return this.tree().cards.map((c: Card) => {
            const p = g.get(c.id)!, path = paths.get(p.id);
            const years = p.born?.[0] || p.died?.[0];
            return {
                ...c, p, name: (ta && p.nameTa) || p.name,
                kin: p === me ? (ta ? 'நான்' : 'Me') : me && path ? nameKin(path, me, p)[this.lang()] : '',
                life: p.gone ? (years ? `${p.born?.[0] || '?'} – ${p.died?.[0] || '?'}` : 'Late') : p.born?.[0] ? `Born ${p.born[0]}` : '',
                up: !p.father && !p.mother ? '' : both ? (shown.has(p.father) || shown.has(p.mother) ? '' : BOTH + p.id) : c.married ? g.topOf(p.id) : '',
            };
        });
    });
    protected readonly transform = computed(() => { const c = this.cam(); return `translate(${c.x}px,${c.y}px) scale(${c.k})`; });

    /** Where the tree goes on paper: one page, upright or on its side, whichever shows it larger. */
    protected readonly poster = computed(() => {
        const t = this.tree(), h = t.h + TITLE.h, need = Math.max(t.w, TITLE.w);
        const fit = (w: number, high: number) => ({ w, h: high, k: Math.min(1.2, (w - PAPER.edge * 2) / need, (high - PAPER.edge * 2) / h) });
        const side = fit(PAPER.long, PAPER.short), up = fit(PAPER.short, PAPER.long), best = up.k > side.k * 1.05 ? up : side;
        const x = (best.w - t.w * best.k) / 2, y = (best.h - h * best.k) / 2 + TITLE.h * best.k;
        return { ...best, transform: `translate(${x}px,${y}px) scale(${best.k})` };
    });

    constructor() {
        // The paper's direction can only be set in a style sheet. This also covers printing from the browser's own menu.
        const sheet = document.head.appendChild(document.createElement('style'));
        inject(DestroyRef).onDestroy(() => sheet.remove());
        effect(() => {
            const { w, h } = this.poster();
            sheet.textContent = `@page { size: A4 ${w > h ? 'landscape' : 'portrait'}; margin: 0; } :root { --paper-w: ${w}px; --paper-h: ${h}px; }`;
        });
        inject(Quick).on('me', () => this.goTo(this.store.me()));
        // Frame the tree when it first shows, and again when another line or family is chosen.
        effect(onCleanup => {
            this.line();
            const el = this.view()?.nativeElement;
            if (!el) return;
            const wheel = (e: WheelEvent): void => { e.preventDefault(); this.zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * .003), e.clientX, e.clientY); };
            el.addEventListener('wheel', wheel, { passive: false });
            // A drag that ends on a card must not open it.
            const click = (e: MouseEvent): void => { if (this.dragged) { e.stopPropagation(); this.dragged = false; } };
            el.addEventListener('click', click, true);
            onCleanup(() => { el.removeEventListener('wheel', wheel); el.removeEventListener('click', click, true); });
            untracked(() => this.fit(true));
        });
    }

    protected print(): void {
        const title = document.title;
        document.title = `${this.store.family()?.name ?? ''} - Family Tree`.replace(/^ - /, ''); // becomes the name of the PDF
        addEventListener('afterprint', () => { document.title = title; }, { once: true });
        print();
    }
    protected setLang(l: 'ta' | 'en'): void { this.lang.set(l); localStorage.setItem(LANG, l); }
    protected showLine(id: string): void { this.selected.set(''); this.folded.set(new Set()); this.wantedLine.set(id); }

    protected select(id: string): void {
        this.selected.set(id);
        this.later(() => { if (!this.isVisible(id)) this.centre(id); });
    }
    protected goTo(id: string): void {
        if (!id) return;
        if (!this.tree().cards.some(c => c.id === id)) {
            const g = this.store.graph(), none = new Set<string>(), top = g.topOf(id), both = bothFor(g, this.store.me()), p = g.get(both.slice(BOTH.length));
            const has = (line: string, open: ReadonlySet<string>): boolean => layoutTree(g, line, open).cards.some(c => c.id === id);
            // Stay with both sides when the person is there, if need be among the uncles and aunts of one side.
            const open = p ? [none, new Set([SIBS + p.father]), new Set([SIBS + p.mother])].find(s => has(both, s)) : undefined;
            this.folded.set(open ?? none);
            this.wantedLine.set(open ? both : has(top, none) ? top : id);
        }
        this.selected.set(id);
        this.later(() => this.centre(id));
    }
    protected foldName(f: Fold): string {
        const g = this.store.graph();
        if (f.line) return `Show the whole family of ${g.coupleName(f.line)}`;
        if (f.id.startsWith(SIBS)) return `${f.shut ? 'Show' : 'Hide'} the brothers and sisters of ${g.get(f.card)!.name}`;
        return (f.shut ? 'Show ' : 'Hide ') + (f.n === 1 ? '1 child' : f.n + ' children');
    }
    protected fold({ id, card }: Fold): void {
        const at = () => this.tree().cards.find(c => c.id === card)!;
        const before = at();
        this.folded.update(s => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
        const after = at(); // keep this couple still on the screen
        this.cam.update(c => ({ ...c, x: c.x + (before.x - after.x) * c.k, y: c.y + (before.y - after.y) * c.k }));
    }
    protected saved(id: string, relation?: Relation): void {
        const keep = this.selected();
        this.form.set(null);
        if (!id) { this.selected.set(''); return; }
        if ((relation === 'father' || relation === 'mother') && !this.line().startsWith(BOTH)) this.wantedLine.set(this.store.graph().topOf(keep));
        this.goTo(id);
        if (relation && relation !== 'me') this.selected.set(keep);
    }

    /* Moving around the tree */
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly injector = inject(Injector);
    /** Runs once the screen shows the newest state. */
    private later(fn: () => void): void { afterNextRender(() => { if (this.view()) fn(); }, { injector: this.injector }); }
    private box(): DOMRect { return this.view()!.nativeElement.getBoundingClientRect(); }

    protected fit(first: boolean): void {
        const v = this.box(), t = this.tree(), phone = innerWidth <= 820, pad = phone ? 14 : 28, h = t.h + TITLE.h;
        const k = Math.max(first ? (phone ? .88 : .62) : .1, Math.min(1.1, (v.width - pad * 2) / Math.max(t.w, phone ? TITLE.phone : TITLE.w), (v.height - pad * 2) / h));
        const y = Math.max(pad, (v.height - h * k) / 2.6) + TITLE.h * k;
        this.cam.set({ k, x: (v.width - t.w * k) / 2, y });
        if (first && t.w * k > v.width) {
            const focus = [this.selected(), this.store.me()].find(id => t.cards.some(c => c.id === id)) ?? t.cards[0]?.id;
            if (focus) this.centre(focus);
            // Keep the title on the screen when this person still fits below it.
            const c = t.cards.find(q => q.id === focus);
            if (c && y + (c.y + CH) * k <= v.height) this.cam.update(at => ({ ...at, y }));
        }
    }
    private centre(id: string): void {
        const c = this.tree().cards.find(x => x.id === id);
        if (!c) return;
        const v = this.box(), panel = this.host.nativeElement.querySelector('#panel');
        const free = panel && innerWidth <= 820 ? Math.max(140, panel.getBoundingClientRect().top - v.top) : v.height;
        this.cam.update(({ k }) => ({ k, x: v.width / 2 - (c.x + CW / 2) * k, y: free / 2 - (c.y + CH / 2) * k }));
    }
    private isVisible(id: string): boolean {
        const c = this.tree().cards.find(x => x.id === id)!, v = this.box(), { x, y, k } = this.cam();
        const panel = this.host.nativeElement.querySelector('#panel');
        const bottom = panel && innerWidth <= 820 ? panel.getBoundingClientRect().top - v.top : v.height;
        const left = x + c.x * k, top = y + c.y * k;
        return left >= 0 && top >= 0 && left + CW * k <= v.width && top + CH * k <= bottom;
    }
    protected zoom(f: number, cx?: number, cy?: number): void {
        const v = this.box(), x = cx === undefined ? v.width / 2 : cx - v.left, y = cy === undefined ? v.height / 2 : cy - v.top;
        this.cam.update(c => {
            const k = Math.min(2.2, Math.max(.1, c.k * f));
            return { k, x: x - (x - c.x) * k / c.k, y: y - (y - c.y) * k / c.k };
        });
    }
    protected focused(e: FocusEvent): void {
        const v = this.view()!.nativeElement, t = e.target as HTMLElement;
        v.scrollLeft = v.scrollTop = 0; // browsers scroll to a focused card; the tree moves instead
        if (t.matches('.open:focus-visible')) this.centre(t.dataset['id']!);
    }

    private dragged = false;
    protected down(e: PointerEvent): void {
        this.dragged = false;
        if (e.button || (e.target as Element).closest('#zoom')) return;
        this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
    }
    @HostListener('window:pointermove', ['$event'])
    protected move(e: PointerEvent): void {
        const f = this.fingers.get(e.pointerId);
        if (!f) return;
        if (this.fingers.size === 1) {
            if (!this.dragged && Math.hypot(e.clientX - f.sx, e.clientY - f.sy) < 6) return;
            this.dragged = true;
            this.moving.set(true);
            this.cam.update(c => ({ ...c, x: c.x + e.clientX - f.x, y: c.y + e.clientY - f.y }));
        } else if (this.fingers.size === 2) {
            this.dragged = true;
            const o = [...this.fingers].find(([id]) => id !== e.pointerId)![1];
            const was = Math.hypot(f.x - o.x, f.y - o.y), now = Math.hypot(e.clientX - o.x, e.clientY - o.y);
            if (was > 0) this.zoom(now / was, (e.clientX + o.x) / 2, (e.clientY + o.y) / 2);
        }
        f.x = e.clientX;
        f.y = e.clientY;
    }
    @HostListener('window:pointerup', ['$event']) @HostListener('window:pointercancel', ['$event'])
    protected release(e: PointerEvent): void {
        if (this.fingers.delete(e.pointerId)) this.moving.set(false);
    }
}
