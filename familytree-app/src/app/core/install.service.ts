import { Injectable, signal } from '@angular/core';

interface InstallPrompt extends Event { prompt(): Promise<void>; }

/** Remembers the browser's offer to install the app, so a button can use it. */
@Injectable({ providedIn: 'root' })
export class InstallService {
    readonly offer = signal<InstallPrompt | null>(null);
    readonly installed = signal(matchMedia('(display-mode: standalone)').matches);
    readonly iphone = /iphone|ipad|ipod/i.test(navigator.userAgent);

    constructor() {
        addEventListener('beforeinstallprompt', e => { e.preventDefault(); this.offer.set(e as InstallPrompt); });
        addEventListener('appinstalled', () => { this.offer.set(null); this.installed.set(true); });
    }
    async install(): Promise<void> {
        await this.offer()?.prompt();
        this.offer.set(null);
    }
}
