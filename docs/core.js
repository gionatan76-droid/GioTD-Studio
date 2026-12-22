/** Pure data and measurement logic. No DOM, network or serial permissions. */
export const VERSION='0.3.0';
export const KEY='giotd-studio-v1';
export const uid=()=>globalThis.crypto?.randomUUID?.()??'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.floor(Math.random()*16);return (c==='x'?r:(r&3|8)).toString(16)});
export const now=()=>new Date().toISOString();
export const clone=x=>JSON.parse(JSON.stringify(x));
export const str=(v,max=200)=>String(v??'').trim().slice(0,max);
export function hex(v){const x=str(v,20).replace(/^#/,'').toUpperCase();return /^[0-9A-F]{6}$/.test(x)?'#'+x:''}
export function td(v){if(v===null||v===undefined||String(v).trim()==='')return null;const t=Number(String(v).trim().replace(',','.'));return Number.isFinite(t)&&t>0&&t<=100?t:null}
export const round=(n,p=3)=>Number(n.toFixed(p));
export const normalizeUuid=v=>/^[{]?[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[}]?$/i.test(String(v))?String(v).replace(/[{}]/g,'').toLowerCase():uid();
export function parseLine(line){const a=String(line).trim().split(',');if(a.length<6)return null;const value=td(a[4]),color=hex(a[5]);return value!==null&&color?{td:value,hex:color,date:now()}:null}
const medianOf=values=>{const a=[...values].sort((a,b)=>a-b),i=Math.floor(a.length/2);return a.length%2?a[i]:(a[i-1]+a[i])/2};
export function stats(readings){
 if(!readings.length)return null;
 const a=readings.map(x=>x.td).sort((a,b)=>a-b),mean=a.reduce((s,n)=>s+n,0)/a.length;
 const stdDev=a.length>1?Math.sqrt(a.reduce((s,n)=>s+(n-mean)**2,0)/(a.length-1)):null;
 return {count:a.length,min:a[0],max:a.at(-1),mean,median:medianOf(a),range:a.at(-1)-a[0],stdDev};
}
// Indicative screening only. Never remove readings automatically.
export function suspiciousReadings(readings,tolerance=.3){
 if(readings.length<5)return {indices:[],threshold:null};
 const s=stats(readings),mad=medianOf(readings.map(r=>Math.abs(r.td-s.median)));
 const threshold=Math.max(Number(tolerance)||.3,3*1.4826*mad,.01);
 return {threshold,indices:readings.flatMap((r,i)=>Math.abs(r.td-s.median)>threshold+1e-9?[i]:[])};
}
export function catalogMatches(catalog,value){
 const code=hex(value);if(!code)return [];
 return (catalog?.families||[]).flatMap(f=>(f.colors||[]).filter(c=>(c.hexes||[]).some(h=>hex(h)===code)).map(color=>({family:f,color})));
}
const channels=value=>{const h=hex(value);return h?[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)):null};
export function colorStats(readings){
 const rgb=readings.map(r=>channels(r.hex)).filter(Boolean);
 if(!rgb.length)return {mean:'',count:0,edgeCount:0,channels:[]};
 const mean='#'+[0,1,2].map(i=>Math.round(rgb.reduce((s,a)=>s+a[i],0)/rgb.length).toString(16).padStart(2,'0')).join('').toUpperCase();
 const edgeCount=rgb.filter(r=>r.some(v=>v===0||v===255)).length;
 const edges=['R','G','B'].map((name,i)=>({name,low:rgb.filter(a=>a[i]===0).length,high:rgb.filter(a=>a[i]===255).length})).filter(c=>c.low||c.high);
 return {mean,count:rgb.length,edgeCount,channels:edges};
}
export function quality(readings,target=5,tolerance=.3){const s=stats(readings);if(!s)return 'none';if(s.count<2)return 'single';if(s.range>tolerance+1e-9)return 'unstable';return s.count<target?'incomplete':'repeatable'}
export function selectedTD(readings,method,custom){if(method==='custom'||method==='imported')return td(custom);const s=stats(readings);return s&&['min','max','mean','median'].includes(method)?round(s[method]):null}
export function selectedHEX(readings,method,{catalogCodes=[],rfidHex='',customHex='',importedHex=''}={}){if(method==='mean')return colorStats(readings).mean;if(method==='rfid')return hex(rfidHex);if(method==='custom')return hex(customHex);if(method==='imported')return hex(importedHex);if(method.startsWith('catalog:'))return hex(catalogCodes[Number(method.slice(8))]);if(method.startsWith('reading:'))return hex(readings.find(r=>r.id===method.slice(8))?.hex);return ''}
export class Series {
 constructor(target=5,tolerance=.3){this.target=target;this.tolerance=tolerance;this.mode='live';this.readings=[];this.armed=false;this.candidate=null;this.latest=null;this.saved=false;}
 arm(){if(this.saved||this.armed||this.readings.length>=this.target)return false;this.candidate=null;this.armed=true;return true}
 receive(value){if(!value||td(value.td)===null||!hex(value.hex))return false;this.latest={td:td(value.td),hex:hex(value.hex),date:value.date||now()};if(this.armed&&!this.saved)this.candidate=this.latest;return true}
 record(){if(!this.armed||!this.candidate||this.saved||this.readings.length>=this.target)return false;this.readings.push({...this.candidate,id:uid(),end:this.readings.length%2?'B':'A'});this.cancel();return true}
 cancel(){this.armed=false;this.candidate=null;}
 undo(){if(this.saved)return false;this.cancel();return !!this.readings.pop()}
 makeSession(){return {id:uid(),date:now(),target:this.target,tolerance:this.tolerance,readings:clone(this.readings),quality:quality(this.readings,this.target,this.tolerance)}}
}
export const blank=()=>({id:uid(),brand:'Anycubic',family:'',name:'',material:'PLA',spool:'',catalogCodes:[],catalogId:'',rfidHex:'',hex:'',td:null,tdMethod:'median',colorMethod:'',sessions:[],activeSessionId:'',source:'TD-1S',quality:'',notes:'',createdAt:'',updatedAt:''});
export function cleanReading(x,i=0){if(!x||td(x.td)===null||!hex(x.hex))return null;return {id:str(x.id||x.sampleId,80)||'legacy-'+i+'-'+str(x.date,80)+'-'+td(x.td)+'-'+hex(x.hex),td:td(x.td),hex:hex(x.hex),date:str(x.date,80),end:['A','B'].includes(x.end)?x.end:''}}
export function cleanSession(s,i=0){if(!s||typeof s!=='object')return null;const readings=(Array.isArray(s.readings)?s.readings:[]).map(cleanReading).filter(Boolean);if(!readings.length)return null;const target=Number(s.target)>=1&&Number(s.target)<=500?Number(s.target):Math.max(1,readings.length);const tolerance=Number.isFinite(Number(s.tolerance))&&Number(s.tolerance)>0?Number(s.tolerance):.3;return {id:str(s.id,100)||'legacy-session-'+i,date:str(s.date,80),target,tolerance,readings,quality:['none','single','unstable','incomplete','repeatable','legacy'].includes(s.quality)?s.quality:quality(readings,target,tolerance)}}
export function isExample(x){return (x?.brand==='Anycubic'&&/^PLA (Nero|Grigio|Bianco) \(colore indicativo\)$/.test(x.name||''))||(x?.brand==='Riferimento Jeeg'&&/esempio \(NON Anycubic\)/.test(x.name||''))}
export function legacySessions(x){const rows=Array.isArray(x.measurements)?x.measurements:[], groups=new Map();for(const [i,m] of rows.entries()){const r=cleanReading(m,i);if(!r)continue;const id=str(m.session,100)||'legacy-unassigned';if(!groups.has(id))groups.set(id,[]);groups.get(id).push(r)}
 return [...groups].map(([id,readings])=>{const before=(x.sessions||[]).find?.(y=>y.id===id);return cleanSession({id,date:before?.date||readings.at(-1).date,target:before?.count||readings.length,tolerance:before?.tolerance||.3,readings,quality:'legacy'})}).filter(Boolean)}
export function normalizeRecord(x,{legacy=false}={}){if(!x||typeof x!=='object'||isExample(x))return null;const brand=str(x.brand??x.Brand,100),name=str(x.name??x.Name,160),color=hex(x.hex??x.Color),value=td(x.td??x.Transmissivity);if(!brand||!name||!color||value===null)return null;
 const old=legacy||!Array.isArray(x.sessions)||x.sessions.some(s=>!Array.isArray(s?.readings));const sessions=old?legacySessions(x):x.sessions.map(cleanSession).filter(Boolean);
 const material=str(x.material??x.type??x.Type,50)||'PLA';
 const source=x.source==='TD-1S'?'TD-1S':str(x.source||'Imported',50);
 const catalogCodes=(Array.isArray(x.catalogCodes)?x.catalogCodes:[x.catalogHex]).map(hex).filter(Boolean);
 const rawid=x.id||x.uuid||x.Uuid;
 const id=normalizeUuid(rawid);
 return {id,brand,name,family:str(x.family,80),material,spool:str(x.spool,100),catalogCodes:[...new Set(catalogCodes)],catalogId:str(x.catalogId,100),rfidHex:hex(x.rfidHex),td:value,hex:color,tdMethod:old?'imported':str(x.tdMethod,50)||'imported',colorMethod:old?'imported':str(x.colorMethod,120)||'imported',sessions,activeSessionId:sessions.some(s=>s.id===x.activeSessionId)?x.activeSessionId:sessions.at(-1)?.id||'',source,quality:old?'legacy':str(x.quality,80),notes:str(x.notes,1000),createdAt:str(x.createdAt,80),updatedAt:str(x.updatedAt,80)}
}
export function importRecords(payload){const list=Array.isArray(payload)?payload:payload?.records??payload?.filaments??payload?.Filaments;if(!Array.isArray(list)||list.length>10000)throw Error('INVALID_IMPORT');const own=payload?.application==='GioTD Studio'||payload?.schema==='giotd-studio-v1';const records=[],skipped={examples:0,invalid:0};for(const item of list){if(isExample(item)){skipped.examples++;continue}const record=normalizeRecord(item,{legacy:!own});if(record)records.push(record);else skipped.invalid++}return {records,skipped}}
const physicalKey=x=>[x.brand,x.material,x.name,x.spool].map(v=>str(v).toLowerCase()).join('\u0000');
export function mergeRecords(current,newOnes){const all=clone(current);let added=0,merged=0;for(const x of newOnes){let i=all.findIndex(y=>y.id===x.id);if(i<0){const ix=all.findIndex(y=>physicalKey(y)===physicalKey(x));if(ix>=0)i=ix}if(i<0){all.push(clone(x));added++;continue}
 const previous=all[i],takeIncoming=previous.source!=='TD-1S'&&x.source==='TD-1S';const primary=takeIncoming?x:previous,secondary=takeIncoming?previous:x;const sessions=clone(primary.sessions);for(const s of secondary.sessions){const existing=sessions.find(z=>z.id===s.id);if(!existing)sessions.push(clone(s));else {const ids=new Set(existing.readings.map(r=>r.id));for(const r of s.readings)if(!ids.has(r.id)){existing.readings.push(clone(r));ids.add(r.id)}}}all[i]={...clone(primary),id:previous.id,sessions};merged++}
 return {records:all,added,merged}}
export function hueforgeExport(records){return {Filaments:records.filter(r=>td(r.td)!==null&&hex(r.hex)).map(r=>({Brand:r.brand,Name:r.name+(r.spool?' · '+r.spool:''),Color:hex(r.hex).toLowerCase(),Transmissivity:r.td,Type:r.material,Owned:true,uuid:'{'+r.id+'}'}))}}
export const emptyCalibration=()=>({reminderDays:30,entries:[]});
export function localDate(d=new Date()){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
export function validDate(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const ms=Date.parse(v+'T00:00:00Z');return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===v}
export const CAL_TYPES=['lux','rgb','luxRgb','led','other','check'];
export function cleanCalibrationEntry(x){
 if(!x||!validDate(x.date)||!CAL_TYPES.includes(x.type))return null;
 const referenceTD=td(x.referenceTD),measuredTD=td(x.measuredTD);
 if(x.type==='check'&&(!str(x.reference,160)||measuredTD===null))return null;
 if(x.type==='check'&&x.referenceTD!==null&&x.referenceTD!==undefined&&String(x.referenceTD).trim()!==''&&referenceTD===null)return null;
 return {id:str(x.id,100)||uid(),date:x.date,type:x.type,device:str(x.device,100),firmware:str(x.firmware,80),reference:x.type==='check'?str(x.reference,160):'',referenceTD:x.type==='check'?referenceTD:null,measuredTD:x.type==='check'?measuredTD:null,notes:str(x.notes,1000),updatedAt:str(x.updatedAt,80)};
}
export function calibrationFrom(payload){
 if(payload?.application!=='GioTD Studio'&&payload?.schema!=='giotd-studio-v1')return null;
 const source=payload.calibration;if(source===undefined)return null;
 if(!source||!Array.isArray(source.entries)||source.entries.length>10000)throw Error('INVALID_CALIBRATION');
 const reminderDays=source.reminderDays;
 if(!Number.isInteger(reminderDays)||reminderDays<0||reminderDays>3650)throw Error('INVALID_CALIBRATION');
 const entries=source.entries.map(cleanCalibrationEntry);
 if(entries.some(e=>!e)||new Set(entries.map(e=>e.id)).size!==entries.length)throw Error('INVALID_CALIBRATION');
 return {reminderDays,entries};
}
export function mergeCalibration(current,incoming,{adoptReminder=false}={}){
 if(!incoming)return clone(current);
 const entries=clone(current.entries),seen=new Set(entries.map(e=>e.id));
 for(const e of incoming.entries)if(!seen.has(e.id)){entries.push(clone(e));seen.add(e.id)}
 return {reminderDays:adoptReminder?incoming.reminderDays:current.reminderDays,entries};
}
// Calendar days, independent of DST/UTC display. Checks do not count as calibration.
export function calibrationStatus(log,today=localDate()){
 const last=log.entries.filter(e=>e.type!=='check'&&e.date<=today).sort((a,b)=>b.date.localeCompare(a.date))[0];
 if(!last)return {last:null,days:null,due:false,enabled:log.reminderDays>0};
 const days=Math.round((Date.parse(today+'T00:00:00Z')-Date.parse(last.date+'T00:00:00Z'))/86400000);
 return {last,days,due:log.reminderDays>0&&days>=log.reminderDays,enabled:log.reminderDays>0};
}
export function backupExport(records,calibration=emptyCalibration()){return {application:'GioTD Studio',schema:'giotd-studio-v1',version:VERSION,exportedAt:now(),records:clone(records),calibration:clone(calibration)}}
const escCSV=x=>{let s=String(x??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
export function csvExport(records){const rows=[['Brand','Material','Family','Filament','Spool','Final TD','TD method','Final HEX','Color method','Session','Reading','End','TD','HEX','Date']];for(const x of records){const base=[x.brand,x.material,x.family,x.name,x.spool,x.td,x.tdMethod,x.hex,x.colorMethod];if(!x.sessions.length)rows.push(base);for(const s of x.sessions)s.readings.forEach((v,i)=>rows.push([...base,s.id,i+1,v.end,v.td,v.hex,v.date]));}return '\uFEFF'+rows.map(r=>r.map(escCSV).join(';')).join('\r\n')}

// Library-only tools; never mutate source records.
const folded=v=>String(v??'').trim().toLowerCase();
function colorOrder(value){
 const rgb=channels(value); if(!rgb)return [2,0,0,0];
 const [r,g,b]=rgb.map(v=>v/255),max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min,l=(max+min)/2;
 if(delta<.035)return [0,l,0,0];
 let h=max===r?(g-b)/delta:max===g?(b-r)/delta+2:(r-g)/delta+4;
 h=(h+6)%6;return [1,h,l,delta];
}
function compareColor(a,b){const x=colorOrder(a.hex),y=colorOrder(b.hex);for(let i=0;i<x.length;i++){if(x[i]!==y[i])return x[i]-y[i]}return 0}
export function filterLibrary(records,{query='',brand='',material='',status='all',sort='name',language='it'}={}){
 const q=folded(query),br=folded(brand),mat=folded(material);
 const result=records.filter(r=>(!q||folded([r.brand,r.family,r.material,r.name,r.spool,r.hex,r.rfidHex,...(r.catalogCodes||[])].join(' ')).includes(q))&&(!br||folded(r.brand)===br)&&(!mat||folded(r.material)===mat)&&(status==='all'||status==='measured'&&r.source==='TD-1S'||status==='imported'&&r.source!=='TD-1S'));
 const name=(a,b)=>[a.brand,a.name,a.spool].join(' ').localeCompare([b.brand,b.name,b.spool].join(' '),language,{numeric:true,sensitivity:'base'});
 return result.sort((a,b)=>(sort==='tdAsc'?a.td-b.td:sort==='tdDesc'?b.td-a.td:sort==='color'?compareColor(a,b):sort==='recent'?String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')):0)||name(a,b));
}
export function backupStatus(last,changed,days,hasData,today=now()){
 const ts=Date.parse(today),l=Date.parse(last),c=Date.parse(changed);
 const validLast=Number.isFinite(l)&&l<=ts;
 const age=validLast?Math.floor((ts-l)/86400000):null;
 const modified=Number.isFinite(c)&&(!validLast||c>l);
 return {last:validLast?last:'',age,modified,due:!!hasData&&days>0&&(!validLast||age>=days||modified),enabled:days>0};
}
export function newerVersion(candidate,current=VERSION){
 if(!/^\d+\.\d+\.\d+$/.test(candidate||'')||!/^\d+\.\d+\.\d+$/.test(current||''))return false;
 const a=candidate.split('.').map(Number),b=current.split('.').map(Number);
 for(let i=0;i<3;i++){if(a[i]!==b[i])return a[i]>b[i]}return false;
}
