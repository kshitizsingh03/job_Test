import React from 'react';
import {useSteps} from '../useSteps.js';
import {apiSource} from '../components/ui/dashboard-data';
import {client} from './client';
import Dashboard from './Dashboard';
import {switchTo} from './ProductSwitch';

export default function Live({signOut}){
  const {location,visit}=useSteps();
  return <Dashboard client={client} search={location.search} move={q=>visit('/admin/lms'+q)}
    signOut={signOut} profile={()=>visit('/admin/profile')}
    contact={(product,message)=>apiSource().contact(product,message)}
    leave={()=>switchTo('Job Ready',()=>visit('/admin/job-ready'))}
    membership={()=>visit('/admin/membership')}/>;
}
