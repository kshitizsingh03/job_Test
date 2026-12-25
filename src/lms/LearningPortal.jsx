import React from 'react';
import {apiFetch} from '../services/apiClient.js';
import {learning} from './client';
import Student from './Student';
import '../components/ui/dashboard.css';
import './lms.css';

export default function LearningPortal(){
  async function signOut(){
    await apiFetch('/api/auth/logout',{method:'POST'});
    window.location.replace(window.location.pathname);
  }
  return <Student api={learning} leave={signOut}/>;
}
