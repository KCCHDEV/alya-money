// Keep the slot centred at (132, 35). The drop animation measures its position
// in the rendered SVG, so the scene also works inside the scaled phone preview.
export function PiggyBank({ crowned = false }: { crowned?: boolean }) {
  return (
    <svg className="pig-art" viewBox="0 0 264 194" aria-hidden="true" fill="none" strokeLinejoin="round" strokeLinecap="round">
      <defs>
        <radialGradient id="pig-glaze" cx=".33" cy=".24" r=".82">
          <stop stopColor="#ffebdc"/><stop offset=".41" stopColor="#ffb5bf"/>
          <stop offset=".76" stopColor="#ff89ac"/><stop offset=".94" stopColor="#ed528d"/><stop offset="1" stopColor="#ffa0b6"/>
        </radialGradient>
        <linearGradient id="pig-ear" x2=".25" y2="1">
          <stop stopColor="#ffddcd"/><stop offset=".59" stopColor="#ff94ab"/><stop offset="1" stopColor="#e44882"/>
        </linearGradient>
        <linearGradient id="pig-nose" x2="0" y2="1">
          <stop stopColor="#ffe1ce"/><stop offset=".4" stopColor="#ff99a5"/><stop offset="1" stopColor="#ff6395"/>
        </linearGradient>
        <linearGradient id="pig-gold" x2=".35" y2="1">
          <stop stopColor="#fffbc3"/><stop offset=".35" stopColor="#ffde54"/><stop offset=".75" stopColor="#ffa815"/><stop offset="1" stopColor="#ffcb25"/>
        </linearGradient>
        <radialGradient id="pig-blush">
          <stop stopColor="#fe4d76" stopOpacity=".8"/><stop offset="1" stopColor="#ff547b" stopOpacity="0"/>
        </radialGradient>
      </defs>
      <ellipse cx="131" cy="177" rx="90" ry="9" fill="#283983" opacity=".14"/>
      <g className="pig-body">
        <g className="pig-tail">
          <path d="M218 111c32 4 32-24 18-22-12 1-5 22 14 8 4-3 6-8 5-12" stroke="#b63870" strokeWidth="10"/>
          <path d="M218 110c32 4 32-24 18-22-12 1-5 22 14 8 4-3 6-8 5-12" stroke="#ff91ae" strokeWidth="5.8"/>
        </g>
        <g stroke="#a53067" strokeWidth="3.1">
          <path d="M81 141l2 25q2 10 19 7l5-24m63-3 1 22q1 6 15 5l5-22" fill="#ce4578"/>
          <path d="M66 55Q43-18 28 44q-6 27 9 44Z" fill="url(#pig-ear)"/>
          <path d="M42 81q-7-13-3-45 15 7 16 23" fill="#da4a79" stroke="none"/>
          <path d="M51 150C7 127 19 52 76 35c33-12 84-12 117 1 46 18 55 87 11 115l-5 21q-1 9-23 8c-11 0-12-6-14-17q-39 10-80 0c-3 15-5 18-19 17q-14 0-15-9Z" fill="url(#pig-glaze)"/>
          <path d="M68 43Q99 28 141 33M207 53q12 15 15 34" stroke="#fff3dd" strokeWidth="5" opacity=".64"/>
          <path d="M150 57q3-24 35-40c11-5 17 3 17 19 0 21-4 38-14 42" fill="url(#pig-ear)"/>
          <path d="M162 54q10-16 27-22 5 19-4 34" fill="#d54177" stroke="none"/>
          <path d="M169 39q8-9 19-13" stroke="#fff4de" strokeWidth="4"/>
          <path d="M51 143q10 11 32 16m77 1q17-3 30-12" stroke="#ffe5ce" opacity=".58"/>
        </g>
        <g className="pig-slot">
          <rect x="92" y="28" width="80" height="16" rx="8" fill="#fff1dd"/>
          <rect data-slot-mouth="" x="94" y="29" width="76" height="12" rx="6" fill="#5c2149" stroke="#cf5181" strokeWidth="2.5"/>
          <path d="M102 38h60" stroke="#a43662" strokeWidth="2.5"/>
        </g>
        <g className="pig-face">
          <ellipse fill="url(#pig-blush)" cx="45" cy="113" rx="23" ry="15"/>
          <ellipse fill="url(#pig-blush)" cx="150" cy="114" rx="28" ry="16"/>
          <path d="M35 113l3-4m4 5 3-4m96 4 4-5m5 6 4-5" stroke="#ffe6da" strokeWidth="2.8"/>
          <g className="pig-eyes">
            {[55,137].map(x => <g key={x}>
              <ellipse cx={x} cy="91" rx="11" ry="14" fill="#44203e"/>
              <ellipse cx={x+1} cy="98" rx="6" ry="4" fill="#9d4773"/>
              <circle cx={x-3} cy="86" r="4" fill="white"/>
              <circle cx={x+4} cy="94" r="1.9" fill="white"/>
            </g>)}
          </g>
          <path className="pig-laugh" d="M45 94q10-17 20 0m62 0q10-17 20 0" stroke="#592143" strokeWidth="5.8"/>
          <path d="M81 131q14 5 28-1c-3 17-23 20-28 1Z" fill="#a22e58" stroke="#832046" strokeWidth="2.5"/>
          <path d="M88 139q7-7 15-1-8 7-15 1Z" fill="#ff91a6"/>
          <ellipse cx="95" cy="115" rx="33" ry="21" fill="#cd3776" opacity=".4"/>
          <ellipse cx="93" cy="110" rx="32" ry="20" fill="url(#pig-nose)" stroke="#b93868" strokeWidth="3"/>
          <path d="M74 101q8-6 22-6" stroke="#fff7e8" strokeWidth="4.5"/>
          <ellipse cx="81" cy="111" rx="4.8" ry="7.4" fill="#86234f"/>
          <ellipse cx="104" cy="111" rx="4.8" ry="7.4" fill="#86234f"/>
        </g>
        <g transform="rotate(12 196 106)">
          <path d="m186 112-6 24 11-4 7 7 7-25" fill="#2974ed" stroke="#383484" strokeWidth="2.5"/>
          <path d="m196 87 6 11 13 2-9 9 1 13-11-6-11 6 2-13-10-9 13-2Z" fill="url(#pig-gold)" stroke="#a75021" strokeWidth="2.6"/>
          <path d="m192 103 4-8 3 7" stroke="#fff9c1" strokeWidth="2.5"/>
        </g>
        {crowned && <g className="pig-crown" stroke="#a95711" strokeWidth="3.5" fill="url(#pig-gold)">
          <path d="m86 30-9-48 33 18 19-32 22 32 33-21-10 51Z"/>
          <rect x="84" y="20" width="92" height="15" rx="7"/>
          <path d="m130-7 10 12-10 11-10-11Z" fill="#4dc7ff"/>
          <circle cx="77" cy="-18" r="6"/><circle cx="129" cy="-32" r="7"/><circle cx="184" cy="-21" r="6"/>
          <path d="M96 25h38" stroke="#fff3a0"/>
        </g>}
      </g>
    </svg>
  )
}
