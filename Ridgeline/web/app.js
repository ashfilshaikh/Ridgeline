"use strict";
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const glyphs=typeof icons==='undefined'?{Box:[['rect',{x:4,y:4,width:16,height:16,rx:3}]]}:icons;
const I=(name,n=18)=>'<svg aria-hidden="true" width="'+n+'" height="'+n+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+(glyphs[name]||glyphs.Box).map(([t,a])=>'<'+t+' '+Object.entries(a).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')+'</svg>';
const logo='<svg width="32" height="32" viewBox="0 0 32 32" fill="none"><path d="M1 25 14 4h6L7 25z" fill="#315de3"/><path d="m10 25 11.5-18 3.1 5.2L16 25z" fill="#5982fa"/><path d="m19 25 7-10.5 6 10.5z" fill="#315de3"/></svg>';
let key=$('meta[name=key]').content;
async function api(op,data={}){
 let r=await fetch('/api',{method:'POST',headers:{'X-Key':key,'Content-Type':'application/json'},body:JSON.stringify({...data,op})});
 let x=await r.json();if(!r.ok)throw Error(x.error||'Server restarted. Refresh the page.');return x.value;
}
let db={},hw={installed:[],running:[]},cfg={},view='Chat',mode='Chat',chat=null,cid='',project=null,job=null,tab='Files',file='',attachments=[],draft='',filter='',catalogTab='Discover',timer,activePreset='',editorDirty=false;
const dialog=$('dialog'),body=$('#body'),pane=$('#workspace');
const roles=['Manager','Architect','Frontend','Backend','Database','QA','Reviewer'], modes={Chat:['MessageSquare','Talk directly to a model'],Plan:['ListChecks','Break a task into steps'],Build:['Box','Generate project files with the team'],Debug:['Bug','Diagnose and propose fixes'],Review:['ScanText','Inspect code and report issues']};
const pages={'New chat':'SquarePen','Search':'Search','Projects':'FolderOpen','Model library':'Boxes','AI team':'UsersRound','Benchmarks':'ChartNoAxesColumn','Downloads':'Download','Memory':'BrainCircuit','Activity':'Activity','Settings':'Settings'};
const btn=(action,text='',icon='',cls='',v='',title='')=>'<button class="'+cls+'" data-act="'+action+'" data-v="'+esc(v)+'" '+(title?'title="'+esc(title)+'" aria-label="'+esc(title)+'"':'')+'>'+(icon?I(icon):'')+text+'</button>';
const icon=(a,i,t,v='')=>btn(a,'',i,'icon',v,t);
const field=(label,id,value,type='text')=>'<label>'+label+'<input type="'+type+'" id="'+id+'" value="'+esc(value)+'"></label>';
const sel=(label,id,values,current)=>'<label>'+label+'<select id="'+id+'">'+values.map(v=>'<option '+(v==current?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>';
const fmt=n=>n?(n/2**30).toFixed(2)+' GiB':'—',date=t=>new Date(t*1000).toLocaleString(),context=()=>cfg.auto?'Auto':cfg.context/1024+'K';
const names=()=>hw.installed.map(m=>m.name),chatModels=()=>names().filter(x=>!/embed|rerank/i.test(x));
const empty=(i,title,txt='')=>'<div class="empty">'+I(i,26)+'<h3>'+esc(title)+'</h3>'+esc(txt)+'</div>';
const card=(name,desc,i,buttons)=>'<article class="card stack"><div class="row"><div class="badge">'+I(i,21)+'</div><strong>'+esc(name)+'</strong></div><p>'+esc(desc)+'</p><div class="row">'+buttons+'</div></article>';
const events=arr=>'<div class="events">'+arr.map(e=>'<p><strong>'+esc(e.role)+'</strong>'+esc(e.detail)+'</p>').join('')+'</div>';
function notify(t){let el=$('#toast');(dialog.open?dialog:document.body).append(el);el.textContent=t;el.style.display='block';clearTimeout(timer);timer=setTimeout(()=>el.style.display='none',4200)}
function closeModal(){document.body.append($('#toast'));dialog.close();dialog.innerHTML=''}
function modal(title,html,wide=false){
 closeModal();dialog.className=wide?'wide':'';dialog.innerHTML='<div class="row spread"><h2>'+esc(title)+'</h2>'+icon('close','X','Close')+'</div>'+html;dialog.showModal()
}
function option(a,i,name,hint,v,on){return btn(a,'<span>'+esc(name)+'<small>'+esc(hint)+'</small></span>'+(on?I('Check'):''),i,'option '+(on?'active':''),v)}
function download(name,data,type='text/plain'){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
const mainLinks=['New chat','Search','Projects','Model library','AI team']
const extraLinks=['Benchmarks','Downloads','Memory','Activity']
function navLink(k){
 const label=k==='Search'?'Chats':k
 return btn('nav','<span>'+label+'</span>',k==='Search'?'History':pages[k],
  'taskLink'+(k===view?' active':''),k,k==='Search'?'Recent chats and search (Ctrl K)':k)
}
function header(){
 const inChat=view==='Chat'&&cid
 const menu=mainLinks.map(navLink).join('')+btn('more','More '+I('ChevronDown',14),'','taskMore'+(extraLinks.includes(view)?' active':''))
 const status=btn('status','<i class="dot '+(hw.online?'on':'')+'"></i><span>Ollama '+(hw.online?'online':'offline')+'</span>','','runtime','','Ollama '+(hw.online?'online':'offline'))
 const tools=(inChat?icon('export','Download','Export chat')+icon('deleteChat','Trash2','Delete chat'):'')+
 icon('theme',cfg.dark?'Sun':'Moon','Switch theme')+icon('nav','Settings','Settings','Settings')+icon('panel','PanelRight','Project workspace')
 $('header').innerHTML='<div class="taskbar">'+btn('nav',logo+'<span>Ridgeline</span>','','brand','New chat','Ridgeline home')+
 '<div class="vert"></div><nav aria-label="Workspace">'+menu+'</nav><div class="grow"></div>'+status+'<div class="vert"></div>'+tools+'</div>'
}
function moreTools(){
 const hidden=mainLinks.filter(k=>!document.querySelector('nav [data-v="'+k+'"]').getClientRects().length)
 modal('Workspace','<div class="toolGrid">'+[...hidden,...extraLinks].map(navLink).join('')+'</div>')
}
function modelPicker(){
 return btn('models','<span class="clip">'+esc(cfg.model||'Select model')+'</span>'+I('ChevronDown',14),'Box','model','',cfg.model||'Select model')
}
const prompts=[
 ['Build a web app','Design an offline sticky notes app with search, undo, local storage, and original visual details. Use vanilla HTML, CSS and JavaScript.','Build'],
 ['Plan a project','Help me plan a personal finance dashboard. Define the MVP, data model and implementation milestones.','Plan'],
 ['Review code','Review the attached code for bugs and maintainability. Prioritize issues and suggest fixes.','Review']];
function compose(){return '<div class="composer"><div class="chips"></div><textarea aria-label="Message" id="prompt" rows="2" placeholder="What are we building today?">'+esc(draft)+'</textarea><div class="row">'+icon('attach','Plus','Attach files')+btn('modes',mode+I('ChevronDown',13),modes[mode][0],'mode')+btn('projectMenu','<span class="projectLabel clip">'+esc(project?.name||'Project')+'</span>','FolderOpen','context','','Select project')+'<div class="grow"></div>'+modelPicker()+btn('context',context()+I('ChevronDown',13),'','context','','Context window')+icon('options','SlidersHorizontal','Generation settings')+btn(job?'stop':'send','',job?'Square':'ArrowUp','send',job||'',job?'Stop':'Send')+'</div></div>'}
// Everything needed by the home screen ships in this script. A missing or
// older copy of the former ridge.js must never prevent a chat from opening.
function workerIcon(i){
 try { return chibiPortrait(i) }
 catch(error){
  console.warn('Showing a basic worker icon instead.',error)
  return I('Bot',48)
 }
}
function paintHome(){
 const scene=$('.basecamp')
 if(!scene)return
 try {
  clearInterval(drawRidgelineScene.tick)
  drawRidgelineScene()
  scene.classList.remove('plainScene')
 } catch(error) {
  // No usable 2D canvas (or readback blocked). Keep all controls available.
  scene.classList.add('plainScene')
  console.warn('Using the simplified Ridgeline background.',error)
 }
}
function home(){
 const launch=prompts.map(([title],i)=>btn('start',title,['PanelsTopLeft','ListChecks','CodeXml'][i],'launch',i)).join('')
 const crew=roles.map((r,i)=>btn('role',workerIcon(i)+'<span>'+r+'</span>','','bot',r,r+' · '+(cfg.roles[r]?.model||(i?cfg.model:cfg.manager)))).join('')
 body.innerHTML='<div class="basecamp"><canvas id="art" aria-hidden="true"></canvas>'+
 '<h1 class="wordmark"><span class="hiddenTitle">Ridgeline</span><canvas id="nameplate" aria-hidden="true"></canvas></h1>'+
 '<div class="baseMain"><div class="consoleFrame">'+compose()+'</div><div class="launchers">'+launch+'</div></div>'+
 '<section class="crew" aria-label="Your crew"><canvas id="ground" aria-hidden="true"></canvas><div class="agents">'+crew+'</div></section></div>'
 chips();paintHome()
}
function chips(){if($('.chips'))$('.chips').innerHTML=attachments.map((f,i)=>btn('unfile','<span class="clip">'+esc(f.name)+'</span>','X','pill',i)).join('')}
function inline(s){return esc(s).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/`([^`]+)`/g,'<code>$1</code>').replace(/^#{1,5} (.*)$/gm,'<h3>$1</h3>').replace(/^- /gm,'• ').replaceAll('\n','<br>')}
function highlight(s){
 return s.split(/(\b(?:const|let|var|class|import|return|function|async|await|def|from|try|catch|for|while|if|else|true|false|None|True|False|new|yield|in|export)\b|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b[0-9]+\b)/g).map((t,i)=>i%2?'<span style="color:var(--blue)">'+esc(t)+'</span>':esc(t)).join('')
}
function md(s){return s.split('```').map((v,i)=>i%2?'<pre>'+highlight(v.replace(/^\w*\n/,''))+'</pre>':inline(v)).join('')}
function message(m,i){
 let user=m.role==='user',a=m.proposal;
 return '<article class="message '+(user?'user':'')+'">'+(user?'':'<div class="row">'+logo+'<strong>Ridgeline</strong><small>'+esc(m.speed?m.speed+' t/s · '+(m.input||0)+' in · '+(m.output||0)+' out':'')+'</small></div>')+(m.events?.length?'<details><summary>'+m.events.length+' steps · View activity</summary>'+events(m.events)+'</details>':'')+'<div class="text">'+(user?esc(m.content):md(m.content))+'</div>'+(m.error?'<p class="danger">'+esc(m.error)+'</p>':'')+(a?'<div class="card stack"><strong>'+esc(a.project)+'</strong>'+Object.keys(a.files).map(x=>'<div>'+I('FileCode2')+' '+esc(x)+'</div>').join('')+btn('review','Review changes','GitBranch','primary',i)+'</div>':'')+'<div class="row">'+icon('copy','Copy','Copy',i)+(user?icon('edit','Pencil','Edit and branch',i):icon('retry','RotateCcw','Regenerate as branch',i))+'</div></article>'
}
function renderChat(){
 if(!chat&&!job)return home()
 body.innerHTML='<div class="stream">'+(chat?.messages||[]).map(message).join('')+(job?'<div id="live" class="message">Waiting for model…</div>':'')+'</div><div class="dock">'+compose()+'</div>';chips();$('.stream').scrollTop=1e8
}
function render(){
 document.body.classList.toggle('dark',!!cfg.dark);header()
 if(view==='Chat')renderChat();else showPage()
}
function touch(){if($('#prompt'))draft=$('#prompt').value}
function redraw(){touch();render()}
function fresh(reset=true){view='Chat';cid='';chat=null;job=null;draft='';attachments=[];if(reset){project=null;closePanel()}render()}
async function openChat(id){
 cid=id;view='Chat';chat=await api('chat',{id});draft='';attachments=[];closePanel();
 project=chat.project?await api('project',{project:chat.project}):null;
 job=db.jobs.find(j=>j.chat===cid)?.id||null;render();if(job)watch(job)
}
async function sync(){db=await api('index')}
async function saveCfg(){await api('settings',{value:cfg})}
async function send(){
 touch();if(!draft.trim()||job)return
 if(!hw.online){hw=await api('status');header();if(!hw.online)return statusModal()}
 if(!chatModels().includes(cfg.model)){hw=await api('status');if(!chatModels().includes(cfg.model))return models()}
 if(['Build','Debug'].includes(mode)&&!project)return projectMenu()
 if(attachments.some(x=>x.image)&&!(await api('show',{model:cfg.model})).capabilities?.includes('vision'))throw Error('Choose an installed vision model for image attachments.')
 if(attachments.filter(x=>x.image).length>3)throw Error('Attach up to three images per message.')
 let data={task:draft.trim(),mode,project:project?.name||'',chat:cid,model:cfg.model,cfg,attached:attachments.map(f=>f.name),attachments:attachments.filter(f=>!f.image).map(f=>f.name+'\n'+f.text).join('\n'),images:attachments.filter(f=>f.image).map(f=>f.image)}
 let result=await api('run',data);cid=result.chat;job=result.job;draft='';attachments=[];await sync();chat=await api('chat',{id:cid});render();watch(job)
}
async function watch(id){
 if(!id||job!==id)return
 try{
 let r=await api('job',{id});if(job!==id)return
 if(r.finished){job=null;await sync();if(cid===r.chat){chat=await api('chat',{id:cid});redraw()}return}
 let el=$('#live'),stream=$('.stream')
 if(el){let end=stream.scrollHeight-stream.scrollTop-stream.clientHeight<90;el.innerHTML='<div class="row">'+logo+'<strong>'+esc(r.stage||r.status)+'</strong><small>'+esc(r.current||'')+' · '+(r.generated||0)+' characters</small></div>'+events(r.events.slice(-3))+md(r.text)+(r.code?'<pre class="code-stream">'+esc(r.code.replaceAll('\\n','\n').replaceAll('\\"','"'))+'</pre>':'');if($('.code-stream'))$('.code-stream').scrollTop=1e8;if(end)stream.scrollTop=1e8}
 setTimeout(()=>watch(id),350)
 }catch(e){notify(e.message);if(job===id)setTimeout(()=>watch(id),2000)}
}
let remote=[],machine={},catalogDate=0
function fit(tag){
 let record=db.bench.find(x=>x.model===tag&&x.context===cfg.context)
 if(record)return 'Measured · '+record.speed+' t/s at '+record.context/1024+'K'
 let gb=hw.installed.find(x=>x.name===tag)?.size/1e9||Number(catalog.find(x=>x[0]===tag)?.[1]?.match(/([\d.]+) GB/)?.[1])
 if(!gb||!machine.ram)return ''
 let ratio=gb*1e9/machine.ram
 return ratio<.28?'Lightweight':ratio<.52?'Moderate memory use':'High memory use'
}
async function suggest(){
 let cards=catalog.filter(([n])=>!n.includes('embed')).map(([n,s])=>({n,s,fit:fit(n)}))
 modal('Pick a model','<div class="stack"><p class="muted">Weight estimates use total RAM only. Context, other models and available VRAM also affect fit. Run a benchmark to verify.</p>'+sel('Primary task','usecase',['Coding','Reasoning','Vision','General'],'Coding')+'<div id="recommendations"></div></div>')
 const update=()=>{
 let pattern={Coding:/code|coding/i,Reasoning:/reasoning/i,Vision:/image|vision/i,General:/chat|general/i}[$('#usecase').value]
 $('#recommendations').innerHTML=cards.filter(x=>pattern.test(x.s)).sort((a,b)=>Number(b.fit.startsWith('Measured'))-Number(a.fit.startsWith('Measured'))||Number(a.fit.includes('High'))-Number(b.fit.includes('High'))).map(x=>option(names().includes(x.n)?'modelDetails':'pull','Box',x.n,x.s+' · '+(x.fit||'Unmeasured'),x.n)).join('')
 }
 $('#usecase').onchange=update;update()
}
async function importDir(list){
 if(!list.length)return
 let root=list[0].webkitRelativePath.split('/')[0],target=prompt('Import into a new local project',root);if(!target)return
 let files={},count=0,size=0
 for(const f of list){
  let k=f.webkitRelativePath.split('/').slice(1).join('/')
  if(f.size>200000||!/^[-\w@. /]+\.(py|js|jsx|ts|tsx|css|html|md|json|toml|sql|go|rs|java|cpp|c|h|txt|vue|svelte)$/i.test(k)||/(^|\/)(\.|node_modules\/|venv\/|dist\/|build\/|target\/|__pycache__\/|vendor\/|coverage\/)|private_key|credential|secret|password/i.test(k))continue
  let content=await f.text()
  if(content.includes('\0'))continue
  size+=f.size;count++
  if(size>10000000||count>500)throw Error('Select a smaller folder (500 files or 10 MB).')
  files[k]=content
 }
 if(!count)throw Error('No supported text files.')
 if(!confirm('Copy '+count+' source files into '+target+'? '+(list.length-count)+' skipped. Exclude sensitive files before importing.'))return
 await api('import',{project:target,files});await sync();await setProject(target)
}
function terminal(){
 modal('Project tools','<div class="stack"><div class="row wrap">'+['status','diff','log'].map(k=>btn('git','git '+k,'GitBranch','outline',k)).join('')+'</div><small>Shell commands run in a disposable Python container with read-only source and no network. Requires Docker and python:3.12-slim.</small>'+field('Container command','cmd','python -B -m unittest discover -v')+btn('exec','Run in Docker','Terminal','primary')+'<pre id="output">Choose a Git inspection or run a sandbox command.</pre></div>',true)
}

const catalog=[
 ['qwen3:8b','General reasoning and coding · 5.2 GB'],['qwen3:4b','Compact chat and reasoning · 2.5 GB'],['qwen3:14b','Larger reasoning model · 9.3 GB'],['deepseek-r1:7b','Planning and reasoning · 4.7 GB'],['qwen2.5-coder:14b','Code generation and repair · 9 GB'],['qwen2.5-coder:7b','Code generation and repair · 4.7 GB'],['llama3.2:3b','Lightweight general chat'],['gemma3:4b','Vision and chat'],['qwen3-vl:4b','Image understanding'],['nomic-embed-text:latest','Semantic search embeddings'],['embeddinggemma:latest','Semantic search embeddings'],['qwen3-coder:30b','Coding · large memory requirement']];
const roleText=['Plans tasks and reviews results','Defines file boundaries and interfaces','Builds interfaces and browser interactions','Implements application logic and APIs','Advises on schemas and persistence','Defines acceptance tests independently','Checks changes for defects'];
function page(sub,content,actions=''){body.innerHTML='<div class="page"><div class="row spread"><h1>'+esc(view)+'</h1>'+actions+'</div><p>'+sub+'</p>'+content+'</div>'}
function modelCards(){
 let rows=catalogTab==='Discover'?[...catalog,...remote.filter(n=>!catalog.some(([t])=>t===n)).map(n=>[n,'From the Ollama library'])]:hw.installed.filter(m=>catalogTab==='Installed'||hw.running.some(r=>r.name===m.name)).map(m=>[m.name,fmt(m.size)+' · '+(m.details?.quantization_level||'')]);
 $('#cards').innerHTML=rows.filter(r=>r.join(' ').toLowerCase().includes(filter.toLowerCase())).map(([name,desc])=>{
 let installed=names().includes(name),run=hw.running.find(m=>m.name===name)
 return card(name,desc+(fit(name)?' · '+fit(name):'')+(run?' · Loaded · '+fmt(run.size):installed?' · Installed':''),'Box',(installed?btn('modelDetails','Details','SlidersHorizontal','outline',name):btn('pull','Download','Download','primary',name))+btn('pullCopy','Command','Copy','',name))
 }).join('')||empty('Box','No matching models','Check your Ollama connection or enter a model tag.')
}
function showPage(){
 if(view==='Model library'){
 page('Discover local models and manage Ollama on this device.','<div class="toolbar">'+btn('catalogRefresh','Refresh catalog','RefreshCw','outline')+btn('suggest','Find a model','Compass','outline')+'</div><div class="toolbar">'+['Discover','Installed','Running'].map(t=>btn('catalog',t,'',t===catalogTab?'active':'',t)).join('')+'<div class="grow"></div><input id="filter" placeholder="Filter models…" value="'+esc(filter)+'"></div><div class="cards" id="cards"></div><div class="toolbar"><small>Curated tags '+(catalogDate?' + cached catalog from '+date(catalogDate):'')+' · '+fmt(hw.disk)+' free on workspace drive</small><a href="https://ollama.com/library" target="_blank" rel="noopener">Full catalog '+I('ExternalLink',14)+'</a></div>',btn('customPull','Add by tag','Plus','primary'));modelCards()
 }else if(view==='Projects'){
 page('Local repositories in '+esc(hw.home),'<div class="cards">'+(db.projects.map(n=>card(n,'Open files, preview a website or start building.','FolderOpen',btn('openProject','Open','ArrowRight','outline',n)+btn('archive','ZIP','Download','',n))).join('')||empty('FolderOpen','Your projects will appear here','Create a project or import a small source folder.'))+'</div>','<div class="row wrap">'+btn('importFolder','Import','Upload','outline')+btn('newProject','New project','Plus','primary')+'</div>')
 }else if(view==='AI team'){
 page('DeepSeek manages the work. Specialists run in sequence and share a worker unless overridden.','<div class="toolbar">'+btn('presets','Team presets','Layers','outline')+btn('savePreset','Save preset','Plus','outline')+btn('options','Generation settings','Settings2','outline')+'</div><div class="cards">'+roles.map((r,i)=>{let x=cfg.roles[r]||{};return card(r,roleText[i],['Brain','Workflow','PanelsTopLeft','Server','Database','ListChecks','ScanText'][i],'<span class="pill">'+esc(x.model||(i?cfg.model:cfg.manager))+'</span>'+btn('role','Configure','SlidersHorizontal','',r))}).join('')+'</div>')
 }else if(view==='Benchmarks'){
 page('Compare generation throughput and memory for the same short coding prompt. Loading time is excluded.','<div class="card stack"><div class="form">'+sel('Worker','benchModel',chatModels(),cfg.model)+sel('Context','benchCtx',['8K + 16K + 32K','4096','8192','16384','32768'],'8K + 16K + 32K')+'</div>'+'<label><input id="checks" type="checkbox"> Include JSON, instruction, reasoning and recall probes</label>'+btn('bench','Run benchmark','Play','primary')+'</div><div id="runs"></div><br><div class="stack">'+(db.bench.map(x=>'<div class="card stack"><div class="row spread"><b>'+esc(x.model)+' · '+x.context/1024+'K</b><strong>'+x.speed+' tokens/s</strong></div><progress max="'+Math.max(...db.bench.map(b=>b.speed),1)+'" value="'+x.speed+'"></progress><small>'+fmt(x.size)+' total · '+fmt(x.gpu)+' GPU · '+(x.first??'—')+' s to first text · '+date(x.ts)+(x.actual&&x.context!==x.actual?' · Reported context '+x.actual:'')+(x.checks?'<br>'+Object.entries(x.checks).map(([k,v])=>esc(k)+(v?' ✓':' ✗')).join(' · '):'')+'</small></div>').join('')||empty('Gauge','No benchmarks yet'))+'</div>');runs()
 }else if(view==='Memory'){
 page('Relevant notes are added to your prompts. Choose an embedding model in Settings for semantic matching.','<div class="stack">'+(db.memory.map(m=>card(m.project||'All projects',m.text,'BrainCircuit',btn('memoryEdit','Edit','Pencil','',m.id)+btn('forget','Forget','Trash2','danger',m.id))).join('')||empty('BrainCircuit','No notes yet','Save coding preferences or project conventions.'))+'</div>',btn('memoryEdit','Add note','Plus','primary'))
 }else if(view==='Settings'){
 page('Preferences are stored on this computer.','<div class="card stack"><h3>Workspace</h3>'+sel('Appearance','theme',['Light','Dark'],cfg.dark?'Dark':'Light')+sel('Embedding model','embed',['Keyword search',...names()],cfg.embed||'Keyword search')+'<label><input type="checkbox" id="cpu" '+(cfg.cpu?'checked':'')+'> Keep the manager on CPU (2K context by default)</label><label><input type="checkbox" id="tests" '+(cfg.tests?'checked':'')+'> Run Python tests during builds in Docker</label><label><input type="checkbox" id="swap" '+(cfg.swap?'checked':'')+'> Release each model after use to save memory</label><small>Requires Docker and a local python:3.12-slim image. Generated tests run without networking. Leave off for web projects.</small>'+btn('settingsSave','Save preferences','Check','primary')+'</div><br><div class="card stack"><h3>Local services</h3><p>Ollama · 127.0.0.1:11434<br>Git · '+(hw.git?'Detected':'Unavailable')+'<br>Docker CLI · '+(hw.docker?'Detected':'Unavailable')+'</p>'+btn('status','Model residency','Cpu','outline')+'</div>')
 }else{
 page(view==='Activity'?'Inspect model calls, tasks and test reports.':'Downloads run in the background, one at a time. Progress is per layer.','<div id="runs"></div><div class="stack">'+(db.activity.filter(x=>view==='Activity'||x.kind==='pull').map(x=>'<div class="card"><div class="row spread"><strong class="clip">'+esc(x.label)+'</strong><span class="pill">'+esc(x.status)+'</span></div><small>'+date(x.ts)+' · '+esc(x.kind)+'</small>'+(x.error?'<p class="danger">'+esc(x.error)+'</p>':'')+(x.events?.length?'<details><summary>Activity log</summary>'+events(x.events)+'</details>':'')+(x.kind==='pull'&&x.status!=='done'?btn('pull','Retry','RotateCcw','',x.label):'')+'</div>').join('')||empty('Clock3','No completed tasks yet'))+'</div>');runs()
 }
}
function runs(){if(!$('#runs'))return;$('#runs').innerHTML=db.jobs.filter(x=>view==='Activity'||x.kind===(view==='Downloads'?'pull':'benchmark')).map(x=>'<div class="card"><div class="row spread"><b class="clip">'+esc(x.label)+'</b>'+btn('stop','Stop','Square','outline',x.id)+'</div>'+esc(x.stage||x.status)+(x.total?' · '+fmt(x.bytes)+' / '+fmt(x.total)+(x.rate?' · '+(x.rate/1048576).toFixed(1)+' MB/s · '+x.eta+'s remaining':''):'')+'<progress max="100" '+(x.progress!=null?'value="'+x.progress+'"':'')+'></progress></div><br>').join('')}
function statusModal(){modal('Local runtime','<div class="stack"><small>RAM '+fmt(machine.free)+' free of '+fmt(machine.ram)+'<br>'+esc(machine.gpu||'GPU telemetry unavailable')+' · '+fmt(machine.available)+' free of '+fmt(machine.vram)+'</small><p>'+esc(hw.online?'Ollama is running on 127.0.0.1:11434.':'Open Ollama on Windows, then refresh here. If the app is already running, check ollama list in PowerShell.')+'</p>'+hw.running.map(m=>card(m.name,fmt(m.size)+' including '+fmt(m.size_vram)+' GPU · '+m.context_length+' context','Cpu',btn('unload','Unload','Power','outline',m.name))).join('')+btn('status','Refresh','RefreshCw','outline')+btn('nav','Model library','Boxes','primary','Model library')+'</div>')}
function models(){modal('Choose a model',chatModels().map(n=>option('chooseModel','Box',n,hw.running.some(r=>r.name===n)?'Loaded':'Installed locally',n,n===cfg.model)).join('')+option('nav','Plus','Model library','Discover or download another model','Model library'))}
function projectMenu(){modal('Choose a project',option('newProject','FolderPlus','New project','Create a local repository')+db.projects.map(n=>option('openProject','FolderOpen',n,'Open workspace',n,project?.name===n)).join(''))}
function configOptions(){modal('Generation settings','<div class="stack">'+sel('Default worker','worker',['',...chatModels()],cfg.model)+sel('Manager','manager',['',...chatModels()],cfg.manager)+'<label><input id="thinking" type="checkbox" '+(cfg.thinking?'checked':'')+'> Qwen3 thinking for text replies</label><small>Build output uses structured JSON. The selected context applies to the worker.</small>'+btn('saveOptions','Save','Check','primary')+'</div>')}
function modelDetails(name,info){
 let details=info.details||{},caps=info.capabilities||[],mi=info.model_info||{},limit=mi[mi['general.architecture']+'.context_length']
 modal(name,'<div class="stack"><p>'+esc([details.parameter_size,details.quantization_level,limit?limit+' max context':'',caps.join(' · ')].filter(Boolean).join(' · '))+'</p><pre>ollama pull '+esc(name)+'</pre><div class="row wrap">'+(caps.includes('completion')||(!caps.length&&!/embed/i.test(name))?btn('chooseModel','Use in chat','MessageSquare','primary',name)+btn('load','Load','Play','outline',name):btn('useEmbed','Use for memory','Brain','outline',name))+btn('pull','Update','RefreshCw','outline',name)+btn('unload','Unload','Power','outline',name)+btn('copyModel','Copy model','Copy','outline',name)+btn('remove','Delete model','Trash2','danger',name)+'</div></div>')
}
function roleForm(role){let r=cfg.roles[role]||{};modal(role,'<div class="stack">'+sel('Model','roleModel',['Inherit',...chatModels()],r.model||'Inherit')+'<div class="form">'+sel('Context','roleContext',['Inherit',2048,4096,8192,16384,32768],r.context||'Inherit')+field('Temperature (0–2)','roleTemp',r.temp??0.2,'number')+'</div>'+sel('Output cap','roleLimit',['Automatic',256,512,1024,2048,4096,8192],r.maxTokens||'Automatic')+'<label>Additional instructions<textarea id="roleText">'+esc(r.instruction)+'</textarea></label>'+btn('saveRole','Save role','Check','primary',role)+'</div>')}
async function begin(data){let x=await api(data.op,data);await sync();notify('Task queued');return x.job}
async function pollAction(id){
 let j=await api('job',{id})
 if(!j.finished){setTimeout(()=>pollAction(id).catch(e=>notify(e.message)),900);return}
 await sync();hw=await api('status');header()
 if(j.kind==='tests')modal('Test result','<pre>'+esc(j.text||j.error)+'</pre>')
 else notify(j.error||j.text||'Finished')
 if(['Downloads','Activity','Benchmarks','Model library'].includes(view))showPage()
}
async function runAction(data){pollAction(await begin(data)).catch(e=>notify(e.message))}
function discard(){return !editorDirty||confirm('Discard unsaved editor changes?')}
function closePanel(){document.body.classList.remove('split');pane.hidden=true;pane.innerHTML='';editorDirty=false}
function panel(t='Files'){
 tab=t;editorDirty=false;pane.hidden=false;document.body.classList.add('split')
 pane.innerHTML='<div class="grip"></div><div class="row"><b class="clip grow">'+esc(project.name)+'</b>'+icon('tools','Terminal','Project tools')+icon('openFolder','FolderOpen','Open folder')+icon('archive','Download','Export ZIP',project.name)+icon('closePanel','X','Close workspace')+'</div><div class="row">'+['Files','Preview','History','Tests'].map(k=>btn('panelTab',k,'',tab===k?'active':'',k)).join('')+'</div><div id="work"></div>'
 let w=$('#work'),keys=Object.keys(project.files)
 if(t==='Files'){
  if(!keys.includes(file))file=keys[0]
  w.innerHTML='<div class="row">'+(file?'<select id="file" class="grow">'+keys.map(k=>'<option '+(k===file?'selected':'')+'>'+esc(k)+'</option>').join('')+'</select>':'')+icon('newFile','Plus','New file')+icon('refreshProject','RefreshCw','Reload from disk')+(file?btn('saveFile','Save','Save','primary'):'')+'</div>'+(file?'<textarea spellcheck="false" id="editor">'+esc(project.files[file])+'</textarea>':empty('FolderOpen','Empty project','Send a task in Build mode or add a file.'))+'<small>'+esc(project.path)+' · '+(project.git?'Git initialized':'No Git repository')+'</small>'
 }else if(t==='Preview'){
  if(!project.files['index.html'])w.innerHTML=empty('Monitor','No index.html','Preview supports static sites with index.html at the project root.')
  else{
   w.innerHTML='<div class="row">'+icon('viewport','Monitor','Desktop','100%')+icon('viewport','Tablet','Tablet','768px')+icon('viewport','Smartphone','Phone','375px')+icon('panelTab','RefreshCw','Reload','Preview')+'<small>Isolated · temporary storage</small></div><iframe title="Static preview" sandbox="allow-scripts"></iframe>'
   let frame=$('#work iframe');frame.onload=()=>frame.contentWindow.postMessage(project.files,'*');frame.src='/preview.html'
  }
  w.insertAdjacentHTML('beforeend',btn('customPreview','Connect local dev server','Globe','outline'))
 }else if(t==='History')w.innerHTML=btn('snapshot','Create checkpoint','History','outline')+btn('forgetRoles','Clear role notes','BrainCircuit','outline')+project.history.map(r=>card(r.title,date(r.ts),'GitBranch',btn('restore','Restore','RotateCcw','outline',r.id))).join('')
 else w.innerHTML='<div class="card stack"><h3>Python unittest</h3><p>Runs a temporary copy with no network access. Requires Docker Desktop and the Python image on your machine.</p><pre>docker pull python:3.12-slim</pre>'+btn('test','Run in Docker','Play','primary')+'</div>'
}
async function setProject(n){let oldDraft=draft,oldMode=mode,oldAttachments=attachments;let next=await api('project',{project:n});fresh(false);draft=oldDraft;attachments=oldAttachments;project=next;mode=oldDraft?oldMode:'Build';render();panel();if(innerWidth<=850)closePanel()}
async function saveFiles(files,title='Before edit'){
 project=await api('save',{project:project.name,hash:project.hash,files,title});editorDirty=false;panel();notify('Saved to '+project.path)
}
async function filesIn(list){
 for(let f of list){
  if(f.size>3000000||attachments.length>=6){notify('Maximum 6 attachments, 3 MB each.');continue}
  if(/^image\/(png|jpeg|webp)$/.test(f.type)){
   let r=new FileReader();await new Promise((ok,no)=>{r.onload=ok;r.onerror=no;r.readAsDataURL(f)});attachments.push({name:f.name,image:r.result.split(',')[1]})
  }else{
   let text=await f.text();if(text.includes('\0')||text.length>60000){notify('Choose a shorter UTF-8 text file or an image.');continue}attachments.push({name:f.name,text})
  }
 }
 chips()
}
function savePresetList(){
 let built=[['Balanced','qwen3:8b',16384],['Deep Build','qwen3:8b',32768],['Quick Chat','qwen3:8b',8192],['Expert Coding','qwen2.5-coder:14b',4096]]
 modal('Team presets',built.map(([n,m,c])=>option('preset','Layers',n,m+' · '+c/1024+'K',m+'|'+c)).join('')+db.presets.map(p=>option('customPreset','BookMarked',p.name,p.cfg.model+' · '+p.cfg.context/1024+'K',p.id)).join(''))
}
function searchResults(q=''){
 let hits=db.chats.filter(c=>c.title.toLowerCase().includes(q.toLowerCase()))
 $('#hits').innerHTML=hits.map(c=>option('chat','MessageSquare',c.title,c.project||date(c.ts),c.id)).join('')||empty('Search','No matching conversations')
}
async function act(a,v,el){
 touch()
 if(['nav','chat','openProject','newProject','chooseModel','edit','retry','refreshProject','panelTab','closePanel','restore','newFile','deleteChat','apply'].includes(a)&&!discard())return
 if(el&&dialog.open&&!dialog.contains(el))closeModal()
 switch(a){
  case 'catalogRefresh':{
  notify('Checking the Ollama website…')
  let r=await api('catalog',{refresh:true});remote=r.names;catalogDate=r.updated;showPage();notify('Catalog refreshed');break}
 case 'suggest':await suggest();break
 case 'importFolder':$('#directory').click();break
 case 'tools':terminal();break
 case 'git':case 'exec':{
  let pre=$('#output');pre.textContent='Running…'
  try{pre.textContent=await api(a==='git'?'git':'terminal',{command:a==='git'?v:$('#cmd').value,project:project.name})}catch(e){pre.textContent=e.message}break}
 case 'customPreview':{
  let port=Number(prompt('Local development server port (start your trusted app first)',5173))
  if(!Number.isInteger(port)||port<1024||port>65535||[11434,Number(location.port)].includes(port))throw Error('Select a development server port.')
  let frame=document.createElement('iframe')
  frame.sandbox='allow-scripts allow-forms'
  frame.title='Local development preview'
  frame.src='http://127.0.0.1:'+port+'/'
  $('#work').replaceChildren(frame)
  break}
 case 'close':closeModal();break
 case 'more':moreTools();break
 case 'theme':cfg.dark=!cfg.dark;await saveCfg();document.body.classList.toggle('dark',cfg.dark);header();paintHome();break
 case 'nav':
  closeModal()
  if(v==='Search'){modal('Recent chats','<input id="search" placeholder="Search titles…" style="width:100%"><div id="hits"></div>');searchResults();$('#search').focus();break}
  if(v==='New chat'){mode='Chat';fresh();break}
  closePanel();view=v;filter='';await sync();if(['Settings','Model library','Benchmarks','AI team'].includes(v))hw=await api('status');render();break
 case 'chat':closeModal();await openChat(v);break
 case 'models':hw=await api('status');models();break
 case 'chooseModel':cfg.model=v;await saveCfg();closeModal();if(view!=='Chat')fresh();else render();break
 case 'status':machine=await api('hardware');hw=await api('status');header();statusModal();break
 case 'context':modal('Context window',['Auto',4096,8192,16384,32768].map((n,i)=>option('ctx','Layers',i?n/1024+'K tokens':'Automatic',['Select 8K, 16K or 32K per task','Lowest memory','Short conversations','Balanced for coding','Larger file sets'][i],n,context()===(i?n/1024+'K':'Auto'))).join(''));break
 case 'ctx':cfg.auto=v==='Auto';if(!cfg.auto)cfg.context=+v;await saveCfg();closeModal();render();break
 case 'modes':modal('Choose a mode',Object.entries(modes).map(([n,[i,desc]])=>option('mode',i,n,desc,n,mode===n)).join(''));break
 case 'mode':mode=v;closeModal();render();$('#prompt').focus();break
 case 'start':draft=prompts[v][1];mode=prompts[v][2];renderChat();$('#prompt').focus();$('#prompt').dispatchEvent(new Event('input',{bubbles:true}));break
 case 'options':configOptions();break
 case 'saveOptions':cfg.model=$('#worker').value||cfg.model;cfg.manager=$('#manager').value||cfg.manager;cfg.thinking=$('#thinking').checked;await saveCfg();closeModal();render();break
 case 'attach':$('#attach').click();break
 case 'unfile':attachments.splice(+v,1);chips();break
 case 'send':await send();break
 case 'stop':await api('stop',{id:v});notify('Stopping task…');break
 case 'copy':await navigator.clipboard.writeText(chat.messages[v].content);notify('Copied');break
 case 'edit':case 'retry':{
  let i=+v-(a==='retry'?1:0),m=chat.messages[i];let id=await api('fork',{id:cid,index:i});await sync();await openChat(id);draft=m.content;mode=m.mode||'Chat';renderChat();if(a==='retry'&&!m.attached?.length)await send();else $('#prompt').focus();break}
 case 'export':download('conversation.md',chat.messages.map(m=>'## '+m.role+'\n\n'+m.content).join('\n\n'));break
 case 'deleteChat':if(confirm('Delete this conversation?')){await api('delete',{kind:'chat',id:cid});await sync();fresh()}break
 case 'catalog':catalogTab=v;showPage();break
 case 'pullCopy':await navigator.clipboard.writeText('ollama pull '+v);notify('Download command copied');break
 case 'customPull':modal('Download a model','<div class="stack">'+field('Ollama tag','tag','qwen3:8b')+'<pre id="command">ollama pull qwen3:8b</pre>'+btn('pull','Download','Download','primary')+'</div>');break
 case 'pull':{
  let tag=v||$('#tag').value.trim();if(!confirm('Download or update '+tag+' through Ollama?'))break
  await runAction({op:'pull',model:tag});closeModal();view='Downloads';render();break}
 case 'modelDetails':modelDetails(v,await api('show',{model:v}));break
 case 'copyModel':{
  let destination=prompt('New local tag');if(!destination||!confirm('Create '+destination+' from '+v+'?'))break
  if(names().includes(destination))throw Error("That name is in use.")
  await api('copy',{model:v,destination});hw=await api('status');closeModal();catalogTab='Installed';showPage();break}
 case 'useEmbed':cfg.embed=v;await saveCfg();closeModal();notify('Memory model updated');break
 case 'load':await runAction({op:'load',model:v,cfg,context:cfg.context,cpu:v===cfg.manager&&cfg.cpu});closeModal();break
 case 'unload':case 'remove':
  if(a==='remove'&&!confirm('Delete '+v+' from disk?'))break
  await api(a,{model:v});hw=await api('status');closeModal();if(a==='remove'&&cfg.model===v){cfg.model=chatModels()[0]||'';await saveCfg()}render();break
 case 'bench':if(!$('#benchModel').value)throw Error('Install a chat model first.');await runAction({op:'benchmark',model:$('#benchModel').value,cfg,checks:$('#checks').checked,sizes:$('#benchCtx').value.startsWith('8K')?[8192,16384,32768]:[+$('#benchCtx').value]});runs();break
 case 'settingsSave':cfg.dark=$('#theme').value==='Dark';cfg.cpu=$('#cpu').checked;cfg.tests=$('#tests').checked;cfg.swap=$('#swap').checked;cfg.embed=$('#embed').value==='Keyword search'?'':$('#embed').value;await saveCfg();render();notify('Settings saved');break
 case 'role':roleForm(v);break
 case 'saveRole':{
  let temp=+$('#roleTemp').value;if(temp<0||temp>2)throw Error('Choose a temperature between 0 and 2.')
  cfg.roles[v]={model:$('#roleModel').value==='Inherit'?'':$('#roleModel').value,context:+$('#roleContext').value||0,temp,maxTokens:+$('#roleLimit').value||0,instruction:$('#roleText').value};await saveCfg();closeModal();render();break}
 case 'presets':savePresetList();break
 case 'preset':case 'customPreset':
  if(a==='preset'){let [model,ctx]=v.split('|');if(!names().includes(model))throw Error('Install '+model+' in Model library first.');Object.assign(cfg,{model,context:+ctx,auto:false,roles:{}})}
  else cfg=db.presets.find(p=>p.id===v).cfg
  await saveCfg();closeModal();render();notify('Preset applied');break
 case 'savePreset':{let name=prompt('Preset name');if(name){await api('preset',{value:{name,cfg}});await sync();notify('Preset saved')}break}
 case 'memoryEdit':{
  let m=db.memory.find(m=>m.id===v);modal('Workspace note','<div class="stack">'+sel('Scope','scope',['All projects',...db.projects],m?.project||'All projects')+'<textarea maxlength="800" id="note" placeholder="Remember this preference…">'+esc(m?.text)+'</textarea>'+btn('saveNote','Save note','Check','primary',v)+'</div>');break}
 case 'saveNote':if(!$('#note').value.trim())throw Error('Enter a note.');await api('memory',{id:v,value:{text:$('#note').value,project:$('#scope').value==='All projects'?'':$('#scope').value}});closeModal();await sync();render();break
 case 'forget':await api('delete',{kind:'memory',id:v});await sync();render();break
 case 'projectMenu':projectMenu();break
 case 'newProject':modal('New project','<div class="stack">'+field('Project name','projectName','')+'<small>Creates a local folder and initializes Git when available. Your prompt stays in the composer.</small>'+btn('createProject','Create project','FolderPlus','primary')+'</div>');$('#projectName').focus();break
 case 'createProject':{let name=$('#projectName').value.trim();await api('create',{project:name});await sync();closeModal();await setProject(name);break}
 case 'openProject':closeModal();await setProject(v);break
 case 'panel':if(!pane.hidden){if(discard())closePanel()}else if(view==='Chat'&&project)panel();else projectMenu();break
 case 'closePanel':closePanel();break
 case 'panelTab':panel(v);break
 case 'openFolder':await api('open',{project:project.name});break
 case 'archive':{let zip=await api('archive',{project:v});download(v+'.zip',Uint8Array.from(atob(zip),c=>c.charCodeAt(0)),'application/zip');break}
 case 'viewport':$('#work iframe').style.width=v;break
 case 'refreshProject':project=await api('project',{project:project.name});panel();break
 case 'saveFile':await saveFiles({[file]:$('#editor').value});break
 case 'newFile':{
  let k=prompt('Relative file path, e.g. src/app.js');if(!k)break;if(Object.hasOwn(project.files,k))throw Error('File exists')
  let src=prompt('Initial content');if(src){await saveFiles({[k]:src});file=k;panel()}break}
 case 'forgetRoles':await api('forgetRoles',{project:project.name});notify('Role notes cleared');break
 case 'snapshot':{let title=prompt('Checkpoint title');if(title){project=await api('checkpoint',{project:project.name,title});panel('History')}break}
 case 'restore':if(confirm('Restore tracked source files? Files added after this snapshot will be removed.')){project=await api('restore',{project:project.name,id:v,hash:project.hash});panel()}break
 case 'test':await runAction({op:'tests',project:project.name});break
 case 'review':{
  let p=chat.messages[v].proposal;let diff=await api('diff',{project:p.project,files:p.files});modal('Review · '+p.project,'<pre>'+esc(diff||'No differences.')+'</pre><div class="row spread"><small>Review before saving or running generated code.</small>'+btn('apply','Apply changes','Check','primary',v)+'</div>',true);break}
 case 'apply':{
  let p=chat.messages[v].proposal;project=await api('save',{...p,title:'Before AI changes'});closeModal();panel('Files');notify('Saved to '+project.path);break}
 }
}
function handleError(e){notify(e.message||String(e))}
document.addEventListener('click',e=>{let el=e.target.closest('[data-act]');if(el&&!el.disabled){el.disabled=true;act(el.dataset.act,el.dataset.v,el).catch(handleError).finally(()=>el.disabled=false)}})
document.addEventListener('input',e=>{let t=e.target
 if(t.id==='prompt'){draft=t.value;t.style.height='auto';t.style.height=Math.min(200,t.scrollHeight)+'px'}
 if(t.id==='editor')editorDirty=true
 if(t.id==='filter'){filter=t.value;modelCards()}
 if(t.id==='search')searchResults(t.value)
 if(t.id==='tag')$('#command').textContent='ollama pull '+t.value
})
document.addEventListener('change',e=>{let t=e.target;if(t.id==='file'){if(discard()){file=t.value;panel()}else t.value=file}
 if(t.id==='directory')importDir([...t.files]).catch(handleError).finally(()=>t.value='')
 if(t.id==='attach')filesIn([...t.files]).catch(handleError).finally(()=>t.value='')})
document.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&['k','j'].includes(e.key)){e.preventDefault();act('nav',e.key==='k'?'Search':'New chat').catch(handleError)}
 if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){
 if(e.target.id==='prompt'){e.preventDefault();if(!job)$('.send')?.click()}
 if(e.target.id==='projectName')$('[data-act=createProject]').click()
 }
 if(e.target.id==='editor'&&e.key==='Tab'){e.preventDefault();let t=e.target;t.setRangeText('  ',t.selectionStart,t.selectionEnd,'end');editorDirty=true}
})
document.addEventListener('dragover',e=>e.preventDefault())
document.addEventListener('drop',e=>{e.preventDefault();if($('#prompt'))filesIn([...e.dataTransfer.files]).catch(handleError)})
document.addEventListener('pointerdown',e=>{if(!e.target.matches('.grip'))return;let g=e.target;g.setPointerCapture(e.pointerId);g.onpointermove=e=>document.body.style.setProperty('--pane',Math.max(33,Math.min(68,(innerWidth-e.clientX)/$('#layout').clientWidth*100))+'%');g.onlostpointercapture=()=>g.onpointermove=null})
window.addEventListener('beforeunload',e=>{if(editorDirty){e.preventDefault();e.returnValue=''}})
async function init(){
 [db,hw]=await Promise.all([api('index'),api('status')])
 cfg={model:chatModels().includes('qwen3:8b')?'qwen3:8b':chatModels().find(n=>n.includes('qwen'))||chatModels()[0]||'qwen3:8b',manager:'deepseek-r1:7b',context:16384,roles:{},cpu:true,...db.settings}
 render()
 api('catalog').then(r=>{remote=r.names;catalogDate=r.updated}).catch(handleError)
 api('hardware').then(r=>machine=r).catch(handleError)
 setInterval(async()=>{try{let old=db.jobs.length;db.jobs=await api('jobs');if(old!==db.jobs.length)await sync();if($('#runs')){if(old!==db.jobs.length&&view!=='Benchmarks')showPage();else runs()}}catch{}},3000)
}
// A tiny, deterministic pixel landscape, painted locally once per theme change.
function drawRidgelineScene(){
 const canvas=document.querySelector('#art');if(!canvas)return
 const c=canvas.getContext('2d'),W=576,H=360;
 if(!c)throw new Error('2D drawing is unavailable')
 canvas.width=W;canvas.height=H;c.imageSmoothingEnabled=false
 const night=cfg.dark
 let seed=2107
 function rand(){seed=(seed*16807)%2147483647;return seed/2147483647}
 const int=Math.floor
 function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(int(x),int(y),Math.ceil(w),Math.ceil(h))}
 function disk(x,y,r,color){
  for(let i=-r;i<=r;i++){let a=int(Math.sqrt(r*r-i*i));rect(x-a,y+i,2*a+1,1,color)}
 }
 function stroke(x,y,X,Y,color){
  let l=Math.max(Math.abs(X-x),Math.abs(Y-y))
  for(let i=0;i<=l;i++)rect(x+(X-x)*i/l,y+(Y-y)*i/l,1,1,color)
 }
 function poly(points,col){
  let ys=points.map(p=>p[1])
  for(let y=Math.min(...ys);y<=Math.max(...ys);y++){
   let cuts=[]
   points.forEach(([x1,y1],i)=>{let [x2,y2]=points[(i+1)%points.length]
    if((y1<=y&&y<y2)||(y2<=y&&y<y1))cuts.push(x1+(x2-x1)*(y-y1)/(y2-y1))
   })
   cuts.sort((a,b)=>a-b)
   for(let i=1;i<cuts.length;i+=2)rect(cuts[i-1],y,cuts[i]-cuts[i-1]+.5,1,col)
  }
 }
 c.translate(0,34)
 let sky=c.createLinearGradient(0,-34,0,146)
 ;(night?['#0f1237','#323179','#9067a4','#f49683']:['#327ee1','#6dbbff','#a6dbff','#ffe6b6']).forEach((col,i)=>sky.addColorStop(i/3,col))
 rect(0,-34,W,H,sky)
 const sun=435
 let glow=c.createRadialGradient(sun,69,8,sun,69,58)
 glow.addColorStop(0,night?'#eee6ff66':'#fff5cbbf');glow.addColorStop(1,'#ffdfb000')
 rect(sun-65,0,130,136,glow)
 const lunarSky=night?c.getImageData(sun-10,82,34,34):null
 disk(sun,69,15,night?'#fff7e3':'#ffedb3');disk(sun,68,13,'#fffce7')
 if(night){
  for(let dy=-14;dy<=14;dy++){
   const dx=int(Math.sqrt(196-dy*dy))
   c.putImageData(lunarSky,sun-10,82,16-dx,16+dy,2*dx+1,1)
  }
  for(let i=0;i<130;i++){let x=rand()*W,y=rand()*130-34;rect(x,y,1,1,'#feeaf5');if(i%12===0){rect(x-1,y,3,1,'white');rect(x,y-1,1,3,'white')}}
 }
 function cloud(x,y,s){
  let colors=night?['#604f98','#9a71b2','#c58bc3']:['#9accff','#e1f5ff','#fff7e7']
  for(let l=0;l<3;l++){
   let start=x-32*s+5*l*s,top=y-l*3*s
   for(let j=0;j<7;j++){
    let h=(1-Math.abs(j-3)*.23)*s*(10+rand()*10)
    let w=(6+rand()*10)*s
    rect(start,top-h,w,h+1,colors[l]);rect(start-3*s,top-h*.55,w+5*s,h*.55,colors[l]);start+=w*.72
   }
   rect(x-43*s,top,86*s,2,colors[l])
   for(let i=0;i<10;i++)rect(x+(rand()-.5)*115*s,top+rand()*4,rand()*12*s,1,colors[l])
  }
 }
 cloud(27,49,1.4);cloud(104,67,.65);cloud(154,32,.58);cloud(541,49,1.4);cloud(482,64,.6);cloud(368,86,.49);cloud(194,85,.65);cloud(243,101,.31)
 for(let i=0;i<40;i++)rect(rand()*W,75+rand()*54,3+rand()*40,1,'#ffffff66')
 // Faceted peaks with broken snow bands
 function peak(x,y,w,h,distant){
  let a=night?['#57468c','#383878','#ab8eba','#e7c2cc','#5b5497']:distant?['#83b5ec','#739fda','#daedfc','#fff2d9','#a5c8f1']:['#548edd','#3e6fc2','#c2e1fc','#fff9eb','#8fc0f7']
  let split=x+w*.16
  poly([[x-w,y+h],[x-w*.53,y+h*.46],[x-w*.4,y+h*.42],[x,y],[x+w*.24,y+h*.17],[x+w*.53,y+h*.54],[x+w,y+h]].map(([i,j])=>[int(i),int(j)]),a[0])
  poly([[x,y],[int(x+w*.24),int(y+h*.17)],[int(x+w*.53),int(y+h*.54)],[x+w,y+h],[int(split),y+h],[int(x-w*.09),int(y+h*.44)],[int(x+w*.06),int(y+h*.25)]],a[1])
  for(let i=0;i<100;i++){
   let t=rand()*.5,side=rand()<.54?-1:1,xx=int(x+t*w*side),yy=int(y+t*h*(side<0?1:.95)+rand()*5)
   let l=(.03+rand()*.42)*(1.06-t)
   poly([[xx,yy],[int(xx+w*l*side),int(yy+h*l*1.2)],[int(xx+w*l*.32*side),int(yy+h*l*.6)]],t+rand()*.26<.38?a[side<0?3:2]:a[4])
  }
 }
 for(let x=0;x<650;x+=41)peak(x,84+int(rand()*27),70,69,true)
 peak(65,53,123,110,false);peak(165,81,106,88,false);peak(129,58,115,107,false);peak(487,74,106,88,false);peak(537,61,109,115,false)
 const palettes=night?['#454381','#353474','#252b59','#181f48','#101735','#0b1129']:['#4d87d4','#3276bf','#2462a3','#164a86','#113566','#0a2248']
 function pine(x,y,h,col,light){
  h=int(h)
  rect(x,y-h,1,h,col)
  for(let i=1;i<h*.92;i++){
   let r=int(i*(.12+(i%(2+int(h/7)))/(2+int(h/7))*.18))
   rect(x-r,y-h+i,r*2+1,1,col)
   if(light&&rand()<.64)rect(x-r,y-h+i,1+r*.4,1,light)
  }
 }
 // Lake and sunlit ripples behind the forested shores
 const water=c.createLinearGradient(0,133,0,314)
 ;(night?['#d899ad','#715c99','#343d79','#192f54']:['#fceaaa','#7ddcef','#309dcc','#17579c']).forEach((col,i)=>water.addColorStop(i/3,col))
 rect(0,143,W,200,water)
 for(let i=0;i<1450;i++){
  const y=145+rand()*164,x=rand()*W
  rect(x,y,2+rand()*22,1,rand()<.38?'#e3fdff42':'#0b24572a')
 }
 for(let layer=0;layer<5;layer++){
  for(let x=0;x<W;x++){
   let d=Math.abs(x-288)/288
   let y=150+layer*28-d*(50+layer*11)+Math.sin(x/39+layer*2)*7+Math.sin(x/15+layer)*2+rand()*2
   let bank=148+layer*23+(x<288?5:0)+Math.sin(x/74+layer)*2
   if(y>bank)continue
   rect(x,y,1,bank-y+1,palettes[layer])
   if(rand()<.36)pine(x,y+2,2+rand()*(layer*5+3),palettes[layer])
   rect(x,bank+1,1,rand()*(bank-y)*.8,palettes[layer]+'77')
   if(rand()<.16)rect(x-4,bank+1+rand()*14,rand()*14,1,'#bcecff61')
  }
 }
 // Fire lookout, railings, signal flag and warm windows
 const dark=palettes[5], lit='#ffd176'
 function tower(x,y){
  for(let sign of [-1,1]){
   stroke(x+sign*11,y,x+sign*16,y+48,dark)
   stroke(x+sign*10,y,x+sign*15,y+48,dark)
   stroke(x+sign*11,y+2,x-sign*13,y+23,dark)
   stroke(x+sign*13,y+23,x-sign*15,y+44,dark)
  }
  rect(x-14,y+21,29,2,dark);rect(x-22,y,45,3,dark)
  rect(x-14,y-17,29,17,dark);rect(x-12,y-14,25,8,'#fb8b46')
  for(let i=-12;i<=10;i+=5){rect(x+i,y-14,4,5,lit);rect(x+i+4,y-14,1,8,dark)}
  rect(x-14,y-6,29,3,'#be5136');rect(x-13,y-6,20,2,'#f68a40')
  poly([[x-20,y-16],[x-10,y-24],[x+10,y-24],[x+20,y-16]],dark)
  poly([[x-18,y-18],[x-10,y-24],[x+7,y-24],[x+3,y-18]],'#d44927')
  stroke(x-20,y-17,x-10,y-25,'#ffc476');rect(x-10,y-25,21,1,'#fc7137')
  for(let i=-21;i<=21;i+=3)rect(x+i,y-6,1,7,dark)
  rect(x-22,y-7,45,1,dark);rect(x-22,y-8,45,1,lit)
  rect(x+4,y-38,1,14,dark)
  rect(x-17,y-31,1,31,dark);rect(x-19,y-29,5,1,dark)
  rect(x-6,y-27,3,3,dark)
 }
 tower(484,135)
 function peakFn(x,m,d){return Math.exp(-(((x-m)/d)**2))}
 for(let x=0;x<W;x++){
  let y=285-95*Math.pow(Math.abs(x-288)/260,2)-80*peakFn(x,482,47)+rand()*3
  if(x>140&&x<434)continue
  y+=Math.max(0,Math.min(x,W-x)-100)*1.7
  rect(x,y,1,350-y,dark)
  if(rand()<.22&&Math.abs(x-484)>24)pine(x,y+9,13+rand()*41,dark,palettes[4])
 }
 for(let x of [2,10,27,32,48,65,85,96,525,546,565,574])pine(x,222,55+rand()*74,dark,palettes[4])
 for(let x of [9,39,54,98,501,530,548,566])pine(x,291,89+rand()*70,night?'#060c21':'#061d42',dark)
 const deep=night?'#070d26':'#041732'
 for(let x of [2,21,551,574])pine(x,308,190+rand()*60,deep,dark)
 // Frame the near shore with clumps of ferns, rock and pine saplings.
 for(let x=0;x<W;x++){
  const d=Math.abs(x-288)/288
  const y=311-49*d**4+rand()*4+Math.sin(x*.074)*4
  rect(x,y,1,350-y,deep)
  if(rand()<.26)pine(x,y+6,8+rand()*58*d**3,deep,dark)
  if(rand()<.42)disk(x,y+rand()*12,3+int(rand()*9),dark)
 }
 for(let i=0;i<140;i++){
  const x=rand()*W,y=237+rand()*60
  if(x>140&&x<436)continue
  rect(x,y,1,1,night?'#ffe893aa':'#b3fbdf77')
 }
 c.setTransform(1,0,0,1,0,0)
 const mark=document.querySelector('#nameplate')
 mark.width=236;mark.height=40
 const ink=mark.getContext('2d')
 // Original 5 by 7 lettering
 const letters={R:[30,17,17,30,20,18,17],I:[31,4,4,4,4,4,31],D:[30,17,17,17,17,17,30],G:[15,16,16,23,17,17,15],E:[31,16,16,30,16,16,31],L:[16,16,16,16,16,16,31],N:[17,25,25,21,19,19,17]}
 function word(dx,dy,col,pad=0){
  Array.from('RIDGELINE').forEach((ch,k)=>letters[ch].forEach((bits,y)=>{for(let i=0;i<5;i++)if(bits&(16>>i)){ink.fillStyle=col;ink.fillRect(4+k*26+i*4+dx-pad,4+y*4+dy-pad,4+2*pad,4+2*pad)}}))
 }
 word(0,4,'#162e65',2);word(0,0,'#162e65',2);word(0,2,'#f4a447');word(0,0,'#fffbe8')
 // A continuous grass shelf under the workers, anchored at their feet.
 const ground=document.querySelector('#ground')
 ground.width=W;ground.height=60
 const g=ground.getContext('2d')
 function pixel(x,y,w,h,col){g.fillStyle=col;g.fillRect(int(x),int(y),int(w),int(h))}
 const turf=night?['#83ccaf','#38959a','#285878','#183150','#101831']:['#ccec76','#79c05e','#2b916d','#145469','#0c2445']
 pixel(0,20,W,40,turf[4])
 for(let x=0;x<W;x++){
  const y=19+int(rand()*2)
  pixel(x,y,1,8+rand()*6,turf[3]);pixel(x,y,1,6+rand()*3,turf[2])
  pixel(x,y,1,3+rand()*3,turf[1]);pixel(x,y,1,1+rand()*2,turf[0])
  if(rand()<.44)pixel(x,y-1-rand()*2,1,4,turf[1])
  if(rand()<.2)pixel(x,50+rand()*9,3+rand()*5,1+rand()*3,night?'#131e39':'#102c4f')
 }
 for(let i=0;i<160;i++){
  const x=rand()*W
  if(x>112&&x<464)continue
  const y=8+rand()*12
  pixel(x,y,1,20-y,turf[2]);pixel(x-2,y+3,2,2,turf[1])
  if(rand()<.46){
   const flower=rand()<.6?'#ffbd52':'#e8ecff'
   pixel(x-1,y,3,1,flower);pixel(x,y-1,1,3,flower);pixel(x,y,1,1,'#fd7f4e')
  }
 }
 const still=c.getImageData(0,0,W,H)
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 function animate(){
  if(!canvas.isConnected){clearInterval(drawRidgelineScene.tick);return}
  if(document.hidden)return
  c.putImageData(still,0,0,202,106,160,23)
  c.putImageData(still,0,0,488,129,19,12)
  const t=reduced?0:Date.now()/1000
  for(let i=0;i<15;i++){
   let y=131+Math.round(Math.sin(t*4-i*.56)*.9)
   rect(489+i,y,1,7-int(i*.43),'#ff6422');rect(489+i,y,1,1,'#ffcf62')
  }
  for(let i=0;i<5;i++){
   let x=209+(t*3)%115+i*8,y=113+Math.abs(i-2)*3+Math.sin(i*4+t)
   let b=Math.sin(t*3+i)>0?2:-1
   stroke(x-3,y-b,x,y,'#1b3865');stroke(x,y,x+3,y-b,'#1b3865')
  }
 }
 animate();if(!reduced)drawRidgelineScene.tick=setInterval(animate,150)
}
function chibiPortrait(i){
 const colors=['#fa704a','#9688ec','#f59b39','#40ae9e','#6186f7','#f27fab','#95b945']
 const fill=colors[i],ink='#182445',shade='#0003'
 let s=''
 function box(x,y,w,h,col){s+='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+col+'"/>'}
 function block(x,y,w,h,col){box(x+1,y,w-2,h,ink);box(x,y+1,w,h-2,ink);box(x+1,y+1,w-2,h-2,col)}
 box(3,22,18,1,'#1420451c')
 for(let x of [6,13]){block(x,17,5,5,ink);box(x,20,5,1,fill)}
 block(5,13,14,7,fill);box(6,17,12,2,shade);box(10,16,4,2,'#fff9df')
 for(let x of [2,18])block(x,14,4,5,fill)
 block(2,6,20,7,fill);block(4,4,16,12,fill);box(5,13,14,2,shade);box(6,5,12,1,'#ffffff8c')
 block(6,7,12,6,'#172843')
 for(let x of [9,14])box(x,8,1,3,'#faffdd')
 box(7,12,10,1,'#304571')
 if(i===0){block(4,3,16,4,fill);box(5,2,3,2,ink);box(11,1,2,3,ink);box(16,2,3,2,ink);box(11,4,2,2,'#fff495')}
 if(i===1){block(4,3,16,4,fill);block(9,1,6,5,fill);box(3,6,18,1,ink);box(10,3,1,2,'white')}
 if(i===2){block(5,3,13,4,fill);box(6,6,16,1,ink);box(4,11,2,3,'#ffdc88');box(18,11,2,3,'#ffdc88')}
 if(i===3){box(11,1,2,4,ink);block(10,0,4,3,fill);block(8,14,8,3,ink);box(10,15,4,1,'#79eed2')}
 if(i===4){block(7,2,10,4,fill);for(let x of [5,14])block(x,8,6,4,'#b9f3ff');box(7,9,2,1,'white');box(16,9,2,1,'white')}
 if(i===5){for(let x of [5,16]){box(x,1,3,4,ink);box(x+1,2,1,3,fill)}box(5,12,2,1,'#ffd3f0');box(17,12,2,1,'#ffd3f0')}
 if(i===6){block(7,2,10,4,fill);block(12,7,6,6,'#fff0c5');box(14,9,2,2,ink);box(17,12,1,3,ink)}
 return '<svg aria-hidden="true" width="45" height="45" viewBox="0 0 24 24" shape-rendering="crispEdges">'+s+'</svg>'
}

init().catch(handleError)
