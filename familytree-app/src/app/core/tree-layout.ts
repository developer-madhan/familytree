import { FamilyGraph } from './family-graph';

export const CW = 188, CH = 90;
const GAP = 34, SIB = 30, ROW = 196;

export interface Card { id: string; x: number; y: number; married: boolean; }
export interface Fold { id: string; x: number; y: number; n: number; shut: boolean; }
export interface TreeLayout { cards: Card[]; lines: { d: string; wed: boolean }[]; folds: Fold[]; w: number; h: number; }

interface Node { id: string; spouses: string[]; groups: { i: number; kids: Node[] }[]; total: number; own: number; kidsW: number; w: number; }

/** Places one family line: the oldest known couple with everyone who comes from them. */
export function layoutTree(g: FamilyGraph, rootId: string, folded: ReadonlySet<string>): TreeLayout {
    const seen = new Set<string>();
    const build = (id: string): Node => {
        const node: Node = { id, spouses: [], groups: [], total: 0, own: CW, kidsW: 0, w: CW };
        if (seen.has(id)) return node; // cousins who married: the second card has no children below it
        seen.add(id);
        node.spouses = g.spouses(id).map(s => s.p.id);
        const all = g.children(id);
        const kids = node.spouses.some(s => seen.has(s)) && all.some(c => seen.has(c.id)) ? [] : all;
        node.total = kids.length;
        node.spouses.forEach(s => seen.add(s));
        if (!folded.has(id)) {
            for (let i = -1; i < node.spouses.length; i++) {
                const mine = kids.filter(k => node.spouses.indexOf(k.father === id ? k.mother : k.father) === i);
                if (mine.length) node.groups.push({ i, kids: mine.map(k => build(k.id)) });
            }
        }
        node.own = CW + node.spouses.length * (CW + GAP);
        const placed = node.groups.flatMap(x => x.kids);
        node.kidsW = placed.reduce((s, k) => s + k.w, 0) + Math.max(0, placed.length - 1) * SIB;
        node.w = Math.max(node.own, node.kidsW);
        return node;
    };

    const out: TreeLayout = { cards: [], lines: [], folds: [], w: 0, h: 0 };
    const line = (d: string, wed = false): void => { out.lines.push({ d, wed }); };
    const place = (node: Node, x: number, y: number): number => {
        const left = x + (node.w - node.own) / 2;
        out.cards.push({ id: node.id, x: left, y, married: false });
        node.spouses.forEach((s, i) => {
            const sx = left + (i + 1) * (CW + GAP);
            out.cards.push({ id: s, x: sx, y, married: true });
            line(`M${sx - GAP} ${y + CH / 2}H${sx}`, true);
        });
        out.h = Math.max(out.h, y + CH);
        const dropX = (i: number): number => (i < 0 ? left + CW / 2 : left + (i + 1) * (CW + GAP) - GAP / 2);
        const dropY = (i: number): number => (i < 0 ? y + CH : y + CH / 2);
        let kx = x + (node.w - node.kidsW) / 2;
        node.groups.forEach((group, n) => {
            const from = dropX(group.i), bus = y + CH + 58 - n * 9;
            const xs = group.kids.map(k => {
                const at = place(k, kx, y + ROW);
                kx += k.w + SIB;
                return at;
            });
            line(`M${from} ${dropY(group.i)}V${bus}`);
            line(`M${Math.min(from, ...xs)} ${bus}H${Math.max(from, ...xs)}`);
            xs.forEach(cx => line(`M${cx} ${bus}V${y + ROW}`));
        });
        if (node.total) {
            const first = node.groups.length ? node.groups[0].i : node.spouses.length ? 0 : -1;
            const shut = folded.has(node.id);
            out.folds.push({ id: node.id, x: dropX(first), y: y + CH + 24, n: node.total, shut });
            if (shut) line(`M${dropX(first)} ${dropY(first)}V${y + CH + 14}`);
        }
        return left + CW / 2;
    };
    const root = build(rootId);
    place(root, 0, 0);
    out.w = root.w;
    return out;
}
