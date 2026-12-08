import './style.css';
import { Contacts } from '@capacitor/contacts';

const $ = (id) => document.getElementById(id);
const STORE = 'rss_karyakartha_v1';
let state = loadState();
let phoneContacts = [];
let phoneBookDuplicates = [];
let selected = new Set();
let activeTab = 'contacts';

function loadState() {
  try { return JSON.parse(localStorage.getItem(STORE)) || { contacts: [], groups: [], districts: ['Nalgonda','Suryapet','Hyderabad','Other'] }; }
  catch { return { contacts: [], groups: [], districts: ['Nalgonda','Suryapet','Hyderabad','Other'] }; }
}
function saveState() { localStorage.setItem(STORE, JSON.stringify(state)); }
function normPhone(value='') {
  let n = String(value).replace(/\D/g,'');
  if (n.length === 10) n = '91' + n;
  return n;
}
function escapeHtml(s='') { return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function showStatus(message, bad=false) {
  const el=$('status'); el.textContent=message; el.className=bad?'status error':'status'; el.hidden=false;
}
function setTab(tab) {
  activeTab=tab;
  document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
  document.querySelectorAll('.panel').forEach(p=>p.hidden=p.id!==`panel-${tab}`);
  if(tab==='contacts') renderContacts();
  if(tab==='groups') renderGroups();
  if(tab==='duplicates') renderDuplicates();
}
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.tab)));

async function loadPhoneContacts() {
  const btn=$('loadPhone');
  btn.disabled=true; btn.textContent='ఫోన్‌బుక్ లోడ్ అవుతోంది...';
  try {
    const result=await Contacts.find({
      fields:['*'], multiple:true, hasPhoneNumber:true,
      desiredFields:['displayName','name','phoneNumbers']
    });
    phoneContacts=(result.contacts||[]).flatMap(c=>{
      const name=c.displayName || c.name?.formatted || [c.name?.givenName,c.name?.middleName,c.name?.familyName].filter(Boolean).join(' ') || 'పేరు లేదు';
      return (c.phoneNumbers||[]).map(p=>({name,phone:normPhone(p.value),district:'',group:''})).filter(x=>x.phone.length>=10);
    });
    const counts=new Map(); phoneContacts.forEach(c=>counts.set(c.phone,(counts.get(c.phone)||0)+1));
    phoneBookDuplicates=[...counts.entries()].filter(([,n])=>n>1).map(([phone,count])=>({phone,count}));
    const seen=new Set();
    phoneContacts=phoneContacts.filter(c=>{if(seen.has(c.phone))return false;seen.add(c.phone);return true;});
    phoneContacts.forEach(c=>{c.key=c.phone;});
    selected=new Set(phoneContacts.map(c=>c.phone));
    $('phoneCount').textContent=`${phoneContacts.length} నంబర్లు లభించాయి`;
    renderPhoneContacts();
    showStatus(`${phoneContacts.length} ఫోన్‌బుక్ కాంటాక్ట్స్ వచ్చాయి. కావలసినవాటిని ఎంపిక చేసి “యాప్‌లో చేర్చు” నొక్కండి.`);
  } catch(e) {
    console.error(e);
    showStatus(`Contacts చదవలేకపోయింది: ${e?.message||e}. Androidలో Contacts permission Allow చేయండి.`,true);
  } finally { btn.disabled=false; btn.textContent='📱 Phone Book నుంచి Contacts తెచ్చు'; }
}
$('loadPhone').addEventListener('click',loadPhoneContacts);

function renderPhoneContacts() {
  const q=$('phoneSearch').value.toLowerCase();
  const list=phoneContacts.filter(c=>c.name.toLowerCase().includes(q)||c.phone.includes(q));
  $('phoneList').innerHTML=list.map(c=>`<label class="contact-row"><input type="checkbox" data-phone="${c.phone}" ${selected.has(c.phone)?'checked':''}><span><b>${escapeHtml(c.name)}</b><small>+${c.phone}</small></span></label>`).join('') || '<p class="muted">కాంటాక్ట్స్ లేవు</p>';
  $('phoneList').querySelectorAll('input').forEach(i=>i.addEventListener('change',()=>i.checked?selected.add(i.dataset.phone):selected.delete(i.dataset.phone)));
  $('phoneSelected').textContent=`${selected.size} ఎంపిక`;
}
$('phoneSearch').addEventListener('input',renderPhoneContacts);
$('phoneAll').addEventListener('change',e=>{selected=e.target.checked?new Set(phoneContacts.map(c=>c.phone)):new Set();renderPhoneContacts();});
$('addSelected').addEventListener('click',()=>{
  const chosen=phoneContacts.filter(c=>selected.has(c.phone));
  let added=0;
  chosen.forEach(c=>{if(!state.contacts.some(x=>x.phone===c.phone)){state.contacts.push({...c,id:crypto.randomUUID?.()||String(Date.now()+Math.random())});added++;}});
  saveState(); renderContacts(); showStatus(`${added} కొత్త కాంటాక్ట్స్ యాప్‌లో చేర్చబడ్డాయి. ${chosen.length-added} ఇప్పటికే ఉన్నాయి.`);
});

function renderContacts() {
  const q=$('contactSearch').value.toLowerCase();
  const district=$('filterDistrict').value;
  const group=$('filterGroup').value;
  const list=state.contacts.filter(c=>(!q||c.name.toLowerCase().includes(q)||c.phone.includes(q))&&(!district||c.district===district)&&(!group||c.group===group));
  $('contactCount').textContent=`మొత్తం ${state.contacts.length} | చూపిస్తున్నవి ${list.length}`;
  $('contactList').innerHTML=list.map(c=>`<label class="contact-row"><input type="checkbox" data-id="${c.id}" ${selected.has(c.phone)?'checked':''}><span><b>${escapeHtml(c.name)}</b><small>+${c.phone} · ${escapeHtml(c.district||'జిల్లా లేదు')} · ${escapeHtml(c.group||'గ్రూప్ లేదు')}</small></span></label>`).join('')||'<p class="muted">కాంటాక్ట్స్ లేవు. Phone Book నుంచి లేదా CSV/VCF ద్వారా చేర్చండి.</p>';
  $('contactList').querySelectorAll('input').forEach(i=>i.addEventListener('change',()=>{const c=state.contacts.find(x=>x.id===i.dataset.id);if(c)i.checked?selected.add(c.phone):selected.delete(c.phone);}));
  fillFilters();
}
$('contactSearch').addEventListener('input',renderContacts);
$('filterDistrict').addEventListener('change',renderContacts);
$('filterGroup').addEventListener('change',renderContacts);
function fillFilters() {
  const ds=[...new Set([...state.districts,...state.contacts.map(c=>c.district).filter(Boolean)])].sort();
  const gs=[...new Set([...state.groups.map(g=>g.name),...state.contacts.map(c=>c.group).filter(Boolean)])].sort();
  const oldD=$('filterDistrict').value, oldG=$('filterGroup').value;
  $('filterDistrict').innerHTML='<option value="">అన్ని జిల్లాలు</option>'+ds.map(x=>`<option>${escapeHtml(x)}</option>`).join('');
  $('filterGroup').innerHTML='<option value="">అన్ని గ్రూపులు</option>'+gs.map(x=>`<option>${escapeHtml(x)}</option>`).join('');
  $('filterDistrict').value=oldD; $('filterGroup').value=oldG;
}
$('selectVisible').addEventListener('click',()=>{const q=$('contactSearch').value.toLowerCase();state.contacts.filter(c=>(!q||c.name.toLowerCase().includes(q)||c.phone.includes(q))&&(!$('filterDistrict').value||c.district===$('filterDistrict').value)&&(!$('filterGroup').value||c.group===$('filterGroup').value)).forEach(c=>selected.add(c.phone));renderContacts();});
$('clearSelection').addEventListener('click',()=>{selected.clear();renderContacts();});

function parseCSV(text) {
  const rows=[]; let row=[], cell='', quoted=false;
  for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'&&text[i+1]==='"'&&quoted){cell+='"';i++;}else if(ch==='"')quoted=!quoted;else if(ch===','&&!quoted){row.push(cell);cell='';}else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(x=>x.trim()))rows.push(row);row=[];cell='';}else cell+=ch;}
  row.push(cell);if(row.some(x=>x.trim()))rows.push(row);
  if(!rows.length)return [];
  const headers=rows.shift().map(x=>x.trim().toLowerCase());
  const ni=headers.findIndex(x=>['name','contact name','పేరు'].includes(x));
  const pi=headers.findIndex(x=>['phone','mobile','number','phone number','నంబర్'].includes(x));
  return rows.map(r=>({name:(r[ni>=0?ni:0]||'పేరు లేదు').trim(),phone:normPhone(r[pi>=0?pi:1]||'')})).filter(x=>x.phone.length>=10);
}
function parseVCF(text) {
  const blocks=text.split(/BEGIN:VCARD/i).slice(1);
  return blocks.map(block=>{
    const name=(block.match(/^FN(?:;[^:]*)?:(.*)$/im)||[])[1]||(block.match(/^N(?:;[^:]*)?:(.*)$/im)||[])[1]||'పేరు లేదు';
    const phone=(block.match(/^TEL(?:;[^:]*)?:(.*)$/im)||[])[1]||'';
    return {name:name.trim(),phone:normPhone(phone)};
  }).filter(x=>x.phone.length>=10);
}
$('importFile').addEventListener('change',async e=>{
  const f=e.target.files[0]; if(!f)return;
  const t=await f.text(); const items=/\.vcf$/i.test(f.name)||t.includes('BEGIN:VCARD')?parseVCF(t):parseCSV(t);
  let added=0; items.forEach(c=>{if(!state.contacts.some(x=>x.phone===c.phone)){state.contacts.push({...c,id:crypto.randomUUID?.()||String(Date.now()+Math.random()),district:'',group:''});added++;}});
  saveState();renderContacts();showStatus(`${items.length} రికార్డులు చదివాం. ${added} కొత్త కాంటాక్ట్స్ చేర్చాం.`);e.target.value='';
});
function download(name,content,type='text/plain;charset=utf-8') {
  const blob=new Blob([content],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);
}
function chosenContacts(){return state.contacts.filter(c=>selected.has(c.phone));}
function csvEscape(v){return '"'+String(v??'').replace(/"/g,'""')+'"';}
$('exportCSV').addEventListener('click',()=>{const rows=chosenContacts();if(!rows.length)return showStatus('ముందుగా Contacts ఎంపిక చేయండి.',true);download('rss-contacts.csv',['Name,Phone,District,Group',...rows.map(c=>[c.name,c.phone,c.district,c.group].map(csvEscape).join(','))].join('\n'),'text/csv;charset=utf-8');});
function makeVCF(rows,serial=false){return rows.map((c,i)=>`BEGIN:VCARD\nVERSION:3.0\nFN:${serial?`${i+1}. `:''}${c.name.replace(/[\r\n]/g,' ')}\nTEL;TYPE=CELL:+${c.phone}\nEND:VCARD`).join('\n');}
$('exportVCF').addEventListener('click',()=>{const rows=chosenContacts();if(!rows.length)return showStatus('ముందుగా Contacts ఎంపిక చేయండి.',true);download('rss-contacts.vcf',makeVCF(rows),'text/vcard;charset=utf-8');});
$('exportSerial').addEventListener('click',()=>{const rows=chosenContacts();if(!rows.length)return showStatus('ముందుగా Contacts ఎంపిక చేయండి.',true);download('rss-contacts-serial.vcf',makeVCF(rows,true),'text/vcard;charset=utf-8');});
$('shareWhatsApp').addEventListener('click',async()=>{
  const rows=chosenContacts();if(!rows.length)return showStatus('ముందుగా Contacts ఎంపిక చేయండి.',true);
  const text='రాష్ట్రీయ శివాజీ సేన సంప్రదింపు వివరాలు:\n'+rows.map((c,i)=>`${i+1}. ${c.name} - +${c.phone}`).join('\n');
  const url='https://wa.me/?text='+encodeURIComponent(text);
  if(navigator.share){try{await navigator.share({text});}catch(e){}}
  else window.location.href=url;
});
$('makeGroup').addEventListener('click',()=>{
  const name=$('newGroup').value.trim(); if(!name)return showStatus('గ్రూప్ పేరు ఇవ్వండి.',true);
  if(!state.groups.some(g=>g.name.toLowerCase()===name.toLowerCase()))state.groups.push({id:crypto.randomUUID?.()||String(Date.now()),name});
  const rows=chosenContacts(); rows.forEach(c=>c.group=name); saveState();$('newGroup').value='';renderContacts();renderGroups();
  showStatus(`${name} అనే స్థానిక గ్రూప్‌లో ${rows.length} కాంటాక్ట్స్ చేర్చబడ్డాయి. ఇది WhatsApp Group కాదు; యాప్‌లోని వర్గీకరణ.`);
});
$('assignDistrict').addEventListener('click',()=>{
  const d=$('districtName').value.trim();if(!d)return showStatus('జిల్లా పేరు ఇవ్వండి.',true);
  if(!state.districts.includes(d))state.districts.push(d);
  chosenContacts().forEach(c=>c.district=d);saveState();renderContacts();showStatus(`${d} జిల్లాకు ఎంపిక చేసిన కాంటాక్ట్స్ కేటాయించబడ్డాయి.`);
});
function renderGroups(){
  $('groupsList').innerHTML=state.groups.map(g=>{const n=state.contacts.filter(c=>c.group===g.name).length;return `<div class="group-card"><b>${escapeHtml(g.name)}</b><span>${n} Contacts</span><button data-group="${escapeHtml(g.name)}">ఈ గ్రూప్ ఎగుమతి</button></div>`}).join('')||'<p class="muted">ఇంకా గ్రూపులు లేవు.</p>';
  $('groupsList').querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{const rows=state.contacts.filter(c=>c.group===b.dataset.group);download('group-'+b.dataset.group+'.vcf',makeVCF(rows),'text/vcard;charset=utf-8');}));
}
function renderDuplicates(){
  const map=new Map();state.contacts.forEach(c=>{const a=map.get(c.phone)||[];a.push(c);map.set(c.phone,a);});
  const d=[...map.values()].filter(a=>a.length>1);
  $('duplicateCount').textContent=`యాప్‌లో ${d.length} | ఫోన్‌బుక్‌లో ${phoneBookDuplicates.length} డూప్లికేట్ నంబర్ సమూహాలు`;
  const saved=d.map(a=>`<div class="group-card"><b>+${a[0].phone}</b><small>${a.map(c=>escapeHtml(c.name)).join(', ')}</small><button data-phone="${a[0].phone}">ఒకటి ఉంచి మిగతావి తొలగించు</button></div>`).join('');
  const native=phoneBookDuplicates.map(x=>`<div class="group-card"><b>ఫోన్‌బుక్: +${x.phone}</b><small>${x.count} సార్లు ఉంది. యాప్‌లో ఒక కాపీ మాత్రమే చేర్చబడుతుంది.</small></div>`).join('');
  $('duplicateList').innerHTML=saved+native||'<p class="muted">డూప్లికేట్స్ లేవు.</p>';
  $('duplicateList').querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{const matches=state.contacts.filter(c=>c.phone===b.dataset.phone);state.contacts=state.contacts.filter(c=>c.phone!==b.dataset.phone||c.id===matches[0].id);saveState();renderDuplicates();renderContacts();}));
}
$('clearAll').addEventListener('click',()=>{if(confirm('యాప్‌లో సేవ్ చేసిన అన్ని Contacts తొలగించాలా? ఫోన్‌బుక్‌లోని అసలు Contacts తొలగవు.')){state.contacts=[];selected.clear();saveState();renderContacts();showStatus('యాప్‌లోని Contacts తొలగించబడ్డాయి.');}});
$('reload').addEventListener('click',()=>{state=loadState();renderContacts();renderGroups();renderDuplicates();showStatus('సేవ్ చేసిన డేటా తిరిగి లోడ్ అయింది.');});

renderContacts();renderGroups();renderDuplicates();setTab('contacts');