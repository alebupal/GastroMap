function d(f){if(!f)return"";let e="";for(let E=0;E<f.length;E++){const m=f.charCodeAt(E);switch(m){case 92:e+="\\\\";break;case 40:e+="\\(";break;case 41:e+="\\)";break;case 225:e+="\\341";break;case 233:e+="\\351";break;case 237:e+="\\355";break;case 243:e+="\\363";break;case 250:e+="\\372";break;case 241:e+="\\361";break;case 252:e+="\\374";break;case 193:e+="\\301";break;case 201:e+="\\311";break;case 205:e+="\\315";break;case 211:e+="\\323";break;case 218:e+="\\332";break;case 209:e+="\\321";break;case 220:e+="\\334";break;case 191:e+="\\277";break;case 161:e+="\\241";break;case 8364:e+="\\200";break;default:m>=32&&m<=126?e+=f[E]:m>=160&&m<=255?e+="\\"+m.toString(8).padStart(3,"0"):e+=" "}}return e}function Q(f,e="GastroMap"){var y;const $=[];let s={commands:[],annots:[]},n=841.89-50;function p(){s.commands.length>0&&$.push(s),s={commands:[],annots:[]},n=841.89-50}function B(){s.commands.push("0.96 0.62 0.04 rg",`45 ${n-3} ${505.28} 4 re f`,"0 0 0 rg"),n-=22,s.commands.push("BT","/F2 20 Tf","0.09 0.13 0.24 rg",`45 ${n} Td`,`(${d(e)}) Tj`,"ET"),n-=16;const t=new Date().toLocaleDateString("es-ES",{year:"numeric",month:"long",day:"numeric"});s.commands.push("BT","/F1 9 Tf","0.45 0.50 0.58 rg",`45 ${n} Td`,`(${d(`Catálogo exportado el ${t} • Total: ${f.length} establecimientos`)}) Tj`,"ET"),n-=20,s.commands.push("0.85 0.88 0.92 RG","0.5 w",`45 ${n} m ${595.28-45} ${n} l S`),n-=18}B();const S=f.some(t=>{var o;return!!((o=t.dayLabel)!=null&&o.trim())}),R=[];if(S){const t=new Map;for(const a of f){const i=((y=a.dayLabel)==null?void 0:y.trim())||"",r=t.get(i)||[];r.push(a),t.set(i,r)}const o=Array.from(t.keys()).filter(Boolean);t.has("")&&o.push("");for(const a of o)(t.get(a)||[]).forEach((r,g)=>{R.push({place:r,index:g,dayHeader:g===0?a||"Sin dia asignado":null})})}else f.forEach((t,o)=>{R.push({place:t,index:o,dayHeader:null})});R.forEach(({place:t,index:o,dayHeader:a})=>{var k,L;a&&(n-30<90&&p(),s.commands.push("0.93 0.94 0.99 rg",`45 ${n-14} ${505.28} 18 re f`,"BT","/F2 10.5 Tf","0.24 0.25 0.65 rg",`53 ${n-9} Td`,`(${d(a.toUpperCase())}) Tj`,"ET"),n-=24);const i=[t.city,t.address].filter(Boolean).join(" • "),r=t.googleMapsUrl||(t.latitude!=null&&t.longitude!=null?`https://www.google.com/maps/search/?api=1&query=${t.latitude},${t.longitude}`:null),g=[(k=t.stopNote)==null?void 0:k.trim(),(L=t.notes)==null?void 0:L.trim()].filter((c,N,v)=>!!c&&v.indexOf(c)===N).join(" | ");let T=36;i&&(T+=12),r&&(T+=12),t.occasions&&t.occasions.length>0&&(T+=12),t.tags&&t.tags.length>0&&(T+=12),g&&(T+=16),n-T<80&&(p(),s.commands.push("BT","/F1 8 Tf","0.60 0.65 0.72 rg",`45 ${n} Td`,`(${d(`${e} — Continuación`)}) Tj`,"ET"),n-=15);const G=T-6;s.commands.push("0.97 0.98 0.99 rg",`45 ${n-G+4} ${505.28} ${G} re f`,"0.90 0.92 0.95 RG","0.5 w",`45 ${n-G+4} ${505.28} ${G} re S`);const U=`${o+1}. ${t.name}`;let u=(t.priceRange||"").trim();if(u.toUpperCase().includes("EUR")){const c=(u.match(/EUR/gi)||[]).length;u="€".repeat(Math.min(4,Math.max(1,c)))}const H={"€":"< 20 €","€€":"20-30 €","€€€":"30-40 €","€€€€":"> 40 €"},P=u&&H[u]?`${u} (${H[u]})`:u?`[${u}]`:"";if(s.commands.push("BT","/F2 11 Tf","0.09 0.13 0.24 rg",`53 ${n-12} Td`,`(${d(U)}) Tj`,"ET"),P&&s.commands.push("BT","/F2 9.5 Tf","0.85 0.45 0.05 rg",`${595.28-45-110} ${n-12} Td`,`(${d(P)}) Tj`,"ET"),n-=20,i&&(s.commands.push("BT","/F1 8.5 Tf","0.35 0.40 0.48 rg",`53 ${n} Td`,`(${d(i)}) Tj`,"ET"),n-=11),r){const c=r.length>70?r.slice(0,67)+"...":r;s.commands.push("BT","/F1 8 Tf","0.12 0.38 0.88 rg",`53 ${n} Td`,`(${d(`📍 Maps: ${c}`)}) Tj`,"ET"),s.annots.push({x1:53,y1:n-2,x2:53+Math.min(505.28-20,c.length*4.6),y2:n+9,url:r}),n-=11}if(t.occasions&&t.occasions.length>0){const c=`Planes: ${t.occasions.join(", ")}`;s.commands.push("BT","/F1 8 Tf","0.20 0.45 0.70 rg",`53 ${n} Td`,`(${d(c)}) Tj`,"ET"),n-=11}if(t.tags&&t.tags.length>0){const c=t.tags.map(N=>`#${N}`).join(" ");s.commands.push("BT","/F1 7.5 Tf","0.50 0.55 0.62 rg",`53 ${n} Td`,`(${d(c)}) Tj`,"ET"),n-=11}if(g){const c=g.length>130?g.slice(0,127)+"...":g;s.commands.push("BT","/F1 8 Tf","0.25 0.30 0.38 rg",`53 ${n} Td`,`(${d(`Nota: ${c}`)}) Tj`,"ET"),n-=11}n-=8}),s.commands.length>0&&$.push(s);const O=$.length;$.forEach((t,o)=>{const a=`Página ${o+1} de ${O} • GastroMap v0.4.0`;t.commands.push("0.88 0.90 0.94 RG","0.5 w",`45 35 m ${595.28-45} 35 l S`,"BT","/F1 8 Tf","0.55 0.60 0.68 rg","45 24 Td",`(${d(a)}) Tj`,"ET")});const I=[],l=[];function h(t){const o=I.reduce((a,i)=>a+i.length,0);return I.push(t),o}h(`%PDF-1.4
%âãÏÓ
`);const C=3,x=4,_=5;l[1]=h(`1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
`);const b=[];for(let t=0;t<$.length;t++)b.push(_+t*2);const D=b.map(t=>`${t} 0 R`).join(" ");l[2]=h(`2 0 obj
<< /Type /Pages /Kids [${D}] /Count ${$.length} >>
endobj
`),l[C]=h(`3 0 obj
<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>
endobj
`),l[x]=h(`4 0 obj
<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>
endobj
`);for(let t=0;t<$.length;t++){const o=_+t*2,a=o+1,i=$[t].commands.join(`
`)+`
`,r=i.length,g=$[t].annots.length>0?` /Annots [ ${$[t].annots.map(T=>`<< /Type /Annot /Subtype /Link /Rect [${Math.round(T.x1)} ${Math.round(T.y1)} ${Math.round(T.x2)} ${Math.round(T.y2)}] /Border [0 0 0] /A << /Type /Action /S /URI /URI (${T.url}) >> >>`).join(" ")} ]`:"";l[o]=h(`${o} 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${595.28} ${841.89}] /Contents ${a} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >>${g} >>
endobj
`),l[a]=h(`${a} 0 obj
<< /Length ${r} >>
stream
${i}endstream
endobj
`)}const W=I.reduce((t,o)=>t+o.length,0),A=4+$.length*2;let F=`xref
0 ${A+1}
0000000000 65535 f 
`;for(let t=1;t<=A;t++){const o=l[t]||0;F+=o.toString().padStart(10,"0")+` 00000 n 
`}const w=`trailer
<< /Size ${A+1} /Root 1 0 R >>
startxref
${W}
%%EOF
`;h(F+w);const M=I.join(""),j=new Uint8Array(M.length);for(let t=0;t<M.length;t++)j[t]=M.charCodeAt(t)&255;return j}export{Q as g};
