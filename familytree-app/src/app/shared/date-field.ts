import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, inject, input, model, signal } from '@angular/core';
import { DateParts, checkDate, dateInWords, parseDate } from '../core/models';

/** Three boxes for a date: day, month and year, all typed as numbers. Typing 14081936 runs through them. */
@Component({
    selector: 'ft-date',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
<fieldset (focusout)="leave($event)"><legend>{{ label() }} @if (hint()) { <span class="hint">{{ hint() }}</span> }</legend><div class="dmy">
    @for (b of boxes; track b.name; let i = $index) {
        <input type="text" inputmode="numeric" autocomplete="off" [attr.maxlength]="b.size" [placeholder]="b.sample" [attr.aria-label]="b.name" [value]="text()[i]"
            (input)="typed(i, $event)" (keydown.backspace)="back(i, $event)" (paste)="paste($event)">
    }
</div><div class="hint" aria-live="polite">{{ note() }}</div></fieldset>`,
})
export class DateField implements OnInit {
    readonly label = input.required<string>();
    readonly hint = input('');
    readonly value = model<DateParts | null>(null);
    protected readonly boxes = [{ name: 'Day', sample: 'DD', size: 2 }, { name: 'Month', sample: 'MM', size: 2 }, { name: 'Year', sample: 'YYYY', size: 4 }];
    /** Day, month and year as they are typed. */
    protected readonly text = signal(['', '', '']);
    private readonly left = signal(false);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

    private readonly problem = computed(() => {
        try { checkDate(this.value(), 'date'); return ''; } catch (e) { return (e as Error).message; }
    });
    /** The date in words, so a day and month the wrong way round are seen at once. */
    protected readonly note = computed(() => (this.problem() ? (this.left() ? this.problem() : '') : dateInWords(this.value())));

    ngOnInit(): void { this.show(); }
    private show(): void { const d = this.value() ?? [0, 0, 0]; this.text.set([d[2], d[1], d[0]].map(n => (n ? String(n).padStart(2, '0') : ''))); }
    private go(i: number): void { const box = this.host.nativeElement.querySelectorAll('input')[i]; box?.focus(); box?.select(); }

    protected typed(i: number, e: Event): void {
        const box = e.target as HTMLInputElement, digits = box.value.replace(/\D/g, '');
        const next = digits.length === this.boxes[i].size || (digits && digits !== box.value); // full, or a slash was typed
        box.value = digits;
        this.left.set(false);
        this.text.update(t => t.map((x, n) => (n === i ? digits : x)));
        const [d, m, y] = this.text().map(Number);
        this.value.set(d || m || y ? [y, m, d] : null);
        if (next && i < 2 && !(e as InputEvent).inputType?.startsWith('delete')) this.go(i + 1);
    }
    protected back(i: number, e: Event): void {
        if (i && !(e.target as HTMLInputElement).value) { e.preventDefault(); this.go(i - 1); }
    }
    /** A whole date can be pasted into any box. */
    protected paste(e: ClipboardEvent): void {
        const text = e.clipboardData?.getData('text') ?? '', d = text.trim().length > 4 ? parseDate(text) : null;
        if (!d || d[0] < 0) return;
        e.preventDefault();
        this.value.set(d);
        this.show();
    }
    protected leave(e: FocusEvent): void {
        if ((e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) return;
        this.left.set(true);
        if (!this.problem()) this.show();
    }
}
