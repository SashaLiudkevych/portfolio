(function () {
  'use strict';
  var config = window.ZEN_CONFIG, session = null, users = {}, selected = null, timer = null, generation = 0, loading = false;
  var sessionKey = 'zen_chat_session';
  function saveSession() { try { localStorage.setItem(sessionKey, JSON.stringify(session)); } catch (e) { status('Браузер не зберігає вхід. Перевірте налаштування зберігання даних.'); } }
  function startApp(email) {
    el('password').value=''; el('login').hidden=true; el('app').hidden=false; el('logout').hidden=false; el('identity').textContent='Ви увійшли: '+email;
    loadUsers().catch(function(err){status('Не вдалося завантажити користувачів: '+err.message);});
    clearInterval(timer); timer=setInterval(function(){if(!session)return; loadUsers().catch(function(e){status('Помилка оновлення: '+e.message);}); loadMessages();},Math.max(10,Number(config.refreshSeconds)||20)*1000);
  }
  function el(id) { return document.getElementById(id); }
  function status(text) { el('status').textContent = text || ''; }
  function request(url, method, body) {
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest(); x.open(method, url, true); x.timeout = 20000;
      x.setRequestHeader('Content-Type', 'application/json');
      x.onload = function () { var data; try { data = JSON.parse(x.responseText); } catch (e) { data = null; }
        if (x.status >= 200 && x.status < 300) resolve(data); else reject(new Error(data && data.error && (data.error.message || data.error) || ('Помилка сервера ' + x.status)));
      }; x.onerror = function () { reject(new Error('Немає зв’язку з сервером. Перевірте Wi-Fi.')); }; x.ontimeout = function () { reject(new Error('Сервер не відповідає.')); };
      x.send(body ? JSON.stringify(body) : null);
    });
  }
  function token() {
    if (!session) return Promise.reject(new Error('Увійдіть знову.'));
    if (Date.now() < session.expires - 60000) return Promise.resolve(session.idToken);
    return request('https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(config.apiKey), 'POST', {grant_type:'refresh_token', refresh_token:session.refreshToken}).then(function (d) {
      session.idToken=d.id_token; session.refreshToken=d.refresh_token; session.expires=Date.now()+Number(d.expires_in)*1000; saveSession(); return session.idToken;
    });
  }
  function db(path, method, data) { return token().then(function(t) { return request(config.databaseURL.replace(/\/$/, '') + '/' + path + '.json?auth=' + encodeURIComponent(t), method, data); }); }
  function roomPath(other) { var a=[session.uid, other].sort(); return 'rooms/' + a[0] + '/' + a[1] + '/messages'; }
  window.zenChatSelectedUser = function () { return selected; };
  function drawUsers() {
    var list=el('users'); list.textContent=''; var count=0;
    Object.keys(users).sort(function(a,b){return String(users[a].name || '').localeCompare(String(users[b].name || ''));}).forEach(function(id){
      if(id===session.uid || !users[id] || !users[id].name) return; count++;
      var b=document.createElement('button'); b.textContent=users[id].name; if(id===selected) b.className='active';
      b.onclick=function(){selected=id; generation++; el('messages').textContent=''; el('chatTitle').textContent=users[id].name; el('messageForm').hidden=false; drawUsers(); loadMessages();}; list.appendChild(b);
    }); if(!count) list.textContent='Поки немає інших користувачів.';
  }
  function loadUsers(){ return db('users','GET').then(function(data){ users=data || {}; drawUsers(); if(!users[session.uid]) status('Ваш профіль не додано в базу users. Зверніться до адміністратора.'); }); }
  function loadMessages(){
    if(!selected || !session || loading) return Promise.resolve();
    loading=true; var current=selected, gen=generation;
    return Promise.all([db(roomPath(current),'GET'),db('cleared/'+session.uid+'/'+current,'GET')]).then(function(result){
      var data=result[0], cutoff=result[1] || 0;
      if(!session || selected!==current || gen!==generation) return;
      var box=el('messages'), nearBottom=box.scrollHeight-box.scrollTop-box.clientHeight<60, old=box.textContent;
      var fragment=document.createDocumentFragment(); Object.keys(data || {}).sort().forEach(function(key){var m=data[key]; if(!m || typeof m.text!=='string' || (typeof m.createdAt==='number' && m.createdAt <= cutoff))return;
        var item=document.createElement('div'), name=document.createElement('strong'), txt=document.createElement('div'), date=document.createElement('time'); item.className='message';
        name.textContent=m.sender===session.uid ? 'Ви' : ((users[m.sender] && users[m.sender].name) || 'Співрозмовник'); txt.textContent=m.text;
        if(typeof m.createdAt==='number') date.textContent=new Date(m.createdAt).toLocaleString(); item.appendChild(name); item.appendChild(txt); item.appendChild(date); fragment.appendChild(item);
      }); box.textContent=''; box.appendChild(fragment); if(nearBottom || !old) box.scrollTop=box.scrollHeight; status('');
    }).catch(function(e){status('Не вдалося завантажити повідомлення: '+e.message);}).then(function(){loading=false; if(session && selected && (gen!==generation)) loadMessages();});
  }
  function leave(){ session=null; try { localStorage.removeItem(sessionKey); } catch(e) {} selected=null; generation++; users={}; clearInterval(timer); el('app').hidden=true; el('logout').hidden=true; el('login').hidden=false; el('password').value=''; el('messages').textContent=''; el('messageForm').hidden=true; el('chatTitle').textContent='Виберіть співрозмовника'; }
  el('loginForm').onsubmit=function(e){e.preventDefault(); var email=el('email').value.trim(), password=el('password').value;
    if(!config || !config.apiKey || config.apiKey.indexOf('ВСТАВТЕ')!==-1 || config.databaseURL.indexOf('ВСТАВТЕ')!==-1){status('Спочатку налаштуйте config.js. Дивіться інструкцію.');return;}
    status('Вхід…'); request('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+encodeURIComponent(config.apiKey),'POST',{email:email,password:password,returnSecureToken:true}).then(function(d){
      session={uid:d.localId,idToken:d.idToken,refreshToken:d.refreshToken,expires:Date.now()+Number(d.expiresIn)*1000,email:email}; status(''); saveSession(); startApp(email);
    }).catch(function(err){status('Не вдалося увійти. Перевірте пошту, пароль і налаштування Firebase. '+err.message);});
  };
  el('logout').onclick=function(){leave();status('Ви вийшли.');}; el('refresh').onclick=function(){loadUsers().catch(function(e){status(e.message);}); loadMessages();};
  el('clearHistory').onclick=function(){el('clearOptions').hidden=false;};
  el('clearCancel').onclick=function(){el('clearOptions').hidden=true;};
  function clearChat(both) {
    var target=selected; if(!target || !session) return;
    if(!window.confirm(both ? 'Видалити всі повідомлення цього чату для обох? Цю дію неможливо скасувати.' : 'Приховати наявну історію тільки для вас? У співрозмовника вона залишиться.')) return;
    generation++; el('clearOptions').hidden=true;
    var action=both ? db(roomPath(target),'DELETE') : db('cleared/'+session.uid+'/'+target,'PUT',{'.sv':'timestamp'});
    action.then(function(){status('Історію очищено.'); if(selected===target) {el('messages').textContent=''; loadMessages();}}).catch(function(e){status('Не вдалося очистити історію: '+e.message);});
  }
  el('clearMine').onclick=function(){clearChat(false);}; el('clearBoth').onclick=function(){clearChat(true);};
  el('messageForm').onsubmit=function(e){e.preventDefault(); var text=el('message').value.trim(), target=selected; if(!text || !target || !session)return; var button=el('messageForm').querySelector('button[type=submit]'); button.disabled=true;
    db(roomPath(target),'POST',{sender:session.uid,text:text,createdAt:{'.sv':'timestamp'}}).then(function(){el('message').value='';status('');return loadMessages();}).catch(function(err){status('Не вдалося надіслати: '+err.message);}).then(function(){button.disabled=false;});
  };
  window.zenChatAcceptGoogle = function (data) { session=data; status(''); saveSession(); startApp(data.email); };
  try { var saved=JSON.parse(localStorage.getItem(sessionKey) || 'null'); if(saved && saved.uid && saved.idToken && saved.refreshToken && saved.email && config && config.apiKey && config.databaseURL) { session=saved; startApp(saved.email); } } catch(e) { try { localStorage.removeItem(sessionKey); } catch(ignore) {} }
}());
