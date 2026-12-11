(function () {
  'use strict';
  var button=document.getElementById('googleLogin');
  var status=document.getElementById('status');
  var config=window.ZEN_CONFIG;
  function request(path,method,token,body){
    return new Promise(function(resolve,reject){
      var x=new XMLHttpRequest();
      x.open(method,config.databaseURL.replace(/\/$/,'')+'/'+path+'.json?auth='+encodeURIComponent(token),true);
      x.timeout=20000;
      if(method==='PUT') x.setRequestHeader('Content-Type','application/json');
      x.onload=function(){var data=null;try{data=JSON.parse(x.responseText);}catch(e){} if(x.status>=200&&x.status<300)resolve(data);else reject(new Error('Помилка бази даних: '+x.status));};
      x.onerror=x.ontimeout=function(){reject(new Error('Не вдалося підключитися до бази даних.'));};
      x.send(method==='PUT'?JSON.stringify(body):null);
    });
  }
  button.onclick=function(){
    if(!window.firebase || !firebase.auth){status.textContent='Не вдалося завантажити Google-вхід. Перевірте інтернет.';return;}
    if(!config || !config.apiKey || !config.databaseURL || !config.authDomain){status.textContent='Додайте authDomain у config.js згідно з інструкцією.';return;}
    button.disabled=true;status.textContent='Вхід через Google…';
    var auth;
    try { if(!firebase.apps.length)firebase.initializeApp({apiKey:config.apiKey,authDomain:config.authDomain}); auth=firebase.auth(); }
    catch(e){button.disabled=false;status.textContent='Помилка налаштування Firebase: '+e.message;return;}
    auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).then(function(result){
      var user=result.user;
      return user.getIdTokenResult().then(function(info){
        var token=info.token, name=(user.displayName || user.email || 'Користувач').trim().slice(0,80) || 'Користувач';
        return request('users/'+user.uid,'GET',token).then(function(profile){
          if(profile && profile.name)return;
          return request('users/'+user.uid,'PUT',token,{name:name});
        }).then(function(){
          window.zenChatAcceptGoogle({uid:user.uid,idToken:token,refreshToken:user.refreshToken,expires:new Date(info.expirationTime).getTime(),email:user.email || name});
          return auth.signOut();
        });
      });
    }).catch(function(e){
      var messages={'auth/popup-blocked':'Браузер заблокував вікно входу. Дозвольте спливні вікна або увійдіть за паролем.','auth/popup-closed-by-user':'Вікно входу закрито.','auth/unauthorized-domain':'Додайте домен сайту до Authorized domains у Firebase Authentication.','auth/operation-not-allowed':'Увімкніть Google у Firebase Authentication → Sign-in method.','auth/account-exists-with-different-credential':'Ця адреса вже має інший спосіб входу. Увійдіть існуючим способом.'};
      status.textContent=messages[e.code] || ('Не вдалося увійти через Google: '+e.message);
    }).then(function(){button.disabled=false;});
  };
}());
