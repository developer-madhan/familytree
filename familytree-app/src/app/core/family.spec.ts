import { calendarFile, upcoming } from './dates';
import { FamilyGraph } from './family-graph';
import { FamilyData, clean, diff } from './models';
import { layoutTree } from './tree-layout';

const p = (id: string, gender: string, year: number, father = '', mother = '') => ({ id, name: id, gender, born: [year, 3, 5], father, mother });
/* dad+mum: elder (wife: w), sis (husband: h), young. elder's son es; sis's daughter sd. wf is w's father, wb her younger brother. */
const family = (): FamilyData => clean({
    people: [p('dad', 'm', 1950), p('mum', 'f', 1955), p('elder', 'm', 1976, 'dad', 'mum'), p('sis', 'f', 1979, 'dad', 'mum'), p('young', 'm', 1984, 'dad', 'mum'),
        p('w', 'f', 1980, 'wf'), p('h', 'm', 1974), p('es', 'm', 2004, 'elder', 'w'), p('sd', 'f', 2003, 'h', 'sis'), p('wf', 'm', 1948), p('wb', 'm', 1985, 'wf')],
    marriages: [{ id: 'm1', a: 'dad', b: 'mum', date: [1974, 5, 26] }],
});

describe('relationships', () => {
    const g = new FamilyGraph(family());
    it.each([
        ['es', 'young', 'சித்தப்பா', 'Uncle'], ['es', 'sis', 'அத்தை', 'Aunt'], ['es', 'h', 'மாமா', 'Uncle'], ['sd', 'elder', 'மாமா', 'Uncle'],
        ['es', 'sd', 'அத்தை மகள்', 'Cousin'], ['w', 'young', 'கொழுந்தன்', 'Brother-in-law'], ['w', 'sis', 'நாத்தனார்', 'Sister-in-law'],
        ['young', 'w', 'அண்ணி', 'Sister-in-law'], ['elder', 'wb', 'மைத்துனர்', 'Brother-in-law'], ['es', 'dad', 'தாத்தா', 'Grandfather'],
        ['dad', 'wf', 'சம்பந்தி', "Son's father-in-law"], ['dad', 'sd', 'பேத்தி', 'Granddaughter'], ['elder', 'young', 'தம்பி', 'Younger brother'],
    ])('%s to %s is %s', (from, to, ta, en) => {
        const k = g.kin(from, to);
        expect([k?.ta, k?.en]).toEqual([ta, en]);
    });
    it('suggests the wife or husband of the only recorded parent', () => {
        const d = clean({ people: [p('f', 'm', 1950), p('wife', 'f', 1955), p('kid', 'm', 1980, 'f'), p('kidw', 'f', 1982)],
            marriages: [{ id: 'm1', a: 'f', b: 'wife' }, { id: 'm2', a: 'kid', b: 'kidw' }] });
        const ask = (id: string) => { const t = new FamilyGraph(d); return t.likelyParents(t.get(id)!).map(q => q.id); };
        expect([ask('kid'), ask('kidw'), ask('f')]).toEqual([['wife'], [], []]);
        expect(new FamilyGraph(d).kin('wife', 'kid')?.en).toBe("Husband's son");
        d.people.find(q => q.id === 'kid')!.mother = 'wife';
        expect(ask('kid')).toEqual([]);
        expect(new FamilyGraph(d).kin('wife', 'kid')?.ta).toBe('மகன்');
        expect(new FamilyGraph(d).kin('wife', 'kidw')?.ta).toBe('மருமகள்');
    });
    it('orders brothers and sisters by dates first, then by the order people set', () => {
        const q = (id: string, year: number, order: number) => ({ ...p(id, 'm', year, 'f'), born: year ? [year, 0, 0] : null, order });
        const graph = (...kids: object[]) => new FamilyGraph(clean({ people: [p('f', 'm', 1950), p('son', 'm', 2010, 'b'), ...kids] }));
        const ids = (g: FamilyGraph) => g.children('f').map(x => x.id).join('');
        const unset = graph(q('a', 0, 0), q('b', 0, 0));
        expect([ids(unset), unset.kin('son', 'a')?.ta]).toEqual(['ab', 'பெரியப்பா / சித்தப்பா']);
        const elder = graph(q('a', 0, 1), q('b', 0, 2)), younger = graph(q('a', 0, 2), q('b', 0, 1));
        expect([ids(elder), elder.kin('son', 'a')?.ta, elder.kin('a', 'b')?.ta]).toEqual(['ab', 'பெரியப்பா', 'தம்பி']);
        expect([ids(younger), younger.kin('son', 'a')?.ta, younger.kin('a', 'b')?.ta]).toEqual(['ba', 'சித்தப்பா', 'அண்ணன்']);
        const mixed = graph(q('a', 1980, 1), q('b', 0, 2), q('c', 1975, 3)); // the dates correct the set order
        expect([ids(mixed), mixed.kin('a', 'b')?.ta, mixed.kin('c', 'b')?.ta]).toEqual(['cba', 'அண்ணன்', 'தம்பி']);
        expect(ids(graph(q('a', 0, 0), q('b', 0, 1)))).toBe('ba');
    });
    it('gives null for people who are not linked', () => {
        expect(new FamilyGraph(clean({ people: [p('a', 'm', 1), p('b', 'm', 2)] })).kin('a', 'b')).toBeNull();
    });
});

describe('data', () => {
    it('adds a marriage between two parents and breaks loops', () => {
        expect(family().marriages.length).toBe(3);
        const loop = clean({ people: [p('a', 'm', 1, 'b'), p('b', 'm', 2, 'a')] });
        expect(loop.people.filter(x => x.father).length).toBe(1);
    });
    it('saves only what changed', () => {
        const a = family(), b = structuredClone(a);
        b.people[0].name = 'New';
        b.marriages.shift();
        expect(diff(a, b).map(c => [c.type, c.id, !!c.data])).toEqual([['person', 'dad', true], ['marriage', 'm1', false]]);
        expect(diff(a, clean(structuredClone(a)))).toEqual([]);
    });
});

describe('tree and dates', () => {
    it('places cards without overlap', () => {
        const { cards } = layoutTree(new FamilyGraph(family()), 'dad', new Set());
        expect(cards.length).toBe(9);
        for (const a of cards) for (const b of cards) if (a !== b && a.y === b.y) expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(188);
    });
    it('joins a child to both parents and centres it below them', () => {
        const people = [p('f', 'm', 1950), p('m', 'f', 1955), p('kid', 'm', 1980, 'f', 'm'), p('kidw', 'f', 1982)];
        const marriages = [{ id: 'm2', a: 'kid', b: 'kidw' }];
        const t = layoutTree(new FamilyGraph(clean({ people, marriages })), 'f', new Set());
        const at = (id: string) => t.cards.find(c => c.id === id)!;
        expect(at('kid').x).toBe((at('f').x + at('m').x) / 2);
        const v = t.lines.find(l => l.d.includes('L'))!.d.match(/[\d.]+/g)!.map(Number);
        expect([v[0] > at('f').x && v[0] < at('f').x + 188, v[2], v[4] > at('m').x && v[4] < at('m').x + 188]).toEqual([true, at('kid').x + 94, true]);
        expect(Math.min(...t.cards.map(c => c.x))).toBeGreaterThanOrEqual(0);
        expect(Math.max(...t.cards.map(c => c.x + 188))).toBeLessThanOrEqual(t.w);
        // With one known parent the child hangs from that parent only.
        const one = layoutTree(new FamilyGraph(clean({ people: [people[0], people[1], p('kid', 'm', 1980, 'f')], marriages: [{ id: 'm1', a: 'f', b: 'm' }] })), 'f', new Set());
        expect(one.lines.some(l => l.d.includes('L'))).toBe(false);
    });
    it('shows 29 February on the 28th and writes short calendar lines', () => {
        const d = clean({ people: [{ ...p('அப்பா '.repeat(20), 'm', 1980), born: [1980, 2, 29] }] });
        const list = upcoming(new FamilyGraph(d), new Date(2027, 0, 1));
        expect([list[0].when.getMonth(), list[0].when.getDate(), list[0].note]).toEqual([1, 28, 'Turns 47']);
        for (const l of calendarFile(list).split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    });
});
