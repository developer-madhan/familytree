import { FamilyGraph } from './family-graph';

/** A card is an oval photo and a name plate. The sizes of the two are also in styles.css (.person). */
export const CW = 188, CH = 188;
const PLATE = 76, GAP = 48, SIB = 30, ROW = CH + 92;
/** How far below the cards the line to the children turns, and how round the corners are. */
const BUS = 56, BEND = 18;

/** flip: the photo goes below the name, as in the last generation. */
export interface Card { id: string; x: number; y: number; married: boolean; flip: boolean; }
/** card: the person who stays in place when it is pressed. line: it opens this whole family line instead of unfolding. */
export interface Fold { id: string; card: string; x: number; y: number; n: number; shut: boolean; line?: string; }
export interface TreeLayout { cards: Card[]; lines: string[]; folds: Fold[]; w: number; h: number; }

interface Node { id: string; spouses: string[]; /** Left edge of each spouse's card, from the person's own. */ at: number[]; groups: { i: number; kids: Node[] }[]; first: number; total: number; own: number;
    /** Left edge of the couple and of the children inside this block, the block's width, and the middle of the person's own card. */
    ownX: number; kidsX: number; w: number; mid: number; }

/** Middle of the person's card (-1), or of the gap in front of a spouse. */
const dropAt = (at: number[], i: number): number => (i < 0 ? CW / 2 : ((at[i - 1] ?? 0) + CW + at[i]) / 2);

/** The line between a couple. With children, the line from each of them curves down and they become one. */
function pair(from: number, to: number, y: number, kids: boolean): string {
    const at = (from + to) / 2;
    return kids ? `M${from} ${y}H${at - BEND}Q${at} ${y} ${at} ${y + BEND}Q${at} ${y} ${at + BEND} ${y}H${to}` : `M${from} ${y}H${to}`;
}

/** Parents above someone, and theirs above them. Positions are card middles, counted from the middle of the person below. */
interface Above { father: string; mother: string; /** Husband or wife of the only known parent. */ extra: string; gap: number; up: (Above | null)[];
    /** Left and right edge of each generation, the nearest first. */
    rows: [number, number][]; }

/** "both:" and a person: the parents with their children, and the families of both parents above them. */
export const BOTH = 'both:', SIBS = 'sibs:';
/** Who the view of both sides is drawn for: this person, or their spouse when only the spouse's parents are known. */
export function bothFor(g: FamilyGraph, id: string): string {
    const p = [g.get(id), ...g.spouses(id).map(s => s.p)].find(q => q && (q.father || q.mother));
    return p ? BOTH + p.id : '';
}

/** A line from a height to a point lower down, going sideways at "turn" with round corners. */
function bend(x1: number, y1: number, turn: number, x2: number, y2: number): string {
    const r = Math.min(BEND, Math.abs(x2 - x1) / 2), s = Math.sign(x2 - x1);
    return r < 1 ? `M${x1} ${y1}V${y2}` : `M${x1} ${y1}V${turn - r}Q${x1} ${turn} ${x1 + s * r} ${turn}H${x2 - s * r}Q${x2} ${turn} ${x2} ${turn + r}V${y2}`;
}

/** Places one family line: the oldest known couple with everyone who comes from them. With "both:" it places both sides of a person. */
export function layoutTree(g: FamilyGraph, rootId: string, folded: ReadonlySet<string>): TreeLayout {
    /** Generations in which someone has a spouse or children; in the others the photo goes below the name. */
    const seen = new Set<string>(), busy = new Set([0]);
    /** In the view of both sides: the wife who needs more room beside her husband, for the families above them. */
    let wide: { id: string; gap: number } | null = null;
    const build = (id: string, depth: number): Node => {
        const node: Node = { id, spouses: [], at: [], groups: [], first: -1, total: 0, own: CW, ownX: 0, kidsX: 0, w: CW, mid: CW / 2 };
        if (seen.has(id)) return node; // cousins who married: the second card has no children below it
        seen.add(id);
        node.spouses = g.spouses(id).map(s => s.p.id);
        const all = g.children(id);
        const kids = node.spouses.some(s => seen.has(s)) && all.some(c => seen.has(c.id)) ? [] : all;
        node.total = kids.length;
        node.at = node.spouses.map((_, i) => (i + 1) * (CW + GAP));
        if (!depth && wide && node.spouses.includes(wide.id)) {
            const i = node.spouses.indexOf(wide.id), more = Math.max(0, wide.gap - node.at[i]);
            node.at = node.at.map((x, n) => (n < i ? x : x + more));
        }
        node.spouses.forEach(s => seen.add(s));
        if (node.spouses.length || node.total) busy.add(depth);
        const groups = node.spouses.map((_, i) => i).concat(-1).sort((a, b) => a - b)
            .map(i => ({ i, mine: kids.filter(k => node.spouses.indexOf(k.father === id ? k.mother : k.father) === i) })).filter(x => x.mine.length);
        node.first = groups[0]?.i ?? -1;
        if (!folded.has(id)) node.groups = groups.map(({ i, mine }) => ({ i, kids: mine.map(k => build(k.id, depth + 1)) }));
        node.own = CW + (node.at[node.at.length - 1] ?? 0);
        // Children sit centred below the point their lines come from.
        const placed = node.groups.flatMap(x => x.kids);
        let kidsW = 0;
        const mids = placed.map(k => { const m = kidsW + k.mid; kidsW += k.w + SIB; return m; });
        if (placed.length) {
            kidsW -= SIB;
            const from = node.groups.length === 1 ? dropAt(node.at, node.first) : node.own / 2;
            const shift = from - (mids[0] + mids[mids.length - 1]) / 2;
            node.ownX = Math.max(0, -shift);
            node.kidsX = Math.max(0, shift);
        }
        node.w = Math.max(node.ownX + node.own, node.kidsX + kidsW);
        node.mid = node.ownX + CW / 2;
        return node;
    };

    /** How far down the page generation 0 is: below the families above it. */
    let top = 0;
    const out: TreeLayout = { cards: [], lines: [], folds: [], w: 0, h: 0 };
    const place = (node: Node, x: number, depth: number): number => {
        const left = x + node.ownX, y = top + depth * ROW, flip = !busy.has(depth), middle = y + CH - PLATE / 2;
        out.cards.push({ id: node.id, x: left, y, married: false, flip });
        const shut = folded.has(node.id) && !!node.total, hangs = shut ? [node.first] : node.groups.map(x => x.i);
        node.spouses.forEach((s, i) => {
            const sx = left + node.at[i];
            out.cards.push({ id: s, x: sx, y, married: true, flip });
            out.lines.push(pair(left + (node.at[i - 1] ?? 0) + CW, sx, middle, hangs.includes(i)));
        });
        out.h = Math.max(out.h, y + CH);
        const dropX = (i: number): number => left + dropAt(node.at, i);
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
            out.folds.push({ id: node.id, card: node.id, x: at, y: y + CH + 16, n: node.total, shut });
            if (shut) out.lines.push(`M${at} ${start(node.first)}V${y + CH + 10}`);
        }
        return left + CW / 2;
    };
    const me = rootId.startsWith(BOTH) ? g.get(rootId.slice(BOTH.length)) : null;
    const head = g.get(me?.father || me?.mother || ''), wife = me?.father ? g.get(me.mother) : undefined;
    if (!me || !head) {
        const root = build(rootId, 0);
        place(root, 0, 0);
        out.w = root.w;
        return out;
    }

    /* Both sides. Generation 0 is the two parents. */
    const drawn = new Set<string>();
    /** Least distance between two people so that the families above them stay apart. */
    const apart = (a: Above | null, b: Above | null): number =>
        Math.max(CW + GAP, ...(a?.rows ?? []).map((r, i) => (b?.rows[i] ? r[1] - b.rows[i][0] + GAP : 0)));
    const above = (id: string): Above | null => {
        const p = g.get(id)!;
        if (drawn.has(id) || (!p.father && !p.mother)) return null;
        drawn.add(id);
        const extra = p.father && p.mother ? '' : g.spouses(p.father || p.mother)[0]?.p.id ?? '';
        const two = !!(p.father && p.mother), up = two ? [above(p.father), above(p.mother)] : [above(p.father || p.mother)];
        const gap = two ? apart(up[0], up[1]) : CW + GAP;
        // One known parent stands straight above the child, two stand on either side.
        const mids = two ? [-gap / 2, gap / 2] : [0];
        const rows: [number, number][] = [[mids[0] - CW / 2, (extra ? gap : mids[mids.length - 1]) + CW / 2]];
        up.forEach((a, n) => a?.rows.forEach(([l, r], i) => {
            const now = rows[i + 1] ?? [Infinity, -Infinity];
            rows[i + 1] = [Math.min(now[0], l + mids[n]), Math.max(now[1], r + mids[n])];
        }));
        return { father: p.father, mother: p.mother, extra, gap, up, rows };
    };
    const ups = [above(head.id), wife ? above(wife.id) : null];
    wide = wife ? { id: wife.id, gap: apart(ups[0], ups[1]) } : null;
    const base = build(head.id, 0);
    /** Brothers and sisters of the father go to his left, those of the mother to her right, each with their own family. */
    const sibs = [head, wife].map(p => (p && folded.has(SIBS + p.id) ? g.siblings(p).filter(s => !seen.has(s.id)).map(s => build(s.id, 0)) : []));
    const width = (l: Node[]): number => l.reduce((n, k) => n + k.w + SIB, 0);
    const mids = [base.mid, wife ? base.ownX + base.at[base.spouses.indexOf(wife.id)] + CW / 2 : 0];
    const edges = ups.flatMap((a, i) => a?.rows.map(([l, r]) => [l + mids[i], r + mids[i]]) ?? []);
    const from = Math.min(-width(sibs[0]), ...edges.map(e => e[0])), to = Math.max(base.w + width(sibs[1]), ...edges.map(e => e[1]));
    top = Math.max(...ups.map(a => a?.rows.length ?? 0)) * ROW;
    out.w = to - from;
    place(base, -from, 0);
    const sibMids = sibs.map((list, i) => {
        let x = (i ? base.w + SIB : -width(list)) - from;
        return list.map(k => { const mid = place(k, x, 0); x += k.w + SIB; return { id: k.id, mid }; });
    });

    /** Draws the parents of someone whose card has its middle at x and its top at y. */
    const raise = (id: string, a: Above, x: number, y: number, brothers: { id: string; mid: number }[] | null): void => {
        const cy = y - ROW, middle = cy + CH - PLATE / 2, two = !!(a.father && a.mother), first = a.father || a.mother;
        const fx = two ? x - a.gap / 2 : x, second = two ? a.mother : a.extra, start = two ? middle + BEND : cy + CH;
        const card = (who: string, mid: number, married: boolean): void => { out.cards.push({ id: who, x: mid - CW / 2, y: cy, married, flip: false }); };
        card(first, fx, false);
        if (second) {
            card(second, fx + a.gap, true);
            out.lines.push(pair(fx + CW / 2, fx + a.gap - CW / 2, middle, two));
        }
        out.lines.push(`M${x} ${start}V${y}`);
        const p = g.get(id)!;
        for (const b of brothers ?? []) {
            const q = g.get(b.id)!, full = q.father === p.father && q.mother === p.mother;
            // A half brother or sister hangs from the parent they share.
            const own = q.father && q.father === p.father ? fx : two ? fx + a.gap : fx;
            out.lines.push(full ? bend(x, start, cy + CH + BUS, b.mid, y) : bend(own, cy + CH, cy + CH + BUS - 9, b.mid, y));
        }
        const n = g.siblings(p).length;
        if (n) out.folds.push({ id: SIBS + id, card: id, x, y: cy + CH + 16, n, shut: !brothers?.length, ...(brothers ? {} : { line: g.topOf(id) }) });
        if (a.up[0]) raise(first, a.up[0], fx, cy, null);
        if (a.up[1]) raise(a.mother, a.up[1], fx + a.gap, cy, null);
    };
    [head, wife].forEach((p, i) => { const a = ups[i]; if (p && a) raise(p.id, a, mids[i] - from, top, sibMids[i]); });
    return out;
}
