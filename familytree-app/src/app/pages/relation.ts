import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { STEP, capital } from '../core/family-graph';
import { FamilyStore } from '../core/family.store';

@Component({
    selector: 'ft-relation',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [NgTemplateOutlet],
    template: `
<div class="page"><div class="wrap"><h2>How are they related?</h2>
<p class="lead">Choose two people to see what one is to the other, in Tamil and English.</p>
@if (store.data().people.length < 2) { <div class="empty"><h2>Add more people first</h2><p>This needs at least two people in the tree.</p></div> }
@else {
    <div class="pair">
        <div><label for="relFrom">Who is</label><select id="relFrom" (change)="who.set($any($event.target).value)"><option value="">Choose a person</option>
            @for (p of store.sorted(); track p.id) { <option [value]="p.id" [selected]="p.id === who()">{{ p.name }}</option> }</select></div>
        <button class="btn" aria-label="Swap" (click)="swap()"><span class="wideonly">Swap</span><span class="phoneonly">⇄</span></button>
        <div><label for="relTo">to this person?</label><select id="relTo" (change)="to.set($any($event.target).value)"><option value="">Choose a person</option>
            @for (p of store.sorted(); track p.id) { <option [value]="p.id" [selected]="p.id === to()">{{ p.name }}</option> }</select></div>
    </div>
    <div aria-live="polite">
    @if (answer(); as a) {
        <div class="answer">
        @if (a.x === a.y) { Choose two different people. }
        @else if (!a.there || !a.back) { {{ a.x.name }} and {{ a.y.name }} are not linked in the tree yet. Add the parent, spouse or child who connects them. }
        @else {
            <ng-container *ngTemplateOutlet="one; context: { x: a.x, y: a.y, k: a.there }" />
            @if (a.steps.length > 1) { <div class="steps"><b>{{ a.y.name }}</b>@for (s of a.steps; track $index) { <i>{{ s.word }}</i><b>{{ s.name }}</b> }</div> }
            <hr><div class="back"><ng-container *ngTemplateOutlet="one; context: { x: a.y, y: a.x, k: a.back }" /></div>
        }</div>
    }</div>
}</div></div>
<ng-template #one let-x="x" let-y="y" let-k="k">
    <p>{{ x.name }} is {{ y.name }}'s</p><p class="ta" lang="ta">{{ k.ta }}</p><p class="en">{{ k.en }}</p>
    @if (k.also) { <p class="hint">Also: <span lang="ta">{{ k.also }}</span></p> }
    @if (k.path.length > 1) { <p class="hint"><span lang="ta">{{ k.taPath }}</span><br>{{ capital(k.enPath) }}</p> }
</ng-template>`,
})
export class RelationPage {
    protected readonly store = inject(FamilyStore);
    protected readonly capital = capital;
    protected readonly who = signal('');
    protected readonly to = linkedSignal(() => this.store.me());
    protected readonly answer = computed(() => {
        const g = this.store.graph(), x = g.get(this.who()), y = g.get(this.to());
        if (!x || !y) return null;
        const there = g.kin(y.id, x.id);
        return { x, y, there, back: g.kin(x.id, y.id), steps: (there?.path ?? []).map(([t, id]) => ({ word: STEP[t][0], name: g.get(id)!.name })) };
    });
    protected swap(): void { const w = this.who(); this.who.set(this.to()); this.to.set(w); }
}
