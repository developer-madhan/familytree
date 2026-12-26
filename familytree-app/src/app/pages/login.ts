import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, inject, signal, viewChild } from '@angular/core';
import { api } from '../core/api';
import { FamilyStore, messageOf } from '../core/family.store';

@Component({
    selector: 'ft-login',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
<div class="login">
    @if (!sentTo()) {
        <form (submit)="send($event, email.value)" novalidate>
            <div><h2>🌳 Family Tree</h2><p class="hint">Log in with your email. We send you a code, so there is no password.</p></div>
            <div><label for="email">Email address</label><input #email type="email" id="email" name="email" autocomplete="email" inputmode="email" [value]="last()"></div>
            @if (error()) { <p class="err" role="alert" style="margin:0">{{ error() }}</p> }
            <button class="btn main" [disabled]="busy()">{{ busy() ? 'Sending…' : 'Send code' }}</button>
        </form>
    } @else {
        <form (submit)="login($event, code.value)" novalidate>
            <div><h2>Enter the code</h2><p class="hint">We sent 6 numbers to {{ sentTo() }}. Check the spam folder too. The code works for 10 minutes.</p></div>
            <div><label for="code">Code</label><input #code class="code" type="text" id="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="8"></div>
            @if (error()) { <p class="err" role="alert" style="margin:0">{{ error() }}</p> }
            <button class="btn main" [disabled]="busy()">{{ busy() ? 'Checking…' : 'Log in' }}</button>
            <button type="button" class="btn" [disabled]="busy()" (click)="send($event, sentTo())">Send a new code</button>
            <button type="button" class="btn" (click)="sentTo.set(''); error.set('')">Use another email</button>
        </form>
    }
</div>`,
})
export class LoginPage {
    private readonly store = inject(FamilyStore);
    private readonly codeBox = viewChild<ElementRef<HTMLInputElement>>('code');
    protected readonly sentTo = signal('');
    protected readonly last = signal('');
    protected readonly error = signal('');
    protected readonly busy = signal(false);

    constructor() { afterRenderEffect(() => this.codeBox()?.nativeElement.focus()); }

    protected send(e: Event, email: string): Promise<void> {
        e.preventDefault();
        return this.run(async () => {
            this.last.set(email.trim());
            await api.post('code', { email });
            this.sentTo.set(email.trim());
            const box = this.codeBox()?.nativeElement;
            if (box) box.value = '';
        });
    }
    protected login(e: Event, code: string): Promise<void> {
        e.preventDefault();
        return this.run(async () => {
            await api.post('login', { email: this.sentTo(), code });
            await this.store.start();
        });
    }
    private async run(fn: () => Promise<void>): Promise<void> {
        this.busy.set(true);
        this.error.set('');
        try { await fn(); } catch (x) { this.error.set(messageOf(x)); } finally { this.busy.set(false); }
    }
}
