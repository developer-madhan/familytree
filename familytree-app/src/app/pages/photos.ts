import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { api } from '../core/api';
import { pickFiles, shrink } from '../core/browser';
import { FamilyStore, messageOf } from '../core/family.store';
import { Photo, newId, plural } from '../core/models';
import { Quick } from '../core/quick';
import { Dialog } from '../shared/dialog';

@Component({
    selector: 'ft-photos',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Dialog, FormsModule],
    template: `
<div class="page"><div class="wrap"><div class="headrow"><div><h2>Family photos</h2><p class="lead">Add photos, write a caption and mark who is in them.</p></div>
    @if (store.data().photos.length && store.canEdit()) { <div class="btns even"><button class="btn main" [disabled]="!!progress()" (click)="add()">{{ progress() || 'Add photos' }}</button></div> }</div>
@if (store.data().photos.length) {
    <div class="photos">@for (f of store.data().photos; track f.id) {
        <button (click)="open(f)"><img [src]="url(f)" [alt]="f.caption ? '' : 'Family photo'" loading="lazy"><span>{{ f.caption || names(f) || 'No caption' }}</span></button> }</div>
} @else {
    <div class="empty"><h2>No photos yet</h2>
        @if (store.canEdit()) { <p>You can choose several photos at once. Only members of this family can see them.</p><button class="btn main" [disabled]="!!progress()" (click)="add()">{{ progress() || 'Add photos' }}</button> }</div>
}</div></div>
@if (shown(); as f) {
    <ft-dialog [heading]="f.caption || 'Family photo'" [wide]="true" (closed)="shown.set(null)">
        <img class="full" [src]="url(f)" [alt]="f.caption || 'Family photo'">
        @if (store.canEdit()) {
            <form (submit)="save($event, f)" novalidate><div class="grid" style="margin-top:16px">
                <div><label for="pC">Caption</label><input type="text" id="pC" name="caption" [(ngModel)]="caption" maxlength="300"></div>
                <fieldset><legend>Who is in it?</legend><div class="tags">@for (p of store.sorted(); track p.id) {
                    <label><input type="checkbox" [checked]="tagged.has(p.id)" (change)="tag(p.id)">{{ p.name }}</label> } @empty { Add people to the tree first. }</div></fieldset></div>
                @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
                <div class="actions"><button type="button" class="btn danger" style="margin-right:auto" [disabled]="store.saving()" (click)="remove(f)">Delete photo</button>
                    <button type="button" class="btn" (click)="shown.set(null)">Cancel</button><button class="btn main" [disabled]="store.saving()">Save</button></div></form>
        } @else {
            @if (names(f)) { <p style="margin-top:12px">{{ names(f) }}</p> }
            <div class="actions"><button class="btn" (click)="shown.set(null)">Close</button></div>
        }
    </ft-dialog>
}`,
})
export class PhotosPage {
    protected readonly store = inject(FamilyStore);
    protected readonly shown = signal<Photo | null>(null);
    protected readonly progress = signal('');
    protected readonly error = signal('');
    protected caption = '';
    protected tagged = new Set<string>();

    constructor() { inject(Quick).on('photo', () => { if (this.store.canEdit() && !this.progress()) void this.add(); }); }

    protected url(f: Photo): string { return api.photoUrl(this.store.family()!.id, f.id); }
    protected names(f: Photo): string { return f.people.map(id => this.store.graph().get(id)?.name).filter(Boolean).join(', '); }

    protected async add(): Promise<void> {
        const files = await pickFiles('image/*', true), family = this.store.family()!.id, done: Photo[] = [];
        let problem = '';
        for (const [i, file] of files.entries()) {
            this.progress.set(`Adding ${i + 1} of ${files.length}…`);
            const id = newId();
            let image: string;
            try { image = await shrink(file, 1400); } catch { problem = `${file.name} could not be opened. Try a JPG or PNG.`; continue; }
            try {
                await api.post('photo.upload', { family, id, image });
                done.push({ id, caption: '', people: [] });
            } catch (e) { problem = messageOf(e); break; }
        }
        try {
            if (done.length) await this.store.change(d => { d.photos.push(...done); }, plural(done.length, 'photo') + ' added' + (problem ? '. ' + problem : ''));
            else if (problem) this.store.say(problem);
        } catch (e) { this.store.sayError(e); }
        this.progress.set('');
    }

    protected open(f: Photo): void {
        this.caption = f.caption;
        this.tagged = new Set(f.people);
        this.error.set('');
        this.shown.set(f);
    }
    protected tag(id: string): void { if (!this.tagged.delete(id)) this.tagged.add(id); }

    protected save(e: Event, f: Photo): Promise<void> {
        e.preventDefault();
        return this.run(() => this.store.change(d => {
            const p = d.photos.find(x => x.id === f.id);
            if (p) Object.assign(p, { caption: this.caption.trim(), people: [...this.tagged] });
        }, 'Saved'));
    }
    protected remove(f: Photo): Promise<void> {
        return this.run(() => this.store.change(d => { d.photos = d.photos.filter(x => x.id !== f.id); }, 'Photo deleted'));
    }
    private async run(fn: () => Promise<void>): Promise<void> {
        try { await fn(); this.shown.set(null); } catch (x) { this.error.set(messageOf(x)); }
    }
}
