import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { download } from '../core/browser';
import { Upcoming, calendarFile, dayWords } from '../core/dates';
import { FamilyStore, messageOf } from '../core/family.store';
import { DateParts, FamilyEvent, MONTHS, UserError, checkDate, newId } from '../core/models';
import { Quick } from '../core/quick';
import { DateField } from '../shared/date-field';
import { Dialog } from '../shared/dialog';

@Component({
    selector: 'ft-dates',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Dialog, DateField, FormsModule],
    template: `
<div class="page"><div class="wrap"><div class="headrow"><div><h2>Birthdays, anniversaries and events</h2>
    <p class="lead">To get reminders on your phone, download the calendar file and open it there. Each date reminds you one day before.</p></div>
    <div class="btns even">@if (store.canEdit()) { <button class="btn main" (click)="open()">Add an event</button> }
        @if (store.upcoming().length) { <button class="btn" (click)="calendar()">Download calendar</button> }</div></div>
@for (m of months(); track m.name) {
    <h3 class="month">{{ m.name }}</h3>
    <ul class="dates">@for (e of m.list; track $index) {
        <li><span class="d">{{ e.when.getDate() }}</span><div>
            @if (e.event && store.canEdit()) { <button class="link" (click)="open(e.event)">{{ e.title }}</button> } @else { {{ e.title }} }
            @if (e.note) { <div class="hint">{{ e.note }}</div> }</div><span class="r" [class.soon]="e.days <= 7">{{ dayWords(e.days) }}</span></li> }</ul>
} @empty { <div class="empty"><h2>No dates yet</h2><p>Add a birth date or a wedding date to someone in the tree and it will show here every year.</p></div> }
</div></div>
@if (editing(); as ev) {
    <ft-dialog [heading]="ev.id ? 'Edit event' : 'Add an event'" (closed)="editing.set(null)"><form (submit)="save($event, ev.id)" novalidate>
        <div class="grid"><div class="full"><label for="eT">What is it?</label><input type="text" id="eT" name="title" [(ngModel)]="title" maxlength="150" placeholder="For example, temple festival"></div>
            <ft-date class="full" label="Date" [(value)]="date" />
            <div class="full radios"><label><input type="checkbox" name="yearly" [(ngModel)]="yearly">Repeats every year</label></div></div>
        @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
        <div class="actions">@if (ev.id) { <button type="button" class="btn danger" style="margin-right:auto" [disabled]="store.saving()" (click)="remove(ev.id)">Delete event</button> }
            <button type="button" class="btn" (click)="editing.set(null)">Cancel</button><button class="btn main" [disabled]="store.saving()">{{ ev.id ? 'Save' : 'Add' }}</button></div>
    </form></ft-dialog>
}`,
})
export class DatesPage {
    protected readonly store = inject(FamilyStore);
    protected readonly dayWords = dayWords;
    protected readonly editing = signal<{ id: string } | null>(null);
    protected readonly error = signal('');
    protected title = '';
    protected yearly = false;
    protected date: DateParts | null = null;

    constructor() { inject(Quick).on('event', () => { if (this.store.canEdit()) this.open(); }); }

    protected readonly months = computed(() => {
        const out: { name: string; list: Upcoming[] }[] = [];
        for (const e of this.store.upcoming()) {
            const name = MONTHS[e.when.getMonth()] + ' ' + e.when.getFullYear();
            if (out.at(-1)?.name !== name) out.push({ name, list: [] });
            out.at(-1)!.list.push(e);
        }
        return out;
    });

    protected calendar(): void { download('family-dates.ics', 'text/calendar', calendarFile(this.store.upcoming())); }

    protected open(id = ''): void {
        const e = this.store.data().events.find(x => x.id === id);
        this.title = e?.title ?? '';
        this.yearly = e?.yearly ?? false;
        this.date = e?.date ?? null;
        this.error.set('');
        this.editing.set({ id });
    }
    protected save(e: Event, id: string): Promise<void> {
        e.preventDefault();
        return this.run(async () => {
            const title = this.title.trim(), date = checkDate(this.date, 'date');
            if (!title) throw new UserError('Enter what the event is.');
            if (!date?.[1] || !date[2]) throw new UserError('Enter the day and month, like 14/08/2027.');
            if (!this.yearly && !date[0]) throw new UserError('Enter the year, or tick “Repeats every year”.');
            const event: FamilyEvent = { id: id || newId(), title, date, yearly: this.yearly };
            await this.store.change(d => { d.events = [...d.events.filter(x => x.id !== id), event]; }, id ? 'Saved' : 'Event added');
        });
    }
    protected remove(id: string): Promise<void> {
        return this.run(() => this.store.change(d => { d.events = d.events.filter(x => x.id !== id); }, 'Event deleted'));
    }
    private async run(fn: () => Promise<void>): Promise<void> {
        try { await fn(); this.editing.set(null); } catch (x) { this.error.set(messageOf(x)); }
    }
}
