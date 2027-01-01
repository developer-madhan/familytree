import { FamilyData, Marriage, Person } from './models';

/* Steps between two people: F father, M mother, S son, D daughter, H husband, W wife,
   B brother, Z sister, with e (elder) or y (younger) in front when the dates tell.
   Each step: English, Tamil, Tamil for "of". */
export const STEP: Record<string, [string, string, string]> = {
    F: ['father', 'அப்பா', 'அப்பாவின்'], M: ['mother', 'அம்மா', 'அம்மாவின்'],
    S: ['son', 'மகன்', 'மகனின்'], D: ['daughter', 'மகள்', 'மகளின்'],
    H: ['husband', 'கணவர்', 'கணவரின்'], W: ['wife', 'மனைவி', 'மனைவியின்'],
    eB: ['elder brother', 'அண்ணன்', 'அண்ணனின்'], yB: ['younger brother', 'தம்பி', 'தம்பியின்'],
    eZ: ['elder sister', 'அக்கா', 'அக்காவின்'], yZ: ['younger sister', 'தங்கை', 'தங்கையின்'],
    B: ['brother', 'சகோதரன்', 'சகோதரனின்'], Z: ['sister', 'சகோதரி', 'சகோதரியின்']
};

/* path: English, Tamil, other Tamil words people use. A star stands for elder, younger or not known. */
const KIN: Record<string, [string, string, string?]> = {
    'F.F': ['Grandfather', 'தாத்தா'], 'M.F': ['Grandfather', 'தாத்தா'],
    'F.M': ['Grandmother', 'பாட்டி', 'அப்பத்தா, அப்பாயி'], 'M.M': ['Grandmother', 'பாட்டி', 'அம்மாச்சி, அம்மத்தா'],
    'F.eB': ['Uncle', 'பெரியப்பா'], 'F.yB': ['Uncle', 'சித்தப்பா'], 'F.B': ['Uncle', 'பெரியப்பா / சித்தப்பா'],
    'F.eB.W': ['Aunt', 'பெரியம்மா'], 'F.yB.W': ['Aunt', 'சித்தி'], 'F.B.W': ['Aunt', 'பெரியம்மா / சித்தி'],
    'F.*Z': ['Aunt', 'அத்தை'], 'F.*Z.H': ['Uncle', 'மாமா'],
    'M.*B': ['Uncle', 'மாமா', 'தாய்மாமா'], 'M.*B.W': ['Aunt', 'அத்தை', 'மாமி'],
    'M.eZ': ['Aunt', 'பெரியம்மா'], 'M.yZ': ['Aunt', 'சித்தி'], 'M.Z': ['Aunt', 'பெரியம்மா / சித்தி'],
    'M.eZ.H': ['Uncle', 'பெரியப்பா'], 'M.yZ.H': ['Uncle', 'சித்தப்பா'], 'M.Z.H': ['Uncle', 'பெரியப்பா / சித்தப்பா'],
    'H.F': ['Father-in-law', 'மாமனார்'], 'W.F': ['Father-in-law', 'மாமனார்'],
    'H.M': ['Mother-in-law', 'மாமியார்'], 'W.M': ['Mother-in-law', 'மாமியார்'],
    'S.W': ['Daughter-in-law', 'மருமகள்'], 'D.H': ['Son-in-law', 'மருமகன்', 'மாப்பிள்ளை'],
    'eB.W': ['Sister-in-law', 'அண்ணி'], 'yB.W': ['Sister-in-law', 'தம்பி மனைவி'], 'B.W': ['Sister-in-law', 'சகோதரன் மனைவி'],
    'eZ.H': ['Brother-in-law', 'அத்தான்', 'மாமா, மச்சான்'], 'yZ.H': ['Brother-in-law', 'தங்கை கணவர்', 'மாப்பிள்ளை, மச்சான்'], 'Z.H': ['Brother-in-law', 'சகோதரி கணவர்', 'மச்சான்'],
    'W.*B': ['Brother-in-law', 'மைத்துனர்', 'மச்சான்'], 'W.*Z': ['Sister-in-law', 'மைத்துனி', 'கொழுந்தியாள்'],
    'H.eB': ['Brother-in-law', 'மைத்துனர்', 'மூத்தார்'], 'H.yB': ['Brother-in-law', 'கொழுந்தன்'], 'H.B': ['Brother-in-law', 'மைத்துனர்'],
    'H.*Z': ['Sister-in-law', 'நாத்தனார்'],
    'W.*Z.H': ['Co-brother', 'சகலை', 'சகலபாடி'], 'H.*B.W': ['Co-sister', 'ஓரகத்தி'],
    'S.W.F': ["Son's father-in-law", 'சம்பந்தி'], 'S.W.M': ["Son's mother-in-law", 'சம்பந்தி'],
    'D.H.F': ["Daughter's father-in-law", 'சம்பந்தி'], 'D.H.M': ["Daughter's mother-in-law", 'சம்பந்தி']
};

export type Step = [string, string];
export interface Kin { en: string; ta: string; also: string; enPath: string; taPath: string; path: Step[]; }
export const capital = (s: string): string => s[0].toUpperCase() + s.slice(1);

/** -1 when a is older, 1 when a is younger, 0 when the dates do not say. */
export function byAge(a: Person, b: Person): -1 | 0 | 1 {
    for (let i = 0; i < 3; i++) {
        const x = a.born?.[i], y = b.born?.[i];
        if (!x || !y) return 0;
        if (x !== y) return x < y ? -1 : 1;
    }
    return 0;
}

/** Eldest first: by the order people have set, with those who have a year of birth put right among themselves. */
export function eldestFirst(list: Person[]): Person[] {
    const out = [...list].sort((a, b) => (a.order || Infinity) === (b.order || Infinity) ? 0 : (a.order || Infinity) - (b.order || Infinity));
    const dated = out.filter(p => p.born?.[0]).sort(byAge);
    return out.map(p => (p.born?.[0] ? dated.shift()! : p));
}

/** Answers questions about one version of the family. */
export class FamilyGraph {
    private readonly byId: Map<string, Person>;

    constructor(readonly data: FamilyData) {
        this.byId = new Map(data.people.map(p => [p.id, p]));
    }

    get(id: string | null | undefined): Person | undefined { return id ? this.byId.get(id) : undefined; }

    spouses(id: string): { m: Marriage; p: Person }[] {
        return this.data.marriages.filter(m => m.a === id || m.b === id).map(m => ({ m, p: this.byId.get(m.a === id ? m.b : m.a)! }));
    }
    children(id: string): Person[] { return eldestFirst(this.data.people.filter(p => p.father === id || p.mother === id)); }
    siblings(p: Person): Person[] {
        return eldestFirst(this.data.people.filter(q => q.id !== p.id && ((!!p.father && q.father === p.father) || (!!p.mother && q.mother === p.mother))));
    }
    /** Like byAge for a brother or sister: uses the order people have set when the dates do not say. */
    siblingAge(a: Person, b: Person): -1 | 0 | 1 {
        const byDate = byAge(a, b);
        if (byDate || !a.order || !b.order) return byDate;
        const all = this.children(a.father && a.father === b.father ? a.father : a.mother).map(q => q.id);
        return all.indexOf(a.id) < all.indexOf(b.id) ? -1 : 1;
    }
    /** When only one parent is recorded: that parent's husbands or wives, who may be the other one. */
    likelyParents(p: Person): Person[] {
        const known = p.father || p.mother;
        if (!known || (p.father && p.mother)) return [];
        const gender = p.father ? 'f' : 'm';
        return this.spouses(known).map(s => s.p).filter(q => q.gender === gender && q.id !== p.id && !this.isAncestor(p.id, q.id));
    }
    isAncestor(ancestor: string, id: string, seen = new Set<string>()): boolean {
        const p = this.byId.get(id);
        if (!p || seen.has(id)) return false;
        seen.add(id);
        return [p.father, p.mother].some(q => !!q && (q === ancestor || this.isAncestor(ancestor, q, seen)));
    }

    /** Head of the family line someone belongs to. A person who married in belongs to their spouse's line. */
    topOf(id: string): string {
        let p = this.byId.get(id);
        const seen = new Set<string>();
        while (p && !seen.has(p.id)) {
            seen.add(p.id);
            const up: string = p.father || p.mother;
            if (up) { p = this.byId.get(up); continue; }
            const via: Person | undefined = this.spouses(p.id).map(s => s.p).find(s => (s.father || s.mother) && !seen.has(s.id));
            if (!via || seen.size > 1) break;
            p = via;
        }
        return p?.id ?? id;
    }
    lines(): string[] {
        const out: string[] = [], covered = new Set<string>();
        for (const p of this.data.people) {
            const top = this.topOf(p.id);
            if (covered.has(top)) continue;
            covered.add(top);
            this.spouses(top).forEach(s => { if (!s.p.father && !s.p.mother) covered.add(s.p.id); });
            out.push(top);
        }
        return out;
    }
    coupleName(id: string): string { return [this.byId.get(id)!, ...this.spouses(id).map(s => s.p)].map(p => p.name).join(' & '); }

    private stepsFrom(id: string): Step[] {
        const p = this.byId.get(id)!, out: Step[] = [];
        if (p.father) out.push(['F', p.father]);
        if (p.mother) out.push(['M', p.mother]);
        for (const s of this.siblings(p)) out.push([['e', '', 'y'][this.siblingAge(s, p) + 1] + (s.gender === 'f' ? 'Z' : 'B'), s.id]);
        for (const c of this.children(id)) out.push([c.gender === 'f' ? 'D' : 'S', c.id]);
        for (const { p: s } of this.spouses(id)) out.push([s.gender === 'f' ? 'W' : 'H', s.id]);
        return out;
    }

    /** Shortest path from one person to everyone linked to them. */
    pathsFrom(from: string): Map<string, Step[]> {
        const seen = new Map<string, Step[]>();
        if (!this.byId.has(from)) return seen;
        seen.set(from, []);
        const queue = [from];
        for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
            for (const [t, next] of this.stepsFrom(id)) {
                if (seen.has(next)) continue;
                seen.set(next, [...seen.get(id)!, [t, next]]);
                queue.push(next);
            }
        }
        return seen;
    }

    /** What "to" is to "from", or null when they are not linked. */
    kin(from: string, to: string): Kin | null {
        const path = this.pathsFrom(from).get(to);
        return path?.length ? nameKin(path, this.byId.get(from)!, this.byId.get(to)!) : null;
    }
}

export function nameKin(path: Step[], ego: Person, target: Person): Kin {
    const t = path.map(s => s[0]), n = t.length, key = t.join('.');
    const last = STEP[t[n - 1]];
    const enPath = t.map((s, i) => STEP[s][0] + (i < n - 1 ? "'s" : '')).join(' ');
    const taPath = t.map((s, i) => STEP[s][i < n - 1 ? 2 : 1]).join(' ');
    // Relatives through a parent are named by side: the father's is paternal, the mother's maternal.
    const side = n < 2 ? '' : t[0] === 'F' ? 'Paternal ' : t[0] === 'M' ? 'Maternal ' : '';
    const res = (en: string, ta: string, also = ''): Kin => ({ en: side ? side + en.toLowerCase() : en, ta, also, enPath, taPath, path });
    const lookup = (k: string): [string, string, string?] | undefined => KIN[k] ?? KIN[k.replace(/[ey]?([BZ])/, '*$1')];
    if (n === 1) return res(capital(last[0]), last[1]);

    const hit = lookup(key);
    if (hit) return res(...hit);

    const male = target.gender !== 'f';
    if (n <= 4 && t.every(s => s === 'F' || s === 'M'))
        return res('Great-'.repeat(n - 2) + (male ? 'grandfather' : 'grandmother'), (n === 3 ? 'கொள்ளு' : 'எள்ளு') + (male ? 'த் தாத்தா' : 'ப் பாட்டி'));
    if (n <= 4 && t.every(s => s === 'S' || s === 'D')) {
        const g = male ? 'grandson' : 'granddaughter', ta = male ? 'பேரன்' : 'பேத்தி';
        return n === 2 ? res(capital(g), ta) : res('Great-'.repeat(n - 2) + g, (n === 3 ? 'கொள்ளு' : 'எள்ளு') + 'ப் ' + ta);
    }
    const child = male ? 'மகன்' : 'மகள்';
    if (/^[ey]?[BZ]\.[SD]$/.test(key)) {
        // A brother's child is a cross relative for a woman, a sister's child for a man.
        const cross = t[0].endsWith('B') === (ego.gender === 'f');
        return res(male ? 'Nephew' : 'Niece', STEP[t[0]][1] + ' ' + child, cross ? (male ? 'மருமகன்' : 'மருமகள்') : child + ' முறை');
    }
    if (/^[FM]\.[ey]?[BZ]\.[SD]$/.test(key)) {
        const parent = t.slice(0, 2).join('.');
        const parentWord = lookup(parent)![1];
        if (/^(F\.[ey]?B|M\.[ey]?Z)$/.test(parent)) {
            const age = byAge(target, ego);
            const word = STEP[['e', '', 'y'][age + 1] + (male ? 'B' : 'Z')][1];
            return res('Cousin', word + (age ? '' : ' முறை'), parentWord + ' ' + child);
        }
        return res('Cousin', parentWord + ' ' + child);
    }
    if (/^[FM]\.[FM]\.[ey]?[BZ]$/.test(key)) return res(male ? 'Great-uncle' : 'Great-aunt', male ? 'தாத்தா முறை' : 'பாட்டி முறை');
    if (/^[ey]?[BZ]\.[SD]\.[SD]$/.test(key)) return res(male ? 'Grandnephew' : 'Grandniece', male ? 'பேரன் முறை' : 'பேத்தி முறை');
    return { en: capital(enPath), ta: taPath, also: '', enPath, taPath, path };
}
