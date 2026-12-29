import React from 'react';

// Diagrams use the same vocabulary as the page. Unrelated courses get a study sketch.
export function topic(week){
  const text=week.sessions.map(s=>s.body).join(' ');
  if(/spam|precision.*positive/i.test(text))return 'mail';
  if(week.sessions.some(s=>s.diagram==='cups'))return 'coffee';
  return 'study';
}
export default function Sketch({week}){
  const type=topic(week);
  return <svg className="ink-sketch" viewBox="0 0 220 130" role="img"
    aria-label={{coffee:'Temperature and predicted coffee sales',mail:'Separating spam from genuine mail',study:'Open notebook with pencil'}[type]}
    stroke="#303947" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
    {type==='coffee'?<>
      <path d="M28 13l-1 82 131 2M24 19l4-7 4 7M151 92l8 5-8 4"/>
      <path stroke="#467d72" strokeWidth="3" d="M41 27q47 24 98 56"/>
      <path strokeDasharray="3 5" stroke="#826758" d="M44 96V28H27M131 96V79H26"/>
      <g fill="#ffb16e"><circle cx="44" cy="28" r="5"/><circle cx="131" cy="79" r="5"/></g>
      <path fill="#f7ce9a" d="M141 29l60-2q-3 38-26 37-29 2-34-35"/>
      <path d="M199 32q25-5 8 15l-10 3m-57 16q31 6 62-1M153 22q-8-6 1-14m15 13q-6-6 1-16m14 15q-6-5 1-13"/>
      <ellipse cx="171" cy="29" rx="29" ry="5" fill="#a76c50"/>
      <g><text x="2" y="31">60</text><text x="2" y="83">52</text><text x="30" y="118">18°C</text><text x="111" y="118">22°C</text></g>
    </>:type==='mail'?<>
      <g transform="rotate(-7 40 52)"><rect fill="#bad8f1" x="7" y="36" width="67" height="46" rx="5"/>
      <path d="M9 38l31 25 32-25M9 80l20-25m43 25L52 55"/></g>
      <path d="M82 57q35-7 39-30l-8 5m8-5 2 9M82 62q35 8 39 36l-9-5m9 5 3-10"/>
      <rect fill="#c8e5b5" x="133" y="8" width="80" height="36" rx="9"/>
      <rect fill="#ffc3b7" x="133" y="78" width="80" height="36" rx="9"/>
      <text x="151" y="31">Inbox</text><text x="151" y="101">Spam</text><text x="9" y="109">Email</text>
    </>:<>
      <path fill="#eff3d7" d="M20 29q35-14 80 4 48-21 88-3l3 76q-37-10-90 6-41-16-84-5z"/>
      <path d="M100 33l1 79M33 48q17-6 47 1M33 63q19-4 50 2M33 80q18-5 41 0m42-32 45-6m-43 22 30-6"/>
      <path fill="#ffcf82" d="M142 91l4-20 45-60 13 10-46 60zM146 71l12 10m26-60 12 9"/>
    </>}
  </svg>;
}
