// At most one speaking or listening operation owns the device at a time.
export function createVoice(env=window){
  let cancel=()=>{};
  const Recognition=env.SpeechRecognition||env.webkitSpeechRecognition;
  const language=text=>/[\u0900-\u097f]/.test(text)?'hi-IN':'en-IN';

  function speak(text,done){
    cancel();
    if(!env.speechSynthesis||!env.SpeechSynthesisUtterance){done(false);return}
    let closed=false,timer;
    function finish(ok,notify=true){
      if(closed)return;
      closed=true;
      clearTimeout(timer);
      if(!ok)env.speechSynthesis.cancel();
      if(notify)done(ok);
    }
    cancel=()=>finish(false,false);
    try{
      const line=new env.SpeechSynthesisUtterance(text);
      line.lang=language(text);
      line.onend=()=>finish(true);
      line.onerror=()=>finish(false);
      timer=setTimeout(()=>finish(false),Math.max(7000,text.length*155));
      env.speechSynthesis.speak(line);
    }catch{finish(false)}
  }

  function listen(question,submit,warn){
    cancel();
    if(!Recognition){warn('Voice recognition unavailable. Use Chrome with microphone access or skip.');return}
    let mic,closed=false,limit,silence,transcript='';
    function finish(message='',notify=true){
      if(closed)return;
      closed=true;clearTimeout(limit);clearTimeout(silence);
      try{mic?.abort()}catch{}
      if(!notify)return;
      if(transcript&&!message)submit(transcript.slice(0,1200));
      else warn(message||'No speech detected. Check microphone access or skip.');
      transcript='';
    }
    cancel=()=>finish('',false);
    try{
      mic=new Recognition();
      mic.lang=language(question);
      mic.continuous=true;
      mic.interimResults=true;
      mic.onresult=e=>{
        if(closed)return;
        transcript=Array.from(e.results,r=>r[0].transcript).join(' ').trim();
        clearTimeout(silence);
        if(transcript)silence=setTimeout(()=>finish(),2100);
      };
      mic.onerror=e=>finish(e.error==='no-speech'?'':'Microphone or speech service unavailable. Check permissions and connection.');
      mic.onend=()=>finish();
      limit=setTimeout(()=>finish(),60000);
      mic.start();
    }catch{finish('Allow microphone access in your browser to answer aloud.')}
  }
  return {speak,listen,stop:()=>cancel()};
}
