// Routes select the session. Only the shared identity/logout endpoints take a hint.
export function requestPortal(url,req){
  if(url==='/api/student/lms'||url.startsWith('/api/student/lms/'))return 'learn';
  if(url.startsWith('/api/admin/'))return 'admin';
  if(url.startsWith('/api/owner/'))return 'owner';
  if(['/api/auth/me','/api/auth/logout'].includes(url)){
    const p=req.headers['x-portal'];
    if(['learn','admin','owner'].includes(p))return p;
  }
  return 'student';
}

export function oauthKey(state){
  let nonce;
  try{nonce=JSON.parse(state).nonce}catch{return ''}
  return typeof nonce==='string'&&/^[a-f0-9]{64}$/.test(nonce)?'jr_oauth_'+nonce:'';
}
