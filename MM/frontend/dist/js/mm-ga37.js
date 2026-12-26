(()=>{const $=i=>document.getElementById(i),form=$('setupForm');if(!form)return;
const keys=['temp','vib','ppm','piezo'],examples=[[75,2,8,200],[78,6,9,650],[108,3,60,300]];let n=0;
async function run(){const out=$('result'),body={profile:$('profile').value};keys.forEach(k=>{const v=$('mm_'+k).value;body[k]=v===''?null:+v});
try{const r=await fetch('/api/simulate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw 0;const d=await r.json();
out.textContent=`Health ${d.health_score}% (${d.level}). ${d.reasons.join(' ')||d.message}`;out.dataset.level=d.level}catch(e){out.textContent='No response from the server. Start it with start_mm.py, then try again.';out.dataset.level=''}}
form.addEventListener('submit',e=>{e.preventDefault();run()});
$('exampleBtn').onclick=()=>{n=(n+1)%3;keys.forEach((k,i)=>$('mm_'+k).value=examples[n][i]);run()};
$('profile').onchange=()=>{fetch('/api/profile/'+$('profile').value,{method:'POST'}).catch(()=>{});run()};
fetch('/api/latest').then(r=>r.json()).then(d=>{$('profile').value=d.profile;run()}).catch(run);})();
