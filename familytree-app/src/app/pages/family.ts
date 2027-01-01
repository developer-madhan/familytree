import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { api } from '../core/api';
import { download, pickFiles, shrink } from '../core/browser';
import { FamilyStore, Role, messageOf } from '../core/family.store';
import { InstallService } from '../core/install.service';
import { Photo, UserError, clean, plural } from '../core/models';
import { NewFamily } from '../shared/new-family';

interface Member { email: string; role: Role; joined: boolean; }

@Component({
    selector: 'ft-family',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [NewFamily],
    template: `
<div class="page"><div class="wrap">
@let f = store.family()!;
<h2>{{ f.name }}</h2>
<p class="lead">Logged in as {{ store.account()?.email }}</p>

<h3>Who can see this family</h3>
@if (members(); as list) {
    <ul class="members">@for (m of list; track m.email) {
        <li><div class="m">{{ m.email }}@if (!m.joined) { <div class="hint">Has not logged in yet</div> }</div>
            @if (m.role === 'owner') { <span class="hint">Owner</span> }
            @else if (f.role === 'owner') {
                <select [attr.aria-label]="'What ' + m.email + ' can do'" (change)="setRole(m, $any($event.target).value)"><option value="editor" [selected]="m.role === 'editor'">Can edit</option><option value="viewer" [selected]="m.role === 'viewer'">Can view</option></select>
                <button class="btn danger" (click)="remove(m)">Remove</button>
            } @else { <span class="hint">{{ m.role === 'editor' ? 'Can edit' : 'Can view' }}</span> }</li> }</ul>
} @else if (membersError()) { <p class="hint">{{ membersError() }}</p> } @else { <p class="hint">Loading…</p> }
@if (f.role === 'owner') {
    <form class="invite" (submit)="invite($event, email, role.value)" novalidate>
        <div><label for="inv">Invite a relative by email</label><input #email type="email" id="inv" autocomplete="off"></div>
        <div><label for="invRole">They can</label><select #role id="invRole"><option value="editor">Edit</option><option value="viewer">Only view</option></select></div>
        <button class="btn main" [disabled]="busy()">Invite</button></form>
    @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
}

@if (store.account()!.families.length > 1) {
    <div class="block"><h3><label for="sw" style="font:inherit">Your families</label></h3><select id="sw" style="max-width:340px" (change)="open($any($event.target).value)">
        @for (x of store.account()!.families; track x.id) { <option [value]="x.id" [selected]="x.id === f.id">{{ x.name }}</option> }</select></div>
}

<div class="block"><h3>Install the app</h3>
    @if (install.installed()) { <p>The app is installed on this device.</p> }
    @else if (install.offer()) { <p>Put Family Tree on your home screen or desktop, and open it like any other app.</p><button class="btn" (click)="install.install()">Install</button> }
    @else if (install.iphone) { <p>In Safari, tap the Share button, then “Add to Home Screen”.</p> }
    @else { <p>Open your browser menu and choose “Install app” or “Add to Home screen”.</p> }</div>

<div class="block"><h3>Backup</h3><p>Download everyone's details, friends, dates and photo captions as a file. Photos in the album stay on the server.</p>
    <div class="btns"><button class="btn" (click)="backup()">Save backup</button>
        @if (store.canEdit() && !store.data().people.length) { <button class="btn" [disabled]="busy()" (click)="restore()">{{ busy() ? 'Loading…' : 'Load backup' }}</button> }</div>
    @if (store.canEdit() && store.data().people.length) { <p class="hint" style="margin-top:10px">A backup can be loaded only into an empty family.</p> }</div>

<div class="block"><h3>Start another family tree</h3>
    @if (another()) { <div style="max-width:420px"><ft-new-family /></div> } @else { <button class="btn" (click)="another.set(true)">New family tree</button> }</div>

<div class="block"><h3>Log out</h3><p>Removes the family from this device. It stays safe on the server.</p>
    <div class="btns"><button class="btn" (click)="logout()">Log out</button>
        @if (f.role !== 'owner') { <button class="btn danger" (click)="leave()">Leave this family</button> }</div></div>
</div></div>`,
})
export class FamilyPage {
    protected readonly store = inject(FamilyStore);
    protected readonly install = inject(InstallService);
    protected readonly members = signal<Member[] | null>(null);
    protected readonly membersError = signal('');
    protected readonly error = signal('');
    protected readonly busy = signal(false);
    protected readonly another = signal(false);

    constructor() {
        effect(() => { const id = this.store.family()?.id; if (id) { this.another.set(false); void this.load(id); } });
    }
    private async load(family = this.store.family()!.id): Promise<void> {
        try { this.members.set((await api.get<{ members: Member[] }>('members', { family })).members); this.membersError.set(''); }
        catch (e) { this.members.set(null); this.membersError.set(messageOf(e)); }
    }
    protected async invite(e: Event, box: HTMLInputElement, role: string): Promise<void> {
        e.preventDefault();
        this.busy.set(true);
        this.error.set('');
        try {
            await api.post('member.add', { family: this.store.family()!.id, email: box.value, role });
            this.store.say('Invitation sent to ' + box.value.trim());
            box.value = '';
        } catch (x) { this.error.set(messageOf(x)); }
        await this.load();
        this.busy.set(false);
    }
    protected setRole(m: Member, role: string): Promise<void> { return this.memberCall('member.role', { email: m.email, role }, 'Saved'); }
    protected remove(m: Member): Promise<void> { return this.memberCall('member.remove', { email: m.email }, m.email + ' can no longer open this family'); }
    private async memberCall(route: string, body: object, message: string): Promise<void> {
        try { await api.post(route, { family: this.store.family()!.id, ...body }); this.store.say(message); } catch (e) { this.store.sayError(e); }
        await this.load();
    }
    protected leave(): void {
        api.post('member.remove', { family: this.store.family()!.id, email: this.store.account()!.email }).then(() => this.store.start()).catch(e => this.store.sayError(e));
    }
    protected open(id: string): void { this.store.open(id).catch(e => this.store.sayError(e)); }
    protected logout(): void { this.store.logout().catch(e => this.store.sayError(e)); }

    protected backup(): void {
        download('family-data.json', 'application/json', JSON.stringify({ me: this.store.me(), ...this.store.data() }));
    }
    /** Also reads backups from the first, single-page version, which hold the photos inside the file. */
    protected async restore(): Promise<void> {
        const [file] = await pickFiles('.json,application/json');
        if (!file) return;
        this.busy.set(true);
        try {
            const raw = await file.text().then(t => JSON.parse(t)).catch(() => { throw new UserError('That file is not a family backup. Choose the family-data.json file you saved.'); });
            const next = clean(raw), family = this.store.family()!.id;
            const sources = new Map<string, unknown>((Array.isArray(raw.photos) ? raw.photos : []).map((x: { id: string; src: unknown }) => [x?.id, x?.src]));
            const photos: Photo[] = [];
            for (const f of next.photos) {
                const src = sources.get(f.id);
                if (typeof src !== 'string' || !src.startsWith('data:image/')) continue;
                const image = await fetch(src).then(r => r.blob()).then(b => shrink(b, 1400));
                await api.post('photo.upload', { family, id: f.id, image });
                photos.push(f);
            }
            await this.store.change(d => { d.people = next.people; d.marriages = next.marriages; d.events = next.events; d.photos = photos; d.friends = next.friends; }, `Loaded ${plural(next.people.length, 'person').replace('persons', 'people')}`);
            if (next.people.some(p => p.id === raw.me)) await this.store.setMe(raw.me);
        } catch (e) { this.store.sayError(e); }
        this.busy.set(false);
    }
}
