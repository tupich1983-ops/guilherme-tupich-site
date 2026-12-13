import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, sendEmailVerification, sendPasswordResetEmail, updateProfile, reload, getIdToken, setPersistence, browserSessionPersistence} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {getFirestore, collection, doc, addDoc, deleteDoc, getDocsFromServer, query, orderBy, serverTimestamp, writeBatch} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const firebaseConfig = {
  "apiKey": "AIzaSyBKbGllt0cA0u2gUCm3CqCAXp__2_rEyHo",
  "authDomain": "o-corpo-explica-3fbdd.firebaseapp.com",
  "projectId": "o-corpo-explica-3fbdd",
  "storageBucket": "o-corpo-explica-3fbdd.firebasestorage.app",
  "messagingSenderId": "482786445562",
  "appId": "1:482786445562:web:9517e75486a0226d54e143"
};
const status = document.getElementById('cloud-status');
const accountForm = document.getElementById('account-form');
const accountActions = document.getElementById('account-actions');
const emailInput = document.getElementById('account-email');
const passwordInput = document.getElementById('account-password');
const accountInfo = document.getElementById('account-info');
const message = document.getElementById('account-message');
const verify = document.getElementById('verify-account');
const refresh = document.getElementById('refresh-account');
let auth, db, activeUser, busy = false, ready = false;
function inform(text){message.textContent=text;}
function fail(err){
  const errors = {'auth/invalid-credential':'E-mail ou senha inválidos.','auth/email-already-in-use':'Este e-mail já foi cadastrado. Use Entrar ou recuperar senha.','auth/invalid-email':'Digite um e-mail válido.','auth/weak-password':'Use pelo menos oito caracteres na senha.','auth/too-many-requests':'Muitas tentativas. Aguarde e tente novamente.','auth/network-request-failed':'Sem conexão. Verifique a internet.','permission-denied':'Acesso negado. Verifique se a conta foi confirmada.'};
  return errors[err?.code] || 'Não foi possível concluir. Verifique a conexão e tente novamente.';
}
function renderAccount(){
  accountForm.hidden=!!activeUser;
  accountActions.hidden=!activeUser;
  accountInfo.textContent=activeUser?activeUser.email||'Conta conectada':'';
  verify.hidden=!activeUser||activeUser.emailVerified;
  refresh.hidden=verify.hidden;
  status.textContent=!ready?'Conectando…':!activeUser?'Você está navegando sem conta.':activeUser.emailVerified?'Conta verificada · registros de teste na nuvem':'Confirme seu e-mail antes de guardar registros de teste.';
}
function notifyChange(){
  renderAccount();
  if(typeof window.corpoAuthChanged==='function') window.corpoAuthChanged();
}
function requireUser(){
  if(!activeUser||!activeUser.emailVerified) throw Error('Entre em uma conta com e-mail confirmado para salvar registros de teste.');
  return activeUser.uid;
}
function reference(area){
  if(!['personal','professional'].includes(area)) throw Error('Área inválida.');
  return collection(db,'users',requireUser(),'areas',area,'records');
}
async function run(action){
  if(busy)return;
  busy=true; inform('Aguarde…');
  try{await action();}catch(err){inform(fail(err));}
  finally{busy=false;}
}
async function refreshVerification(){
  if(!auth.currentUser)return;
  await reload(auth.currentUser);
  await getIdToken(auth.currentUser,true);
  activeUser=auth.currentUser;
  notifyChange();
  inform(activeUser.emailVerified?'E-mail confirmado. Você já pode salvar dados fictícios.':'O e-mail ainda não foi confirmado. Veja a sua caixa de entrada.');
}
try {
  if(!firebaseConfig) throw Error('Configuração pendente');
  const app=initializeApp(firebaseConfig);
  auth=getAuth(app); db=getFirestore(app);
  await setPersistence(auth,browserSessionPersistence);
  window.corpoCloud={
    get verified(){return !!activeUser?.emailVerified;},
    get uid(){return activeUser?.uid||null;},
    async add(area,title,body){
      if(title.length>120||body.length>12000||!body.trim()) throw Error('Registro inválido.');
      await addDoc(reference(area),{title,body,createdAt:serverTimestamp()});
    },
    async list(area){
      const result=await getDocsFromServer(query(reference(area),orderBy('createdAt','desc')));
      return result.docs.map(d=>({id:d.id,title:d.data().title,body:d.data().body,date:d.data().createdAt?.toDate()?.toLocaleString('pt-BR')||''}));
    },
    async remove(area,id){await deleteDoc(doc(reference(area),id));},
    async clear(area){
      const ref=reference(area); const snap=await getDocsFromServer(ref);
      for(let i=0;i<snap.docs.length;i+=400){
        const batch=writeBatch(db);snap.docs.slice(i,i+400).forEach(d=>batch.delete(d.ref));await batch.commit();
      }
    }
  };
  onAuthStateChanged(auth,user=>{
    activeUser=user; ready=true; notifyChange();
  });
  accountForm.addEventListener('submit',e=>{
    e.preventDefault(); run(async()=>{
      if(!emailInput.value.trim()||!passwordInput.value) return inform('Digite seu e-mail e sua senha.');
      await signInWithEmailAndPassword(auth,emailInput.value.trim(),passwordInput.value);
      passwordInput.value=''; inform('Acesso realizado.');
    });
  });
  document.getElementById('create-account').addEventListener('click',()=>run(async()=>{
    if(!emailInput.reportValidity())return inform('Informe um e-mail válido.');
    if(passwordInput.value.length<8)return inform('Crie uma senha com ao menos oito caracteres.');
    const cred=await createUserWithEmailAndPassword(auth,emailInput.value.trim(),passwordInput.value);
    passwordInput.value='';
    await sendEmailVerification(cred.user);
    inform('Conta criada. Enviamos um link de confirmação ao seu e-mail.');
  }));
  document.getElementById('reset-password').addEventListener('click',()=>run(async()=>{
    if(!emailInput.reportValidity())return inform('Informe seu e-mail primeiro.');
    await sendPasswordResetEmail(auth,emailInput.value.trim());
    inform('Se houver uma conta com esse e-mail, você receberá as instruções de recuperação.');
  }));
  verify.addEventListener('click',()=>run(async()=>{await sendEmailVerification(auth.currentUser);inform('Enviamos um novo link de confirmação.');}));
  refresh.addEventListener('click',()=>run(refreshVerification));
  document.getElementById('signout-account').addEventListener('click',()=>run(async()=>{await signOut(auth);passwordInput.value='';emailInput.value='';inform('Você saiu da conta.');}));
  window.addEventListener('focus',()=>{if(activeUser&&!activeUser.emailVerified&&!busy)run(refreshVerification);});
} catch {
  status.textContent='O serviço de conta ainda está indisponível. Os conteúdos educativos continuam acessíveis.';
  accountForm.hidden=true; accountActions.hidden=true;
}
