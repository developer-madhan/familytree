export function pickFiles(accept: string, multiple = false): Promise<File[]> {
    return new Promise(done => {
        const i = Object.assign(document.createElement('input'), { type: 'file', accept, multiple });
        i.onchange = () => done([...(i.files ?? [])]);
        i.click();
    });
}

/** Makes a photo smaller, as a JPEG data address. */
export async function shrink(file: Blob, size: number, square = false): Promise<string> {
    const url = URL.createObjectURL(file);
    try {
        const img = new Image();
        img.src = url;
        await img.decode();
        const w = img.naturalWidth, h = img.naturalHeight, side = Math.min(w, h);
        const k = Math.min(1, size / (square ? side : Math.max(w, h)));
        const c = document.createElement('canvas');
        c.width = Math.round((square ? side : w) * k);
        c.height = Math.round((square ? side : h) * k);
        const g = c.getContext('2d')!;
        g.fillStyle = '#fff';
        g.fillRect(0, 0, c.width, c.height);
        if (square) g.drawImage(img, (w - side) / 2, (h - side) / 3, side, side, 0, 0, c.width, c.height);
        else g.drawImage(img, 0, 0, c.width, c.height);
        return c.toDataURL('image/jpeg', .85);
    } finally { URL.revokeObjectURL(url); }
}

export function download(name: string, type: string, text: string): void {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type })), download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/** The last seen family, kept on this device so it opens without internet. */
export const offline = {
    get: <T>(key: string): Promise<T | undefined> => idb('readonly', s => s.get(key)) as Promise<T | undefined>,
    set: (key: string, value: unknown): Promise<unknown> => idb('readwrite', s => s.put(value, key)),
    clear: (): Promise<unknown> => idb('readwrite', s => s.clear()),
};
function idb(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<unknown> {
    return new Promise((ok, no) => {
        const r = indexedDB.open('family-tree-app', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onerror = () => no(r.error);
        r.onsuccess = () => {
            const t = r.result.transaction('kv', mode), q = fn(t.objectStore('kv'));
            t.oncomplete = () => { ok(q.result); r.result.close(); };
            t.onerror = t.onabort = () => { no(t.error); r.result.close(); };
        };
    });
}
