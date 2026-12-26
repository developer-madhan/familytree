import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { FamilyStore } from '../core/family.store';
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
<aside id="panel" aria-label="Person details">
    <div class="top"><ft-avatar [person]="p" [big]="true" /><div><h2>{{ p.name }}</h2>@if (p.nameTa) { <div lang="ta">{{ p.nameTa }}</div> }
        <div class="hint">@if (p.id === store.me()) { This is you } @else if (kin(); as k) { <span lang="ta">{{ k.ta }}</span> · {{ k.en }} } @else if (store.me()) { Not linked to you yet }</div></div>
        <button class="x close" (click)="closed.emit()" aria-label="Close details">×</button></div>
    <dl>
        @if (p.born) { <dt>Born</dt><dd>{{ showDate(p.born) }}</dd> }
        @if (p.gone) { <dt>Died</dt><dd>{{ showDate(p.died) || 'Date not added' }}</dd> }
        @if (p.place) { <dt>Place</dt><dd>{{ p.place }}</dd> }
        @for (r of relatives(); track r.label) {
            <dt>{{ r.label }}</dt><dd>@for (q of r.people; track q.p.id) { <div><button class="link" (click)="goTo.emit(q.p.id)">{{ q.p.name }}</button>@if (q.married) { <div class="hint">Married {{ q.married }}</div> }</div> }</dd>
        }
        @if (p.notes) { <dt>Notes</dt><dd style="white-space:pre-line">{{ p.notes }}</dd> }
    </dl>
    <div class="btns">
        @if (store.canEdit()) { <button class="btn main" (click)="edit.emit()">Edit details</button> }
        @if (p.id !== store.me() && store.online()) { <button class="btn" (click)="setMe()">This is me</button> }</div>
    @if (store.canEdit()) {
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
    protected readonly showDate = showDate;
    protected readonly kin = computed(() => this.store.me() ? this.store.graph().kin(this.store.me(), this.person().id) : null);
    protected readonly relatives = computed(() => {
        const g = this.store.graph(), p = this.person();
        const row = (label: string, people: (Person | undefined)[]) => ({ label, people: people.filter(q => !!q).map(q => ({ p: q, married: '' })) });
        return [
            row('Father', [g.get(p.father)]),
            row('Mother', [g.get(p.mother)]),
            { label: p.gender === 'f' ? 'Husband' : 'Wife', people: g.spouses(p.id).map(s => ({ p: s.p, married: showDate(s.m.date) })) },
            row('Children', g.children(p.id)),
            row('Siblings', g.siblings(p)),
        ].filter(r => r.people.length);
    });

    protected setMe(): void {
        const p = this.person();
        this.store.setMe(p.id).then(() => this.store.say('Relationships now start from ' + p.name), e => this.store.sayError(e));
    }
}
