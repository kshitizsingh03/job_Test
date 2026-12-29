// A built-in reading exercise, separate from real week IDs, grades and completions.
export const AI_SAMPLE_ID='sample:ai:spam-filter';
export function hasAiSample(course){
  return /(?:^|[^a-z0-9])(?:ai|aiml|aia|artificial[\s-]+intelligence)(?=$|[^a-z0-9])/i.test(course?.name||'');
}

export const aiSample={
  id:AI_SAMPLE_ID,position:0,sample:true,module:'AI foundations',title:'How a spam filter learns',
  sessions:[
    {id:'labels',title:'Learning from examples',body:[
      'A spam filter makes a choice for each email. Should it go to the inbox or the spam folder?',
      'In supervised learning, people label example emails as spam or legitimate. The label tells the model the correct category during training.',
      'A feature is a clue the model can use, such as the number of links or the sender’s domain. The model learns which combinations of clues help predict the label.'
    ].join('\n')},
    {id:'precision',title:'Checking the predictions',body:[
      'Test the filter on emails it has never seen. If it marks a real email as spam, that mistake is called a false positive.',
      'Suppose the filter flags 10 messages. Eight are spam and two are legitimate. Those two are false positives.',
      'Precision measures how many flagged messages really are spam. In this case, precision is 8 ÷ 10 = 80%.',
      'A missing interview invitation could cost someone an opportunity. Reviewing false positives helps the team catch errors that matter.'
    ].join('\n')}
  ],
  practice:[
    'In our spam filter, what is the difference between a feature and a label? Give one example of each.',
    'The filter flags ten emails, and eight are actually spam. What is its precision, and how did you calculate it?',
    'A real interview invitation goes to the spam folder. What type of error is that, and why does it matter?'
  ],
  stickies:[{id:'example',colour:'lemon',body:'A feature is a clue. A label is the answer used in training.'}]
};

// Sample pins stay in this tab and never go through the real notebook API.
export function samplePins(member){
  const key='lms.sample.pins.v1.'+member;
  const read=()=>{
    try{
      const pins=JSON.parse(sessionStorage.getItem(key));
      if(Array.isArray(pins))return pins;
    }catch{}
    return aiSample.stickies;
  };
  const write=pins=>{
    try{sessionStorage.setItem(key,JSON.stringify(pins))}catch{}
  };
  return {read,write};
}
