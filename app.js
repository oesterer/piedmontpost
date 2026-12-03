import {log} from './progressive-search.js';
import {sourcePdfLink} from './pdf-links.js';
const $=id=>document.getElementById(id);
const query=$('query'),year=$('year'),month=$('month'),mode=$('mode'),order=$('order');
const results=$('results'),more=$('more'),status=$('status'),progress=$('progress');
const date=value=>new Date(value+'T12:00:00').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'});
const initial=new URLSearchParams(location.search);
query.value=initial.get('q')||'';mode.value=initial.get('mode')||'words';order.value=initial.get('order')||'newest';
let manifest,worker,ready=false,id=0,count=0,selectedYear=initial.get('browseYear')||(!query.value.trim()?initial.get('year'):'')||'';
function node(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
function busy(value){$('collection').setAttribute('aria-busy',String(value));$('stop').hidden=!value;more.disabled=value;}
function updateURL(){const p=new URLSearchParams();for(const [key,e]of Object.entries({q:query,year,month,mode,order}))if(e.value)p.set(key,e.value);if(!query.value.trim()&&selectedYear)p.set('browseYear',selectedYear);history.replaceState(null,'','?'+p);}
function highlight(text,terms){const frag=document.createDocumentFragment();const escaped=terms.filter(Boolean).sort((a,b)=>b.length-a.length).map(t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));if(!escaped.length){frag.append(text);return frag;}const re=new RegExp('('+escaped.join('|')+')','gi');let last=0;for(const m of text.matchAll(re)){frag.append(text.slice(last,m.index));frag.append(node('mark',m[0]));last=m.index+m[0].length;}frag.append(text.slice(last));return frag;}
// Wix embed bridge: the standalone GitHub archive keeps normal PDF links.
// When the Wix page confirms that its listener is available, clicks are
// forwarded to Wix so the visitor can open the PDF from a top-page dialog.
const PDF_BRIDGE_VERSION = 1;
let wixPdfBridgeReady = false;
if (window.top !== window) {
  const sayHello = () => {
    if (!wixPdfBridgeReady) {
      window.top.postMessage({
        source: 'piedmontpost-archive',
        action: 'hello',
        version: PDF_BRIDGE_VERSION
      }, '*');
    }
  };
  window.addEventListener('message', event => {
    if (event.source !== window.top) return;
    const message = event.data;
    if (message?.source === 'piedmontpost-wix' &&
        message.action === 'ready' &&
        message.version === PDF_BRIDGE_VERSION) {
      wixPdfBridgeReady = true;
    }
  });
  sayHello();
  const handshakeTimer = setInterval(() => {
    if (wixPdfBridgeReady) clearInterval(handshakeTimer);
    else sayHello();
  }, 1000);
  // Don't leave a repeating timer running forever on non-Wix embeds.
  setTimeout(() => clearInterval(handshakeTimer), 20000);
}

function externalLink(label, record, cls) {
  const a = node('a', label, cls);
  a.href = sourcePdfLink(record);
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.addEventListener('click', event => {
    // Leave normal new-tab behavior alone outside Wix, or until its listener
    // has acknowledged this bridge. Keep standard modified-click behavior.
    if (!wixPdfBridgeReady || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    window.top.postMessage({
      source: 'piedmontpost-archive',
      action: 'open-pdf',
      version: PDF_BRIDGE_VERSION,
      url: a.href
    }, '*');
  });
  return a;
}
function appendResults(items){for(const match of items){const card=node('article',undefined,'result'),meta=node('div',date(match.date),'result-date');meta.append(node('small','Page '+match.page));if(match.title&&match.titleSource==='detected')meta.append(node('small','Detected headline'));const body=node('div'),heading=node('h3'),link=externalLink(undefined,match);link.append(highlight(match.title||'Page '+match.page+' · Piedmont Post',match.terms));heading.append(link);const excerpt=node('p');excerpt.append(highlight(match.excerpt,match.terms));body.append(heading,excerpt);card.append(meta,body,externalLink('Open page '+match.page,match,'page-link'));results.append(card);count++;}status.textContent=count+' matching '+(count===1?'page':'pages')+' found so far';}
function browse(focusYear=false){
 results.replaceChildren();$('results-title').textContent='Browse issues';
 progress.textContent='';status.textContent='';busy(false);more.hidden=true;
 const years=[...new Set(manifest.issues.map(i=>i.date.slice(0,4)))].sort().reverse();
 if(!years.includes(selectedYear))selectedYear=years[0]||'';
 updateURL();
 if(!selectedYear){results.append(node('p','No issues available.','empty'));return;}
 const browser=node('div',undefined,'year-browser');
 const rail=node('nav',undefined,'year-rail');rail.setAttribute('aria-label','Browse by year');
 for(const value of years){
  const button=node('button',value,'year-button');button.type='button';
  button.setAttribute('aria-pressed',String(value===selectedYear));
  button.addEventListener('click',()=>{selectedYear=value;if(year.value)year.value=value;browse(true);});rail.append(button);
 }
 const panel=node('section',undefined,'year-panel');panel.append(node('h3',selectedYear,'year-heading'));
 const months=new Map();
 const items=manifest.issues.filter(i=>i.date.startsWith(selectedYear+'-')&&(!month.value||i.date.slice(5,7)===month.value)).sort((a,b)=>b.date.localeCompare(a.date));
 for(const item of items){const month=item.date.slice(0,7);if(!months.has(month))months.set(month,[]);months.get(month).push(item);}
 if(!items.length)panel.append(node('p','No issues available for this month.','empty'));
 for(const [month,issues] of months){
  const row=node('div',undefined,'month-row');
  row.append(node('h4',new Date(month+'-01T12:00:00').toLocaleDateString('en-US',{month:'long'})));
  const links=node('div',undefined,'month-links');
  for(const item of issues){
   const label=new Date(item.date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'});
   const link=externalLink(label,item,'issue-date');link.setAttribute('aria-label','Read '+date(item.date)+' PDF');links.append(link);
  }
  row.append(links);panel.append(row);
 }
 browser.append(rail,panel);results.append(browser);
 if(focusYear)rail.querySelector('[aria-pressed="true"]')?.focus();
}
function run(){if(!ready)return;id++;worker.postMessage({type:'stop'});$('error').hidden=true;updateURL();if(!query.value.trim()){browse();return;}count=0;results.replaceChildren();$('results-title').textContent='Results for “'+query.value.trim()+'”';status.textContent='Searching…';progress.textContent='Searching the archive…';more.hidden=true;more.textContent='Show '+manifest.batchSize+' more results';busy(true);worker.postMessage({type:'search',id,options:{query:query.value,year:year.value,month:month.value,mode:mode.value,order:order.value}});}
function showError(message,retry){const box=$('error');box.replaceChildren(node('p',message));if(retry){const b=node('button','Retry loading archive');b.addEventListener('click',load);box.append(b);}box.hidden=false;}
async function load(){
 ready=false;$('submit').disabled=true;worker?.terminate();$('error').hidden=true;status.textContent='Loading archive…';progress.textContent='';
 try{
  const started=performance.now();log('Loading manifest',{url:new URL('manifest.json',document.baseURI).href});
  const response=await fetch('manifest.json',{cache:'no-cache'});if(!response.ok)throw Error('Could not load the archive catalogue.');
  manifest=await response.json();if(manifest.version!==1||!manifest.indexes?.length||!Array.isArray(manifest.issues))throw Error('The archive catalogue is empty or unsupported.');
  log('Manifest ready',{indexes:manifest.indexes.length,issues:manifest.issueCount,pages:manifest.pageCount,elapsedMs:Math.round(performance.now()-started)});
  for(const value of [...new Set(manifest.issues.map(i=>i.date.slice(0,4)))].sort().reverse()){const opt=node('option',value);opt.value=value;year.append(opt);}
  year.value=initial.get('year')||'';month.value=initial.get('month')||'';
  worker=new Worker(new URL('./search-worker.js',import.meta.url),{type:'module'});
  worker.onerror=event=>{log('Worker error',{message:event.message});ready=false;busy(false);$('submit').disabled=true;showError('The search engine could not start or stopped unexpectedly. Please retry.',true);};
  worker.onmessage=({data})=>{
   if(data.type==='ready'){ready=true;$('submit').disabled=false;run();return;}
   if(data.type==='init-error'){busy(false);status.textContent='Archive unavailable';showError(data.message,true);return;}
   if(data.id!==id){log('Ignoring stale worker message',{type:data.type,id:data.id,currentId:id});return;}
   if(data.type==='results'){appendResults(data.results);log('Results displayed',{id,count:data.results.length,total:count});}
   else if(data.type==='progress'){progress.textContent='Searching '+(data.entry.kind==='weekly'?date(data.entry.from):date(data.entry.from)+' – '+date(data.entry.to))+'…';}
   else if(data.type==='batch'){
    busy(false);more.hidden=data.complete;more.textContent='Show '+manifest.batchSize+' more results';status.textContent=count+' matching '+(count===1?'page':'pages')+(data.complete?'':' found so far');progress.textContent=data.complete?'All selected issues searched.':'Search paused. Show more to continue through the archive.';
    if(data.complete&&!count){const empty=node('div',undefined,'empty');empty.append(node('h3','No matching pages'),node('p','Try fewer words, a different spelling, or a wider date range.'));results.append(empty);}
   }else if(data.type==='stopped'){busy(false);more.hidden=false;more.textContent='Continue search';progress.textContent='Search stopped. Continue to search more issues.';}
   else if(data.type==='error'){busy(false);more.hidden=false;more.textContent='Retry and continue';progress.textContent='Search incomplete.';showError(data.message+' Results already found are preserved. Retry to continue.');}
  };
  worker.postMessage({type:'init',manifest,base:new URL('.',document.baseURI).href});
 }catch(error){log('Archive initialization failed',{error:error.message});busy(false);showError(error.message+' Serve this folder over HTTP or HTTPS.',true);status.textContent='Archive unavailable';}
}
$('search-form').addEventListener('submit',e=>{e.preventDefault();run();});
$('browse-all').addEventListener('click',()=>{
 query.value='';
 selectedYear='';
 year.value='';month.value='';
 mode.value='words';
 order.value='newest';
 run();
});year.addEventListener('change',()=>{if(year.value)selectedYear=year.value;run();});for(const e of [month,mode,order])e.addEventListener('change',run);query.addEventListener('search',run);
$('stop').addEventListener('click',()=>{worker?.postMessage({type:'stop'});progress.textContent='Stopping…';});more.addEventListener('click',()=>{if(!query.value.trim())return;$('error').hidden=true;busy(true);more.hidden=true;worker.postMessage({type:'more',id});});
load();
