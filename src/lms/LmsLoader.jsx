import React from 'react';
import './loader.css';

// The parent owns the pending state. Finishing the phrase never delays navigation.
export default function LmsLoader({label='Opening your courses',style}){
  return <div className="lms-loading" style={style} role="status" aria-label={label}>
    <div aria-hidden="true">Keep <span className="lms-words">
      {['learning.', 'building.', 'growing.', 'going!'].map((word,i)=>
        <span key={word} style={{'--step':i}}>{word}</span>)}
    </span></div>
  </div>;
}
