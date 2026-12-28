// A made-up song for map.test.js: a lead over drums, where it is known which notes are held. { x, parts, longs, shorts }
module.exports=(bpm=150,duck=0.6)=>{const R=22050,beat=60/bpm,sec=[['long',16],['short',16],['pad+short',16],['drums',16],['same note repeated',16],['long+arp quiet',16],['long 1 beat',16]],total=sec.reduce((s,q)=>s+q[1],0)*beat+2,x=new Float32Array(Math.ceil(total*R)),lead=new Float32Array(x.length);
let seed=3;const rnd=()=>(seed=(seed*16807)%2147483647)/1073741823.5-1;
const saw=(t,m,len,v,o=lead)=>{const f=440*2**((m-69)/12),a=Math.round(t*R),n=Math.round(len*R);for(let h=1;h<=14&&f*h<9000;h++){const w=2*Math.PI*f*h/R;for(let i=0;i<n+800&&a+i<o.length;i++)o[a+i]+=Math.sin(w*i)*v/h*Math.min(1,i/100)*(i>n?1-(i-n)/800:1)}};
const kick=t=>{const a=Math.round(t*R);let p=0;for(let i=0;i<4000&&a+i<x.length;i++){const s=i/R;p+=2*Math.PI*(50+160*Math.exp(-s*40))/R;x[a+i]+=Math.sin(p)*Math.exp(-s*16)*.8}};
const noise=(t,v,d)=>{const a=Math.round(t*R);let q=0;for(let i=0;i<R*.15&&a+i<x.length;i++){const w=rnd();x[a+i]+=(d<30?w:(w-q))*Math.exp(-i/R*d)*v;q=w}};
const parts=[],longs=[],shorts=[],sc=[69,72,76,74,79,77,76,72];let b0=0;
for(const [name,n] of sec){const a=.5+b0*beat;parts.push({name,a,z:a+n*beat});
for(let i=0;i<n;i++){kick(a+i*beat);noise(a+(i+.5)*beat,.25,60);noise(a+(i+.25)*beat,.12,90);noise(a+(i+.75)*beat,.12,90);if(i%2)noise(a+i*beat,.4,22)}
const L=(t,m,len)=>{saw(t,m,len-.03,.3);(len>.35?longs:shorts).push(len>.35?{t,len}:t)};
if(name==='long'||name==='long+arp quiet')for(let i=0;i<n;i+=2)L(a+i*beat,sc[i/2%8],2*beat);
if(name==='long+arp quiet')for(let i=0;i<n*4;i++)saw(a+i*beat/4,[81,84,88,93][i%4],beat/4-.03,.05);
if(name==='long 1 beat')for(let i=0;i<n;i++)L(a+i*beat,sc[i%8],beat);
if(name==='short'||name==='pad+short')for(let i=0;i<n*2;i++)L(a+i*beat/2,sc[i%8],beat/2);
if(name==='pad+short')for(let i=0;i<n;i+=8)for(const m of [57,60,64])saw(a+i*beat,m,8*beat-.03,.1);
if(name==='same note repeated')for(let i=0;i<n*2;i++)L(a+i*beat/2,72,beat/2);
b0+=n}
for(let i=0;i<x.length;i++){const p=((i/R-.5)/beat%1+1)%1;x[i]+=lead[i]*(1-duck*Math.max(0,1-p*2.2))}
let top=0;for(const v of x)top=Math.max(top,Math.abs(v));for(let i=0;i<x.length;i++)x[i]/=top;return{x,parts,longs,shorts,beat}};
