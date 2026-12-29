import React,{useEffect,useRef,useState} from 'react';
import {Wallet,Mail,IndianRupee,House,LayoutGrid,Users,MonitorPlay,ChartNoAxesCombined,ClipboardList,Award,MessagesSquare,ChevronsUpDown,Search,Menu,PanelLeft,ChevronDown,Plus,Upload,UserPlus,LogOut,ArrowLeft,ChevronRight,X,BookOpenCheck,ArrowRight,RefreshCw} from 'lucide-react';
import {AIOrbAvatar} from '../components/ui/ai-orb-avatar';
import {ServiceMenu,Catalogue} from '../components/ui/features';
import {route,initials,fmt,total,price} from './common';
import {Launch,PortalLink} from './Launch';
import {Home} from './Visuals';
import {Programs,Directory} from './Lists';
import {Overlay,Assistant} from './Dialogs';
import './lms.css';
import {AppearanceDialog,useAppearance} from './Appearance';
import LmsLoader from './LmsLoader';

const nav=[['Home',House],['Products'],['Membership'],['Programs',LayoutGrid],['Video library',MonitorPlay],['Learners',Users],['Progress',ChartNoAxesCombined],['Assignments',ClipboardList],['Certificates',Award],['Community',MessagesSquare],['Payments',IndianRupee]];
const help={
  Home:'Track learning activity and manage your programs.',
  Programs:'Choose a program to organise its batches and learning materials.',
  'Video library':'Manage videos by program and batch.',
  Learners:'Search enrolments across programs and batches.',
  Progress:'Review lesson completion and approved assignments for each learner.',
  Certificates:'Issue certificates after all published work is complete.',
  Assignments:'Manage coursework and due dates for each batch.',
  Community:'Publish announcements for a specific batch.',
  Payments:'Record fees received and track outstanding balances by learner.',
  Products:'Your active products. Manage other services in Membership.',
  Membership:'Manage the products available to your workspace.'
};

export default function Dashboard({client,search,move,leave,contact,signOut,profile,wallet,preview,previewBatch,membership,initial}){
  const [data,setData]=useState(initial),[error,fail]=useState(''),[attempt,retry]=useState(0);
  useEffect(()=>{
    const ctl=new AbortController();
    fail('');
    client.load(ctl.signal).then(r=>{if(!ctl.signal.aborted)setData(r)}).catch(e=>{if(!ctl.signal.aborted)fail(e.message)});
    return ()=>ctl.abort();
  },[client,attempt]);
  useEffect(()=>{if(data||error)window.dispatchEvent(new Event('jr:product-ready'))},[!!data,error]);
  if(!data&&!error)return <LmsLoader label="Opening LMS"/>;
  if(!data||error)return <div className="jr"><div className="shell loading" role="status">
    <AIOrbAvatar size="lg" preset="ember" thinking={!error}/><h2>{error||'Opening LMS…'}</h2>
    {error&&<><button className="btn" onClick={()=>retry(attempt+1)}>Retry</button><button className="btn" onClick={membership}>Membership</button></>}
  </div></div>;
  return <Workspace {...{client,d:data,setData,move,leave,contact,signOut,profile,wallet,preview,previewBatch,search}}/>;
}
function Workspace({client,d,setData,move,leave,contact,signOut,profile,wallet,preview,previewBatch,search}){
  const look=useAppearance(d.user.email,true);
  const {page,program,batch,filter}=route(search);
  const [modal,show]=useState(null),[mobile,drawer]=useState(false),[mini,collapse]=useState(false);
  const [ai,chat]=useState(false),[toast,say]=useState(''),[user,account]=useState(false),[busy,setBusy]=useState(false);
  const version=useRef(0),timer=useRef();
  const p=d.programs.find(p=>p.id===program),b=d.batches.find(b=>b.id===batch&&b.program===program);
  useEffect(()=>{
    drawer(false);account(false);show(null);chat(false);
    window.scrollTo(0,0);
  },[search]);
  useEffect(()=>{
    const keys=e=>{
      if(e.key==='Escape'){drawer(false);account(false);chat(false)}
      if(!modal&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
        e.preventDefault();open('search');
      }
    };
    window.addEventListener('keydown',keys);
    return ()=>window.removeEventListener('keydown',keys);
  },[modal]);
  useEffect(()=>()=>{clearTimeout(timer.current);version.current++},[]);
  function notify(text){say(text);clearTimeout(timer.current);timer.current=setTimeout(()=>say(''),3100)}
  async function refresh(){
    const key=++version.current;
    setBusy(true);
    try{
      const updated=await client.load();
      if(version.current===key)setData(updated);
    }catch(e){notify('Refresh failed. '+e.message)}
    finally{if(version.current===key)setBusy(false)}
  }
  function go(view,program='',batch='',filter=''){
    const q=new URLSearchParams();
    for(const [k,v] of Object.entries({view,program,batch,filter}))if(v)q.set(k,v);
    drawer(false);show(null);chat(false);account(false);
    move('?'+q);
  }
  function open(type,props={}){
    drawer(false);chat(false);account(false);
    show({type,program:p?.id||'',batch:b?.id||'',...props});
  }
  function choose(name){
    drawer(false);
    if(!d.purchases.includes(name))return open('service',{name});
    if(name==='LMS')return go('Home');
    if(name==='Job Ready')return leave();
    const url=d.productLinks?.[name];
    if(url&&/^\/(?![/\\])|^https:\/\//.test(url))window.location.assign(url);
    else notify('This product does not have a launch link yet.');
  }
  const ctx={d,p,b,wallet,preview,previewBatch,profile,client,go,open,notify,refresh,filter,page,modal,close:()=>show(null),contact};
  const enrol=['member','Enrol learner',UserPlus];
  const batchActions={
    'Video library':[enrol],Assignments:[['assignment','New assignment',Plus]],
    Community:[['post','New post',Plus]],Learners:[enrol],Progress:[enrol],Certificates:[enrol]
  };
  const actions={
    Home:[['program','New program',Plus]],
    Programs:b?(batchActions[filter]||[enrol]):p?filter==='Learners'?[enrol]:[['batch','New batch',Plus]]:[['program','New program',Plus]],
    Learners:[['member','Enrol learner',UserPlus]],
    Assignments:[['assignment','New assignment',Plus]],Community:[['post','New post',Plus]]
  };
  function rail(isMobile){
    const compact=mini&&!isMobile;
    return <>
      <div className="railhead">
        <button className="workspace row" aria-label="LMS products" onClick={()=>go('Products')}>
          <span className="mark"><BookOpenCheck size={19}/></span>
          {!compact&&<><span className="identity"><b>LMS</b><small title={d.institute}>{d.institute||'Admin workspace'}</small></span><ChevronsUpDown size={15}/></>}
        </button>
        {isMobile&&<button className="icon" aria-label="Close" onClick={()=>drawer(false)}><X/></button>}
      </div>
      <nav aria-label="LMS navigation">
        {nav.map(([name,Icon],i)=><div key={name}>
          {(i===3||i===6)&&<h2>{compact?'':i===3?'Workspace':'Learning'}</h2>}
          {!Icon?<ServiceMenu entry={name} active={name===page} drawer={isMobile} mini={compact} data={d} choose={choose} showAll={()=>go(name)}/>:
            <button title={name} aria-label={name} onClick={()=>go(name)} aria-current={page===name?'page':undefined}>
              <Icon size={17}/>{!compact&&<><span>{name}</span>{name==='Programs'&&<span className="badge">{d.programs.length}</span>}{name==='Learners'&&<span className="badge">{fmt(total(d.batches,'learners'))}</span>}</>}
            </button>}
        </div>)}
      </nav>
      <div className="railfoot"><button className="lm-ask" aria-label="Ask LMS AI" onClick={()=>{drawer(false);chat(!ai)}}>
        <AIOrbAvatar size={compact?'md':'lg'} preset="ember" thinking={ai}/>
        {!compact&&<span>Ask LMS AI <ArrowRight size={14}/></span>}
      </button></div>
    </>;
  }
  const isProgram=page==='Programs',title=isProgram&&p?(b?.name||p.name):page==='Home'?'Learning overview':page;
  return <div className="jr"><div className={'shell light lm'+(mini?' collapsed':'')} style={look.style}>
    {look.opened&&<AppearanceDialog look={look}/>}
    <aside className="rail">{rail(false)}</aside>
    {mobile&&<><button className="lm-dim" aria-label="Close navigation" onClick={()=>drawer(false)}/><aside className="lm-mobile mobilemenu">{rail(true)}</aside></>}
    <div className="body">
      <header>
        <button className="mobile icon" aria-label="Open navigation" onClick={()=>drawer(true)}><Menu/></button>
        <button className="icon lm-desktop" title="Toggle sidebar" onClick={()=>collapse(!mini)}><PanelLeft/></button>
        <div className="crumb row"><span>LMS</span><i>/</i><b>{page}</b></div>
        <div className="tools row">
          {preview&&!(isProgram&&b)&&<button className="btn lm-preview" aria-label="Student view" onClick={()=>preview()}><BookOpenCheck/><span>Student view</span></button>}
          <button className="balance row" onClick={()=>go('Payments')} title="Workspace wallet"><Wallet size={16}/><span>Wallet</span><b>{price(d.creditPaise)}</b></button>
          <button className="balance row" title="Mail credits and invitations" onClick={()=>open('mail')}><Mail size={16}/><span>Mail</span><b>{fmt(d.mail.credits)}</b></button>
          <button className="lm-search row" onClick={()=>open('search')} aria-label="Search LMS"><Search size={15}/><span>Search LMS…</span><kbd>⌘ K</kbd></button>
          <button aria-label="Refresh data" title="Refresh data" className="icon" disabled={busy} onClick={refresh}><RefreshCw className={busy?'lm-busy':''}/></button>
          <button className="mobile icon" onClick={()=>chat(!ai)} aria-label="Ask LMS AI"><AIOrbAvatar size="sm"/></button>
          <div className="menuarea">
            <button className="row lm-user" aria-label="Account" aria-expanded={user} onClick={()=>account(!user)}><span className="avatar">{initials(d.user.name)}</span><ChevronDown size={14}/></button>
            {user&&<><button className="lm-clickout" aria-label="Close account" onClick={()=>account(false)}/><div className="pop">
              <p><b>{d.user.name}</b><br/>{d.user.email}</p>
              <button onClick={()=>{account(false);look.show(true)}}>LMS appearance <ChevronRight size={15}/></button>
              {profile&&<button onClick={profile}>Account settings <ChevronRight size={15}/></button>}
              {signOut?<button onClick={signOut}><LogOut size={15}/>Sign out</button>:<p>Local preview · Sample workspace</p>}
            </div></>}
          </div>
        </div>
      </header>
      <main key={search}>
        {isProgram&&p&&<button className="link lm-back" onClick={()=>go('Programs',b?p.id:'')}><ArrowLeft/>{b?p.name:'All programs'}</button>}
        <div className="between intro">
          <div><h1>{title}</h1><p>{isProgram&&p?b?[b.tutor,fmt(b.learners)+' enrolled',b.videos+' published videos'].filter(Boolean).join(' · '):({Batches:'Open a batch to manage its classes, learners and assignments.',Modules:'Find a teaching module and open its lessons.',Learners:'All enrolments in this program with their batch and progress.',Brochure:'Manage the PDF shared with enrolled students.'}[filter]||'Manage the course information your students see.'):help[page]}</p></div>
          <div className="row lm-wrap">{(page==='Learners'||(isProgram&&p&&(filter==='Learners'||b&&!filter)))&&<PortalLink ctx={ctx}/>}{actions[page]?.map(([op,text,Icon],i,a)=><button key={op} className={'btn'+(i===a.length-1?' primary':'')} onClick={()=>open(op)}><Icon/>{text}</button>)}</div>
        </div>
        {page==='Home'?<><Launch ctx={ctx}/><Home ctx={ctx}/></>:isProgram?<Programs ctx={ctx}/>:['Products','Membership'].includes(page)?
          <Catalogue ownedOnly={page==='Products'} data={d} choose={choose}/>:<Directory ctx={ctx} type={page}/>}
      </main>
    </div>
    {modal&&<Overlay key={modal.type+(modal.step||'')+(modal.id||'')} ctx={ctx}/>}
    {ai&&<Assistant ctx={ctx} close={()=>chat(false)}/>}
    {toast&&<div className="toast" role="status">{toast}</div>}
  </div></div>;
}
