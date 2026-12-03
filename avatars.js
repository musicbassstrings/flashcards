'use strict';
/* Profile pictures: 25 original 15th–17th-century European subjects × 4 bright color schemes = 100.
   An avatar id looks like "cow-2" (subject "cow", scheme 2). */

const AV_PALETTES = [
  { name: 'Sky blue', bg: '#5DADE2', ring: '#FFFFFF', main: '#F6C343', accent: '#E8545A', dark: '#2F7FB8', gem: '#E8545A' },
  { name: 'Sunshine', bg: '#F6B93B', ring: '#FFFFFF', main: '#3A5BA0', accent: '#E8545A', dark: '#C98410', gem: '#3A5BA0' },
  { name: 'Meadow green', bg: '#4CB782', ring: '#FFFFFF', main: '#F6C343', accent: '#FFFFFF', dark: '#2E8B5E', gem: '#E8545A' },
  { name: 'Coral', bg: '#F07167', ring: '#FFF1C9', main: '#FFD45E', accent: '#FFFFFF', dark: '#C2453A', gem: '#3A5BA0' },
];

const AV_INK = '#2A1D14', AV_METAL = '#C9D0DA', AV_METAL2 = '#8C95A3', AV_SKIN = '#F5CDA4',
  AV_GOLD = '#F2B935', AV_WOOD = '#7A5536';
const AV_S = `stroke="${AV_INK}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"`;
const avFace = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${AV_SKIN}" ${AV_S}/>` +
  `<circle cx="${cx - r * 0.38}" cy="${cy - r * 0.05}" r="1.2" fill="${AV_INK}"/><circle cx="${cx + r * 0.38}" cy="${cy - r * 0.05}" r="1.2" fill="${AV_INK}"/>` +
  `<path d="M${cx - r * 0.35} ${cy + r * 0.38} Q${cx} ${cy + r * 0.62} ${cx + r * 0.35} ${cy + r * 0.38}" fill="none" ${AV_S} stroke-width="1.4"/>`;
// A shaggy outline: n tufts around an ellipse, poking out by amp.
function avFuzz(cx, cy, rx, ry, n, amp) {
  let d = '';
  for (let k = 0; k <= n; k++) {
    const a = (k / n) * Math.PI * 2, b = ((k + 0.5) / n) * Math.PI * 2;
    const x = cx + rx * Math.cos(a), y = cy + ry * Math.sin(a);
    const tx = cx + rx * (1 + amp) * Math.cos(b), ty = cy + ry * (1 + amp) * Math.sin(b);
    const nx = cx + rx * Math.cos((k + 1) / n * Math.PI * 2), ny = cy + ry * Math.sin((k + 1) / n * Math.PI * 2);
    d += (k ? '' : `M${x.toFixed(1)} ${y.toFixed(1)} `) + (k < n ? `Q${tx.toFixed(1)} ${ty.toFixed(1)} ${nx.toFixed(1)} ${ny.toFixed(1)} ` : '');
  }
  return d + 'Z';
}

// Each subject draws inside a 64×64 box; p is the palette.
const AV_SUBJECTS = [
  { id: 'knight', name: 'Knight', draw: p => `
    <path d="M28 12 Q32 5 36 12" fill="${p.main}" ${AV_S}/>
    <path d="M19 23 Q19 12 32 12 Q45 12 45 23 L45 46 Q45 51 40 51 L24 51 Q19 51 19 46 Z" fill="${AV_METAL}" ${AV_S}/>
    <path d="M32 12 V51" stroke="${AV_METAL2}" stroke-width="1.4"/>
    <path d="M21.5 28 H42.5" stroke="${AV_INK}" stroke-width="3.2" stroke-linecap="round"/>
    <circle cx="37" cy="38" r="1.1" fill="${AV_INK}"/><circle cx="40" cy="38" r="1.1" fill="${AV_INK}"/><circle cx="37" cy="42" r="1.1" fill="${AV_INK}"/><circle cx="40" cy="42" r="1.1" fill="${AV_INK}"/>
    <path d="M22 46 H42" stroke="${p.main}" stroke-width="2.2"/>` },
  { id: 'helm', name: 'Plumed helm', draw: p => `
    <path d="M30 16 Q26 4 40 6 Q50 8 52 20 Q46 12 38 14 Z" fill="${p.main}" ${AV_S}/>
    <path d="M18 34 Q18 16 32 15 Q46 16 46 34 L46 44 Q46 52 32 52 Q18 52 18 44 Z" fill="${AV_METAL}" ${AV_S}/>
    <path d="M20 33 Q32 26 44 33 L44 38 Q32 32 20 38 Z" fill="${AV_METAL2}" ${AV_S}/>
    <path d="M23 35.5 H41" stroke="${AV_INK}" stroke-width="2"/>
    <path d="M32 38 V51" stroke="${AV_METAL2}" stroke-width="1.4"/>` },
  { id: 'princess', name: 'Princess', draw: p => `
    <path d="M47 7 Q58 26 47 47" fill="none" stroke="${p.accent}" stroke-width="2.4" opacity=".95"/>
    <path d="M20 56 Q32 45 44 56 Z" fill="${p.main}" ${AV_S}/>
    <path d="M23 38 Q22 52 27 52 M41 38 Q42 52 37 52" fill="none" stroke="#7A4B2A" stroke-width="3"/>
    ${avFace(32, 39, 9.5)}
    <path d="M21.5 33 L42.5 31 L48 6 Z" fill="${p.main}" ${AV_S}/>
    <path d="M22 33 L42.5 31" stroke="${p.accent}" stroke-width="2.4"/>` },
  { id: 'scholar', name: 'Scholar', draw: () => `
    <path d="M11 60 Q13 44 32 42 Q51 44 53 60 Z" fill="#2B2B33" ${AV_S}/>
    <path d="M24 43.5 Q20 52 23 60 L28 60 Q27 51 30 44 Z M40 43.5 Q44 52 41 60 L36 60 Q37 51 34 44 Z" fill="#9A6A3E" ${AV_S}/>
    <path d="M28.5 44 L32 48 L35.5 44" fill="none" stroke="#F4F1E8" stroke-width="2.6"/>
    <path d="M22 33 Q21 26 24 23 M42 33 Q43 26 40 23" fill="none" stroke="#7A5536" stroke-width="3.2"/>
    ${avFace(32, 32, 10)}
    <circle cx="28.2" cy="31.5" r="3.3" fill="#FFFFFF" fill-opacity=".25" stroke="${AV_INK}" stroke-width="1.3"/>
    <circle cx="35.8" cy="31.5" r="3.3" fill="#FFFFFF" fill-opacity=".25" stroke="${AV_INK}" stroke-width="1.3"/>
    <path d="M31.5 31 Q32 30.2 32.5 31" fill="none" stroke="${AV_INK}" stroke-width="1.2"/>
    <path d="M18 25 Q18 13 32 13 Q46 13 46 25 Q32 20.5 18 25 Z" fill="#1E1E24" ${AV_S}/>
    <path d="M19 24.5 Q32 20 45 24.5" fill="none" stroke="#3A3A44" stroke-width="1.4"/>` },
  { id: 'roundhead', name: 'Roundhead soldier', draw: p => `
    <path d="M11 60 Q13 45 32 43 Q51 45 53 60 Z" fill="#C8A165" ${AV_S}/>
    <path d="M18 53 L44 60" stroke="#E07B26" stroke-width="4"/>
    <path d="M23 46 L32 53 L41 46 L32 43 Z" fill="#F4F1E8" ${AV_S}/>
    ${avFace(32, 34, 9)}
    <path d="M20 31 Q15 39 16.5 47 L21.5 45 Q20.5 38 23.5 32 Z M44 31 Q49 39 47.5 47 L42.5 45 Q43.5 38 40.5 32 Z" fill="${AV_METAL}" ${AV_S}/>
    <path d="M17.5 39 L21.5 38.5 M16.8 43 L21 42" stroke="${AV_METAL2}" stroke-width="1.2"/>
    <path d="M46.5 39 L42.5 38.5 M47.2 43 L43 42" stroke="${AV_METAL2}" stroke-width="1.2"/>
    <path d="M20 30 Q20 13 32 13 Q44 13 44 30 Z" fill="${AV_METAL}" ${AV_S}/>
    <path d="M32 13 V30" stroke="${AV_METAL2}" stroke-width="1.6"/>
    <path d="M18 30 H46 L48 33.5 H16 Z" fill="${AV_METAL2}" ${AV_S}/>
    <path d="M28 34 V44 M32 34 V45 M36 34 V44" stroke="${AV_METAL2}" stroke-width="1.8"/>
    <circle cx="32" cy="12.5" r="1.8" fill="${p.main}" ${AV_S} stroke-width="1"/>` },
  { id: 'monk', name: 'Monk', draw: p => `
    <path d="M16 56 Q14 34 20 24 Q32 8 44 24 Q50 34 48 56 Z" fill="#6B4A2E" ${AV_S}/>
    <path d="M22 30 Q32 18 42 30 L42 42 Q32 52 22 42 Z" fill="#3E2A1A"/>
    ${avFace(32, 36, 8.5)}
    <path d="M28 56 L32 48 L36 56" fill="none" stroke="${p.main}" stroke-width="2"/>` },
  { id: 'cow', name: 'Highland cow', draw: () => `
    <path d="M20 26 Q8 25 6 12 Q13 21 21 21.5" fill="#F1E6C8" ${AV_S}/>
    <path d="M44 26 Q56 25 58 12 Q51 21 43 21.5" fill="#F1E6C8" ${AV_S}/>
    <path d="${avFuzz(16.5, 33, 5, 3, 8, 0.45)}" fill="#B65F25" ${AV_S} stroke-width="1.3"/>
    <path d="${avFuzz(47.5, 33, 5, 3, 8, 0.45)}" fill="#B65F25" ${AV_S} stroke-width="1.3"/>
    <path d="${avFuzz(32, 38, 15, 17, 34, 0.24)}" fill="#C8702E" ${AV_S} stroke-width="1.3"/>
    <path d="M19 38 q-2 4 0 8 M45 38 q2 4 0 8 M22 46 q-1 4 1 7 M42 46 q1 4 -1 7 M27 52 q0 3 2 5 M37 52 q0 3 -2 5" fill="none" stroke="#9A4C1C" stroke-width="1.5"/>
    <path d="M20 40 q-1 3 1 6 M44 40 q1 3 -1 6" fill="none" stroke="#E8964E" stroke-width="1.3"/>
    <path d="${avFuzz(32, 25, 15, 11, 26, 0.32)}" fill="#A9531F" ${AV_S} stroke-width="1.3"/>
    <path d="M17.5 27 Q19 37 21 42 Q21.5 35 23.5 31 Q24 40 26.5 45 Q27 37 29 33 Q29.5 41 32 46 Q34.5 41 35 33 Q37 37 37.5 45 Q40 40 40.5 31 Q42.5 35 43 42 Q45 37 46.5 27 Z" fill="#A9531F" ${AV_S} stroke-width="1.3"/>
    <path d="M21 20 q-1 6 1 12 q1 4 -1 8 M25.5 17 q-2 7 0 13 q1.5 5 -0.5 10 M30 16 q-1 8 1 14 q1 5 -1 10 M34 16 q1 8 -1 14 q-1 5 1 10 M38.5 17 q2 7 0 13 q-1.5 5 0.5 10 M43 20 q1 6 -1 12 q-1 4 1 8" fill="none" stroke="#E08A45" stroke-width="1.2"/>
    <path d="M23 24 q1 5 -1 9 M28 22 q1 6 -1 11 M36 22 q-1 6 1 11 M41 24 q-1 5 1 9" fill="none" stroke="#7E3A12" stroke-width="1.1"/>
    <ellipse cx="32" cy="50" rx="7.5" ry="4.8" fill="#E7A27B" ${AV_S}/>
    <circle cx="29" cy="50" r="1.2" fill="${AV_INK}"/><circle cx="35" cy="50" r="1.2" fill="${AV_INK}"/>` },
  { id: 'warhorse', name: 'Armored horse', draw: p => `
    <path d="M37 13 Q40 1 51 5 Q44 7 41 14" fill="${p.main}" ${AV_S}/>
    <path d="M49 58 V40 Q49 24 40 16 L38 8 L33 15 Q24 17 17 26 L10 36 Q8 42 13 44 Q18 46 22 42 L25 40 Q30 42 31 49 L31 58 Z" fill="#7A5536" ${AV_S}/>
    <path d="M38 8 L36 2 L33 15" fill="#6B4423" ${AV_S}/>
    <path d="M41 17 Q49 26 48.5 42" fill="none" stroke="#3E2A1A" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M34 15 Q25 17 18 26 L11.5 35.5 Q14.5 38.5 18 37 L25 28 Q31 21 38 19 Z" fill="${AV_METAL}" ${AV_S}/>
    <path d="M29 20 L27 24" stroke="${AV_METAL2}" stroke-width="1.6"/>
    <circle cx="31.5" cy="25" r="2" fill="${AV_INK}"/><circle cx="32.1" cy="24.4" r=".6" fill="#fff"/>
    <circle cx="13.5" cy="40" r="1.1" fill="${AV_INK}"/>
    <path d="M31 47 Q40 43 49 44 L51 59 L29 59 Z" fill="${p.main}" ${AV_S}/>
    <path d="M31 50 Q40 47 49.5 48" fill="none" stroke="${p.accent}" stroke-width="2"/>` },
  { id: 'horseface', name: 'Armored horse face', draw: p => `
    <path d="M32 11 Q27 3 31 0 Q38 2 34 11" fill="${p.main}" ${AV_S}/>
    <path d="M22 15 L18 4 L27 11 Z M42 15 L46 4 L37 11 Z" fill="#7A5536" ${AV_S}/>
    <path d="M20 17 Q32 6 44 17 L41.5 44 Q40.5 58 32 58 Q23.5 58 22.5 44 Z" fill="#7A5536" ${AV_S}/>
    <path d="M23.5 16 Q32 9 40.5 16 L37.5 41 Q32 45 26.5 41 Z" fill="${AV_METAL}" ${AV_S}/>
    <path d="M32 12 V42" stroke="${AV_METAL2}" stroke-width="1.4"/>
    <path d="M19 21 Q24 17 27 23 Q24.5 28.5 19.5 26 Z M45 21 Q40 17 37 23 Q39.5 28.5 44.5 26 Z" fill="${AV_METAL}" ${AV_S}/>
    <circle cx="22.5" cy="23.5" r="1.6" fill="${AV_INK}"/><circle cx="41.5" cy="23.5" r="1.6" fill="${AV_INK}"/>
    <circle cx="32" cy="22" r="3" fill="${AV_GOLD}" ${AV_S} stroke-width="1.2"/>
    <path d="M21 16.5 Q32 11 43 16.5" fill="none" stroke="${p.main}" stroke-width="2.4"/>
    <ellipse cx="32" cy="51" rx="8" ry="5.5" fill="#6B4423" ${AV_S}/>
    <circle cx="28.8" cy="51" r="1.3" fill="${AV_INK}"/><circle cx="35.2" cy="51" r="1.3" fill="${AV_INK}"/>` },
  { id: 'sheep', name: 'Sheep', draw: () => `
    <path d="M22 44 V52 M28 45 V53 M37 45 V53 M43 44 V52" stroke="${AV_INK}" stroke-width="2.6"/>
    <path d="M16 38 Q12 30 19 27 Q20 19 28 21 Q32 15 38 20 Q46 18 46 26 Q52 30 48 38 Q50 46 42 46 Q36 50 30 46 Q22 49 20 44 Q13 44 16 38 Z" fill="#FBF8F1" ${AV_S}/>
    <ellipse cx="48" cy="32" rx="6" ry="7.5" fill="#3A2E28" ${AV_S}/>
    <path d="M42 27 Q38 25 39 30 M54 27 Q58 25 57 30" fill="#3A2E28" ${AV_S}/>
    <circle cx="46" cy="31" r="1.1" fill="#fff"/><circle cx="50.5" cy="31" r="1.1" fill="#fff"/>` },
  { id: 'falcon', name: 'Falcon', draw: p => `
    <path d="M14 48 H50" stroke="${AV_WOOD}" stroke-width="4" stroke-linecap="round"/>
    <path d="M31 47 L27.5 58 L32 54.5 L36 58 L35 47" fill="#6B4E33" ${AV_S}/>
    <path d="M30 48 Q26.5 37 28.5 27 Q30 17 36 15 Q42 15 42.5 22 Q43 30 39.5 40 Q37.5 46 35 48 Z" fill="#8A6A4A" ${AV_S}/>
    <path d="M30.5 27 Q32 40 36.5 46" fill="none" stroke="#5A3E25" stroke-width="1.4"/>
    <path d="M33.5 30 L35.5 31.5 M32.5 35 L34.5 36.5 M37.5 32 L39 33.5" stroke="#F1E6C8" stroke-width="1.1"/>
    <path d="M41.5 18 L48 20.5 Q45 24 42 23" fill="${AV_GOLD}" ${AV_S}/>
    <circle cx="38" cy="19" r="2" fill="${AV_INK}"/><circle cx="38.6" cy="18.4" r=".6" fill="#fff"/>
    <path d="M37.5 21.5 Q36 25 37.5 27" fill="none" stroke="#3E2A1A" stroke-width="1.6"/>
    <path d="M31.5 46 V49 M35.5 46 V49" stroke="${p.main}" stroke-width="2"/>` },
  { id: 'castle', name: 'Castle', draw: p => `
    <path d="M12 52 V30 H16 V27 H19 V30 H22 V27 H25 V30 H27 V52 Z" fill="#E2D3B8" ${AV_S}/>
    <path d="M37 52 V30 H39 V27 H42 V30 H45 V27 H48 V30 H52 V52 Z" fill="#E2D3B8" ${AV_S}/>
    <path d="M24 52 V22 H27 V19 H30 V22 H34 V19 H37 V22 H40 V52 Z" fill="#EEE2CB" ${AV_S}/>
    <path d="M32 19 V8" ${AV_S}/><path d="M32 8 L42 10.5 L32 13 Z" fill="${p.main}" ${AV_S} stroke-width="1.2"/>
    <path d="M28 52 V44 Q32 38 36 44 V52 Z" fill="#5A3E25" ${AV_S}/>
    <path d="M17.5 36 V40 M46.5 36 V40 M32 28 V32" stroke="${AV_INK}" stroke-width="2"/>` },
  { id: 'tower', name: 'Tower', draw: p => `
    <path d="M32 12 V4" ${AV_S}/><path d="M32 4 L43 6.5 L32 9 Z" fill="${p.accent}" ${AV_S} stroke-width="1.2"/>
    <path d="M20 26 L32 12 L44 26 Z" fill="${p.main}" ${AV_S}/>
    <path d="M22 26 H42 V54 H22 Z" fill="#E2D3B8" ${AV_S}/>
    <path d="M22 34 H42 M22 42 H42 M27 26 V34 M37 34 V42 M30 42 V54" stroke="#B5A386" stroke-width="1.1"/>
    <path d="M29 54 V47 Q32 43 35 47 V54 Z" fill="#5A3E25" ${AV_S}/>
    <path d="M30 30 H34 V35 H30 Z" fill="#5A3E25"/>` },
  { id: 'arms', name: 'Coat of arms', draw: p => `
    <path d="M17 13 H47 V31 Q47 46 32 55 Q17 46 17 31 Z" fill="${p.accent}" ${AV_S}/>
    <path d="M17 13 H32 V33 H17 Z" fill="${p.main}"/>
    <path d="M32 33 H47 Q46 46 32 55 Z" fill="${p.main}"/>
    <path d="M17 13 H47 V31 Q47 46 32 55 Q17 46 17 31 Z" fill="none" ${AV_S}/>
    <path d="M32 13 V55 M17 33 H47" stroke="${AV_INK}" stroke-width="1.4"/>
    <circle cx="24.5" cy="23" r="3" fill="${p.dark}"/><circle cx="39.5" cy="43" r="3" fill="${p.dark}"/>` },
  { id: 'shield', name: 'Shield', draw: p => `
    <path d="M16 12 H48 V30 Q48 46 32 56 Q16 46 16 30 Z" fill="${p.main}" ${AV_S}/>
    <path d="M29 12 H35 V30 H48 V36 H35 Q33 50 32 56 Q31 50 29 36 H16.5 V30 H29 Z" fill="${p.accent === '#FFFFFF' ? p.dark : p.accent}"/>
    <path d="M16 12 H48 V30 Q48 46 32 56 Q16 46 16 30 Z" fill="none" ${AV_S}/>` },
  { id: 'fleur', name: 'Fleur-de-lis', draw: p => `
    <path d="M32 9 Q40 18 36 34 L28 34 Q24 18 32 9 Z" fill="${p.main}" ${AV_S}/>
    <path d="M27 34 Q20 18 11 25 Q9 32 16 33 Q14 28 18 27 Q22 28 24 35 Z" fill="${p.main}" ${AV_S}/>
    <path d="M37 34 Q44 18 53 25 Q55 32 48 33 Q50 28 46 27 Q42 28 40 35 Z" fill="${p.main}" ${AV_S}/>
    <path d="M20 34 H44 V39 H20 Z" fill="${p.main}" ${AV_S}/>
    <path d="M29 39 Q28 48 24 54 H40 Q36 48 35 39 Z" fill="${p.main}" ${AV_S}/>` },
  { id: 'banner', name: 'Banner', draw: p => `
    <path d="M18 56 V9" stroke="${AV_WOOD}" stroke-width="3.6" stroke-linecap="round"/>
    <circle cx="18" cy="8" r="2.6" fill="${AV_GOLD}" ${AV_S} stroke-width="1.2"/>
    <path d="M20 12 H50 L43 23 L50 34 H20 Z" fill="${p.main}" ${AV_S}/>
    <path d="M20 18 H44 M20 28 H44" stroke="${p.accent === '#FFFFFF' ? p.dark : p.accent}" stroke-width="2"/>
    <circle cx="31" cy="23" r="4" fill="${p.accent === '#FFFFFF' ? p.dark : p.accent}"/>` },
  { id: 'swords', name: 'Crossed swords', draw: () => `
    <path d="M15 13 L42 40 M49 13 L22 40" stroke="${AV_METAL}" stroke-width="5" stroke-linecap="round"/>
    <path d="M15 13 L42 40 M49 13 L22 40" stroke="${AV_INK}" stroke-width="1.2" opacity=".5"/>
    <path d="M37 45 L47 35 M27 45 L17 35" stroke="${AV_GOLD}" stroke-width="4" stroke-linecap="round"/>
    <path d="M44 42 L51 49 M20 42 L13 49" stroke="#6B4423" stroke-width="4" stroke-linecap="round"/>
    <circle cx="52" cy="50" r="3" fill="${AV_GOLD}" ${AV_S} stroke-width="1.2"/><circle cx="12" cy="50" r="3" fill="${AV_GOLD}" ${AV_S} stroke-width="1.2"/>` },
  { id: 'daneaxe', name: 'Dane axe', draw: p => `
    <path d="M18 56 L44 12" stroke="${AV_WOOD}" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M18 56 L44 12" stroke="${AV_INK}" stroke-width="1" opacity=".45"/>
    <path d="M40 14 Q50 8 56 18 Q58 28 50 34 Q48 26 41 22 Z" fill="${AV_METAL}" ${AV_S}/>
    <path d="M50 34 Q55 26 52 18" fill="none" stroke="${AV_METAL2}" stroke-width="1.4"/>
    <path d="M24 44 L29 47 M21 49 L26 52" stroke="${p.main}" stroke-width="2.4"/>` },
  { id: 'longbow', name: 'Longbow', draw: p => `
    <path d="M44 8 Q12 14 18 56" fill="none" stroke="${AV_WOOD}" stroke-width="4" stroke-linecap="round"/>
    <path d="M44 8 L18 56" stroke="#F4EEDD" stroke-width="1.1"/>
    <path d="M44 33 L11 20" stroke="#6B4423" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M8 18.8 L15.5 18.3 L13 24.6 Z" fill="${AV_METAL}" ${AV_S} stroke-width="1.2"/>
    <path d="M44 33 L46.5 28.5 M44 33 L48.5 34.5 M40.5 31.6 L43 27.1 M40.5 31.6 L45 33.1" stroke="${p.main === '#3A5BA0' ? '#E8545A' : p.main}" stroke-width="2.2"/>` },
  { id: 'crown', name: 'Crown', draw: p => `
    <path d="M13 44 L11 18 L22 30 L32 12 L42 30 L53 18 L51 44 Z" fill="${AV_GOLD}" ${AV_S}/>
    <path d="M13 44 H51 V51 H13 Z" fill="#D99A22" ${AV_S}/>
    <circle cx="11" cy="18" r="2.4" fill="${AV_GOLD}" ${AV_S} stroke-width="1.2"/><circle cx="32" cy="12" r="2.4" fill="${AV_GOLD}" ${AV_S} stroke-width="1.2"/><circle cx="53" cy="18" r="2.4" fill="${AV_GOLD}" ${AV_S} stroke-width="1.2"/>
    <circle cx="22" cy="47.5" r="2" fill="${p.gem}"/><circle cx="32" cy="47.5" r="2" fill="#2E9E6A"/><circle cx="42" cy="47.5" r="2" fill="${p.gem}"/>` },
  { id: 'goblet', name: 'Goblet', draw: p => `
    <path d="M18 12 H46 Q46 34 32 36 Q18 34 18 12 Z" fill="${AV_GOLD}" ${AV_S}/>
    <path d="M20 16 H44" stroke="#D99A22" stroke-width="1.6"/>
    <path d="M30 36 H34 V46 H30 Z" fill="#D99A22" ${AV_S}/>
    <path d="M21 54 Q21 46 32 46 Q43 46 43 54 Z" fill="${AV_GOLD}" ${AV_S}/>
    <circle cx="32" cy="25" r="3.4" fill="${p.gem}" ${AV_S} stroke-width="1.2"/>` },
  { id: 'lute', name: 'Lute', draw: p => `
    <path d="M40 22 L50 10 L55 13 L46 25" fill="${AV_WOOD}" ${AV_S}/>
    <path d="M51 9 L56 7 M53 12 L58 10" stroke="${AV_INK}" stroke-width="1.6"/>
    <path d="M44 22 Q50 34 40 46 Q30 56 18 50 Q10 42 18 32 Q28 18 44 22 Z" fill="#D9984A" ${AV_S}/>
    <circle cx="31" cy="36" r="5" fill="#5A3A1C" ${AV_S} stroke-width="1.2"/>
    <path d="M31 31 V41 M26 36 H36" stroke="${p.main}" stroke-width="1"/>
    <path d="M18 45 L23 48" stroke="${AV_INK}" stroke-width="2.4"/>
    <path d="M22 44 L46 23" stroke="#F4ECD8" stroke-width=".8" opacity=".9"/>` },
  { id: 'book', name: 'Illuminated book', draw: p => `
    <path d="M32 18 Q22 12 10 15 V49 Q22 46 32 52 Q42 46 54 49 V15 Q42 12 32 18 Z" fill="#FBF6EA" ${AV_S}/>
    <path d="M32 18 V52" stroke="${AV_INK}" stroke-width="1.4"/>
    <rect x="14" y="20" width="8" height="8" fill="${p.dark}" stroke="${AV_GOLD}" stroke-width="1.2"/>
    <path d="M16 26 V22 H20" fill="none" stroke="${AV_GOLD}" stroke-width="1.6"/>
    <path d="M24 22 H29 M24 26 H29 M14 31 H29 M14 35 H29 M14 39 H27 M36 20 H50 M36 24 H50 M36 28 H50 M36 32 H47" stroke="#9C8B70" stroke-width="1.2"/>
    <circle cx="43" cy="40" r="4" fill="#E8545A" ${AV_S} stroke-width="1.1"/><path d="M43 37 V43 M40 40 H46" stroke="${AV_GOLD}" stroke-width="1.2"/>` },
  { id: 'ship', name: 'Sailing ship', draw: p => `
    <path d="M26 42 V12 M40 42 V16" stroke="${AV_WOOD}" stroke-width="2.4"/>
    <path d="M18 16 Q26 22 34 16 L34 34 Q26 38 18 34 Z" fill="#FBF6EA" ${AV_S}/>
    <path d="M26 20 V32 M21 26 H31" stroke="#E8545A" stroke-width="2.2"/>
    <path d="M34 20 Q40 25 46 20 L46 36 Q40 39 34 36 Z" fill="#FBF6EA" ${AV_S}/>
    <path d="M26 12 L34 9 L26 7 Z" fill="${p.main}" ${AV_S} stroke-width="1"/>
    <path d="M10 42 H54 L49 50 Q32 54 15 50 Z" fill="#8A5F3A" ${AV_S}/>
    <path d="M44 42 V37 H52 L54 42" fill="#8A5F3A" ${AV_S}/>
    <path d="M8 55 Q14 51 20 55 Q26 59 32 55 Q38 51 44 55 Q50 59 56 55" fill="none" stroke="#FFFFFF" stroke-width="2.2"/>` },
];

const AVATAR_IDS = AV_SUBJECTS.flatMap(sub => AV_PALETTES.map((_, i) => `${sub.id}-${i}`));
function avatarSvg(id) {
  const m = /^([a-z]+)-(\d)$/.exec(id || '');
  const sub = m && AV_SUBJECTS.find(x => x.id === m[1]), p = m && AV_PALETTES[+m[2]];
  if (!sub || !p) return '';
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="${p.bg}"/>` +
    `<circle cx="32" cy="32" r="29.5" fill="none" stroke="${p.ring}" stroke-width="1.6" opacity=".9"/>${sub.draw(p)}</svg>`;
}
function avatarName(id) {
  const m = /^([a-z]+)-(\d)$/.exec(id || '');
  const sub = m && AV_SUBJECTS.find(x => x.id === m[1]);
  return sub ? `${sub.name} (${AV_PALETTES[+m[2]].name.toLowerCase()})` : '';
}
