import {VERSION,KEY,uid,now,clone,hex,td,round,stats,quality,selectedTD,selectedHEX,Series,blank,normalizeRecord,importRecords,mergeRecords,hueforgeExport,backupExport,csvExport,catalogMatches,colorStats,suspiciousReadings,emptyCalibration,calibrationFrom,mergeCalibration,calibrationStatus,cleanCalibrationEntry,localDate,validDate,filterLibrary,backupStatus,newerVersion} from './core.js?v=0.3.0';
import {TDSerial} from './serial.js?v=0.3.0';
import {tr,HELP} from './i18n.js?v=0.3.0';
const $=id=>document.getElementById(id);
const val=id=>$(id).value;
const set=(id,x)=>$(id).value=x??'';
const txt=(id,x)=>$(id).textContent=x;
const make=(tag,content='',cls='')=>{const el=document.createElement(tag);el.textContent=content;if(cls)el.className=cls;return el};
const option=(value,label)=>{const o=make('option',label);o.value=value;return o};
const pref=(key,fallback)=>{try{return localStorage.getItem(key)||fallback}catch{return fallback}};
const writePref=(key,v)=>{try{localStorage.setItem(key,v);return true}catch{return false}};
let lang=pref('giotd-lang','it')==='en'?'en':'it',theme=pref('giotd-theme','dark')==='light'?'light':'dark';
const t=(key,vars)=>tr(lang,key,vars);
const format=(v,n=3)=>v===null||v===undefined||!Number.isFinite(Number(v))?'—':Number(v).toLocaleString(lang==='it'?'it-IT':'en-US',{minimumFractionDigits:0,maximumFractionDigits:n,useGrouping:false});
const dateText=v=>v&&!isNaN(Date.parse(v))?new Date(v).toLocaleString(lang==='it'?'it-IT':'en-US'):'—';
const timeText=v=>v&&!isNaN(Date.parse(v))?new Date(v).toLocaleTimeString(lang==='it'?'it-IT':'en-US'):'—';
let records=[],storedRaw=null,storageBlocked=false,catalog={families:[],version:'',notice:{}},draft=blank(),activeId=null,viewSessionId='',series=new Series(),dirty=false,lastDevice='disconnected',tab='measure',savedTD=null,savedHex='',catalogId='',selected=new Set(),lastBanner=null,installPrompt=null;
let calLog=emptyCalibration(),calEditId='',calDirty=false;
const BACKUP_LAST='giotd-backup-last',BACKUP_CHANGED='giotd-backup-changed',BACKUP_DAYS='giotd-backup-days';
const storedBackupDays=Number(pref(BACKUP_DAYS,'7'));
let backupDays=Number.isInteger(storedBackupDays)&&storedBackupDays>=0&&storedBackupDays<=3650?storedBackupDays:7,backupLast=pref(BACKUP_LAST,''),backupChanged=pref(BACKUP_CHANGED,''),compareOpen=false,updateState='updateUnchecked',remoteVersion='';
function notify(key,vars={},kind='ok'){lastBanner={key,vars,kind};const box=$('banner');box.hidden=false;box.className='banner '+kind;box.textContent=t(key,vars);}
function clearBanner(){lastBanner=null;$('banner').hidden=true}
function load(){try{storedRaw=localStorage.getItem(KEY);if(storedRaw){const payload=JSON.parse(storedRaw);if(!Array.isArray(payload.records))throw Error();const parsed=importRecords(payload);if(parsed.skipped.invalid||parsed.skipped.examples)throw Error();records=parsed.records;calLog=calibrationFrom(payload)||emptyCalibration()}}catch{storageBlocked=true;notify('storageError',{},'bad')}}
function persist(){try{if(storageBlocked)throw Error('blocked');if(localStorage.getItem(KEY)!==storedRaw){notify('tabConflict',{},'bad');return false}const blob=JSON.stringify(backupExport(records,calLog));localStorage.setItem(KEY,blob);storedRaw=blob;backupChanged=now();writePref(BACKUP_CHANGED,backupChanged);renderBackupStatus();return true}catch{notify('memoryOnly',{},'bad');return false}}
function download(name,data,type='application/json'){const a=make('a');const u=URL.createObjectURL(new Blob([data],{type}));a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
function swatch(el,c){el.classList.toggle('empty',!c);el.style.background=c||'';}
function swatches(parent,colors){parent.replaceChildren();if(!colors.length){parent.append(make('span','','swatch empty'));return}for(const c of colors){const item=make('span','','swatch');item.style.background=c;item.title=c;parent.append(item)}}
function confirmDiscard(){return !dirty&&!series.armed||confirm(t('confirmDiscard'))}
function navigate(next){tab=next;for(const p of document.querySelectorAll('.page'))p.hidden=p.id!=='page-'+next;for(const b of document.querySelectorAll('[data-tab]')){const on=b.dataset.tab===next;b.classList.toggle('active',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}if(next==='library')renderLibrary();if(next==='about')renderUpdate();if(next==='catalog')renderCatalog();if(next==='help')renderHelp();if(next==='calibration')renderCalibration();window.scrollTo({top:0,behavior:'instant'})}
function applyLanguage(){document.documentElement.lang=lang;set('lang',lang);for(const node of document.querySelectorAll('[data-i18n]'))node.textContent=t(node.dataset.i18n);txt('theme',t(theme==='dark'?'light':'dark'));txt('demo',t(series.mode==='demo'?'endDemo':'demo'));if(lastBanner)notify(lastBanner.key,lastBanner.vars,lastBanner.kind);buildPicker(true);renderDevice();renderMeasure();renderLibrary();renderCatalog();renderHelp();renderCalibration();renderBackupStatus();renderUpdate();}
function applyTheme(){document.documentElement.dataset.theme=theme;txt('theme',t(theme==='dark'?'light':'dark'));document.querySelector('meta[name=theme-color]').content=theme==='dark'?'#111b25':'#eef3f6'}
function getCatalogCodes(strict=false){const raw=val('official').trim();if(!raw)return [];const pieces=raw.split(/[,;\s]+/).filter(Boolean);if(strict&&pieces.some(x=>!hex(x)))throw Error('invalidCatalog');return [...new Set(pieces.map(hex).filter(Boolean))]}
function identity(strict=false){const rfid=hex(val('rfid'));if(strict&&val('rfid').trim()&&!rfid)throw Error('invalidRFID');const d={brand:val('brand').trim(),material:val('material').trim(),family:val('family').trim(),name:val('name').trim(),spool:val('spool').trim(),rfidHex:rfid,catalogCodes:getCatalogCodes(strict),catalogId,notes:val('notes').trim()};if(strict&&(!d.brand||!d.material||!d.name))throw Error('invalidIdentity');return d}
function updateIdentityFields(d){for(const k of ['brand','material','family','name','spool','notes'])set(k,d[k]);set('rfid',d.rfidHex);set('official',(d.catalogCodes||[]).join(', '));catalogId=d.catalogId||''}
function updateHexWarning(){const r=hex(val('rfid')),codes=getCatalogCodes(),warn=$('hexWarning');let msg='';if(val('rfid').trim()&&!r)msg=t('invalidRFID');else if(val('official').trim()&&val('official').split(/[,;\s]+/).filter(Boolean).some(c=>!hex(c)))msg=t('invalidCatalog');else if(r&&codes.length&&!codes.includes(r))msg=t('catalogConflict');else if(codes.length>1)msg=t('multi');warn.hidden=!msg;warn.textContent=msg;}
function renderRFIDMatches(){
 const raw=val('rfid').trim(),code=hex(raw),box=$('rfidMatchBox'),rows=$('rfidMatchRows');rows.replaceChildren();box.hidden=!raw;
 if(!raw)return;
 if(!code){txt('rfidMatchStatus',t('invalidRFID'));return}
 if(!catalog.families.length){txt('rfidMatchStatus',t('catalogError'));return}
 const results=catalogMatches(catalog,code);
 txt('rfidMatchStatus',t(results.length===0?'rfidNotFound':results.length===1?'rfidMatchOne':'rfidMatchMany',{hex:code,n:results.length}));
 for(const {family,color} of results){
  const row=make('div','','match-row'),symbol=make('span','','swatch'),name=make('div','','match-name');
  swatch(symbol,code);name.append(make('strong',family.name+' · '+color.name),make('div',family.material+' · '+code,'muted mono'));
  const button=libraryButton('rfidApply',()=>{useCatalog(family,color);renderResults('rfid');renderRFIDMatches()},'accent');
  if(catalogId===color.id&&val('name')===family.name+' '+color.name){button.disabled=true;button.textContent=t('rfidApplied')}
  row.append(symbol,name,button);rows.append(row);
 }
}
function defaults(){set('tdMethod','median');set('customTD','');set('customHex','');$('hexMethod').replaceChildren();renderResults('default')}
function resetLiveSeries(){const target=Math.max(1,Math.min(30,Number(val('target'))||5)),tol=Number(val('tolerance'))>0?Number(val('tolerance')):.3;series=new Series(target,tol);viewSessionId='';set('target',target);set('tolerance',tol);defaults();}
function newSpool(source=null,skip=false){if(!skip&&!confirmDiscard())return false;const old=source;draft=old?{...blank(),brand:old.brand,material:old.material,family:old.family,name:old.name,catalogCodes:clone(old.catalogCodes||[]),catalogId:old.catalogId,rfidHex:old.rfidHex,notes:old.notes}:blank();activeId=null;savedTD=null;savedHex='';updateIdentityFields(draft);syncPicker(draft);resetLiveSeries();dirty=!!old;renderMeasure();renderDevice();navigate('measure');if(old)notify('duplicateInfo');else clearBanner();return true}
function currentRecord(){return records.find(r=>r.id===activeId)}
function loadArchived(r,sessionId,keepStored=true){const s=r.sessions.find(q=>q.id===sessionId);series=new Series(s?.target||5,s?.tolerance||.3);series.readings=clone(s?.readings||[]);series.saved=true;viewSessionId=s?.id||'';set('target',series.target);set('tolerance',series.tolerance);set('customTD',r.td);set('customHex',r.hex);savedTD=r.td;savedHex=r.hex;if(keepStored){const m=['min','max','mean','median','custom','imported'].includes(r.tdMethod)?r.tdMethod:'imported';const computed=selectedTD(series.readings,m,r.td);set('tdMethod',computed===null||Math.abs(computed-r.td)>1e-8?'imported':m);renderResults(r.colorMethod);if(computedHex()!==r.hex)renderResults('imported');}else{set('tdMethod','median');renderResults('default')}renderMeasure()}
function openRecord(r,skipConfirm=false){if(!skipConfirm&&!confirmDiscard())return;draft=clone(r);activeId=r.id;updateIdentityFields(r);syncPicker(r);loadArchived(r,r.activeSessionId,true);dirty=false;renderDevice();navigate('measure');clearBanner()}
function newSeries(){if(!confirmDiscard())return;resetLiveSeries();dirty=true;renderMeasure();renderDevice();clearBanner()}
function buildPicker(preserve=false){const oldF=preserve?val('familyPicker'):'',oldC=preserve?val('colorPicker'):'',oldFilter=val('catalogFilter');$('familyPicker').replaceChildren(option('',t('chooseFamily')));$('catalogFilter').replaceChildren(option('',t('all')));for(const f of catalog.families){$('familyPicker').append(option(f.id,f.name));$('catalogFilter').append(option(f.id,f.name))}set('familyPicker',catalog.families.some(f=>f.id===oldF)?oldF:'');set('catalogFilter',catalog.families.some(f=>f.id===oldFilter)?oldFilter:'');updatePicker(oldC)}
function chosenFamily(){return catalog.families.find(f=>f.id===val('familyPicker'))}
function chosenCatalog(){const f=chosenFamily();return {family:f,color:f?.colors.find(c=>c.id===val('colorPicker'))}}
function updatePicker(old=''){const f=chosenFamily(),sel=$('colorPicker');sel.replaceChildren(option('',t('chooseColor')));for(const c of f?.colors||[])sel.append(option(c.id,c.name+(c.hexes.length?' · '+c.hexes.join(' / '):'')));if(f?.colors.some(c=>c.id===old))set('colorPicker',old);updatePickerPreview()}
function updatePickerPreview(){const {family:f,color:c}=chosenCatalog();swatches($('pickerSwatches'),c?.hexes||[]);txt('pickerInfo',c?(c.hexes.join(' · ')||t('noCode'))+(c.hexes.length>1?' · '+t('multi'):''):'');$('pickerSource').hidden=!f;if(f)$('pickerSource').href=f.source;$('applyCatalog').disabled=!c;$('catalogNewSpool').disabled=!c}
function syncPicker(r){const f=catalog.families.find(x=>x.colors.some(c=>c.id===r.catalogId))||catalog.families.find(x=>x.name.toLowerCase()===r.family?.toLowerCase());const c=f?.colors.find(x=>x.id===r.catalogId)||f?.colors.find(x=>(f.name+' '+x.name).toLowerCase()===r.name.toLowerCase());set('familyPicker',f?.id||'');updatePicker(c?.id||'')}
function useCatalog(f,c,newRecord=false){if(!f||!c)return;if(newRecord){if(!confirmDiscard())return;newSpool(null,true)}
 // Applying a catalog correction never changes the ID of an open spool,
 // the measurement series, the selected TD, or user-entered lot/RFID/notes.
 const before=identity();const details={...before,brand:'Anycubic',family:f.name,material:f.material,name:f.name+' '+c.name,catalogCodes:clone(c.hexes),catalogId:c.id};
 updateIdentityFields(details);set('familyPicker',f.id);updatePicker(c.id);dirty=true;
 // A single published code is proposed explicitly; it can still be overridden.
 const preferred=c.hexes.length===1?'catalog:0':savedHex?'imported':val('hexMethod').startsWith('catalog:')?'default':val('hexMethod');
 renderResults(preferred);renderMeasure();notify(activeId||series.readings.length?'catalogCorrection':'catalogApplied');navigate('measure')}
function restoreProfile(){const r=currentRecord();if(r&&confirmDiscard())openRecord(r,true)}
function getTarget(){const v=Number(val('target'));return Number.isInteger(v)&&v>=1&&v<=30?v:null}
function getTolerance(){const v=Number(val('tolerance'));return Number.isFinite(v)&&v>=.01&&v<=100?v:null}
const device=new TDSerial({onReading:r=>{if(series.mode==='demo')return;series.receive(r);renderDevice();if(series.armed)renderMeasure()},onRaw:r=>{txt('raw',r)},onDisconnect:()=>{series.cancel();lastDevice='disconnected';renderDevice();renderMeasure();notify('portLost',{},'bad')}});
function renderDevice(){let state=series.mode==='demo'?'demoState':device.connecting?'connecting':device.connected?'connected':'disconnected';txt('deviceState',t(state));$('deviceDot').className='dot '+(series.mode==='demo'?'demo':device.connected?'connected':'');$('connect').disabled=device.connected||device.connecting;$('connectAny').disabled=device.connected||device.connecting;$('disconnect').disabled=!device.connected;$('calDisconnect').disabled=!device.connected;$('demo').disabled=device.connected||device.connecting;txt('demo',t(series.mode==='demo'?'endDemo':'demo'));$('deviceHint').textContent=t(series.mode==='demo'?'demoWarning':!globalThis.isSecureContext||!navigator.serial?'unsupported':'connectHint');const r=series.latest;txt('liveTD',r?format(r.td):'—');txt('liveHex',r?.hex||'—');swatch($('liveSwatch'),r?.hex);txt('progress',series.readings.length+' / '+series.target);$('progressBar').max=Math.max(1,series.target);$('progressBar').value=series.readings.length;$('useLatestTD').disabled=!(device.connected&&series.mode==='live'&&series.latest)}
async function connectDevice(filtered){if(series.mode==='demo'){if(!confirmDiscard())return;resetLiveSeries();dirty=false}try{const promise=device.connect(filtered);renderDevice();await promise;series.cancel();series.latest=null;txt('raw','—');clearBanner()}catch(e){notify(e.message==='UNSUPPORTED'?'unsupported':e.name==='NotFoundError'?'portCanceled':'portBusy',{},e.name==='NotFoundError'?'ok':'bad')}finally{renderDevice();renderMeasure()}}
async function disconnectDevice(){await device.disconnect();series.cancel();renderDevice();renderMeasure();notify('disconnectedMsg')}
function toggleDemo(){if(device.connected)return;if(series.mode==='demo'){resetLiveSeries();dirty=false;clearBanner();renderMeasure();renderDevice();return}if(!confirmDiscard())return;resetLiveSeries();series.mode='demo';dirty=false;renderMeasure();renderDevice();notify('demoWarning',{},'bad')}
function arm(){if(!device.connected&&series.mode!=='demo'){notify('connectFirst',{},'bad');return}if(!series.arm())return;dirty=true;if(series.mode==='demo'){const n=series.readings.length;series.receive({td:5.48+[0,.04,.01,.03,.02,.05][n%6],hex:['#EFF0EE','#EEF0EF','#EFF0F1'][n%3],date:now()});txt('raw','DEMO — synthetic')}renderDevice();renderMeasure()}
function record(){if(series.record()){dirty=true;renderDevice();renderMeasure()}}
function cancelArm(){series.cancel();renderMeasure()}
function undo(){if(series.undo()){dirty=true;renderDevice();renderMeasure()}}
function fillHistory(){const r=currentRecord(),sel=$('history');$('historyBox').hidden=!r?.sessions.length;sel.replaceChildren(option('',t('newSeries')));for(const s of r?.sessions||[]){const st=stats(s.readings);sel.append(option(s.id,dateText(s.date)+' · '+s.readings.length+' · '+format(st?.median)+' mm'))}set('history',viewSessionId)}
function renderMeasure(){const r=currentRecord();txt('editingLabel',r?t('editing',{name:val('name')+(val('spool')?' · '+val('spool'):'')}):t('newLabel'));$('editActions').hidden=!(r&&series.saved);txt('seriesMode',series.saved?t('seriesReview'):t('seriesNew',{n:series.target}));fillHistory();$('target').disabled=series.saved||series.armed;$('tolerance').disabled=series.saved||series.armed;const n=series.readings.length;txt('guide',series.saved?t('guideReview'):n>=series.target?t('guideDone'):series.candidate?t('guideReady'):series.armed?t('guideWait',{end:n%2?'B':'A'}):t('guideStart',{end:n%2?'B':'A'}));$('steps').replaceChildren();for(let i=0;i<Math.max(n,series.target);i++){const el=make('div','','step'+(i<n?' done':i===n&&!series.saved?' next':''));el.append(make('b',i<n?format(series.readings[i].td):String(i+1)),make('small',t('end')+' '+(series.readings[i]?.end||(i%2?'B':'A'))));$('steps').append(el)}
 $('arm').disabled=series.saved||series.armed||n>=series.target;$('capture').disabled=!series.armed||!series.candidate||series.saved;$('cancel').disabled=!series.armed;$('undo').disabled=!n||series.saved;const rows=$('readingRows');rows.replaceChildren();if(!n){const tr=make('tr'),cell=make('td',t('noReadings'),'empty-row');cell.colSpan=5;tr.append(cell);rows.append(tr)}else {const flagged=new Set(suspiciousReadings(series.readings,series.tolerance).indices);series.readings.forEach((v,i)=>{const tr=make('tr');const index=make('td',String(i+1)+(flagged.has(i)?' !':''));if(flagged.has(i)){tr.className='suspect-row';index.title=t('suspect')}tr.append(index,make('td',v.end||'—'),make('td',format(v.td),'mono'));const c=make('td','','hex-cell'),sw=make('span','','swatch');swatch(sw,v.hex);c.append(sw,document.createTextNode(v.hex));tr.append(c,make('td',timeText(v.date)));rows.append(tr)})}updateHexWarning();renderRFIDMatches();renderResults();renderTDChart();renderSessionCompare();renderDevice()}
function computedHex(){return selectedHEX(series.readings,val('hexMethod'),{catalogCodes:getCatalogCodes(),rfidHex:val('rfid'),customHex:val('customHex'),importedHex:savedHex})}
function computedTD(){return selectedTD(series.readings,val('tdMethod'),val('tdMethod')==='imported'?savedTD:val('customTD'))}
function renderResults(preferred){const s=stats(series.readings),q=quality(series.readings,series.target,series.tolerance);txt('statMin',format(s?.min));txt('statMax',format(s?.max));txt('statMean',format(s?.mean));txt('statMedian',format(s?.median));txt('statStdDev',format(s?.stdDev));txt('statRange',format(s?.range));$('qualityBox').className='quality '+q;txt('qualityLabel',t('q_'+q));txt('qualityDetail',s?t('range',{range:format(s.range),tolerance:format(series.tolerance)}):'—');$('tdMethod').querySelector('[value=imported]').disabled=savedTD===null;$('customTDBox').hidden=val('tdMethod')!=='custom';const previous=preferred??val('hexMethod'),select=$('hexMethod'),codes=getCatalogCodes(),rfid=hex(val('rfid'));const candidates=[option('',t('selectColor'))];for(const [i,c] of codes.entries())candidates.push(option('catalog:'+i,t('officialChoice',{n:i+1,hex:c})));if(rfid)candidates.push(option('rfid',t('rfidChoice',{hex:rfid})));const average=colorStats(series.readings).mean;if(average)candidates.push(option('mean',t('meanHexChoice',{hex:average})));series.readings.forEach((r,i)=>candidates.push(option('reading:'+r.id,t('sensorChoice',{n:i+1,hex:r.hex}))));if(savedHex)candidates.push(option('imported',t('storedChoice',{hex:savedHex})));candidates.push(option('custom',t('customChoice')));select.replaceChildren(...candidates);let choice=previous;if(choice==='default'||!choice||!candidates.some(c=>c.value===choice)){choice=codes.length===1?'catalog:0':rfid?'rfid':series.readings.length?'reading:'+series.readings[0].id:savedHex?'imported':''}set('hexMethod',choice);$('customHexBox').hidden=choice!=='custom';const finalTD=computedTD(),finalHex=computedHex();txt('chosenTD',format(finalTD)+' mm');txt('chosenHex',finalHex||'—');swatch($('chosenSwatch'),finalHex);const reviewing=!!(activeId&&series.saved);$('save').disabled=series.mode==='demo'||series.armed||(!series.readings.length&&!reviewing)||finalTD===null||!finalHex;$('saveChanges').disabled=!reviewing||$('save').disabled;txt('save',t(reviewing?'saveChanges':'save'));txt('saveHint',t(series.mode==='demo'?'demoWarning':reviewing?'editHint':'saveHint'));renderColorComparison(finalHex)}
function renderColorComparison(finalHex){
 const codes=getCatalogCodes(),rgb=colorStats(series.readings),rfid=hex(val('rfid')),list=$('colorComparison');
 list.replaceChildren();
 const add=(label,value,selected=false)=>{const tile=make('div','','color-tile'+(selected?' selected':'')),sample=make('span','','swatch');swatch(sample,value);tile.append(sample,make('strong',label),make('code',value||'—'));list.append(tile)};
 if(codes.length)codes.forEach((c,i)=>add(t('catalogColorShort')+(codes.length>1?' '+(i+1):''),c));
 else add(t('catalogColorShort'),'');
 add('RFID',rfid);add(t('meanRGB'),rgb.mean);add(t('finalColor'),finalHex,true);
 const warn=$('saturationWarning');warn.hidden=rgb.edgeCount===0;
 if(rgb.edgeCount){const channels=rgb.channels.map(c=>[c.low?c.name+' 0 ('+c.low+')':'',c.high?c.name+' 255 ('+c.high+')':''].filter(Boolean).join(', ')).join(' · ');
 warn.textContent=t('rgbEdge',{n:rgb.edgeCount,total:rgb.count,channels})}
}
const svgNS='http://www.w3.org/2000/svg';
function svgEl(tag,attrs={},text=''){const node=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));if(text)node.textContent=text;return node}
function renderTDChart(){
 const svg=$('tdChart'),readings=series.readings,s=stats(readings),n=readings.length,suspect=suspiciousReadings(readings,series.tolerance);
 svg.replaceChildren();svg.setAttribute('aria-label',t('tdChart'));txt('chartCount',t('chartReadings',{n}));
 const add=(tag,attrs,text)=>{const x=svgEl(tag,attrs,text);svg.append(x);return x};
 add('title',{},t('tdChart'));
 if(!s){add('text',{x:320,y:115,'text-anchor':'middle'},t('noReadings'));txt('anomalyStatus',t('anomalyNeed'));return}
 const pad=Math.max(.025,(s.max-s.min)*.12,Math.abs(s.median)*.015),lo=Math.max(0,s.min-pad),hi=s.max+pad,span=hi-lo;
 const W=640,left=62,right=W-18,top=17,bottom=178,x=i=>n===1?(left+right)/2:left+i*(right-left)/(n-1),y=td=>bottom-(td-lo)*(bottom-top)/span;
 for(let i=0;i<=4;i++){const v=lo+i*span/4,yy=y(v);add('line',{x1:left,x2:right,y1:yy,y2:yy,class:'chart-grid'});add('text',{x:left-8,y:yy+4,'text-anchor':'end'},format(v))}
 add('line',{x1:left,x2:left,y1:top,y2:bottom,class:'chart-axis'});add('line',{x1:left,x2:right,y1:bottom,y2:bottom,class:'chart-axis'});
 add('line',{x1:left,x2:right,y1:y(s.median),y2:y(s.median),class:'chart-median'});
 add('text',{x:right-2,y:Math.max(top+9,y(s.median)-6),'text-anchor':'end'},t('median')+' '+format(s.median));
 if(n>1)add('polyline',{points:readings.map((r,i)=>x(i)+','+y(r.td)).join(' '),class:'chart-series'});
 const ticks=new Set(Array.from({length:Math.min(7,n)},(_,i)=>n===1?0:Math.round(i*(n-1)/(Math.min(7,n)-1))));
 const flagged=new Set(suspect.indices);
 readings.forEach((r,i)=>{const dot=add('circle',{cx:x(i),cy:y(r.td),r:flagged.has(i)?5.5:4,class:flagged.has(i)?'chart-point-suspect':'chart-point'});dot.append(svgEl('title',{},t('reading')+' '+(i+1)+' · '+format(r.td)+' mm · '+r.hex));if(ticks.has(i))add('text',{x:x(i),y:bottom+18,'text-anchor':'middle'},String(i+1)+(r.end?' '+r.end:''))});
 add('text',{x:(left+right)/2,y:216,'text-anchor':'middle'},t('reading'));
 txt('anomalyStatus',suspect.threshold===null?t('anomalyNeed'):suspect.indices.length?t('anomalyFound',{n:suspect.indices.map(i=>i+1).join(', '),threshold:format(suspect.threshold)}):t('anomalyNone',{threshold:format(suspect.threshold)}));
}
function renderSessionCompare(){
 const r=currentRecord(),rows=$('sessionCompareRows'),list=r?.sessions||[];rows.replaceChildren();$('sessionCompareBox').hidden=list.length<2;
 for(const session of [...list].sort((a,b)=>b.date.localeCompare(a.date))){
  const s=stats(session.readings),row=make('tr');if(viewSessionId===session.id)row.className='active';
  const date=make('td',dateText(session.date));date.append(make('small',t('q_'+session.quality)));
  row.append(date,make('td',String(s?.count||0)),...['min','max','mean','median','stdDev','range'].map(k=>make('td',format(s?.[k]),'mono')));
  const action=make('td'),button=libraryButton('reviewSeries',()=>reviewHistory(session.id));button.disabled=viewSessionId===session.id;action.append(button);row.append(action);rows.append(row);
 }
}
function reviewHistory(wanted){
 const r=currentRecord();if(!r)return;
 if(!confirmDiscard()){set('history',viewSessionId);return}
 if(wanted){loadArchived(r,wanted,wanted===r.activeSessionId);dirty=wanted!==r.activeSessionId}
 else{resetLiveSeries();dirty=true;renderMeasure()}
}
function exportSnapshot(){return {td:computedTD(),hex:computedHex(),tdMethod:val('tdMethod'),colorMethod:val('hexMethod')}}
function save(){if(series.mode==='demo')return notify('demoWarning',{},'bad');let d;try{d=identity(true)}catch(e){return notify(e.message,{},'bad')}const selection=exportSnapshot();if(selection.td===null||!selection.hex)return notify('invalidSelection',{},'bad');if(!series.readings.length&&!(activeId&&series.saved))return notify('needReading',{},'bad');const dupe=records.find(r=>r.id!==activeId&&[r.brand,r.material,r.name,r.spool].map(v=>v.trim().toLowerCase()).join('|')===[d.brand,d.material,d.name,d.spool].map(v=>v.toLowerCase()).join('|'));if(dupe)return notify('duplicate',{},'bad');
 const q=quality(series.readings,series.target,series.tolerance);if(!series.saved&&q!=='repeatable'&&!confirm(t('confirmUnstable')))return;
 const prev=currentRecord(),sessions=clone(prev?.sessions||[]);let id=viewSessionId;if(!series.saved&&series.readings.length){const session=series.makeSession();sessions.push(session);id=session.id}const source=!series.saved&&series.readings.length?'TD-1S':prev?.source||'TD-1S';const status=series.saved?(prev?.activeSessionId===id?prev.quality:sessions.find(s=>s.id===id)?.quality||prev?.quality||'legacy'):q;const item={...blank(),...d,...selection,id:prev?.id||draft.id,sessions,activeSessionId:id,source,quality:status,createdAt:prev?.createdAt||now(),updatedAt:now()};const i=records.findIndex(r=>r.id===item.id);if(i<0)records.push(item);else records[i]=item;
 const ok=persist();draft=clone(item);activeId=item.id;savedTD=item.td;savedHex=item.hex;viewSessionId=id;series.saved=true;series.cancel();dirty=false;renderMeasure();renderLibrary();if(ok)notify(prev&&sessions.length===(prev.sessions||[]).length?'changesSaved':'saved',{name:item.name,td:format(item.td),hex:item.hex})}
function libraryRows(){return filterLibrary(records,{query:val('libSearch'),brand:val('libBrand'),material:val('libMaterial'),status:val('libStatus'),sort:val('libSort'),language:lang})}
function libraryButton(label,fn,cls='quiet'){const b=make('button',t(label),cls);b.type='button';b.onclick=fn;return b}
function renderLibrary(){const brands=[...new Set(records.map(r=>r.brand))].sort((a,b)=>a.localeCompare(b,lang)),oldBrand=val('libBrand');$('libBrand').replaceChildren(option('',t('all')),...brands.map(v=>option(v,v)));set('libBrand',brands.includes(oldBrand)?oldBrand:'');const materials=[...new Set(records.map(r=>r.material))].sort(),old=val('libMaterial');$('libMaterial').replaceChildren(option('',t('all')),...materials.map(v=>option(v,v)));set('libMaterial',materials.includes(old)?old:'');$('brandList').replaceChildren(...[...new Set(['Anycubic',...records.map(r=>r.brand)])].map(v=>option(v,v)));txt('navCount',String(records.length));txt('librarySummary',t('librarySummary',{n:records.length,m:records.filter(r=>r.source==='TD-1S').length}));selected=new Set([...selected].filter(id=>records.some(r=>r.id===id)));const rowset=libraryRows(),tbody=$('libRows');tbody.replaceChildren();$('selectAll').checked=rowset.length>0&&rowset.every(r=>selected.has(r.id));$('selectAll').indeterminate=rowset.some(r=>selected.has(r.id))&&!$('selectAll').checked;txt('selectedCount',t('selectedCount',{n:selected.size}));txt('visibleCount',t('visibleCount',{n:rowset.length,total:records.length}));$('clearSelection').disabled=!selected.size;$('compareSelected').disabled=selected.size<2;renderComparison();renderBackupStatus();$('exportSelected').disabled=!selected.size;$('exportAll').disabled=!records.length;$('exportCSV').disabled=!records.length;
 if(!rowset.length){const tr=make('tr'),cell=make('td',t(records.length?'noMatch':'emptyLibrary'),'empty-row');cell.colSpan=7;tr.append(cell);tbody.append(tr);return}
 for(const r of rowset){const tr=make('tr'),tdCheck=make('td'),check=make('input');check.type='checkbox';check.checked=selected.has(r.id);check.setAttribute('aria-label',r.name);check.onchange=()=>{check.checked?selected.add(r.id):selected.delete(r.id);renderLibrary()};tdCheck.append(check);const title=make('td');title.append(make('strong',r.brand+' · '+r.name),make('small',r.material+(r.family?' · '+r.family:'')));const color=make('td','','hex-cell'),sw=make('span','','swatch');swatch(sw,r.hex);color.append(sw,document.createTextNode(r.hex));const source=make('td');source.append(make('span',r.source==='TD-1S'?'TD-1S':t('imported')),make('small',t('readingsSaved',{n:r.sessions.reduce((a,s)=>a+s.readings.length,0)})),make('small',t('q_'+(r.quality||'legacy'))));const actions=make('td');actions.append(libraryButton('open',()=>openRecord(r)),document.createTextNode(' '),libraryButton('copy',()=>newSpool(r)),document.createTextNode(' '),libraryButton('delete',()=>deleteRecord(r)));tr.append(tdCheck,title,make('td',r.spool||'—'),make('td',format(r.td),'mono'),color,source,actions);tbody.append(tr)}
}
function renderComparison(){
 const list=records.filter(r=>selected.has(r.id)).sort((a,b)=>a.td-b.td),rows=$('compareRows');
 if(list.length<2)compareOpen=false;
 $('compareBox').hidden=!compareOpen;rows.replaceChildren();
 if(!compareOpen)return;
 const low=list[0].td,high=list.at(-1).td;
 txt('compareSummary',t('compareSummary',{n:list.length,min:format(low),max:format(high),range:format(high-low)}));
 for(const r of list){
  const tr=make('tr'),name=make('td'),color=make('td','','hex-cell'),sw=make('span','','swatch'),bar=make('td'),track=make('div','','compare-track'),fill=make('div','','compare-fill');
  name.append(make('strong',r.brand+' · '+r.name),make('div',[r.material,r.spool].filter(Boolean).join(' · '),'muted'));
  swatch(sw,r.hex);color.append(sw,document.createTextNode(r.hex));fill.style.width=(100*r.td/high)+'%';track.append(fill);track.setAttribute('aria-hidden','true');bar.append(track);
  tr.append(name,color,make('td',format(r.td),'mono'),bar,make('td',String(r.sessions.reduce((n,x)=>n+x.readings.length,0))),make('td',r.source==='TD-1S'?'TD-1S':t('imported')));rows.append(tr);
 }
}
function renderBackupStatus(){
 backupLast=pref(BACKUP_LAST,backupLast);backupChanged=pref(BACKUP_CHANGED,backupChanged);
 const status=backupStatus(backupLast,backupChanged,backupDays,records.length+calLog.entries.length>0);
 txt('backupLastDate',status.last?dateText(status.last):t('backupNever'));
 const message=!status.enabled?'backupDisabled':!status.last?'backupMissing':status.modified?'backupChanges':status.due?'backupOverdue':'backupCurrent';
 txt('backupStatusText',t(message,{days:status.age??0,limit:backupDays}));
 $('backupStatusText').className='muted'+(status.due?' due':'');$('backupNotice').hidden=!status.due;txt('backupNoticeText',t(message,{days:status.age??0,limit:backupDays}));
}
function saveBackupReminder(){
 const raw=val('backupDays').trim(),days=Number(raw);
 if(!raw||!Number.isInteger(days)||days<0||days>3650)return notify('calInvalidReminder',{},'bad');
 if(!writePref(BACKUP_DAYS,String(days)))return notify('backupPrefError',{},'bad');
 backupDays=days;renderBackupStatus();notify('calReminderSaved');
}
function renderUpdate(){
 txt('aboutVersion',VERSION);txt('updateStatus',t(updateState,{version:remoteVersion||VERSION}));const available=updateState==='updateAvailable';$('updateNotice').hidden=!available;$('reloadApp').hidden=!available;$('checkUpdate').disabled=updateState==='updateChecking';txt('updateNoticeText',t('updateAvailable',{version:remoteVersion}));
}
async function checkForUpdate(){
 if(updateState==='updateChecking')return;updateState='updateChecking';renderUpdate();
 try{const response=await fetch('./version.json',{cache:'no-store'});if(!response.ok)throw Error();const v=await response.json();if(typeof v.version!=='string'||!/^\d+\.\d+\.\d+$/.test(v.version))throw Error();remoteVersion=v.version;updateState=newerVersion(remoteVersion)?'updateAvailable':'updateCurrent';}catch{updateState='updateUnavailable';}renderUpdate();
}
function reloadApplication(){
 if(dirty||calDirty||device.connected||device.connecting||series.armed)return notify('updateSaveFirst',{},'bad');
 if(confirm(t('updateConfirm')))window.location.reload();
}
function deleteRecord(r){if(!confirm(t('confirmDelete')))return;if(activeId===r.id&&!confirmDiscard())return;records=records.filter(x=>x.id!==r.id);selected.delete(r.id);if(activeId===r.id){newSpool(null,true);navigate('library')}const ok=persist();renderLibrary();if(ok)notify('deleted')}
function exportHF(only){const list=only?records.filter(r=>selected.has(r.id)):records;if(!list.length)return notify('selectSome',{},'bad');if(list.some(r=>r.source!=='TD-1S'||['single','unstable','incomplete'].includes(r.quality))&&!confirm(t('warningExport')))return;const payload=hueforgeExport(list);download('GioTD_HueForge.json',JSON.stringify(payload,null,2));notify('exported',{n:payload.Filaments.length})}
function backup(){download('GioTD_backup.json',JSON.stringify(backupExport(records,calLog),null,2));backupLast=now();const ok=writePref(BACKUP_LAST,backupLast);renderBackupStatus();notify(ok?'backupSaved':'backupPrefError',{n:records.length,c:calLog.entries.length},ok?'ok':'bad')}
async function importFile(e){const f=e.target.files?.[0];if(!f)return;try{if(f.size>20*1024*1024)throw Error();const payload=JSON.parse(await f.text()),parsed=importRecords(payload),incoming=calibrationFrom(payload),merged=mergeRecords(records,parsed.records),oldCount=calLog.entries.length;records=merged.records;calLog=mergeCalibration(calLog,incoming,{adoptReminder:!calLog.entries.length&&calLog.reminderDays===30});set('calReminder',calLog.reminderDays);const ok=persist();renderLibrary();renderCalibration();if(ok)notify('importReport',{added:merged.added,merged:merged.merged,...parsed.skipped,cal:calLog.entries.length-oldCount})}catch{notify('importError',{},'bad')}e.target.value=''}
function renderCatalog(){const total=catalog.families.reduce((n,f)=>n+f.colors.length,0);txt('catalogSummary',t('catalogSummary',{n:total,families:catalog.families.length,date:catalog.version||'—'}));txt('catalogNotice',catalog.notice?.[lang]||'');const filter=val('catalogFilter'),q=val('catalogSearch').toLowerCase().trim(),grid=$('catalogGrid');grid.replaceChildren();let n=0;for(const f of catalog.families){if(filter&&f.id!==filter)continue;for(const c of f.colors){if(q&&![f.name,c.name,...c.hexes].join(' ').toLowerCase().includes(q))continue;n++;const card=make('article','','catalog-card'),bar=make('div','','preview');if(c.hexes.length)for(const h of c.hexes){const s=make('span');s.style.background=h;bar.append(s)}else bar.append(make('span',t('noCode'),'muted'));const head=make('strong',c.name),sub=make('span',f.name,'muted'),codes=make('span',c.hexes.join(' / ')||t('noCode'),'mono muted'),row=make('div','','smallrow'),a=make('a',t('source'),'muted');a.href=f.source;a.target='_blank';a.rel='noopener noreferrer';row.append(a,libraryButton('use',()=>useCatalog(f,c),'accent'),libraryButton('catalogNewSpool',()=>useCatalog(f,c,true),'quiet'));card.append(bar,sub,head,codes,row);grid.append(card)}}if(!n)grid.append(make('p',t('noMatch'),'muted'))}
function renderHelp(){const el=$('helpContent');el.replaceChildren();for(const [heading,lines] of HELP[lang]){el.append(make('h3',heading));const list=make('ul');for(const line of lines)list.append(make('li',line));el.append(list)}}
async function loadCatalog(){try{const res=await fetch('./catalog.json',{cache:'no-cache'});if(!res.ok)throw Error();const x=await res.json();if(!Array.isArray(x.families))throw Error();catalog=x;buildPicker(true);renderCatalog();renderRFIDMatches()}catch{notify('catalogError',{},'bad')}}
function dateOnly(v){return validDate(v)?(lang==='it'?v.split('-').reverse().join('/'):v):'—'}
function renderCalibration(){
 const status=calibrationStatus(calLog),last=status.last;
 txt('calLast',last?dateOnly(last.date):t('calNone'));
 const message=last?(status.enabled?t(status.due?'calDue':'calElapsed',{days:status.days,limit:calLog.reminderDays}):t('calDisabled',{days:status.days})):t('calNoRecord');
 txt('calStatusText',message);txt('calQuickStatus',last?dateOnly(last.date)+' · '+message:t('calNoRecord'));
 $('calStatus').className='cal-status'+(status.due?' due':'');$('calQuickStatus').className=status.due?'muted cal-due':'muted';
 txt('calFormTitle',t(calEditId?'calEdit':'calNew'));txt('saveCalibration',t(calEditId?'saveChanges':'saveCalibration'));txt('calCount',t('calCount',{n:calLog.entries.length}));
 const rows=$('calRows');rows.replaceChildren();
 if(!calLog.entries.length){const row=make('tr'),cell=make('td',t('calEmpty'),'empty-row');cell.colSpan=9;row.append(cell);rows.append(row)}
 for(const e of [...calLog.entries].sort((a,b)=>b.date.localeCompare(a.date)||b.updatedAt.localeCompare(a.updatedAt))){
  const row=make('tr'),deviceCell=make('td',e.device||'—');deviceCell.append(make('small',e.firmware?t('firmwareShort')+' '+e.firmware:''));
  const delta=e.referenceTD!==null&&e.measuredTD!==null?e.measuredTD-e.referenceTD:null;
  row.append(make('td',dateOnly(e.date)),make('td',t('cal_'+e.type)),deviceCell,make('td',e.reference||'—'),make('td',format(e.referenceTD),'mono'),make('td',format(e.measuredTD),'mono'),make('td',delta===null?'—':(delta>0?'+':'')+format(delta),'mono'),make('td',e.notes||'—'));
  const actions=make('td');actions.append(libraryButton('calEditButton',()=>editCalibration(e)),document.createTextNode(' '),libraryButton('delete',()=>deleteCalibration(e)));
  row.append(actions);rows.append(row)
 }
 updateCalibrationFields();
}
function updateCalibrationFields(){
 const check=val('calType')==='check';$('checkFields').hidden=!check;
 const expected=td(val('calExpected')),measured=td(val('calMeasured')),delta=expected!==null&&measured!==null?measured-expected:null;
 txt('calDelta',delta===null?t('calDeltaHint'):t('calDeltaValue',{delta:(delta>0?'+':'')+format(delta)}));
 $('useLatestTD').disabled=!(device.connected&&series.mode==='live'&&series.latest);
}
function resetCalibrationForm(force=false){
 if(!force&&calDirty&&!confirm(t('calDiscard')))return;
 calEditId='';calDirty=false;set('calDate',localDate());$('calDate').setAttribute('max',localDate());set('calType','lux');
 for(const id of ['calDevice','calFirmware','calReference','calExpected','calMeasured','calNotes'])set(id,'');
 renderCalibration();
}
function editCalibration(e){
 if(calDirty&&!confirm(t('calDiscard')))return;
 calEditId=e.id;set('calDate',e.date);set('calType',e.type);set('calDevice',e.device);set('calFirmware',e.firmware);set('calReference',e.reference);
 set('calExpected',e.referenceTD);set('calMeasured',e.measuredTD);set('calNotes',e.notes);calDirty=false;renderCalibration();window.scrollTo({top:0,behavior:'smooth'});
}
function saveCalibration(){
 const date=val('calDate'),type=val('calType');
 if(!validDate(date)||date>localDate())return notify('calInvalidDate',{},'bad');
 if(type==='check'&&(!val('calReference').trim()||td(val('calMeasured'))===null||val('calExpected').trim()&&td(val('calExpected'))===null))return notify('calInvalidCheck',{},'bad');
 const item=cleanCalibrationEntry({id:calEditId||uid(),date,type,device:val('calDevice'),firmware:val('calFirmware'),reference:val('calReference'),referenceTD:val('calExpected'),measuredTD:val('calMeasured'),notes:val('calNotes'),updatedAt:now()});
 if(!item)return notify('calInvalidCheck',{},'bad');
 const i=calLog.entries.findIndex(e=>e.id===item.id);if(i<0)calLog.entries.push(item);else calLog.entries[i]=item;
 const ok=persist();resetCalibrationForm(true);if(ok)notify('calSaved');
}
function deleteCalibration(e){
 if(!confirm(t('calConfirmDelete')))return;
 calLog.entries=calLog.entries.filter(x=>x.id!==e.id);
 if(calEditId===e.id)resetCalibrationForm(true);
 const ok=persist();renderCalibration();if(ok)notify('calDeleted')
}
function saveReminder(){
 const raw=val('calReminder').trim(),days=Number(raw);
 if(!raw||!Number.isInteger(days)||days<0||days>3650)return notify('calInvalidReminder',{},'bad');
 calLog.reminderDays=days;const ok=persist();renderCalibration();if(ok)notify('calReminderSaved');
}
function wire(){
 for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>navigate(b.dataset.tab);
 $('lang').onchange=()=>{lang=val('lang');writePref('giotd-lang',lang);applyLanguage()};$('theme').onclick=()=>{theme=theme==='dark'?'light':'dark';writePref('giotd-theme',theme);applyTheme()};
 $('familyPicker').onchange=()=>updatePicker();$('colorPicker').onchange=updatePickerPreview;$('applyCatalog').onclick=()=>{const {family,color}=chosenCatalog();useCatalog(family,color)};$('catalogNewSpool').onclick=()=>{const {family,color}=chosenCatalog();useCatalog(family,color,true)};$('saveChanges').onclick=save;$('restoreProfile').onclick=restoreProfile;
 for(const id of ['brand','material','family','name','spool','rfid','official','notes'])$(id).oninput=()=>{dirty=true;updateHexWarning();renderRFIDMatches();renderResults()};
 $('newSpool').onclick=()=>newSpool();$('libraryNew').onclick=()=>newSpool();$('newSeries').onclick=newSeries;$('history').onchange=()=>reviewHistory(val('history'));
 $('target').onchange=()=>{const target=getTarget();if(target===null||target<series.readings.length){set('target',series.target);notify('targetInvalid',{},'bad');return}series.target=target;dirty=true;renderMeasure()};
 $('tolerance').onchange=()=>{const tol=getTolerance();if(tol===null){set('tolerance',series.tolerance);notify('toleranceInvalid',{},'bad');return}series.tolerance=tol;dirty=true;renderMeasure()};
 $('connect').onclick=()=>connectDevice(true);$('connectAny').onclick=()=>connectDevice(false);$('disconnect').onclick=disconnectDevice;$('demo').onclick=toggleDemo;$('arm').onclick=arm;$('capture').onclick=record;$('cancel').onclick=cancelArm;$('undo').onclick=undo;
 for(const id of ['tdMethod','customTD','hexMethod','customHex'])$(id).oninput=()=>{dirty=true;renderResults()};$('colorInput').oninput=()=>{set('customHex',val('colorInput').toUpperCase());dirty=true;renderResults()};$('save').onclick=save;
 $('goLibrary').onclick=()=>navigate('library');$('quickBackup').onclick=backup;$('backup').onclick=backup;$('exportSelected').onclick=()=>exportHF(true);$('exportAll').onclick=()=>exportHF(false);$('exportCSV').onclick=()=>{const subset=selected.size?records.filter(r=>selected.has(r.id)):records;download('GioTD_measurements.csv',csvExport(subset),'text/csv;charset=utf-8');notify('exported',{n:subset.length})};$('importFile').onchange=importFile;
 $('libSearch').oninput=renderLibrary;$('libBrand').onchange=renderLibrary;$('libMaterial').onchange=renderLibrary;$('libStatus').onchange=renderLibrary;$('libSort').onchange=renderLibrary;
 $('clearSelection').onclick=()=>{selected.clear();renderLibrary()};$('compareSelected').onclick=()=>{compareOpen=true;renderComparison();$('compareBox').scrollIntoView?.({behavior:'smooth',block:'start'})};$('closeCompare').onclick=()=>{compareOpen=false;renderComparison()};
 $('backupNow').onclick=backup;$('saveBackupDays').onclick=saveBackupReminder;$('backupGo').onclick=()=>{navigate('library');$('backupPanel').scrollIntoView?.({behavior:'smooth',block:'start'})};
 $('updateOpen').onclick=()=>navigate('about');$('checkUpdate').onclick=checkForUpdate;$('reloadApp').onclick=reloadApplication;$('selectAll').onchange=()=>{const yes=$('selectAll').checked;for(const r of libraryRows())yes?selected.add(r.id):selected.delete(r.id);renderLibrary()};$('catalogSearch').oninput=renderCatalog;$('catalogFilter').onchange=renderCatalog;
 $('goCalibration').onclick=()=>navigate('calibration');$('calDisconnect').onclick=disconnectDevice;$('calBackup').onclick=backup;$('saveReminder').onclick=saveReminder;$('saveCalibration').onclick=saveCalibration;$('cancelCalibration').onclick=()=>resetCalibrationForm();
 for(const id of ['calDate','calType','calDevice','calFirmware','calReference','calExpected','calMeasured','calNotes'])$(id).oninput=()=>{calDirty=true;updateCalibrationFields()};$('calType').onchange=()=>{calDirty=true;updateCalibrationFields()};
 $('useLatestTD').onclick=()=>{if(device.connected&&series.mode==='live'&&series.latest){set('calMeasured',series.latest.td);calDirty=true;updateCalibrationFields()}};
 window.addEventListener('beforeunload',e=>{if(dirty||calDirty){e.preventDefault();e.returnValue=''}});window.addEventListener('storage',e=>{if(e.key===KEY&&e.newValue!==storedRaw)notify('tabConflict',{},'bad');if(e.key===BACKUP_DAYS){const n=Number(e.newValue);if(Number.isInteger(n)&&n>=0&&n<=3650){backupDays=n;set('backupDays',n)}}if([BACKUP_LAST,BACKUP_CHANGED,BACKUP_DAYS].includes(e.key))renderBackupStatus()});
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;$('install').hidden=false});$('install').onclick=async()=>{if(!installPrompt)return;await installPrompt.prompt();installPrompt=null;$('install').hidden=true};
}
load();wire();set('backupDays',backupDays);set('calReminder',calLog.reminderDays);resetCalibrationForm(true);applyTheme();applyLanguage();loadCatalog();checkForUpdate();
if('serviceWorker' in navigator&&globalThis.isSecureContext)navigator.serviceWorker.register('./sw.js').catch(()=>{});
