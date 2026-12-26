import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FamilyStore, messageOf } from '../core/family.store';

@Component({
    selector: 'ft-new-family',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
<form (submit)="create($event, name.value)" style="padding:0;gap:12px;display:grid" novalidate>
    <div><label for="famName">Name of the family</label><input #name type="text" id="famName" maxlength="120" autocomplete="off"></div>
    @if (error()) { <p class="err" role="alert" style="margin:0">{{ error() }}</p> }
    <button class="btn main" [disabled]="busy()">Create family tree</button>
</form>`,
})
export class NewFamily {
    private readonly store = inject(FamilyStore);
    protected readonly error = signal('');
    protected readonly busy = signal(false);

    protected async create(e: Event, name: string): Promise<void> {
        e.preventDefault();
        this.busy.set(true);
        this.error.set('');
        try { await this.store.createFamily(name); } catch (x) { this.error.set(messageOf(x)); } finally { this.busy.set(false); }
    }
}
