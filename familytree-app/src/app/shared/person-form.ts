import { ChangeDetectionStrategy, Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { pickFiles, shrink } from '../core/browser';
import { NAKSHATRAMS, RASIS, rasisOf } from '../core/horoscope';
import { FamilyStore, messageOf } from '../core/family.store';
import { DateParts, Person, UserError, checkDate, newId } from '../core/models';
import { DateField } from './date-field';
import { Dialog } from './dialog';

export type Relation = 'me' | 'father' | 'mother' | 'spouse' | 'child' | 'sibling';

/** Edits a person, or adds one who is related to "base". */
@Component({
    selector: 'ft-person-form',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Dialog, DateField, FormsModule],
    template: `
<ft-dialog [heading]="heading" (closed)="closed.emit()">
<form (submit)="save($event)" novalidate><div class="grid">
    @if (linkable.length) {
        <div class="full"><label for="fEx">Already in the tree?</label><select id="fEx" name="existing" [(ngModel)]="existing"><option value="">No, add a new person</option>
            @for (q of linkable; track q.id) { <option [value]="q.id">{{ q.name }}</option> }</select></div>
    }
    @if (!existing) {
        <div><label for="fName">Name</label><input type="text" id="fName" name="name" autocapitalize="words" [(ngModel)]="p.name" maxlength="120" autocomplete="off" [attr.autofocus]="edit() ? null : ''"></div>
        <div><label for="fTa">Name in Tamil (optional)</label><input type="text" id="fTa" name="nameTa" lang="ta" [(ngModel)]="p.nameTa" maxlength="120" autocomplete="off"></div>
        <fieldset class="full"><legend>Gender</legend><div class="radios pick">
            <label><input type="radio" name="gender" value="m" [(ngModel)]="gender">Male</label><label><input type="radio" name="gender" value="f" [(ngModel)]="gender">Female</label></div></fieldset>
        <ft-date class="full" label="Date of birth" hint="(the year alone is fine)" [(value)]="p.born" />
        <div class="full radios"><label><input type="checkbox" name="gone" [(ngModel)]="p.gone">This person has passed away</label></div>
        @if (p.gone) { <ft-date class="full" label="Date of death" [(value)]="p.died" /> }
        @if (relation() === 'child' && mates.length) {
            <div class="full"><label for="fOther">Other parent</label><select id="fOther" name="other" [(ngModel)]="other"><option value="">Not known</option>
                @for (q of mates; track q.id) { <option [value]="q.id">{{ q.name }}</option> }</select></div>
        }
        @if (edit()) {
            <div><label for="fF">Father</label><select id="fF" name="father" [(ngModel)]="p.father"><option value="">Not added</option>
                @for (q of parents('m'); track q.id) { <option [value]="q.id">{{ q.name }}</option> }</select></div>
            <div><label for="fM">Mother</label><select id="fM" name="mother" [(ngModel)]="p.mother"><option value="">Not added</option>
                @for (q of parents('f'); track q.id) { <option [value]="q.id">{{ q.name }}</option> }</select></div>
            @for (w of weddings; track w.id) { <ft-date class="full" [label]="'Wedding date with ' + w.name" [(value)]="w.date" /> }
        }
        <div><label for="fNk">Nakshatram (optional)</label><select id="fNk" name="nakshatram" [(ngModel)]="p.nakshatram" (ngModelChange)="starChanged()"><option [ngValue]="0">Not added</option>
            @for (n of stars; track $index) { <option [ngValue]="$index + 1">{{ n[1] }} · {{ n[0] }}</option> }</select></div>
        <div><label for="fRa">Rasi (optional)</label><select id="fRa" name="rasi" [(ngModel)]="p.rasi"><option [ngValue]="0">Not added</option>
            @for (r of rasis; track r) { <option [ngValue]="r">{{ RASIS[r - 1][1] }} · {{ RASIS[r - 1][0] }}</option> }</select></div>
        <div class="full"><label for="fGo">Gothram (optional)</label><input type="text" id="fGo" name="gothram" autocapitalize="words" list="gothrams" [(ngModel)]="p.gothram" maxlength="120" autocomplete="off">
            <datalist id="gothrams">@for (g of gothrams; track g) { <option [value]="g"></option> }</datalist></div>
        <div class="full"><label for="fPl">Place (optional)</label><input type="text" id="fPl" name="place" [(ngModel)]="p.place" maxlength="200"></div>
        <div class="full"><label for="fNo">Notes (optional)</label><textarea id="fNo" name="notes" rows="2" [(ngModel)]="p.notes" maxlength="4000"></textarea></div>
        <div class="full photoedit">@if (photo()) { <img class="avatar big" [src]="photo()" alt="Chosen photo"> }
            <button type="button" class="btn" (click)="pickPhoto()">{{ photo() ? 'Change photo' : 'Add photo' }}</button>
            @if (photo()) { <button type="button" class="btn" (click)="photo.set('')">Remove photo</button> }</div>
    }
    @if (relation() === 'spouse') { <ft-date class="full" label="Wedding date" hint="(optional)" [(value)]="wedding" /> }
</div>
@if (error()) { <p class="err" role="alert">{{ error() }}</p> }
<div class="actions">
    @if (edit()) { <button type="button" class="btn danger" style="margin-right:auto" [disabled]="busy()" (click)="remove()">Delete person</button> }
    <button type="button" class="btn" (click)="closed.emit()">Cancel</button>
    <button class="btn main" [disabled]="busy()">{{ busy() ? 'Saving…' : edit() ? 'Save' : 'Add' }}</button></div>
</form></ft-dialog>`,
})
export class PersonForm implements OnInit {
    readonly edit = input<Person | null>(null);
    readonly base = input<Person | null>(null);
    readonly relation = input<Relation | null>(null);
    readonly closed = output<void>();
    /** The id of the person who was added, or an empty string after a delete. */
    readonly saved = output<string>();

    private readonly store = inject(FamilyStore);
    protected readonly error = signal('');
    protected readonly busy = signal(false);
    protected readonly photo = signal('');
    protected heading = '';
    protected p: Person = { id: newId(), name: '', nameTa: '', gender: 'm', born: null, died: null, gone: false, place: '', nakshatram: 0, rasi: 0, gothram: '', notes: '', photo: '', father: '', mother: '', order: 0 };
    protected gender: 'm' | 'f' | '' = '';
    protected existing = '';
    protected other = '';
    protected wedding: DateParts | null = null;
    protected mates: Person[] = [];
    protected linkable: Person[] = [];
    protected weddings: { id: string; name: string; date: DateParts | null }[] = [];
    private possibleParents: Person[] = [];
    protected readonly stars = NAKSHATRAMS;
    protected readonly RASIS = RASIS;
    /** Only the rasis that fit the chosen nakshatram. */
    protected rasis: number[] = RASIS.map((_, i) => i + 1);
    /** Gothrams already in the tree, offered while typing so the spelling stays the same. */
    protected gothrams: string[] = [];

    ngOnInit(): void {
        const g = this.store.graph(), all = g.data.people, old = this.edit(), base = this.base(), rel = this.relation();
        this.gothrams = [...new Set(all.map(q => q.gothram).filter(Boolean))].sort();
        if (old) {
            this.p = structuredClone(old);
            this.listRasis();
            this.gender = old.gender;
            this.photo.set(old.photo);
            this.heading = 'Edit ' + old.name;
            this.possibleParents = all.filter(q => q.id !== old.id && !g.isAncestor(old.id, q.id));
            this.weddings = g.spouses(old.id).map(s => ({ id: s.m.id, name: s.p.name, date: s.m.date }));
            return;
        }
        if (!base) { this.heading = 'Add yourself'; return; }
        const husband = base.gender === 'f';
        this.heading = { me: '', father: 'Add father of ', mother: 'Add mother of ', spouse: husband ? 'Add husband of ' : 'Add wife of ', child: 'Add child of ', sibling: 'Add brother or sister of ' }[rel!] + base.name;
        if (rel === 'father') this.gender = 'm';
        if (rel === 'mother') this.gender = 'f';
        if (rel === 'child') {
            this.mates = g.spouses(base.id).map(s => s.p);
            this.other = this.mates[0]?.id ?? '';
        }
        if (rel === 'spouse') {
            this.gender = husband ? 'm' : 'f';
            const not = new Set([base.id, ...g.spouses(base.id).map(s => s.p.id), ...g.siblings(base).map(s => s.id)]);
            this.linkable = all.filter(q => !not.has(q.id) && q.gender === this.gender && !g.isAncestor(q.id, base.id) && !g.isAncestor(base.id, q.id));
        }
    }
    protected parents(gender: 'm' | 'f'): Person[] { return this.possibleParents.filter(q => q.gender === gender); }

    private listRasis(): void { this.rasis = this.p.nakshatram ? rasisOf(this.p.nakshatram) : RASIS.map((_, i) => i + 1); }
    /** Fills the rasi when the nakshatram allows only one, and clears one that cannot be right. */
    protected starChanged(): void {
        this.listRasis();
        if (!this.p.nakshatram) return;
        if (this.rasis.length === 1) this.p.rasi = this.rasis[0];
        else if (!this.rasis.includes(this.p.rasi)) this.p.rasi = 0;
    }

    protected async pickPhoto(): Promise<void> {
        const [f] = await pickFiles('image/*');
        if (!f) return;
        try { this.photo.set(await shrink(f, 260, true)); this.error.set(''); } catch { this.error.set('That photo could not be opened. Try a JPG or PNG.'); }
    }

    protected save(e: Event): Promise<void> {
        e.preventDefault();
        return this.run(async () => {
            const base = this.base(), rel = this.relation(), old = this.edit();
            const wedding = rel === 'spouse' ? checkDate(this.wedding, 'wedding date') : null;
            if (this.existing) {
                const b = this.existing;
                await this.store.change(d => { d.marriages.push({ id: newId(), a: base!.id, b, date: wedding }); }, 'Marriage added');
                return this.saved.emit(b);
            }
            const p = { ...this.p, name: this.p.name.trim(), nameTa: this.p.nameTa.trim(), place: this.p.place.trim(), gothram: this.p.gothram.trim(), notes: this.p.notes.trim(), photo: this.photo() };
            if (!p.name) throw new UserError('Enter a name.');
            if (!this.gender) throw new UserError('Choose male or female. The Tamil relationship words depend on it.');
            p.gender = this.gender;
            p.born = checkDate(p.born, 'date of birth');
            p.died = p.gone ? checkDate(p.died, 'date of death') : null;
            if (old) {
                if (old.gender !== p.gender && this.store.graph().children(old.id).length) throw new UserError(`${old.name} is recorded as a parent. Remove that link from the children before changing the gender.`);
                const weddings = this.weddings.map(w => ({ ...w, date: checkDate(w.date, 'wedding date') }));
                await this.store.change(d => {
                    Object.assign(d.people.find(q => q.id === p.id)!, p);
                    for (const w of weddings) { const m = d.marriages.find(x => x.id === w.id); if (m) m.date = w.date; }
                }, 'Saved');
                return this.saved.emit(p.id);
            }
            if ((rel === 'father' && p.gender !== 'm') || (rel === 'mother' && p.gender !== 'f')) throw new UserError(`A ${rel} is recorded as ${rel === 'father' ? 'male' : 'female'} here.`);
            const slot = (q: Person): 'father' | 'mother' => (q.gender === 'f' ? 'mother' : 'father');
            await this.store.change(d => {
                if (base) {
                    if (rel === 'father' || rel === 'mother') d.people.find(q => q.id === base.id)![rel] = p.id;
                    if (rel === 'spouse') d.marriages.push({ id: newId(), a: base.id, b: p.id, date: wedding });
                    if (rel === 'child') {
                        p[slot(base)] = base.id;
                        const o = this.mates.find(q => q.id === this.other);
                        if (o && slot(o) !== slot(base)) p[slot(o)] = o.id;
                    }
                    if (rel === 'sibling') { p.father = base.father; p.mother = base.mother; }
                }
                d.people.push(p);
            }, p.name + ' added');
            if (rel === 'me') await this.store.setMe(p.id);
            this.saved.emit(p.id);
        });
    }

    protected remove(): Promise<void> {
        const { id, name } = this.edit()!;
        return this.run(async () => {
            await this.store.change(d => {
                d.people = d.people.filter(q => q.id !== id);
                d.marriages = d.marriages.filter(m => m.a !== id && m.b !== id);
            }, name + ' deleted');
            this.saved.emit('');
        });
    }

    private async run(fn: () => Promise<void>): Promise<void> {
        this.busy.set(true);
        this.error.set('');
        try { await fn(); } catch (x) { this.error.set(messageOf(x)); } finally { this.busy.set(false); }
    }
}
