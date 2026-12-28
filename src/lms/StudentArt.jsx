import React,{useId} from 'react';

const palettes=[
  ['#29194f','#7653ec','#debaff','#fb95cb'],['#093748','#058ab1','#a7f0ff','#83b2ff'],
  ['#702519','#ed632b','#ffdfa1','#ffb8b6'],['#112e29','#189e7f','#8ce9cc','#e7f6ab'],
  ['#102045','#455bd7','#e0f3ff','#a2e1ff'],['#701836','#ea577e','#ffe4c7','#ffbdec']
];
const sequence=n=>Array.from({length:n},(_,i)=>i);

// Inline artwork keeps the course catalogue independent of an image CDN.
export function Cover({course}){
  const key=useId().replace(/[^a-zA-Z0-9]/g,'');
  if(course.cover)return <img className="stu-art" loading="lazy" alt="" src={course.cover}/>;
  const n=Number(course.art)||0;
  const [ink,mid,light,pop]=palettes[n%palettes.length];
  const paint=s=>'url(#'+key+s+')';
  return <svg aria-hidden="true" className="stu-art" viewBox="0 0 430 155" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id={key+'bg'} x2="1" y2=".6">
        <stop stopColor={ink}/><stop offset=".64" stopColor={mid}/><stop offset="1" stopColor={pop}/>
      </linearGradient>
      <linearGradient id={key+'edge'} x1="0" y1=".1" x2=".85" y2="1">
        <stop stopColor="white"/><stop offset=".27" stopColor={light}/><stop offset=".65" stopColor={mid}/><stop offset="1" stopColor={ink}/>
      </linearGradient>
      <radialGradient id={key+'pearl'} cx=".33" cy=".18" r=".82">
        <stop stopColor="white"/><stop offset=".38" stopColor={light}/><stop offset=".76" stopColor={mid}/><stop offset="1" stopColor={ink}/>
      </radialGradient>
      <pattern id={key+'grid'} width="16" height="16" patternUnits="userSpaceOnUse">
        <circle r=".8" cx="1" cy="1" fill="white" opacity=".27"/>
      </pattern>
    </defs>
    <rect width="430" height="155" fill={paint('bg')}/>
    <rect width="430" height="155" fill={paint('grid')}/>
    <g fill="none" stroke={light} opacity=".4" strokeWidth=".7">
      {sequence(10).map(i=><path key={i} d={'M-40 '+(120+i*6)+' Q100 '+(26-i*3)+' 210 109 T485 '+(3+i*6)}/>)}
    </g>
    <g transform="translate(252 78)">
      {n%4===0&&<g transform="rotate(-22)">
        {sequence(33).map(i=><ellipse key={i} rx="88" ry="39" fill="none" stroke={paint('edge')} strokeWidth="2.1" transform={'rotate('+i*5.45+')'}/>)}
        <circle r="32" fill={paint('pearl')}/></g>}
      {n%4===1&&<g>
        {sequence(4).map(i=><path key={i} transform={'translate(0 '+(35-i*16)+')'} d="M-91 1L-4-36Q0-38 4-36L91 1L4 38Q0 40-4 38Z" fill={paint('edge')} stroke={light} strokeWidth=".9"/>)}
        <path fill={paint('pearl')} d="M-32-1a19 19 0 0 1 1-38 29 29 0 0 1 55-6 22 22 0 1 1 9 44z"/></g>}
      {n%4===2&&<g transform="rotate(-13)">
        {sequence(9).map(i=><g key={i} transform={'translate('+(i*19-78)+' '+(24-i*5)+')'}>
          <rect x="-8" y={-i*5} width="16" height={40+i*5} rx="4" fill={paint('edge')}/>
          <ellipse cy={-i*5} rx="8" ry="3.6" fill={light}/>
        </g>)}</g>}
      {n%4===3&&<g transform="rotate(-23)">
        {sequence(16).map(i=><rect x={-92+i*7} y="-41" width="83" height="83" rx="18" key={i}
          transform={'rotate('+i*3+' '+(-50+i*7)+' 0)'} fill={paint('edge')} stroke={light}/>)}
      </g>}
    </g>
    <circle fill={paint('pearl')} cx="355" cy="114" r="12"/><circle fill={paint('pearl')} cx="138" cy="43" r="8"/>
  </svg>;
}
