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
    it('shows 29 February on the 28th and writes short calendar lines', () => {
        const d = clean({ people: [{ ...p('அப்பா '.repeat(20), 'm', 1980), born: [1980, 2, 29] }] });
        const list = upcoming(new FamilyGraph(d), new Date(2027, 0, 1));
        expect([list[0].when.getMonth(), list[0].when.getDate(), list[0].note]).toEqual([1, 28, 'Turns 47']);
        for (const l of calendarFile(list).split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    });
});
