import { calendarFile, upcoming } from './dates';
import { FamilyGraph } from './family-graph';
import { NAKSHATRAMS, RASIS, rasisOf } from './horoscope';
import { FamilyData, checkDate, clean, dateInWords, diff, parseDate, showDate } from './models';
import { bothFor, layoutTree } from './tree-layout';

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
        ['es', 'young', 'சித்தப்பா', 'Paternal uncle'], ['es', 'sis', 'அத்தை', 'Paternal aunt'], ['es', 'h', 'மாமா', 'Paternal uncle'], ['sd', 'elder', 'மாமா', 'Maternal uncle'],
        ['es', 'sd', 'அத்தை மகள்', 'Paternal cousin'], ['w', 'young', 'கொழுந்தன்', 'Brother-in-law'], ['w', 'sis', 'நாத்தனார்', 'Sister-in-law'],
        ['young', 'w', 'அண்ணி', 'Sister-in-law'], ['elder', 'wb', 'மைத்துனர்', 'Brother-in-law'], ['es', 'dad', 'தாத்தா', 'Paternal grandfather'], ['es', 'wf', 'தாத்தா', 'Maternal grandfather'], ['sd', 'es', 'மாமா மகன்', 'Maternal cousin'],
        ['es', 'w', 'அம்மா', 'Mother'],
        ['dad', 'wf', 'சம்பந்தி', "Son's father-in-law"], ['dad', 'sd', 'பேத்தி', 'Granddaughter'], ['elder', 'young', 'தம்பி', 'Younger brother'],
    ])('%s to %s is %s', (from, to, ta, en) => {
        const k = g.kin(from, to);
        expect([k?.ta, k?.en]).toEqual([ta, en]);
    });
    it('names great-grandparents by side and leaves other long paths in words', () => {
        const t = new FamilyGraph(clean({ people: [p('me', 'm', 2000, '', 'm'), p('m', 'f', 1970, 'mf'), p('mf', 'm', 1940, 'mff'), p('mff', 'm', 1910), p('s', 'm', 1972, 'mf'), p('sw', 'f', 1975, 'swf'), p('swf', 'm', 1945)],
            marriages: [{ id: 'm1', a: 's', b: 'sw' }] }));
        expect([t.kin('me', 'mff')?.en, t.kin('me', 'sw')?.en, t.kin('me', 'swf')?.en, t.kin('mff', 'me')?.en]).toEqual(['Maternal great-grandfather', 'Maternal aunt', "Mother's younger brother's wife's father", 'Great-grandson']);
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
    it('knows which rasis each nakshatram falls in', () => {
        const names = (en: string) => rasisOf(NAKSHATRAMS.findIndex(n => n[0] === en) + 1).map(r => RASIS[r - 1][0]);
        expect(['Ashwini', 'Karthigai', 'Rohini', 'Punarpoosam', 'Ayilyam', 'Chithirai', 'Visakam', 'Uthiradam', 'Poorattathi', 'Revathi'].map(names)).toEqual([
            ['Mesham'], ['Mesham', 'Rishabam'], ['Rishabam'], ['Mithunam', 'Kadagam'], ['Kadagam'], ['Kanni', 'Thulam'], ['Thulam', 'Viruchigam'], ['Dhanusu', 'Magaram'], ['Kumbam', 'Meenam'], ['Meenam']]);
    });
    it('keeps nakshatram, rasi and gothram and drops values that cannot be right', () => {
        const [a, b] = clean({ people: [{ ...p('a', 'm', 1), nakshatram: 4, rasi: 2, gothram: 'Siva' }, { ...p('b', 'm', 1), nakshatram: 28, rasi: '2' }] }).people;
        expect([a.nakshatram, a.rasi, a.gothram, b.nakshatram, b.rasi, b.gothram]).toEqual([4, 2, 'Siva', 0, 0, '']);
    });
    it('keeps friends out of the tree, shows their birthdays and forgets a deleted relative', () => {
        const d = clean({ people: [p('a', 'm', 1980)], friends: [{ id: 'f1', name: 'Ravi', kind: 'colleague', of: 'a', born: [1990, 2, 3] }, { id: 'f2', name: 'Mala', kind: 'x', of: 'gone' }] });
        expect(d.friends.map(f => [f.kind, f.of])).toEqual([['colleague', 'a'], ['friend', '']]);
        expect(layoutTree(new FamilyGraph(d), 'a', new Set()).cards.length).toBe(1);
        expect(upcoming(new FamilyGraph(d), new Date(2027, 0, 1))[0]).toMatchObject({ title: "Ravi's birthday (colleague)", note: 'Turns 37' });
        expect(diff(clean({ people: d.people }), d).map(c => c.type)).toEqual(['friend', 'friend']);
    });
    it.each([
        ['14/08/1936', '14/08/1936'], ['14081936', '14/08/1936'], ['14-8-1936', '14/08/1936'], [' 4.8.1936 ', '04/08/1936'], ['14 08 1936', '14/08/1936'],
        ['1936', '1936'], ['08/1936', '08/1936'], ['14/08', '14/08'], ['14/08/', '14/08'], ['1408', '14/08'], ['', ''],
    ])('reads the date "%s" as %s', (typed, shown) => expect(showDate(checkDate(parseDate(typed), 'date'))).toBe(shown));
    it.each(['31/02/1936', '08/14/1936', '14/08/36', '14/08/193', 'abc', '14', '1/2/3/4', '14//1936', '00/08/193', '99999'])('refuses the date "%s"', typed => {
        expect(() => checkDate(parseDate(typed), 'date')).toThrow();
    });
    it('says a date in words', () => expect(dateInWords(parseDate('05/03/2004'))).toBe('5 March 2004'));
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
        // The couple's line touches both cards and dips where the child's line starts.
        const v = t.lines[0].match(/[\d.]+/g)!.map(Number);
        expect([v[0], v[5], v[v.length - 1]]).toEqual([at('f').x + 188, at('kid').x + 94, at('m').x]);
        expect(t.lines.some(l => l.startsWith(`M${at('kid').x + 94} `) && l.endsWith(`V${at('kid').y}`))).toBe(true);
        expect(Math.min(...t.cards.map(c => c.x))).toBeGreaterThanOrEqual(0);
        expect(Math.max(...t.cards.map(c => c.x + 188))).toBeLessThanOrEqual(t.w);
        // With one known parent the child hangs from that parent only.
        const one = layoutTree(new FamilyGraph(clean({ people: [people[0], people[1], p('kid', 'm', 1980, 'f')], marriages: [{ id: 'm1', a: 'f', b: 'm' }] })), 'f', new Set());
        expect([one.lines[0].includes('Q'), one.lines[1]]).toEqual([false, `M94 ${one.cards[0].y + 188}V${one.cards[2].y}`]);
    });
    it('shows the families of both parents above them', () => {
        const people = [p('me', 'm', 1996, 'f', 'm'), p('bro', 'm', 1990, 'f', 'm'), p('f', 'm', 1963, 'ff', 'fm'), p('m', 'f', 1972, 'mf'), p('ff', 'm', 1930, 'fff'), p('fm', 'f', 1935, 'fmf', 'fmm'), p('mf', 'm', 1936),
            p('fff', 'm', 1900), p('fmf', 'm', 1905), p('fmm', 'f', 1908), p('fmb', 'm', 1938, 'fmf', 'fmm'), p('u1', 'm', 1960, 'ff', 'fm'), p('u1w', 'f', 1962), p('c1', 'm', 1988, 'u1', 'u1w'), p('half', 'f', 1966, 'ff', 'x'), p('x', 'f', 1940),
            p('a1', 'f', 1975, 'mf'), p('a2', 'f', 1978, 'mf'), p('wife', 'f', 1998, 'wf'), p('wf', 'm', 1970)];
        const g = new FamilyGraph(clean({ people, marriages: [{ id: 'm1', a: 'me', b: 'wife' }] }));
        expect([bothFor(g, 'me'), bothFor(g, 'fff'), bothFor(g, 'u1w')]).toEqual(['both:me', '', 'both:u1']);
        for (const open of [[], ['sibs:f'], ['sibs:m'], ['sibs:f', 'sibs:m'], ['f', 'sibs:m']]) {
            const t = layoutTree(g, 'both:me', new Set(open)), at = (id: string) => t.cards.find(c => c.id === id)!;
            for (const a of t.cards) {
                expect(a.x).toBeGreaterThanOrEqual(0);
                expect(a.y).toBeGreaterThanOrEqual(0);
                expect(a.x + 188).toBeLessThanOrEqual(t.w);
                expect(a.y + 188).toBeLessThanOrEqual(t.h);
                for (const b of t.cards) if (a !== b && a.y === b.y) expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(188);
            }
            expect(new Set(t.cards.map(c => c.id)).size).toBe(t.cards.length);
            expect([at('ff').y, at('fm').y]).toEqual([at('mf').y, at('mf').y]);
            expect([at('f').x, at('m').x]).toEqual([(at('ff').x + at('fm').x) / 2, at('mf').x]);
            expect(['u1', 'c1', 'half'].every(id => !!at(id))).toBe(open.includes('sibs:f'));
            expect(['a1', 'a2'].every(id => !!at(id))).toBe(open.includes('sibs:m'));
            expect([at('fmb'), at('wf')]).toEqual([undefined, undefined]);
            expect(t.folds.filter(f => f.id.startsWith('sibs:')).map(f => [f.card, f.n, f.line ?? ''])).toEqual([['f', 2, ''], ['fm', 1, 'fmf'], ['m', 2, '']]);
        }
    });
    it('puts photos below the names only in a last generation without couples', () => {
        const t = layoutTree(new FamilyGraph(family()), 'dad', new Set());
        expect(t.cards.filter(c => c.flip).map(c => c.id).sort()).toEqual(['es', 'sd']);
        expect(layoutTree(new FamilyGraph(clean({ people: [p('a', 'm', 1)] })), 'a', new Set()).cards[0].flip).toBe(false);
    });
    it('shows 29 February on the 28th and writes short calendar lines', () => {
        const d = clean({ people: [{ ...p('அப்பா '.repeat(20), 'm', 1980), born: [1980, 2, 29] }] });
        const list = upcoming(new FamilyGraph(d), new Date(2027, 0, 1));
        expect([list[0].when.getMonth(), list[0].when.getDate(), list[0].note]).toEqual([1, 28, 'Turns 47']);
        for (const l of calendarFile(list).split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    });
});
