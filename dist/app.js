'use strict';
(() => {
  const KEY = 'hibi-kakeibo-practice-v1';
  const FORMAT = 'hibi-kakeibo-backup';
  const DEFAULTS = { expense:['餐飲','交通','購物','居家','娛樂','醫療','學習','人情','其他'], income:['薪資','獎金','投資','兼職','其他'] };
  const PALETTE = ['#97a88b','#d99b79','#bca88c','#c8b8a8','#9aafaf','#d2bd7d','#c7928a','#8b9d7e','#a49aba','#c8ccad'];
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const safe = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const two = n => String(n).padStart(2,'0');
  const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${two(d.getMonth()+1)}-${two(d.getDate())}`; };
  const validDate = s => { if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; const [y,m,d] = s.split('-').map(Number); if(y<1900 || y>2100) return false; const date = new Date(y,m-1,d); return date.getFullYear()===y && date.getMonth()===m-1 && date.getDate()===d; };
  const validMonth = s => /^\d{4}-(0[1-9]|1[0-2])$/.test(s) && +s.slice(0,4)>=1900 && +s.slice(0,4)<=2100;
  const money = cents => { const v = Math.abs(cents || 0)/100; return `${cents<0?'−':''}NT$ ${v.toLocaleString('zh-TW',{minimumFractionDigits:Number.isInteger(v)?0:2,maximumFractionDigits:2})}`; };
  const centsOf = value => { const s=String(value).trim(); if(!/^\d+(?:\.\d{1,2})?$/.test(s)) return NaN; const [a,b=''] = s.split('.'); return Number(a)*100 + Number((b+'00').slice(0,2)); };
  const makeId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const isEntry = e => e && typeof e.id==='string' && e.id.length>0 && e.id.length<=120 && (e.type==='income'||e.type==='expense') && typeof e.date==='string' && validDate(e.date) && typeof e.item==='string' && e.item.trim().length>0 && e.item.length<=80 && typeof e.category==='string' && e.category.trim().length>0 && e.category.length<=40 && Number.isSafeInteger(e.cents) && e.cents>0 && e.cents<=100000000000;
  const validState = x => x && Array.isArray(x.entries) && x.entries.length<=100000 && x.entries.every(isEntry) && new Set(x.entries.map(e=>e.id)).size===x.entries.length && Number.isSafeInteger(x.goalCents) && x.goalCents>=0 && x.goalCents<=100000000000 && Number.isSafeInteger(x.entries.reduce((n,e)=>n+e.cents,0));
  let state = {entries:[],goalCents:0};
  let storageUsable = true;
  try { const raw = localStorage.getItem(KEY); if(raw) { const stored=JSON.parse(raw); if(!validState(stored)) throw Error('invalid'); state=stored; } } catch(e) { storageUsable=false; }
  let selectedMonth = localToday().slice(0,7), editId = null, installEvent = null, toastTimer;
  const showToast = message => { const t=$('#toast'); t.textContent=message; t.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.classList.remove('show'),4200); };
  function commit(next) { if(!storageUsable) { alert('無法安全讀取此裝置的記帳資料，請確認瀏覽器允許本機儲存。為保護資料，本次未儲存變更。'); return false; } if(!validState(next)) { alert('資料格式或金額超出允許範圍，未儲存變更。'); return false; } try { localStorage.setItem(KEY, JSON.stringify(next)); state=next; renderAll(); return true; } catch(e) { alert('儲存失敗，可能是瀏覽器儲存空間不足或限制了本機儲存。資料尚未變更，請先備份並檢查瀏覽器設定。'); return false; } }
  function setPage(page) { if(!['overview','records','analytics','settings'].includes(page)) return; $$('.page').forEach(el=>el.classList.toggle('active',el.id===`page-${page}`)); $$('[data-page]').forEach(el=>{ const active=el.dataset.page===page; el.classList.toggle('active',active); if(active) el.setAttribute('aria-current','page'); else el.removeAttribute('aria-current'); }); window.scrollTo({top:0,behavior:'smooth'}); }
  function setMonth(month) { if(!validMonth(month)) return; selectedMonth=month; renderAll(); }
  function moveMonth(delta) { const [y,m]=selectedMonth.split('-').map(Number); const d=new Date(y,m-1+delta,1); const s=`${d.getFullYear()}-${two(d.getMonth()+1)}`; setMonth(s); }
  function monthText(m) { return `${Number(m.slice(0,4))} 年 ${Number(m.slice(5))} 月`; }
  function monthSequence(end) { const [y,m]=end.split('-').map(Number); return Array.from({length:6},(_,i)=>{ const d=new Date(y,m-1-(5-i),1); return `${d.getFullYear()}-${two(d.getMonth()+1)}`; }); }
  function sums(entries) { return entries.reduce((a,e)=>{a[e.type]+=e.cents; return a;},{income:0,expense:0}); }
  function renderBar(container) {
    const months=monthSequence(selectedMonth);
    const values=months.map(m=>sums(state.entries.filter(e=>e.date.slice(0,7)===m)));
    const max=Math.max(0,...values.flatMap(v=>[v.income,v.expense]));
    const ceiling=max ? Math.ceil(max/Math.pow(10,Math.floor(Math.log10(max))))*Math.pow(10,Math.floor(Math.log10(max))) : 100000;
    const W=600,H=190,left=67,right=10,top=10,bottom=30,plot=H-top-bottom,gridWidth=W-left-right,group=gridWidth/6;
    let svg=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="截至${safe(monthText(selectedMonth))}近六個月收入及支出長條圖"><desc>${safe(months.map((m,i)=>`${monthText(m)}收入${money(values[i].income)}，支出${money(values[i].expense)}`).join('；'))}</desc>`;
    for(let n=0;n<=4;n++) { const y=top+plot-(plot*n/4), value=ceiling*n/4/100; const label=value>=100000000?`${(value/100000000).toLocaleString('zh-TW',{maximumFractionDigits:1})}億`:value>=10000?`${(value/10000).toLocaleString('zh-TW',{maximumFractionDigits:1})}萬`:Math.round(value).toLocaleString('zh-TW'); svg+=`<line x1="${left}" y1="${y}" x2="${W-right}" y2="${y}" stroke="#eeece5" stroke-width="1"/><text x="${left-9}" y="${y+4}" text-anchor="end">${label}</text>`; }
    values.forEach((v,i)=>{ const x=left+i*group+group/2, w=Math.min(19,group*.23); [['income','#96aa89',-w-2],['expense','#d99b79',2]].forEach(([key,color,offset])=>{const h=plot*v[key]/ceiling; if(h>0) svg+=`<rect x="${x+offset}" y="${top+plot-h}" width="${w}" height="${h}" rx="3" fill="${color}" stroke="none"><title>${safe(monthText(months[i]))} ${key==='income'?'收入':'支出'} ${safe(money(v[key]))}</title></rect>`; }); svg+=`<text x="${x}" y="${H-7}" text-anchor="middle">${Number(months[i].slice(5))}月</text>`; });
    if(!max) svg+=`<text x="${left+gridWidth/2}" y="${top+plot/2}" text-anchor="middle" style="font-size:12px;fill:#beb4a8">尚無收支紀錄</text>`;
    container.innerHTML=svg+'</svg>';
  }
  function renderPie(container,type) {
    const entries=state.entries.filter(e=>e.type===type && e.date.slice(0,7)===selectedMonth);
    const grouped=new Map(); entries.forEach(e=>grouped.set(e.category,(grouped.get(e.category)||0)+e.cents));
    const data=[...grouped.entries()].sort((a,b)=>b[1]-a[1]); const total=data.reduce((a,e)=>a+e[1],0);
    if(!total) { container.innerHTML='<div class="empty-state"><span class="empty-icon">✳</span>這個月還沒有'+(type==='income'?'收入':'支出')+'紀錄</div>'; return; }
    let pos=0; const stops=data.map(([label,val],i)=>{ const start=pos; pos+=val/total*100; return `${PALETTE[i%PALETTE.length]} ${start}% ${pos}%`; }).join(',');
    container.innerHTML=`<div class="pie-visual" role="img" aria-label="${type==='income'?'收入':'支出'}分類：${safe(data.map(([n,v])=>`${n} ${Math.round(v/total*1000)/10}%`).join('，'))}" style="background:conic-gradient(${stops})"><div class="pie-center">本月總計<strong>${safe(money(total))}</strong></div></div><div class="pie-legend">${data.map(([n,v],i)=>`<div class="pie-legend-row"><i style="background:${PALETTE[i%PALETTE.length]}"></i><span title="${safe(n)}">${safe(n)}</span><strong>${(v/total*100).toFixed(1)}%</strong></div>`).join('')}</div>`;
  }
  function renderSummary() {
    $('#monthInput').value=selectedMonth; $('#analysisMonth').value=selectedMonth; $('#overviewMonth').textContent=monthText(selectedMonth);
    const month=state.entries.filter(e=>e.date.slice(0,7)===selectedMonth); const sum=sums(month);
    $('#monthIncome').textContent=money(sum.income); $('#monthExpense').textContent=money(sum.expense); $('#monthBalance').textContent=money(sum.income-sum.expense);
    const accumulated=sums(state.entries.filter(e=>e.date.slice(0,7)<=selectedMonth)); const saving=accumulated.income-accumulated.expense;
    $('#goalAmount').textContent=money(saving); $('#goalTargetLabel').textContent=state.goalCents?`目標 ${money(state.goalCents)}`:'尚未設定目標';
    const actual=state.goalCents ? saving/state.goalCents*100 : 0, capped=Math.max(0,Math.min(100,actual));
    $('#goalProgressFill').style.width=`${capped}%`; $('#goalProgress').setAttribute('aria-valuenow',String(Math.round(capped))); $('#goalProgress').setAttribute('aria-valuetext',state.goalCents?`實際達成率 ${actual.toFixed(1)}%`:'尚未設定目標');
    $('#goalPercent').textContent=state.goalCents?`達成 ${actual.toLocaleString('zh-TW',{maximumFractionDigits:1})}%`:'設定目標，開始累積';
    $('#editGoal').firstChild.nodeValue=state.goalCents?'修改目標 ':'設定目標 ';
    $('#settingsGoal').textContent=state.goalCents?money(state.goalCents):'尚未設定';
    renderBar($('#overviewChart')); renderBar($('#analysisChart')); renderPie($('#incomePie'),'income'); renderPie($('#expensePie'),'expense');
  }
  function sorted(entries){ return [...entries].sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id)); }
  function row(e,actions=true){ const type=e.type==='income'?'income':'expense'; return `<div class="record-row"><div class="record-symbol ${type}">${type==='income'?'↗':'↘'}</div><div><div class="record-title">${safe(e.item)}</div><div class="record-meta">${safe(e.date.replaceAll('-',' / '))} &nbsp;·&nbsp; ${safe(e.category)}</div></div><div class="record-value ${type}">${type==='income'?'+':'−'} ${safe(money(e.cents))}</div>${actions?`<div class="record-actions"><button class="icon-btn edit-record" data-id="${safe(e.id)}" aria-label="修改 ${safe(e.item)}"><svg><use href="#i-edit"/></svg></button><button class="icon-btn delete-record" data-id="${safe(e.id)}" aria-label="刪除 ${safe(e.item)}"><svg><use href="#i-trash"/></svg></button></div>`:''}</div>`; }
  function renderRecent() { const recent=sorted(state.entries.filter(e=>e.date.slice(0,7)===selectedMonth)).slice(0,4); $('#recentList').innerHTML=recent.length?recent.map(e=>row(e,false)).join(''):'<div class="empty-state"><span class="empty-icon">✳</span>這個月還沒有紀錄，從第一筆開始吧。</div>'; }
  function updateCategoryFilter() { const select=$('#filterCategory'), old=select.value; const categories=[...new Set(state.entries.map(e=>e.category))].sort((a,b)=>a.localeCompare(b,'zh-Hant')); select.innerHTML='<option value="">全部類別</option>'+categories.map(c=>`<option value="${safe(c)}">${safe(c)}</option>`).join(''); select.value=categories.includes(old)?old:''; }
  function renderRecords() {
    const keyword=$('#filterKeyword').value.trim().toLocaleLowerCase(), category=$('#filterCategory').value, from=$('#filterFrom').value,to=$('#filterTo').value,type=$('#filterType').value;
    const entries=sorted(state.entries.filter(e=>(!keyword||(e.item+' '+e.category).toLocaleLowerCase().includes(keyword))&&(!category||e.category===category)&&(!from||e.date>=from)&&(!to||e.date<=to)&&(!type||e.type===type)));
    $('#recordCount').textContent=`共 ${entries.length} 筆`;
    $('#recordList').innerHTML=entries.length?entries.map(e=>row(e)).join(''):'<div class="empty-state"><span class="empty-icon">✳</span>找不到符合條件的紀錄。</div>';
  }
  function renderAll(){ updateCategoryFilter(); renderSummary(); renderRecent(); renderRecords(); }
  function suggestCategories(type){ const all=[...new Set([...DEFAULTS[type],...state.entries.filter(e=>e.type===type).map(e=>e.category)])]; $('#categorySuggestions').innerHTML=all.map(c=>`<option value="${safe(c)}"></option>`).join(''); }
  function openRecord(entry=null){ editId=entry?.id||null; $('#recordForm').reset(); $('#recordDialogTitle').textContent=entry?'修改紀錄':'新增一筆紀錄'; $(`input[name="recordType"][value="${entry?.type||'expense'}"]`).checked=true; $('#recordDate').value=entry?.date||localToday(); $('#recordAmount').value=entry?String(entry.cents/100):''; $('#recordItem').value=entry?.item||''; $('#recordCategory').value=entry?.category||''; suggestCategories(entry?.type||'expense'); $('#recordDialog').showModal(); }
  function openGoal(){ $('#goalInput').value=state.goalCents?String(state.goalCents/100):''; $('#goalDialog').showModal(); }
  function download(name,contents,type){ const blob=new Blob([contents],{type}), url=URL.createObjectURL(blob), a=document.createElement('a'); a.href=url; a.download=name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000); }
  function exportJson(){ download(`日和記帳_完整備份_${localToday()}.json`,JSON.stringify({format:FORMAT,version:1,exportedAt:new Date().toISOString(),goalCents:state.goalCents,entries:state.entries},null,2),'application/json;charset=utf-8'); showToast('完整備份已下載'); }
  function csvCell(s){ return '"'+String(s).replaceAll('"','""')+'"'; }
  function exportCsv(){ const rows=[['日期','類型','項目','類別','金額'],...sorted(state.entries).map(e=>[e.date,e.type==='income'?'收入':'支出',e.item,e.category,(e.cents/100).toFixed(2)])]; download(`日和記帳_帳本紀錄_${localToday()}.csv`,'\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8'); showToast('CSV 已匯出'); }
  function parseCsv(text){ const rows=[]; let row=[],cell='',quoted=false,endedQuote=false; text=text.replace(/^\ufeff/,''); for(let i=0;i<text.length;i++){const c=text[i]; if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;} else {quoted=false;endedQuote=true;}} else cell+=c;} else if(c==='"'){if(cell!==''||endedQuote)throw Error('CSV 引號格式錯誤');quoted=true;} else if(c===','){row.push(cell);cell='';endedQuote=false;} else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell='';endedQuote=false;} else {if(endedQuote)throw Error('CSV 引號後有多餘內容');cell+=c;}} if(quoted)throw Error('CSV 引號未關閉'); if(cell!==''||row.length){row.push(cell);rows.push(row);} return rows.filter(r=>r.some(c=>c.trim()!=='')); }
  async function importFile(file){ if(!file)return; if(file.size>10*1024*1024){alert('檔案超過 10 MB，請確認是否為日和記帳備份。');return;} try{ const text=await file.text(); if(file.name.toLowerCase().endsWith('.json')){ const data=JSON.parse(text); const next={entries:data.entries,goalCents:data.goalCents}; if(data.format!==FORMAT||data.version!==1||!validState(next))throw Error('備份格式不正確，請選擇日和記帳匯出的完整備份。'); if(!confirm(`將以備份取代目前帳本與存款目標（備份內有 ${next.entries.length} 筆紀錄）。建議先下載目前的完整備份。確定繼續？`))return; if(commit(next))showToast(`已還原 ${next.entries.length} 筆紀錄與存款目標`); }
      else if(file.name.toLowerCase().endsWith('.csv')){const rows=parseCsv(text); const head=rows.shift()?.map(x=>x.trim()); if(!head||head.join(',')!=='日期,類型,項目,類別,金額')throw Error('CSV 欄位需為：日期、類型、項目、類別、金額。請使用本工具匯出的 CSV 格式。'); const imported=rows.map((r,i)=>{if(r.length!==5)throw Error(`第 ${i+2} 列欄位數不正確`);const [date,type,item,category,amount]=r.map(s=>s.trim()); const entry={id:makeId(),date,type:type==='收入'?'income':type==='支出'?'expense':'',item,category,cents:centsOf(amount)}; if(!isEntry(entry))throw Error(`第 ${i+2} 列資料有誤，請確認日期、類型、項目、類別及金額`);return entry;}); if(!imported.length){showToast('CSV 中沒有紀錄');return;} if(!confirm(`將新增 ${imported.length} 筆紀錄至目前帳本；重複匯入會產生重複紀錄。確定繼續？`))return; if(commit({...state,entries:[...state.entries,...imported]}))showToast(`已匯入 ${imported.length} 筆紀錄`); }
      else throw Error('請選擇 .json 或 .csv 檔案。');
    }catch(err){alert(`匯入失敗：${err.message || '檔案無法讀取'}。原有資料沒有變更。`);} }
  $$('[data-page]').forEach(b=>b.addEventListener('click',()=>setPage(b.dataset.page)));
  $$('[data-page-link]').forEach(b=>b.addEventListener('click',e=>{e.preventDefault();setPage(b.dataset.pageLink);}));
  $$('.new-record').forEach(b=>b.addEventListener('click',()=>openRecord()));
  $$('.close-dialog').forEach(b=>b.addEventListener('click',()=>b.closest('dialog').close()));
  $('#monthPrev').addEventListener('click',()=>moveMonth(-1)); $('#monthNext').addEventListener('click',()=>moveMonth(1));
  $('#monthInput').addEventListener('change',e=>setMonth(e.target.value)); $('#analysisMonth').addEventListener('change',e=>setMonth(e.target.value));
  $$('input[name="recordType"]').forEach(el=>el.addEventListener('change',()=>suggestCategories(el.value)));
  $('#recordForm').addEventListener('submit',e=>{e.preventDefault(); const cents=centsOf($('#recordAmount').value); const entry={id:editId||makeId(),date:$('#recordDate').value,type:$('input[name="recordType"]:checked').value,item:$('#recordItem').value.trim(),category:$('#recordCategory').value.trim(),cents}; if(!isEntry(entry)){alert('請確認日期、項目、類別及大於零的金額；金額最多兩位小數。');return;} const entries=editId?state.entries.map(x=>x.id===editId?entry:x):[...state.entries,entry]; if(commit({...state,entries})){ $('#recordDialog').close();showToast(editId?'紀錄已修改':'紀錄已新增');} });
  $('#recordList').addEventListener('click',e=>{const edit=e.target.closest('.edit-record'),del=e.target.closest('.delete-record'); const id=(edit||del)?.dataset.id; if(!id)return; const entry=state.entries.find(x=>x.id===id); if(!entry)return; if(edit)openRecord(entry); else if(confirm(`確定要刪除「${entry.item}」這筆紀錄嗎？`)){if(commit({...state,entries:state.entries.filter(x=>x.id!==id)}))showToast('紀錄已刪除');}});
  $('#editGoal').addEventListener('click',openGoal); $('#settingsEditGoal').addEventListener('click',openGoal);
  $('#goalForm').addEventListener('submit',e=>{e.preventDefault();const cents=centsOf($('#goalInput').value); if(!Number.isSafeInteger(cents)||cents<0||cents>100000000000){alert('請輸入有效的目標金額，最多兩位小數。');return;} if(commit({...state,goalCents:cents})){ $('#goalDialog').close();showToast(cents?'存款目標已更新':'已清除存款目標');}});
  ['filterKeyword','filterCategory','filterFrom','filterTo','filterType'].forEach(id=>$('#'+id).addEventListener('input',renderRecords));
  $('#resetFilters').addEventListener('click',()=>{['filterKeyword','filterCategory','filterFrom','filterTo','filterType'].forEach(id=>$('#'+id).value='');renderRecords();});
  $('#exportJson').addEventListener('click',exportJson); $('#exportCsv').addEventListener('click',exportCsv); $('#importFile').addEventListener('change',async e=>{await importFile(e.target.files[0]);e.target.value='';});
  $('#installHelp').addEventListener('click',()=>$('#helpDialog').showModal());
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installEvent=event;$('#installBtn').hidden=false;});
  $('#installBtn').addEventListener('click',async()=>{if(installEvent){await installEvent.prompt();installEvent=null;$('#installBtn').hidden=true;}});
  window.addEventListener('appinstalled',()=>{$('#installBtn').hidden=true;showToast('已安裝到裝置');});
  window.addEventListener('storage',e=>{if(e.key===KEY && e.newValue){try{const next=JSON.parse(e.newValue);if(validState(next)){state=next;renderAll();}}catch{}}});
  renderAll();
  if(!storageUsable) setTimeout(()=>alert('目前無法安全讀取本機記帳資料，新增與修改已暫停。請確認瀏覽器允許本機儲存。'),100);
  if('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('./sw.js').catch(()=>{});
})();
