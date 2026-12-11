(function () {
  'use strict';
  var cfg=window.ZEN_CONFIG, lastBeat=0, lastTyped=0, typingTarget=null, typingAt=0, inFlight=false, lastSeen=null;
  var title=document.getElementById('chatTitle'), line=document.createElement('p');
  line.id='presenceStatus'; line.setAttribute('aria-live','polite');
  title.parentNode.insertBefore(line,title.nextSibling);
  function getSession(){ try { var s=JSON.parse(localStorage.getItem('zen_chat_session')||'null'); return s && s.uid && s.idToken && s.expires>Date.now()+10000 ? s : null; } catch(e) {return null;} }
  function req(s,path,method,value,done){
    var x=new XMLHttpRequest(); x.open(method,cfg.databaseURL.replace(/\/$/,'')+'/'+path+'.json?auth='+encodeURIComponent(s.idToken),true); x.timeout=15000;
    if(method==='PUT') x.setRequestHeader('Content-Type','application/json');
    x.onload=function(){var d=null; try{d=JSON.parse(x.responseText);}catch(e){} if(done) done(x.status>=200&&x.status<300,d);};
    x.onerror=x.ontimeout=function(){if(done)done(false,null);}; x.send(method==='PUT'?JSON.stringify(value):null);
  }
  function markTyping(s,target){if(!target || target===s.uid)return; req(s,'typing/'+s.uid+'/'+target,'PUT',{'.sv':'timestamp'});}
  function stopTyping(){var s=getSession(), old=typingTarget; typingTarget=null; typingAt=0; lastTyped=0; if(s && old) req(s,'typing/'+s.uid+'/'+old,'DELETE');}
  function tick(){
    var s=getSession(), selected=window.zenChatSelectedUser && window.zenChatSelectedUser();
    if(!s){line.textContent='';lastSeen=null;return;}
    if(typingTarget && (typingTarget!==selected || Date.now()-typingAt>7000 || document.hidden))stopTyping();
    if(!document.hidden && Date.now()-lastBeat>=20000){lastBeat=Date.now(); req(s,'presence/'+s.uid,'PUT',{'.sv':'timestamp'});}
    if(!selected){line.textContent='';lastSeen=null;return;}
    if(inFlight || document.hidden)return; inFlight=true; var target=selected, online=null, typing=null, okOnline=false, okTyping=false, pending=2;
    function finish(){if(--pending)return; inFlight=false; var current=window.zenChatSelectedUser && window.zenChatSelectedUser(); if(!getSession() || current!==target)return;
      if(!okOnline && !okTyping){line.textContent='Статус недоступний';return;}
      var now=Date.now(), active=okOnline && typeof online==='number' && now-online>=-30000 && now-online<60000;
      var writing=okTyping && typeof typing==='number' && now-typing>=-30000 && now-typing<10000;
      var label=writing?'Пише…':(okOnline?(active?'Онлайн':'Не в мережі'):'Статус недоступний');
      if(line.textContent!==label)line.textContent=label;
    }
    req(s,'presence/'+target,'GET',null,function(ok,d){okOnline=ok;online=d;finish();});
    req(s,'typing/'+target+'/'+s.uid,'GET',null,function(ok,d){okTyping=ok;typing=d;finish();});
  }
  document.getElementById('message').addEventListener('input',function(){var s=getSession(), target=window.zenChatSelectedUser && window.zenChatSelectedUser(); if(!s || !target)return;
    if(!this.value.trim()){stopTyping();return;} if(typingTarget && typingTarget!==target)stopTyping(); typingTarget=target; typingAt=Date.now();
    if(Date.now()-lastTyped>=3000){lastTyped=Date.now();markTyping(s,target);}
  });
  document.getElementById('messageForm').addEventListener('submit',stopTyping);
  document.getElementById('logout').addEventListener('click',function(){var s=getSession(); stopTyping(); if(s)req(s,'presence/'+s.uid,'DELETE'); line.textContent='';},true);
  document.addEventListener('visibilitychange',function(){if(document.hidden)stopTyping();else{lastBeat=0;tick();}});
  setInterval(tick,4000); tick();
}());
