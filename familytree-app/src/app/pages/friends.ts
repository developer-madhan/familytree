import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { pickFiles, shrink } from '../core/browser';
import { FamilyStore, messageOf } from '../core/family.store';
import { Friend, UserError, checkDate, newId, showDate } from '../core/models';
import { Quick } from '../core/quick';
import { Avatar } from '../shared/avatar';
import { DateField } from '../shared/date-field';
import { Dialog } from '../shared/dialog';

const blank = (of: string): Friend => ({ id: '', name: '', kind: 'friend', of, phone: '', born: null, notes: '', photo: '' });

/** Friends and colleagues. They are kept apart from the tree, so they never change who is related to whom. */
@Component({
    selector: 'ft-friends',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Avatar, DateField, Dialog, FormsModule],
    template: `
<div class="page"><div class="wrap"><div class="headrow"><div><h2>Friends and colleagues</h2>
    <p class="lead">People close to the family who are not relatives. Everyone in this family can see this page.</p></div>
    @if (store.data().friends.length) { <div class="btns"><div class="seg" role="group" aria-label="Who to show">
        @for (k of kinds; track k.id) { <button [attr.aria-pressed]="show() === k.id" (click)="show.set(k.id)">{{ k.name }}</button> }</div>
        @if (store.canEdit()) { <button class="btn main" (click)="open()">Add<span class="wideonly"> a person</span></button> }</div> }</div>
@if (store.data().friends.length) {
    <ul class="friends">@for (f of list(); track f.id) {
        <li><button class="open" (click)="open(f)"><ft-avatar [person]="f" />
                <span class="who"><b>{{ f.name }}</b><span>{{ about(f) }}</span><span>{{ f.born ? 'Born ' + showDate(f.born) : '' }}</span></span></button>
            @if (f.phone) { <a class="link" [href]="'tel:' + dial(f.phone)" [attr.aria-label]="'Call ' + f.name + ', ' + f.phone">{{ f.phone }}</a> }</li>
    } @empty { <li class="none">No {{ show() === 'friend' ? 'friends' : 'colleagues' }} added yet.</li> }</ul>
} @else {
    <div class="empty"><h2>No friends added yet</h2>
        @if (store.canEdit()) { <p>Keep their phone number and birthday here. Birthdays also show on the Dates page.</p><button class="btn main" (click)="open()">Add a person</button> }</div>
}</div></div>
@if (shown(); as f) {
    <ft-dialog [heading]="f.id ? f.name : 'Add a friend or colleague'" (closed)="shown.set(null)">
    @if (store.canEdit()) {
        <form (submit)="save($event)" novalidate><div class="grid">
            <div><label for="rN">Name</label><input type="text" id="rN" name="name" autocapitalize="words" [(ngModel)]="f.name" maxlength="120" autocomplete="off" [attr.autofocus]="f.id ? null : ''"></div>
            <div><label for="rP">Phone (optional)</label><input type="text" id="rP" name="phone" inputmode="tel" [(ngModel)]="f.phone" maxlength="40" autocomplete="off"></div>
            <fieldset class="full"><legend>They are a</legend><div class="radios pick">
                <label><input type="radio" name="kind" value="friend" [(ngModel)]="f.kind">Friend</label><label><input type="radio" name="kind" value="colleague" [(ngModel)]="f.kind">Colleague</label></div></fieldset>
            <div class="full"><label for="rO">Of whom?</label><select id="rO" name="of" [(ngModel)]="f.of"><option value="">The whole family</option>
                @for (p of store.sorted(); track p.id) { <option [value]="p.id">{{ p.name }}</option> }</select></div>
            <ft-date class="full" label="Birthday" hint="(optional, the day and month are enough)" [(value)]="f.born" />
            <div class="full"><label for="rT">Notes (optional)</label><textarea id="rT" name="notes" rows="2" [(ngModel)]="f.notes" maxlength="4000"></textarea></div>
            <div class="full photoedit">@if (photo()) { <img class="avatar big" [src]="photo()" alt="Chosen photo"> }
                <button type="button" class="btn" (click)="pickPhoto()">{{ photo() ? 'Change photo' : 'Add photo' }}</button>
                @if (photo()) { <button type="button" class="btn" (click)="photo.set('')">Remove photo</button> }</div></div>
            @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
            <div class="actions">@if (f.id) { <button type="button" class="btn danger" style="margin-right:auto" [disabled]="store.saving()" (click)="remove(f)">Delete</button> }
                <button type="button" class="btn" (click)="shown.set(null)">Cancel</button><button class="btn main" [disabled]="store.saving()">{{ f.id ? 'Save' : 'Add' }}</button></div></form>
    } @else {
        <p>{{ about(f) }}</p>
        @if (f.born) { <p>Born {{ showDate(f.born) }}</p> }
        @if (f.notes) { <p style="margin-top:12px;white-space:pre-line">{{ f.notes }}</p> }
        <div class="actions"><button class="btn" (click)="shown.set(null)">Close</button></div>
    }</ft-dialog>
}`,
})
export class FriendsPage {
    protected readonly store = inject(FamilyStore);
    protected readonly showDate = showDate;
    protected readonly kinds = [{ id: '', name: 'All' }, { id: 'friend', name: 'Friends' }, { id: 'colleague', name: 'Colleagues' }];
    protected readonly show = signal('');
    /** A copy, so nothing changes on the page until it is saved. */
    protected readonly shown = signal<Friend | null>(null);
    protected readonly photo = signal('');
    protected readonly error = signal('');
    protected readonly list = computed(() => this.store.data().friends.filter(f => !this.show() || f.kind === this.show()).sort((a, b) => a.name.localeCompare(b.name)));

    constructor() { inject(Quick).on('friend', id => {
            const f = this.store.data().friends.find(x => x.id === id);
            if (f || (!id && this.store.canEdit())) this.open(f);
        }); }

    protected about(f: Friend): string {
        const of = this.store.graph().get(f.of)?.name;
        return (f.kind === 'colleague' ? 'Colleague' : 'Friend') + (of ? ' of ' + of : '');
    }
    protected dial(phone: string): string { return phone.replace(/[^\d+*#,]/g, ''); }

    protected open(f?: Friend): void {
        const copy = f ? structuredClone(f) : blank(this.store.me());
        if (!f && this.show() === 'colleague') copy.kind = 'colleague';
        this.photo.set(copy.photo);
        this.error.set('');
        this.shown.set(copy);
    }
    protected async pickPhoto(): Promise<void> {
        const [file] = await pickFiles('image/*');
        if (!file) return;
        try { this.photo.set(await shrink(file, 260, true)); this.error.set(''); } catch { this.error.set('That photo could not be opened. Try a JPG or PNG.'); }
    }
    protected save(e: Event): Promise<void> {
        e.preventDefault();
        return this.run(async () => {
            const f = this.shown()!, id = f.id || newId();
            const next: Friend = { ...f, id, name: f.name.trim(), phone: f.phone.trim(), notes: f.notes.trim(), photo: this.photo(), born: checkDate(f.born, 'birthday') };
            if (!next.name) throw new UserError('Enter a name.');
            await this.store.change(d => {
                const i = d.friends.findIndex(x => x.id === id);
                if (i < 0) d.friends.push(next); else d.friends[i] = next;
            }, f.id ? 'Saved' : next.name + ' added');
        });
    }
    protected remove(f: Friend): Promise<void> {
        return this.run(() => this.store.change(d => { d.friends = d.friends.filter(x => x.id !== f.id); }, f.name + ' deleted'));
    }
    private async run(fn: () => Promise<void>): Promise<void> {
        try { await fn(); this.shown.set(null); } catch (x) { this.error.set(messageOf(x)); }
    }
}
