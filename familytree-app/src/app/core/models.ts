import { NAKSHATRAMS, RASIS } from './horoscope';

/** [year, month, day]; 0 for a part that is not known. */
export type DateParts = [number, number, number];

export interface Person {
    id: string;
    name: string;
    nameTa: string;
    gender: 'm' | 'f';
    born: DateParts | null;
    died: DateParts | null;
    gone: boolean;
    place: string;
    /** Places in the lists of core/horoscope.ts; 0 when not added. */
    nakshatram: number;
    rasi: number;
    gothram: string;
    notes: string;
    photo: string;
    father: string;
    mother: string;
    /** Place among brothers and sisters, eldest lowest; 0 when nobody has set it. Dates of birth come first. */
    order: number;
}
export interface Marriage { id: string; a: string; b: string; date: DateParts | null; }
export interface FamilyEvent { id: string; title: string; date: DateParts; yearly: boolean; }
/** src is only filled while a photo waits to be uploaded or is in a backup file. */
export interface Photo { id: string; caption: string; people: string[]; }
/** A friend or colleague: not in the tree. "of" is the person they belong to, or empty for the whole family. */
export interface Friend { id: string; name: string; kind: 'friend' | 'colleague'; of: string; phone: string; born: DateParts | null; notes: string; photo: string; }

export interface FamilyData {
    people: Person[];
    marriages: Marriage[];
    events: FamilyEvent[];
    photos: Photo[];
    friends: Friend[];
}
export type RecordType = 'person' | 'marriage' | 'event' | 'photo' | 'friend';
export const LISTS: Record<RecordType, keyof FamilyData> = { person: 'people', marriage: 'marriages', event: 'events', photo: 'photos', friend: 'friends' };

export const emptyFamily = (): FamilyData => ({ people: [], marriages: [], events: [], photos: [], friends: [] });
export const newId = (): string => 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** 14/08/1936, or only the parts that are known: 14/08, 08/1936 or 1936. */
export const showDate = (d: DateParts | null): string => (d ? [d[2], d[1], d[0]].filter(Boolean).map(n => String(n).padStart(2, '0')).join('/') : '');
export const dateInWords = (d: DateParts | null): string => (d ? [d[2] || '', d[1] ? MONTHS[d[1] - 1] : '', d[0] || ''].filter(Boolean).join(' ') : '');
/** What parseDate gives for text that is not a date; checkDate refuses it. */
const UNCLEAR: DateParts = [-1, 0, 0];

/** Reads 14/08/1936, 14-8-1936, 14081936, 14/08, 08/1936 or 1936. The day always comes before the month. */
export function parseDate(text: string): DateParts | null {
    const t = text.trim();
    if (!t) return null;
    if (/^\d{8}$/.test(t)) return [+t.slice(4), +t.slice(2, 4), +t.slice(0, 2)];
    // Four digits are a year, unless they can only be a day and month.
    if (/^\d{4}$/.test(t)) return +t >= 1800 && +t <= 2200 ? [+t, 0, 0] : [0, +t.slice(2), +t.slice(0, 2)];
    const p = t.split(/\s*[\/.\-\s]\s*/).filter((x, i, all) => x || i < all.length - 1);
    if (p.length > 3 || p.length < 2 || p.some(x => !/^\d{1,4}$/.test(x))) return [...UNCLEAR];
    if (p.length === 3) return [+p[2], +p[1], +p[0]];
    return p[1].length === 4 ? [+p[1], +p[0], 0] : [0, +p[1], +p[0]];
}
export const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? '' : 's'}`;

/** A message meant for the person using the app. */
export class UserError extends Error {}

/** Throws a readable message when the date cannot be right. */
export function checkDate(d: DateParts | null, what: string): DateParts | null {
    if (!d || !d.some(Boolean)) return null;
    const [y, m, day] = d;
    if (y < 0) throw new UserError(`Write the ${what} like 14/08/1936.`);
    if (m > 12) throw new UserError(`Check the ${what}: there is no month ${m}. Write the day first, like 14/08/1936.`);
    if (day && !m) throw new UserError(`Add the month to the ${what}, like 14/08/1936.`);
    if (day && day > new Date(y || 2000, m, 0).getDate()) throw new UserError(`Check the ${what}: ${MONTHS[m - 1]} does not have ${day} days.`);
    if (y && (y < 1000 || y > 2200)) throw new UserError(`Write the year of the ${what} with 4 numbers, like 1936.`);
    return d;
}

type Raw = Record<string, unknown>;

/** Keeps only fields and values the app understands, so damaged data cannot break it. */
export function clean(input: unknown): FamilyData {
    const raw = (input ?? {}) as Raw;
    if (!Array.isArray(raw['people'])) throw new UserError('That file is not a family backup.');
    const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(o => o && typeof o === 'object') : []);
    const str = (v: unknown): string => (typeof v === 'string' ? v : '');
    const date = (v: unknown): DateParts | null => {
        if (!Array.isArray(v)) return null;
        const d = [0, 1, 2].map(i => Math.max(0, parseInt(v[i], 10) || 0)) as DateParts;
        if (d[1] > 12) d[1] = 0;
        if (d[2] > 31 || !d[1]) d[2] = 0;
        return d.some(Boolean) ? d : null;
    };
    const pick = (v: unknown, max: number): number => (Number.isInteger(v) && Number(v) > 0 && Number(v) <= max ? Number(v) : 0);
    const image = (v: unknown): string => (/^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(str(v)) ? str(v) : '');
    const out = emptyFamily();
    const ids = new Set<string>();
    for (const p of list(raw['people'])) {
        const id = str(p['id']);
        if (!id || ids.has(id)) continue;
        ids.add(id);
        const died = date(p['died']);
        out.people.push({
            id, name: str(p['name']) || 'No name', nameTa: str(p['nameTa']), gender: p['gender'] === 'f' ? 'f' : 'm',
            born: date(p['born']), died, gone: !!p['gone'] || !!died, place: str(p['place']),
            nakshatram: pick(p['nakshatram'], NAKSHATRAMS.length), rasi: pick(p['rasi'], RASIS.length), gothram: str(p['gothram']), notes: str(p['notes']),
            photo: image(p['photo']), father: str(p['father']), mother: str(p['mother']),
            order: Math.max(0, Math.floor(Number(p['order'])) || 0),
        });
    }
    const byId = new Map(out.people.map(p => [p.id, p]));
    const loops = (start: string, id: string, seen: Set<string>): boolean => {
        const p = byId.get(id);
        if (!p || seen.has(id)) return false;
        seen.add(id);
        return [p.father, p.mother].some(q => !!q && (q === start || loops(start, q, seen)));
    };
    for (const p of out.people) {
        if (!ids.has(p.father) || p.father === p.id) p.father = '';
        if (!ids.has(p.mother) || p.mother === p.id) p.mother = '';
        if (loops(p.id, p.id, new Set())) p.father = p.mother = '';
    }
    const pairs = new Set<string>();
    const pair = (a: string, b: string, id: string, d: DateParts | null): void => {
        const k = [a, b].sort().join('|');
        if (a === b || !ids.has(a) || !ids.has(b) || pairs.has(k)) return;
        pairs.add(k);
        out.marriages.push({ id: id || newId(), a, b, date: d });
    };
    list(raw['marriages']).forEach(m => pair(str(m['a']), str(m['b']), str(m['id']), date(m['date'])));
    out.people.forEach(p => p.father && p.mother && pair(p.father, p.mother, '', null));
    for (const e of list(raw['events'])) {
        const d = date(e['date']);
        if (d && d[1] && d[2]) out.events.push({ id: str(e['id']) || newId(), title: str(e['title']) || 'Event', date: d, yearly: !!e['yearly'] });
    }
    for (const f of list(raw['photos'])) {
        out.photos.push({ id: str(f['id']) || newId(), caption: str(f['caption']), people: (Array.isArray(f['people']) ? f['people'] : []).filter(i => ids.has(i)) });
    }
    for (const f of list(raw['friends'])) {
        out.friends.push({
            id: str(f['id']) || newId(), name: str(f['name']) || 'No name', kind: f['kind'] === 'colleague' ? 'colleague' : 'friend', of: ids.has(str(f['of'])) ? str(f['of']) : '',
            phone: str(f['phone']), born: date(f['born']), notes: str(f['notes']), photo: image(f['photo']),
        });
    }
    return out;
}

export interface Change { id: string; type: RecordType; data: object | null; }

/** What must be saved to turn one version of the family into another. */
export function diff(before: FamilyData, after: FamilyData): Change[] {
    const out: Change[] = [];
    for (const type of Object.keys(LISTS) as RecordType[]) {
        const old = new Map((before[LISTS[type]] as { id: string }[]).map(r => [r.id, JSON.stringify(r)]));
        for (const r of after[LISTS[type]] as { id: string }[]) {
            if (old.get(r.id) !== JSON.stringify(r)) out.push({ id: r.id, type, data: r });
            old.delete(r.id);
        }
        for (const id of old.keys()) out.push({ id, type, data: null });
    }
    return out;
}
