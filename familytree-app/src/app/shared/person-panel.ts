import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { byAge } from '../core/family-graph';
import { FamilyStore } from '../core/family.store';
import { NAKSHATRAMS, RASIS } from '../core/horoscope';
import { Quick } from '../core/quick';
import { Person, showDate } from '../core/models';
import { Avatar } from './avatar';
import { Relation } from './person-form';

@Component({
    selector: 'ft-person-panel',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Avatar],
    styles: ':host { display: contents; }',
    template: `
@let p = person();
<aside id="panel" aria-label="Person details" [style.transform]="pulled() ? 'translateY(' + pulled() + 'px)' : null">
    <div class="top" (touchstart)="pullStart($event)" (touchmove)="pull($event)" (touchend)="pullEnd()" (touchcancel)="pulled.set(0)"><ft-avatar [person]="p" [big]="true" /><div><h2>{{ p.name }}</h2>@if (p.nameTa) { <div lang="ta">{{ p.nameTa }}</div> }
        <div class="hint">@if (p.id === store.me()) { This is you } @else if (kin(); as k) { <span lang="ta">{{ k.ta }}</span> · {{ k.en }} } @else if (store.me()) { Not linked to you yet }</div></div>
        <button class="x close" (click)="closed.emit()" aria-label="Close details">×</button></div>
    <div class="btns first">
        @if (store.canEdit()) { <button class="btn main" (click)="edit.emit()">Edit details</button> }
        @if (p.id !== store.me() && store.online()) { <button class="btn" (click)="setMe()">This is me</button> }</div>
    <dl>
        @if (p.born) { <dt>Born</dt><dd>{{ showDate(p.born) }}</dd> }
        @if (p.gone) { <dt>Died</dt><dd>{{ showDate(p.died) || 'Date not added' }}</dd> }
        @if (p.place) { <dt>Place</dt><dd>{{ p.place }}</dd> }
        @if (stars[p.nakshatram - 1]; as n) { <dt>Nakshatram</dt><dd><span lang="ta">{{ n[1] }}</span> · {{ n[0] }}</dd> }
        @if (rasis[p.rasi - 1]; as r) { <dt>Rasi</dt><dd><span lang="ta">{{ r[1] }}</span> · {{ r[0] }}</dd> }
        @if (p.gothram) { <dt>Gothram</dt><dd>{{ p.gothram }}</dd> }
        @if (arrange()) {
            <dt>Children</dt><dd>@for (k of kids(); track k.p.id; let i = $index) {
                <div class="kid"><button class="link" (click)="goTo.emit(k.p.id)">{{ k.p.name }}</button>
                    <button class="step" [disabled]="!k.up || store.saving()" (click)="move(i, -1)" [attr.aria-label]="'Move ' + k.p.name + ' up, as elder'">↑</button>
                    <button class="step" [disabled]="!k.down || store.saving()" (click)="move(i, 1)" [attr.aria-label]="'Move ' + k.p.name + ' down, as younger'">↓</button></div> }
                @if (settled()) { <div class="hint">Eldest first</div> }
                @else { <div class="hint">Is this eldest first? Use the arrows, or:</div><button class="btn" [disabled]="store.saving()" (click)="setOrder(ids())">Yes, order is right</button> }</dd>
        }
        @for (r of relatives(); track r.label) {
            <dt>{{ r.label }}</dt><dd class="chips">@for (q of r.people; track q.p.id) { <div><button class="link" (click)="goTo.emit(q.p.id)">{{ q.p.name }}</button>@if (q.married) { <div class="hint">Married {{ q.married }}</div> }</div> }</dd>
        }
        @for (r of friends(); track r.label) {
            <dt>{{ r.label }}</dt><dd class="chips">@for (f of r.list; track f.id) { <div><button class="link" (click)="quick.ask('friend', f.id)">{{ f.name }}</button></div> }</dd>
        }
        @if (p.notes) { <dt>Notes</dt><dd style="white-space:pre-line">{{ p.notes }}</dd> }
    </dl>
    @if (store.canEdit()) {
        @for (q of likely(); track q.id) {
            <div class="ask"><p>Is {{ q.name }} also the {{ missing() }} of {{ p.name }}?</p>
                <button class="btn" [disabled]="store.saving()" (click)="setParent(q)">Yes, {{ q.name }} is the {{ missing() }}</button></div>
        }
        <h3>Add to the family</h3>
        <div class="btns">
            @if (!p.father) { <button class="btn" (click)="add.emit('father')">Father</button> }
            @if (!p.mother) { <button class="btn" (click)="add.emit('mother')">Mother</button> }
            <button class="btn" (click)="add.emit('spouse')">{{ p.gender === 'f' ? 'Husband' : 'Wife' }}</button>
            <button class="btn" (click)="add.emit('child')">Child</button>
            @if (p.father || p.mother) { <button class="btn" (click)="add.emit('sibling')">Brother or sister</button> }</div>
        @if (!p.father && !p.mother) { <p class="hint" style="margin-top:8px">Add a parent first to add brothers and sisters.</p> }
    }
</aside>`,
})
export class PersonPanel {
    readonly person = input.required<Person>();
    readonly closed = output<void>();
    readonly goTo = output<string>();
    readonly edit = output<void>();
    readonly add = output<Relation>();
    protected readonly store = inject(FamilyStore);
    protected readonly quick = inject(Quick);
    protected readonly showDate = showDate;
    protected readonly stars = NAKSHATRAMS;
    protected readonly rasis = RASIS;
    protected readonly kin = computed(() => this.store.me() ? this.store.graph().kin(this.store.me(), this.person().id) : null);
    protected readonly relatives = computed(() => {
        const g = this.store.graph(), p = this.person();
        const row = (label: string, people: (Person | undefined)[]) => ({ label, people: people.filter(q => !!q).map(q => ({ p: q, married: '' })) });
        return [
            row('Father', [g.get(p.father)]),
            row('Mother', [g.get(p.mother)]),
            { label: p.gender === 'f' ? 'Husband' : 'Wife', people: g.spouses(p.id).map(s => ({ p: s.p, married: showDate(s.m.date) })) },
            row('Children', this.arrange() ? [] : g.children(p.id)),
            row('Siblings', g.siblings(p)),
        ].filter(r => r.people.length);
    });

    /** Friends and colleagues recorded as this person's own. */
    protected readonly friends = computed(() => {
        const mine = this.store.data().friends.filter(f => f.of === this.person().id).sort((a, b) => a.name.localeCompare(b.name));
        return [{ label: 'Friends', list: mine.filter(f => f.kind === 'friend') }, { label: 'Colleagues', list: mine.filter(f => f.kind === 'colleague') }].filter(r => r.list.length);
    });

    /** Shown only while something can be moved; dates of birth may have settled everything. */
    protected readonly arrange = computed(() => this.store.canEdit() && this.kids().some(k => k.up || k.down));
    /** The arrows stop where dates of birth already say who is elder. */
    protected readonly kids = computed(() => this.store.graph().children(this.person().id)
        .map((p, i, all) => ({ p, up: i > 0 && !byAge(all[i - 1], p), down: i < all.length - 1 && !byAge(p, all[i + 1]) })));
    protected readonly ids = computed(() => this.kids().map(k => k.p.id));
    protected readonly settled = computed(() => this.kids().every((k, i, all) => !i || !!this.store.graph().siblingAge(all[i - 1].p, k.p)));

    protected move(i: number, by: -1 | 1): void {
        const ids = [...this.ids()];
        [ids[i], ids[i + by]] = [ids[i + by], ids[i]];
        this.setOrder(ids);
    }
    protected setOrder(ids: string[]): void {
        this.store.change(d => {
            const list = ids.map(id => d.people.find(q => q.id === id)!);
            // Reuse the numbers they have, so half brothers and sisters outside this list keep their place.
            const used = [...new Set(list.map(q => q.order).filter(Boolean))].sort((a, b) => a - b);
            let next = Math.max(0, ...d.people.filter(q => list.some(k => (k.father && k.father === q.father) || (k.mother && k.mother === q.mother))).map(q => q.order));
            list.forEach((q, i) => { q.order = used[i] ?? ++next; });
        }, 'Order of children saved').catch(e => this.store.sayError(e));
    }
    /* On a phone the panel is a sheet: pull its top down, or go back, to close it. */
    protected readonly pulled = signal(0);
    private pullFrom = 0;
    protected pullStart(e: TouchEvent): void { this.pullFrom = e.touches[0].clientY; }
    protected pull(e: TouchEvent): void {
        if (innerWidth > 820) return;
        if (e.cancelable) e.preventDefault(); // or the browser reads a flick and ignores the next tap
        this.pulled.set(Math.max(0, e.touches[0].clientY - this.pullFrom));
    }
    protected pullEnd(): void {
        const far = this.pulled() > 70;
        this.pulled.set(0);
        if (far) this.closed.emit();
    }
    constructor() {
        const Watcher = (globalThis as { CloseWatcher?: new () => { onclose: (() => void) | null; destroy(): void } }).CloseWatcher;
        if (!Watcher) return;
        const w = new Watcher();
        w.onclose = () => this.closed.emit();
        inject(DestroyRef).onDestroy(() => { w.onclose = null; w.destroy(); });
    }

    protected readonly likely = computed(() => this.store.graph().likelyParents(this.person()));
    protected readonly missing = computed(() => (this.person().father ? 'mother' : 'father'));

    protected setParent(q: Person): void {
        const { id, name } = this.person(), slot = this.missing();
        this.store.change(d => { d.people.find(x => x.id === id)![slot] = q.id; }, `${q.name} is now the ${slot} of ${name}`).catch(e => this.store.sayError(e));
    }
    protected setMe(): void {
        const p = this.person();
        this.store.setMe(p.id).then(() => this.store.say('Relationships now start from ' + p.name), e => this.store.sayError(e));
    }
}
