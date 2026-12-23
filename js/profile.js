// La semana como montañas, con el tiempo encima. Solo entran números y la inicial del día: va por innerHTML.
const P=(d,f,x='')=>`<path d="${d}" fill="${f}" ${x}/>`;
const C=(x,y,r,f,e='')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${e}/>`;
const R=(x,y,w,h,f,e='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${e}/>`;
const at=(x,y,s,c)=>`<g transform="translate(${x} ${y}) scale(${s})">${c}</g>`;
const cloud=(x,y,s,f,k)=>`<g class="${k}">${at(x,y,s,P('M14 34a14 14 0 0 1 2-28 20 20 0 0 1 38 3 13 13 0 0 1-2 25z',f))}</g>`;
const helmet=P('M10 74C10 24 30 6 54 6s44 18 44 68z','#e8361f')+P('M22 66C22 34 32 18 46 13','none','stroke="#ff8a75" stroke-width="6" stroke-linecap="round"')+P('M46 6h16v30H46z','#f5c400')+P('M38 36h32v22L54 70 38 58z','#f5c400','stroke="#16171a" stroke-width="2"')+P('M54 42q9 9 0 20q-9-11 0-20z','#e8361f')+R(0,72,110,13,'#f4f5f6','rx="6"')+P('M14 85q40 22 82 0','none','stroke="#16171a" stroke-width="4"');
const mini={ok:C(0,0,6,'#f5c400')+'<path class="spin" d="M0-11v3M0 8v3M-11 0h3M8 0h3M-8-8l2 2M6 6l2 2M-8 8l2-2M6-6l2-2" stroke="#f5c400" stroke-width="2"/>',
 mid:C(4,-3,5,'#f5c400')+cloud(-12,-7,.33,'#eef1f4','d1'),'mid-low':cloud(-11,-9,.34,'#c9cdd3','d1'),
 rain:cloud(-11,-11,.34,'#aab5c2','')+'<path class="rain" d="M-5 5l-2 6M2 5l-2 6M9 5l-2 6" stroke="#7cc4ff" stroke-width="2"/>'};
const helm=(x,y,s)=>at(x-55*s,y-86*s,s,helmet);
const flag=(x,y)=>R(x-1,y-24,2,24,'#f4f5f6')+`<g class="wave">${P(`M${x+1} ${y-24}h17v11h-17z`,'#e8361f')}</g>`;

export function profileSvg(days) {
  const marks = days.map((d, i) => {
    const x = 26 + i * 51;
    const letter = `<text x="${x}" y="145" fill="${i ? '#f4f5f6' : '#f5c400'}">${d.letter}</text>`;
    if (d.kind === 'guardia') return letter + helm(x, 125, 0.42);
    const h = Math.max(10, d.score);
    const top = 126 - h * 0.7;
    const color = d.score >= 65 ? '#2fae66' : d.score >= 45 ? '#e0a400' : '#7d838c';
    return letter + P(`M${x - 34} 126L${x} ${top}L${x + 34} 126z`, color) + P(`M${x} ${top}L${x + 34} 126H${x + 8}z`, '#000', 'opacity=".22"')
      + (h > 70 ? P(`M${x - 8} ${top + 10}L${x} ${top}l8 10-4-2-4 4-4-4z`, '#fff') : '')
      + (d.sky ? at(x, Math.max(14, top - (d.pick ? 38 : 16)), 1, mini[{ sol: 'ok', nubes: 'mid', lluvia: 'rain' }[d.sky]]) : '')
      + (d.pick ? flag(x, top) : '');
  }).join('');
  return `<svg viewBox="0 0 360 160" role="img" aria-label="${days.map((d) => d.label).join('. ')}">`
    + marks + R(0, 126, 360, 3, '#f4f5f6') + R(14, 151, 24, 3, '#f5c400') + '</svg>'
    + (days.some((d) => d.pick && d.kind !== 'guardia') ? '<p class="legend">Bandera: salida en bici apuntada</p>' : '');
}
