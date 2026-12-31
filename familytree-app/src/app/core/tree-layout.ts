import { FamilyGraph } from './family-graph';

export const CW = 188, CH = 90;
const GAP = 34, SIB = 30, ROW = 196;
/** Where the lines from two parents meet, below their cards, and how far in from the card edge they start. */
const MEET = 44, IN = 40;

export interface Card { id: string; x: number; y: number; married: boolean; }
export interface Fold { id: string; x: number; y: number; n: number; shut: boolean; }
export interface TreeLayout { cards: Card[]; lines: { d: string; wed: boolean }[]; folds: Fold[]; w: number; h: number; }

interface Node { id: string; spouses: string[]; groups: { i: number; kids: Node[] }[]; first: number; total: number; own: number;
    /** Left edge of the couple and of the children inside this block, the block's width, and the middle of the person's own card. */
    ownX: number; kidsX: number; w: number; mid: number; }

/** Middle of the person's card (-1), or of the gap in front of a spouse. */
const dropAt = (i: number): number => (i < 0 ? CW / 2 : (i + 1) * (CW + GAP) - GAP / 2);

/** Places one family line: the oldest known couple with everyone who comes from them. */
export function layoutTree(g: FamilyGraph, rootId: string, folded: ReadonlySet<string>): TreeLayout {
    const seen = new Set<string>();
    const build = (id: string): Node => {
        const node: Node = { id, spouses: [], groups: [], first: -1, total: 0, own: CW, ownX: 0, kidsX: 0, w: CW, mid: CW / 2 };
        if (seen.has(id)) return node; // cousins who married: the second card has no children below it
        seen.add(id);
        node.spouses = g.spouses(id).map(s => s.p.id);
        const all = g.children(id);
        const kids = node.spouses.some(s => seen.has(s)) && all.some(c => seen.has(c.id)) ? [] : all;
        node.total = kids.length;
        node.spouses.forEach(s => seen.add(s));
        const groups = node.spouses.map((_, i) => i).concat(-1).sort((a, b) => a - b)
            .map(i => ({ i, mine: kids.filter(k => node.spouses.indexOf(k.father === id ? k.mother : k.father) === i) })).filter(x => x.mine.length);
        node.first = groups[0]?.i ?? -1;
        if (!folded.has(id)) node.groups = groups.map(({ i, mine }) => ({ i, kids: mine.map(k => build(k.id)) }));
        node.own = CW + node.spouses.length * (CW + GAP);
        // Children sit centred below the point their lines come from.
        const placed = node.groups.flatMap(x => x.kids);
        let kidsW = 0;
        const mids = placed.map(k => { const m = kidsW + k.mid; kidsW += k.w + SIB; return m; });
        if (placed.length) {
            kidsW -= SIB;
            const from = node.groups.length === 1 ? dropAt(node.first) : node.own / 2;
            const shift = from - (mids[0] + mids[mids.length - 1]) / 2;
            node.ownX = Math.max(0, -shift);
            node.kidsX = Math.max(0, shift);
        }
        node.w = Math.max(node.ownX + node.own, node.kidsX + kidsW);
        node.mid = node.ownX + CW / 2;
        return node;
    };

    const out: TreeLayout = { cards: [], lines: [], folds: [], w: 0, h: 0 };
    const line = (d: string, wed = false): void => { out.lines.push({ d, wed }); };
    const place = (node: Node, x: number, y: number): number => {
        const left = x + node.ownX;
        out.cards.push({ id: node.id, x: left, y, married: false });
        node.spouses.forEach((s, i) => {
            const sx = left + (i + 1) * (CW + GAP);
            out.cards.push({ id: s, x: sx, y, married: true });
            line(`M${sx - GAP} ${y + CH / 2}H${sx}`, true);
        });
        out.h = Math.max(out.h, y + CH);
        const dropX = (i: number): number => left + dropAt(i);
        /** Draws from the parents down to "to". The first couple gets a line from each parent; a later marriage starts at its wedding line. */
        const drop = (i: number, to: number): void => {
            const at = dropX(i);
            if (i === 0) {
                line(`M${at - GAP / 2 - IN} ${y + CH}L${at} ${y + CH + MEET}L${at + GAP / 2 + IN} ${y + CH}`);
                if (to > y + CH + MEET) line(`M${at} ${y + CH + MEET}V${to}`);
            } else line(`M${at} ${i < 0 ? y + CH : y + CH / 2}V${to}`);
        };
        let kx = x + node.kidsX;
        node.groups.forEach((group, n) => {
            const from = dropX(group.i), bus = y + CH + 76 - n * 9;
            const xs = group.kids.map(k => {
                const at = place(k, kx, y + ROW);
                kx += k.w + SIB;
                return at;
            });
            drop(group.i, bus);
            line(`M${Math.min(from, ...xs)} ${bus}H${Math.max(from, ...xs)}`);
            xs.forEach(cx => line(`M${cx} ${bus}V${y + ROW}`));
        });
        if (node.total) {
            const shut = folded.has(node.id);
            out.folds.push({ id: node.id, x: dropX(node.first), y: y + CH + (node.first === 0 ? MEET : 24), n: node.total, shut });
            if (shut) drop(node.first, y + CH + 14);
        }
        return left + CW / 2;
    };
    const root = build(rootId);
    place(root, 0, 0);
    out.w = root.w;
    return out;
}
