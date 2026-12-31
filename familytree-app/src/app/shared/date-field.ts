import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { DateParts, MONTHS } from '../core/models';

@Component({
    selector: 'ft-date',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
<fieldset><legend>{{ label() }} @if (hint()) { <span class="hint">{{ hint() }}</span> }</legend><div class="dmy">
    <input type="number" inputmode="numeric" min="1" max="31" placeholder="Day" aria-label="Day" [value]="value()?.[2] || ''" (input)="set(2, $event)">
    <select aria-label="Month" (change)="set(1, $event)"><option value="">Month</option>
        @for (m of months; track m) { <option [value]="$index + 1" [selected]="value()?.[1] === $index + 1">{{ m }}</option> }</select>
    <input type="number" inputmode="numeric" min="1000" max="2200" placeholder="Year" aria-label="Year" [value]="value()?.[0] || ''" (input)="set(0, $event)">
</div></fieldset>`,
})
export class DateField {
    readonly label = input.required<string>();
    readonly hint = input('');
    readonly value = model<DateParts | null>(null);
    protected readonly months = MONTHS;

    protected set(i: 0 | 1 | 2, e: Event): void {
        const d: DateParts = [...(this.value() ?? [0, 0, 0])] as DateParts;
        d[i] = Math.max(0, Math.trunc(+(e.target as HTMLInputElement).value) || 0);
        this.value.set(d);
    }
}
