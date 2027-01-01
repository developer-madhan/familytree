import { Injectable, computed, signal } from '@angular/core';
import { ApiError, api } from './api';
import { offline } from './browser';
import { upcoming } from './dates';
import { FamilyGraph } from './family-graph';
import { FamilyData, LISTS, RecordType, UserError, clean, diff, emptyFamily } from './models';

export type Role = 'owner' | 'editor' | 'viewer';
export interface FamilyRef { id: string; name: string; role: Role; }
export interface FamilyInfo extends FamilyRef { me: string; rev: number; }
interface Account { email: string; families: FamilyRef[]; }
interface ServerRecord { id: string; type: RecordType; rev: number; data: object; }
interface Loaded { family: FamilyInfo; records: ServerRecord[]; }

const CURRENT = 'family-tree.current';
const CHUNK = 100;

/** Everything the screens show. The server holds the real copy; this keeps the newest version seen. */
@Injectable({ providedIn: 'root' })
export class FamilyStore {
    readonly state = signal<'starting' | 'login' | 'no-family' | 'ready' | 'unreachable'>('starting');
    readonly account = signal<Account | null>(null);
    readonly family = signal<FamilyInfo | null>(null);
    readonly data = signal<FamilyData>(emptyFamily());
    readonly online = signal(true);
    readonly saving = signal(false);
    readonly toast = signal<{ text: string; undo: boolean } | null>(null);

    readonly graph = computed(() => new FamilyGraph(this.data()));
    readonly me = computed(() => (this.graph().get(this.family()?.me) ? this.family()!.me : ''));
    readonly canEdit = computed(() => this.online() && this.family()?.role !== 'viewer');
    readonly sorted = computed(() => [...this.data().people].sort((a, b) => a.name.localeCompare(b.name)));
    readonly upcoming = computed(() => upcoming(this.graph()));

    private revs = new Map<string, number>();
    private undoTo: FamilyData | null = null;
    private toastTimer: ReturnType<typeof setTimeout> | undefined;

    async start(): Promise<void> {
        try {
            const account = await api.get<Account>('me');
            this.online.set(true);
            this.account.set(account);
            await this.keep('account', account);
            const last = localStorage.getItem(CURRENT);
            const pick = account.families.find(f => f.id === last) ?? account.families[0];
            if (pick) await this.open(pick.id);
            else this.state.set('no-family');
        } catch (e) {
            if (e instanceof ApiError && e.status === 401) return this.forget();
            await this.openOffline();
        }
    }

    private async openOffline(): Promise<void> {
        this.online.set(false);
        const account = await offline.get<Account>('account').catch(() => undefined);
        const loaded = account && await offline.get<Loaded>('family').catch(() => undefined);
        if (!account || !loaded) { this.state.set('unreachable'); return; }
        this.account.set(account);
        this.show(loaded);
    }

    async open(id: string): Promise<void> {
        const loaded = await api.get<Loaded>('family', { id });
        localStorage.setItem(CURRENT, id);
        this.undoTo = null;
        this.toast.set(null);
        this.show(loaded);
        await this.keep('family', loaded);
    }

    private show(l: Loaded): void {
        this.revs = new Map(l.records.map(r => [r.id, r.rev]));
        const raw: Record<string, object[]> = { people: [], marriages: [], events: [], photos: [], friends: [] };
        for (const r of l.records) raw[LISTS[r.type]]?.push({ ...r.data, id: r.id });
        this.data.set(clean(raw));
        this.family.set(l.family);
        this.state.set('ready');
    }

    /** Fetches changes other people made. Called when the app comes back into view. */
    async refresh(): Promise<void> {
        const f = this.family();
        if (this.state() === 'unreachable') return this.start();
        if (!f || this.saving() || this.state() !== 'ready') return;
        try {
            const l = await api.get<Loaded & { same?: boolean }>('family', { id: f.id, since: f.rev });
            this.online.set(true);
            if (this.saving() || this.family()?.id !== f.id || this.family()?.rev !== f.rev) return;
            if (l.same) { this.family.set(l.family); return; }
            this.undoTo = null;
            this.show(l);
            await this.keep('family', l);
        } catch (e) { await this.problem(e); }
    }

    /** Applies a change, saves only what differs, then shows it. Throws UserError when it was not saved. */
    async change(fn: (draft: FamilyData) => void, message = ''): Promise<void> {
        const before = this.data(), draft = structuredClone(before);
        fn(draft);
        await this.save(before, clean(draft));
        this.undoTo = before;
        if (message) this.say(message, true);
    }

    async undo(): Promise<void> {
        const to = this.undoTo;
        if (!to) return;
        this.undoTo = null;
        try {
            await this.save(this.data(), to);
            this.say('Undone');
        } catch (e) { this.sayError(e); }
    }

    private async save(before: FamilyData, after: FamilyData): Promise<void> {
        const f = this.family()!, changes = diff(before, after);
        if (!changes.length) return;
        if (this.saving()) throw new UserError('The last change is still being saved. Try again in a moment.');
        this.saving.set(true);
        try {
            let rev = f.rev;
            for (let i = 0; i < changes.length; i += CHUNK) {
                const part = changes.slice(i, i + CHUNK);
                rev = (await api.post<{ rev: number }>('save', { family: f.id, changes: part.map(c => ({ ...c, base: this.revs.get(c.id) ?? 0 })) })).rev;
                for (const c of part) {
                    if (c.data) this.revs.set(c.id, rev);
                    else this.revs.delete(c.id);
                }
            }
            this.data.set(after);
            // If others saved in between, keep the old number so the next refresh fetches their changes.
            const parts = Math.ceil(changes.length / CHUNK);
            this.family.update(x => ({ ...x!, rev: rev === f.rev + parts ? rev : f.rev }));
            await this.keepCurrent();
        } catch (e) {
            await this.problem(e);
            if (e instanceof ApiError && (e.code === 'conflict' || changes.length > CHUNK)) await this.open(f.id).catch(() => undefined);
            throw e;
        } finally { this.saving.set(false); }
    }

    async setMe(person: string): Promise<void> {
        const f = this.family()!;
        await api.post('me.set', { family: f.id, person });
        this.family.update(x => ({ ...x!, me: person }));
        await this.keepCurrent();
    }

    async createFamily(name: string): Promise<void> {
        const { id } = await api.post<{ id: string }>('family.create', { name });
        localStorage.setItem(CURRENT, id);
        await this.start();
    }

    async logout(): Promise<void> {
        await api.post('logout');
        await this.forget();
    }

    /** Leaves nothing of the family on this device. */
    private async forget(): Promise<void> {
        await offline.clear().catch(() => undefined);
        localStorage.removeItem(CURRENT);
        this.account.set(null);
        this.family.set(null);
        this.data.set(emptyFamily());
        this.undoTo = null;
        this.toast.set(null);
        this.state.set('login');
    }

    /** Reacts to a failed request: logged out, removed from the family, or offline. */
    private async problem(e: unknown): Promise<void> {
        if (!(e instanceof ApiError)) return;
        if (e.status === 0) this.online.set(false);
        if (e.status === 401) await this.forget();
        if (e.code === 'no-access') { await offline.clear().catch(() => undefined); await this.start(); }
    }

    say(text: string, undo = false): void {
        this.toast.set({ text, undo });
        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => this.toast.set(null), undo ? 9000 : 6000);
    }
    sayError(e: unknown): void { this.say(messageOf(e)); }

    private keepCurrent(): Promise<void> {
        const d = this.data();
        const records = (Object.keys(LISTS) as RecordType[]).flatMap(type => (d[LISTS[type]] as { id: string }[]).map(r => ({ id: r.id, type, rev: this.revs.get(r.id) ?? 0, data: r })));
        return this.keep('family', { family: this.family(), records });
    }
    private async keep(key: string, value: unknown): Promise<void> {
        await offline.set(key, value).catch(() => undefined); // only the offline copy is lost
    }
}

export function messageOf(e: unknown): string {
    if (e instanceof UserError) return e.message;
    console.error(e);
    return 'Something went wrong. Reload the page and try again.';
}
