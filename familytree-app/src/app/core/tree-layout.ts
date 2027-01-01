import { FamilyGraph } from './family-graph';

/** A card is an oval photo and a name plate. The sizes of the two are also in styles.css (.person). */
export const CW = 188, CH = 188;
const PLATE = 76, GAP = 48, SIB = 30, ROW = CH + 92;
/** How far below the cards the line to the children turns, and how round the corners are. */
const BUS = 56, BEND = 18;

/** flip: the photo goes below the name, as in the last generation. */
export interface Card { id: string; x: number; y: number; married: boolean; flip: boolean; }
export interface Fold { id: string; x: number; y: number; n: number; shut: boolean; }
export interface TreeLayout { cards: Card[]; lines: string[]; folds: Fold[]; w: number; h: number; }

interface Node { id: string; spouses: string[]; groups: { i: number; kids: Node[] }[]; first: number; total: number; own: number;
    /** Left edge of the couple and of the children inside this block, the block's width, and the middle of the person's own card. */
    ownX: number; kidsX: number; w: number; mid: number; }

/** Middle of the person's card (-1), or of the gap in front of a spouse. */
const dropAt = (i: number): number => (i < 0 ? CW / 2 : (i + 1) * (CW + GAP) - GAP / 2);

/** A line from a height to a point lower down, going sideways at "turn" with round corners. */
function bend(x1: number, y1: number, turn: number, x2: number, y2: number): string {
    const r = Math.min(BEND, Math.abs(x2 - x1) / 2), s = Math.sign(x2 - x1);
    return r < 1 ? `M${x1} ${y1}V${y2}` : `M${x1} ${y1}V${turn - r}Q${x1} ${turn} ${x1 + s * r} ${turn}H${x2 - s * r}Q${x2} ${turn} ${x2} ${turn + r}V${y2}`;
}

/** Places one family line: the oldest known couple with everyone who comes from them. */
export function layoutTree(g: FamilyGraph, rootId: string, folded: ReadonlySet<string>): TreeLayout {
    /** Generations in which someone has a spouse or children; in the others the photo goes below the name. */
    const seen = new Set<string>(), busy = new Set([0]);
    const build = (id: string, depth: number): Node => {
        const node: Node = { id, spouses: [], groups: [], first: -1, total: 0, own: CW, ownX: 0, kidsX: 0, w: CW, mid: CW / 2 };
        if (seen.has(id)) return node; // cousins who married: the second card has no children below it
        seen.add(id);
        node.spouses = g.spouses(id).map(s => s.p.id);
        const all = g.children(id);
        const kids = node.spouses.some(s => seen.has(s)) && all.some(c => seen.has(c.id)) ? [] : all;
        node.total = kids.length;
        node.spouses.forEach(s => seen.add(s));
        if (node.spouses.length || node.total) busy.add(depth);
        const groups = node.spouses.map((_, i) => i).concat(-1).sort((a, b) => a - b)
            .map(i => ({ i, mine: kids.filter(k => node.spouses.indexOf(k.father === id ? k.mother : k.father) === i) })).filter(x => x.mine.length);
        node.first = groups[0]?.i ?? -1;
        if (!folded.has(id)) node.groups = groups.map(({ i, mine }) => ({ i, kids: mine.map(k => build(k.id, depth + 1)) }));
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
    const place = (node: Node, x: number, depth: number): number => {
        const left = x + node.ownX, y = depth * ROW, flip = !busy.has(depth), middle = y + CH - PLATE / 2;
        out.cards.push({ id: node.id, x: left, y, married: false, flip });
        const shut = folded.has(node.id) && !!node.total, hangs = shut ? [node.first] : node.groups.map(x => x.i);
        node.spouses.forEach((s, i) => {
            const sx = left + (i + 1) * (CW + GAP);
            out.cards.push({ id: s, x: sx, y, married: true, flip });
            // A couple with children: the line from each of them curves down and they become one.
            const at = sx - GAP / 2;
            out.lines.push(hangs.includes(i) ? `M${sx - GAP} ${middle}H${at - BEND}Q${at} ${middle} ${at} ${middle + BEND}Q${at} ${middle} ${at + BEND} ${middle}H${sx}` : `M${sx - GAP} ${middle}H${sx}`);
        });
        out.h = Math.max(out.h, y + CH);
        const dropX = (i: number): number => left + dropAt(i);
        /** Children of a couple hang from the line between the two, children of one parent from that parent's card. */
        const start = (i: number): number => (i < 0 ? y + CH : middle + BEND);
        let kx = x + node.kidsX;
        node.groups.forEach((group, n) => {
            const from = dropX(group.i);
            for (const k of group.kids) {
                out.lines.push(bend(from, start(group.i), y + CH + BUS - n * 9, place(k, kx, depth + 1), y + ROW));
                kx += k.w + SIB;
            }
        });
        if (node.total) {
            const at = dropX(node.first);
            out.folds.push({ id: node.id, x: at, y: y + CH + 16, n: node.total, shut });
            if (shut) out.lines.push(`M${at} ${start(node.first)}V${y + CH + 10}`);
        }
        return left + CW / 2;
    };
    const root = build(rootId, 0);
    place(root, 0, 0);
    out.w = root.w;
    return out;
}
