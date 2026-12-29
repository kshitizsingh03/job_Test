import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createVoice} from '../src/lms/voice.js';

test('A skipped or closed question cannot reopen the microphone',()=>{
  let line,listening=0;
  const voice=createVoice({
    speechSynthesis:{speak:v=>{line=v},cancel(){}},
    SpeechSynthesisUtterance:class{constructor(text){this.text=text}}
  });
  voice.speak('Read me',()=>listening++);
  assert.equal(line.text,'Read me');
  voice.stop();
  line.onend();
  assert.equal(listening,0);
});

test('Recognition submits once, cleans up and discards stale recognition events',()=>{
  let mic;
  const answers=[];
  const voice=createVoice({SpeechRecognition:class{
    start(){mic=this}
    abort(){this.onend()}
  }});
  voice.listen('First',a=>answers.push(a),assert.fail);
  mic.onresult({results:[[{transcript:'one'}],[{transcript:'two'}]]});
  mic.onend();mic.onend();
  assert.deepEqual(answers,['one two']);
  voice.listen('Second',a=>answers.push(a),assert.fail);
  voice.stop();mic.onresult({results:[[{transcript:'late'}]]});mic.onend();
  assert.equal(answers.length,1);
});

test('Unavailable speech services produce a visible fallback',()=>{
  const voice=createVoice({});
  voice.speak('Question',ok=>assert.equal(ok,false));
  voice.listen('Question',assert.fail,message=>assert.match(message,/skip/));
});
