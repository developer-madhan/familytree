import { FamilyGraph } from './family-graph';
import { DateParts, plural } from './models';

export interface Upcoming { when: Date; days: number; title: string; note: string; date: DateParts; yearly: boolean; event?: string; }

const midnight = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const daysBetween = (a: Date, b: Date): number => Math.round((b.getTime() - a.getTime()) / 864e5);
export const dayWords = (n: number): string => (n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`);

/** 29 February falls on the 28th in other years. */
function next(month: number, day: number, today: Date): Date {
    for (let y = today.getFullYear(); ; y++) {
        const d = new Date(y, month - 1, Math.min(day, new Date(y, month, 0).getDate()));
        if (d >= today) return d;
    }
}

export function upcoming(g: FamilyGraph, now = new Date()): Upcoming[] {
    const today = midnight(now), out: Upcoming[] = [];
    const add = (date: DateParts | null, title: string, note: (years: number) => string, event?: string): void => {
        if (!date?.[1] || !date[2]) return;
        const when = next(date[1], date[2], today), years = when.getFullYear() - date[0];
        out.push({ when, days: daysBetween(today, when), title, note: date[0] && years > 0 ? note(years) : '', date, yearly: true, event });
    };
    for (const p of g.data.people) {
        if (p.gone) add(p.died, `${p.name}, remembrance day`, n => plural(n, 'year'));
        else add(p.born, `${p.name}'s birthday`, n => `Turns ${n}`);
    }
    for (const f of g.data.friends) add(f.born, `${f.name}'s birthday (${f.kind})`, n => `Turns ${n}`);
    for (const m of g.data.marriages) {
        const a = g.get(m.a)!, b = g.get(m.b)!;
        if (!a.gone && !b.gone) add(m.date, `${a.name} & ${b.name}, wedding anniversary`, n => plural(n, 'year'));
    }
    for (const e of g.data.events) {
        if (e.yearly) { add(e.date, e.title, () => '', e.id); continue; }
        const when = new Date(e.date[0], e.date[1] - 1, e.date[2]), days = daysBetween(today, when);
        if (days >= 0) out.push({ when, days, title: e.title, note: '', date: e.date, yearly: false, event: e.id });
    }
    return out.sort((a, b) => a.when.getTime() - b.when.getTime());
}

export function calendarFile(list: Upcoming[]): string {
    const pad = (n: number): string => String(n).padStart(2, '0');
    const ymd = (d: Date): string => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
    const text = (s: string): string => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
    const fold = (s: string): string => { // calendar lines may be at most 75 bytes
        let out = '', n = 0;
        for (const c of s) {
            const b = new TextEncoder().encode(c).length;
            if (n + b > 74) { out += '\r\n '; n = 1; }
            out += c;
            n += b;
        }
        return out;
    };
    const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Family Tree//EN', 'CALSCALE:GREGORIAN'];
    list.forEach((e, i) => {
        const start = e.yearly && e.date[1] === 2 && e.date[2] === 29 ? new Date(e.when.getFullYear(), 1, 28) : e.when;
        const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
        lines.push('BEGIN:VEVENT', `UID:${stamp}-${i}@family-tree`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd(start)}`, `DTEND;VALUE=DATE:${ymd(end)}`);
        if (e.yearly) lines.push('RRULE:FREQ=YEARLY');
        lines.push('SUMMARY:' + text(e.title), 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + text(e.title), 'TRIGGER:-P1D', 'END:VALARM', 'END:VEVENT');
    });
    return [...lines, 'END:VCALENDAR', ''].map(fold).join('\r\n');
}
