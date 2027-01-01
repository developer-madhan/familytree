/** English and Tamil names. People store the place in the list, from 1; 0 means not added. */
export type Named = readonly [en: string, ta: string];

export const RASIS: readonly Named[] = [
    ['Mesham', 'மேஷம்'], ['Rishabam', 'ரிஷபம்'], ['Mithunam', 'மிதுனம்'], ['Kadagam', 'கடகம்'], ['Simmam', 'சிம்மம்'], ['Kanni', 'கன்னி'],
    ['Thulam', 'துலாம்'], ['Viruchigam', 'விருச்சிகம்'], ['Dhanusu', 'தனுசு'], ['Magaram', 'மகரம்'], ['Kumbam', 'கும்பம்'], ['Meenam', 'மீனம்'],
];
export const NAKSHATRAMS: readonly Named[] = [
    ['Ashwini', 'அஸ்வினி'], ['Bharani', 'பரணி'], ['Karthigai', 'கார்த்திகை'], ['Rohini', 'ரோகிணி'], ['Mirugasirisham', 'மிருகசீரிஷம்'], ['Thiruvathirai', 'திருவாதிரை'],
    ['Punarpoosam', 'புனர்பூசம்'], ['Poosam', 'பூசம்'], ['Ayilyam', 'ஆயில்யம்'], ['Magam', 'மகம்'], ['Pooram', 'பூரம்'], ['Uthiram', 'உத்திரம்'],
    ['Hastham', 'ஹஸ்தம்'], ['Chithirai', 'சித்திரை'], ['Swathi', 'சுவாதி'], ['Visakam', 'விசாகம்'], ['Anusham', 'அனுஷம்'], ['Kettai', 'கேட்டை'],
    ['Moolam', 'மூலம்'], ['Pooradam', 'பூராடம்'], ['Uthiradam', 'உத்திராடம்'], ['Thiruvonam', 'திருவோணம்'], ['Avittam', 'அவிட்டம்'], ['Sadayam', 'சதயம்'],
    ['Poorattathi', 'பூரட்டாதி'], ['Uthirattathi', 'உத்திரட்டாதி'], ['Revathi', 'ரேவதி'],
];

/** The one or two rasis a nakshatram falls in. Each has 4 quarters (padams) and each rasi holds 9 of them. */
export function rasisOf(nakshatram: number): number[] {
    const first = Math.floor((nakshatram - 1) * 4 / 9) + 1, last = Math.floor((nakshatram * 4 - 1) / 9) + 1;
    return first === last ? [first] : [first, last];
}
