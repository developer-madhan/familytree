import { UserError } from './models';

/** status 0 means the server could not be reached. */
export class ApiError extends UserError {
    constructor(message: string, readonly status: number, readonly code = '') { super(message); }
}

async function call<T>(route: string, init: RequestInit): Promise<T> {
    let res: Response;
    try {
        res = await fetch(`api/index.php?r=${route}`, { ...init, credentials: 'same-origin' });
    } catch {
        throw new ApiError('No internet connection. Try again when you are online.', 0);
    }
    const data = await res.json().catch(() => null);
    if (!data) throw new ApiError('The server gave an answer the app could not read. Try again in a minute.', res.ok ? 500 : res.status);
    if (!res.ok) throw new ApiError(data.error ?? 'Something went wrong.', res.status, data.code);
    return data as T;
}
export const api = {
    get: <T>(route: string, params: Record<string, string | number> = {}): Promise<T> =>
        call<T>(route + Object.entries(params).map(([k, v]) => `&${k}=${encodeURIComponent(v)}`).join(''), {}),
    post: <T = { ok: true }>(route: string, body: object = {}): Promise<T> =>
        call<T>(route, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Family-Tree': '1' }, body: JSON.stringify(body) }),
    photoUrl: (family: string, id: string): string => `api/index.php?r=photo&family=${family}&id=${encodeURIComponent(id)}`,
};
