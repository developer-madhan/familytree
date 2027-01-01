import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
    selector: 'ft-avatar',
    changeDetection: ChangeDetectionStrategy.OnPush,
    styles: ':host { flex: none; display: block; }',
    template: `
@if (person().photo) { <img class="avatar" [class.big]="big()" [src]="person().photo" alt=""> }
@else { <span class="avatar" [class.big]="big()" aria-hidden="true">{{ initials() }}</span> }`,
})
export class Avatar {
    readonly person = input.required<{ name: string; photo: string }>();
    readonly big = input(false);
    protected readonly initials = computed(() => this.person().name.trim().split(/\s+/).slice(0, 2).map(w => [...w][0]).join('').toUpperCase());
}
