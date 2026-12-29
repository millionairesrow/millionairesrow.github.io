/* MILLIONAIRES ROW Sales Hub: the Training tab. The same board as on the 5IVE STAR hub, reading the same sheet.
   A board for the admin and the training leaders only: which of this hub's agents are in Week 1 and Week 2, the day each one
   is on, and their homework, quiz and roleplay marks. Agents do not get this tab. Their training (each day's homework, the
   videos and the scripts) is on the FST Training, which they open from the FST Training tab.

   The board shows what the FST Training holds. The Academy keeps a copy of every trainee on the "APEX Academy" tab
   of the shared "Training Master" Google Sheet, and this hub reads its own team from there through the sheet's web app
   (integrations/training/TrainingHub.gs). api below is that web app's deployment ID. If api is emptied the board is empty.
   Nothing is saved from this tab. On a sheet with no APEX Academy tab the board shows the sheet's Roster tab, as it used to. */
window.RES_TRAINING={
api:"AKfycbx3_2rfd2encnSzgZb1vhlI6vkv84I9n7zUXwaNQNEg5V6G6P0Xot0XFvPjTTB4AaAcfw",
site:"mr"};
(function(){
"use strict";
var CFG=window.RES_TRAINING,W1="Week 1",W2="Week 2",POST="Post-Training",REP="Repeat Week 1";
var DOW=["Monday","Tuesday","Wednesday","Thursday","Friday"],MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
var $=function(id){return document.getElementById(id);};
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c];});}
function ctx(){try{return (window.RES_CTX&&window.RES_CTX())||{};}catch(e){return {};}}
function day(s){var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(s||"");return m?MON[Number(m[2])-1]+" "+Number(m[3]):"";}

/* D is the last answer from the Training Master sheet */
var D=null,err="",loadedFor="",loadAt=0,busy=false,built=false;

function text(v,max){return String(v==null?"":v).replace(/\s+/g," ").trim().slice(0,max);}
function hwList(a){var o=[];(Array.isArray(a)?a:[]).forEach(function(d){d=Number(d);if(d>=1&&d<=9&&d===Math.floor(d)&&o.indexOf(d)<0)o.push(d);});return o;}
function person(r){if(!r||typeof r!=="object")return null;var s=text(r.stage,20),rep=s===REP;if(rep)s=W1;if(s!==W1&&s!==W2&&s!==POST)return null;
  return {rep:rep,email:text(r.email,120).toLowerCase(),name:text(r.name,70),site:text(r.site,12),stage:s,start:text(r.start,10),hw:hwList(r.hw),quiz:r.quiz===true,role:r.role===true,
    okBy:text(r.okBy,70),okOn:text(r.okOn,10),outBy:text(r.outBy,70),outOn:text(r.outOn,10)};}
/* one trainee from the Academy: no email (trainees sign in there with a class code and a PIN), matched to hub agents by name */
function pair(x){return Array.isArray(x)&&x.length===2&&x[0]>=0&&x[1]>=0&&x[0]<=x[1]&&x[1]<=99?[Math.floor(x[0]),Math.floor(x[1])]:null;}
function trainee(r){if(!r||typeof r!=="object")return null;var s=text(r.stage,20),n=text(r.name,70);if(!n||(s!==W1&&s!==W2))return null;
  var by=Array.isArray(r.by)&&r.by.length===10?r.by.map(pair):null;if(by&&by.indexOf(null)>=0)by=null;
  return {ac:true,name:n,stage:s,start:text(r.start,10),paused:r.paused===true,att:(Array.isArray(r.att)?r.att:[]).slice(0,10).map(function(a){return a==="P"||a==="L"||a==="A"?a:"";}),
    hwDone:Math.max(0,Number(r.hwDone)||0),hwTotal:Math.max(0,Number(r.hwTotal)||0),by:by,quiz:r.quiz===true,role:r.role===true};}
function key(s){return String(s==null?"":s).toLowerCase().replace(/[^a-z0-9]+/g,"");}
function take(t){var o={me:person(t.me),lead:{},can:{},roster:[],ac:null,acAt:text(t.academyAt,40),inAc:text(t.inAcademy,20)};
  if(Array.isArray(t.academy))o.ac=t.academy.map(trainee).filter(Boolean);
  if(typeof t.now==="number"&&t.now>1.7e12)setSkew(t.now-Date.now());
  ["w1","w2","post"].forEach(function(k){o.lead[k]=text(t.leaders&&t.leaders[k],70);o.can[k]=!!(t.can&&t.can[k]===true);});o.can.admin=!!(t.can&&t.can.admin===true);
  (Array.isArray(t.roster)?t.roster:[]).forEach(function(r){r=person(r);if(r&&r.email)o.roster.push(r);});
  D=o;err="";try{localStorage.removeItem("5s-trn:"+(ctx().me||""));}catch(e){}}

/* the signed-in person's own stage on the sheet. It only decides what the To-Do's tab is called (resources.js). */
function inTraining(){if(!D)return false;if(D.ac)return D.inAc===W1||D.inAc===W2;var s=D.me?D.me.stage:"";return s===W1||s===W2;}
/* the trainees on the board: the Academy's when the sheet sends them, the Roster tab's otherwise */
function list(){return D?(D.ac||D.roster):[];}
/* ---- today, as the Eastern-time date. skew is how far this device's clock is off from the sheet's server clock, so the
   day each agent is on is worked out the same on every device. ---- */
var skew=0,shown="";
function setSkew(ms){if(typeof ms!=="number"||!isFinite(ms)||Math.abs(ms)>4e11)return;skew=Math.abs(ms)<45000?0:ms;}
function realToday(){var n=new Date(Date.now()+skew);try{return new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).format(n);}catch(e){return n.toISOString().slice(0,10);}}
/* redraws when the Eastern date changes on a page that was left open */
function turn(){var t=realToday();if(t===shown)return;var first=!shown;shown=t;if(!first)after();}
function lead(k){return (D&&D.lead[k])||"";}
function can(k){return !!(D&&D.can&&(D.can[k]||D.can.admin));}
/* the board is for the admin and the leaders named on the sheet's Leaders tab. It is the whole tab, so nobody else gets the tab. */
function board(){var c=ctx();return !!c.adminView||(!c.admin&&(can("w1")||can("w2")||can("post")));}
function visible(){return !!ctx().me&&board();}

/* ---------- the sheet ---------- */
function on(){return !!(CFG.api&&window.HUB&&typeof window.HUB.train==="function");}
function after(){var c=ctx();if(c.retab)c.retab();if(c.tab==="training"&&built)draw();if(c.tab==="team"&&c.team)c.team();}
function load(force){var c=ctx();if(!c.me||busy||!on())return;if(!force&&loadedFor===c.me&&Date.now()-loadAt<60000)return;
  busy=true;window.HUB.train({action:"get"}).then(take,function(e){err=(e&&e.message)||"train-err";}).then(function(){busy=false;loadedFor=c.me;loadAt=Date.now();after();});}

/* ---------- the board ----------
   Progress only: nothing is approved here. It lists this hub's own agents who are in Week 1 or Week 2. Agents on other
   teams' hubs and agents who have been released are not shown. */
function dots(r,a,b){var h='<span class="trn-dots" aria-label="'+r.hw.filter(function(d){return d>=a&&d<=b;}).length+' of '+(b-a+1)+' homework done">';for(var d=a;d<=b;d++)h+='<i'+(r.hw.indexOf(d)>=0?' class="on"':"")+'></i>';return h+'</span>';}
/* pace: homework done against the weekdays that have passed since the start date on the sheet */
function weekdays(a,b){var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(a||""),n=/^(\d{4})-(\d{2})-(\d{2})$/.exec(b||"");if(!m||!n)return -1;var d=new Date(Date.UTC(+m[1],m[2]-1,+m[3])),e=Date.UTC(+n[1],n[2]-1,+n[3]),c=0;
  for(var i=0;i<60&&d.getTime()<=e;i++){var w=d.getUTCDay();if(w>0&&w<6)c++;d.setUTCDate(d.getUTCDate()+1);}return c;}
function pace(r){var el=weekdays(r.start,realToday());if(el<0)return "";var w2=r.stage===W2,exp=Math.min(w2?9:5,el),dn=r.hw.filter(function(d){return d<=(w2?9:5);}).length;
  return dn>exp?'<span class="pill good">Ahead</span>':dn===exp?'<span class="pill">On pace</span>':'<span class="pill bad">Behind · '+(exp-dn)+'</span>';}
/* the day of training an agent is on today, from the weekdays since their start date */
function onDay(r){var el=weekdays(r.start,realToday());if(el<0)el=1;return r.stage===W2?Math.max(6,Math.min(10,el)):Math.max(1,Math.min(5,el));}
function hwPill(r,d){if(d===10)return '<span class="pill">Release day</span>';var ok=r.hw.indexOf(d)>=0;return '<span class="pill'+(ok?" good":" bad")+'">Day '+((d-1)%5+1)+' homework '+(ok?"done":"not done")+'</span>';}
/* ---- a trainee from the Academy ---- */
function elapsed(r){var el=weekdays(r.start,realToday());return el<0?-1:Math.min(r.stage===W2?10:5,el);}
/* pace: the to-do's of the days that have come, against the ones ticked off on the Academy */
function acPace(r){if(r.paused)return '<span class="pill warn">Paused</span>';var el=elapsed(r);if(!r.by||el<0)return "";var due=0,got=0,all=0,d;
  for(d=0;d<10;d++){all+=r.by[d][0];if(d<el){due+=r.by[d][1];got+=r.by[d][0];}}
  return got<due?'<span class="pill bad">Behind · '+(due-got)+'</span>':all>got?'<span class="pill good">Ahead</span>':'<span class="pill">On pace</span>';}
function acDots(r,a,b){if(!r.by)return "";var n=0,h="",d,x;for(d=a;d<=b;d++){x=r.by[d-1];if(x[1]&&x[0]>=x[1]){n++;h+='<i class="on"></i>';}else h+='<i'+(x[0]?' class="part"':"")+'></i>';}
  return '<span class="trn-dots" aria-label="'+n+' of '+(b-a+1)+' days of homework done">'+h+'</span>';}
function acToday(r,d){var x=r.by&&r.by[d-1];if(!x||!x[1])return "";return '<span class="pill'+(x[0]>=x[1]?" good":x[0]?"":" bad")+'">Day '+((d-1)%5+1)+' homework '+x[0]+' of '+x[1]+'</span>';}
function acAtt(r){var here=0,ab=0,late=0;r.att.forEach(function(a){if(a==="A")ab++;else if(a){here++;if(a==="L")late++;}});if(!here&&!ab)return "";
  return '<span class="pill'+(ab?" bad":" good")+'">Attended '+here+' of '+(here+ab)+(ab?' · '+ab+' absent':"")+(late?' · '+late+' late':"")+'</span>';}
function acRow(r){var d0=onDay(r),w2=r.stage===W2,wk1=r.by?r.by.slice(0,5).every(function(x){return x[0]>=x[1];}):false;
  var h='<div class="trn-row"><div class="trn-who"><b>'+esc(r.name)+'</b><small>'+esc("Week "+(d0<=5?1:2)+" · Day "+((d0-1)%5+1)+" · "+DOW[(d0-1)%5]+(r.start?" · started "+day(r.start):""))+'</small></div>'+acPace(r)+acDots(r,w2?6:1,w2?10:5);
  h+='<span class="trn-marks">'+acToday(r,d0)+(r.hwTotal?'<span class="pill">Homework '+r.hwDone+' of '+r.hwTotal+'</span>':"")+acAtt(r);
  if(w2)h+='<span class="pill'+(r.quiz?" good":"")+'">Quiz '+(r.quiz?"passed":"not yet")+'</span><span class="pill'+(r.role?" good":"")+'">Roleplay '+(r.role?"passed":"not yet")+'</span>'+(r.quiz&&r.role?'<span class="pill gold">Ready to release</span>':"");
  else if(wk1)h+='<span class="pill gold">Week 1 homework complete</span>';
  return h+'</span></div>';}
function row(r){if(r.ac)return acRow(r);var d0=onDay(r),h='<div class="trn-row"><div class="trn-who"><b>'+esc(r.name||r.email)+'</b><small>'+esc("Week "+(d0<=5?1:2)+" · Day "+((d0-1)%5+1)+" · "+DOW[(d0-1)%5]+(r.start?" · "+(r.rep?"restarted ":"started ")+day(r.start):""))+'</small></div>'+(r.rep?'<span class="pill warn">Repeating Week 1</span>':"")+pace(r),n;
  if(r.stage===W1){n=r.hw.filter(function(d){return d<=5;}).length;h+=dots(r,1,5)+hwPill(r,d0)+(n===5?'<span class="pill gold">Ready for Week 2</span>':"");}
  else{n=r.hw.filter(function(d){return d>=6;}).length;h+=dots(r,6,9)+'<span class="trn-marks"><span class="pill'+(r.quiz?" good":"")+'">Quiz '+(r.quiz?"passed":"not yet")+'</span><span class="pill'+(r.role?" good":"")+'">Roleplay '+(r.role?"passed":"not yet")+'</span>'+hwPill(r,d0)+(r.quiz&&r.role?'<span class="pill gold">Ready to release</span>':"")+'</span>';}
  return h+'</div>';}
function col(title,key,st){var rs=list().filter(function(r){return r.stage===st;});
  return '<div class="trn-col"><div class="trn-col-h"><div><b>'+title+'</b><small>'+esc(lead(key)||(D&&D.ac?"From the FST Training":"Leader not set on the sheet yet"))+'</small></div><span class="pill">'+rs.length+'</span></div>'+(rs.length?rs.map(row).join(""):'<p class="note trn-none">No one here.</p>')+'</div>';}
function boardView(){var c=ctx(),n=list().filter(function(r){return r.stage!==POST;}).length,ac=!!(D&&D.ac),h;
  h='<div class="card trn-board"><div class="card-h"><div><div class="eyebrow">'+(c.adminView?"Admin and leaders":"Leaders")+' · agents never see this</div><h2>Training board · your team</h2></div><span class="pill'+(n?" gold":"")+'">'+n+' in training</span></div>';
  if(!on())h+='<div class="td-banner"><span><b>Not connected yet.</b> The board fills in once this hub is connected to the Training Master sheet.</span></div>';
  else if(err&&!D)h+='<div class="td-banner"><span>The Training Master sheet did not answer. It will be tried again in a minute.</span></div>';
  h+='<p class="note trn-how">'+(ac?"Where your people are on the FST Training: the week and day each one is on, their homework, attendance, quiz and roleplay. It is a copy of FST Training"+(D.acAt?", last saved "+esc(D.acAt)+" Eastern":"")+", saved again whenever a trainer opens or changes something there.":"Where your people are in training: the week and day each one is on, and their homework, quiz and roleplay.")+' Agents do their training on FST Training, so they do not have this tab.</p><div class="trn-cols">'+col("Week 1","w1",W1)+col("Week 2","w2",W2)+'</div>';
  if(ac&&!n)h+='<div class="td-banner"><span><b>No one from this team is on FST Training yet.</b> A trainer adds each new agent on the FST Training (Add trainee) and picks this team. They show here once they are added.</span></div>';
  h+='<div class="td-admin"><span class="note">Each day’s homework, videos and scripts:</span><a class="btn sm" href="https://fst-training.web.app/" target="_blank" rel="noopener">Open FST Training</a></div>';
  return h+'</div>';}

function draw(){var v=$("v-training");if(!v)return;var h=board()?boardView():"";if(v._h!==h){v.innerHTML=h;v._h=h;}}
function show(tab){if(tab!=="training")return;if(!$("v-training"))return;built=true;draw();load(Date.now()-loadAt>15000);}
/* app.js calls this after every data refresh */
function sync(){var c=ctx();load(false);if(c.tab==="training"&&built)draw();}
document.addEventListener("visibilitychange",function(){if(!document.hidden){turn();load(false);}});
/* every half minute: check whether the day has turned, and while the board is open ask the sheet again (at most once a minute) */
setInterval(function(){if(document.hidden)return;turn();var c=ctx();if(c.tab==="training"&&built)load(false);},30000);
turn();
/* for the Team roster: the stage of an agent who is in training ("Week 1", "Week 2" or "Repeat Week 1"), by their name on the
   Academy (or, on a sheet without the Academy tab, by the email they sign in with). Empty for everyone else. Only the admin and the training leaders are sent their team's trainees. */
function stageOf(email,name){if(!D)return "";var i,r;
  if(D.ac){name=key(name);if(!name)return "";for(i=0;i<D.ac.length;i++){r=D.ac[i];if(!r.paused&&key(r.name)===name)return r.stage;}return "";}
  email=String(email||"").trim().toLowerCase();if(!email)return "";
  for(i=0;i<D.roster.length;i++){r=D.roster[i];if(r.email===email&&(r.stage===W1||r.stage===W2))return r.rep?REP:r.stage;}return "";}
window.TRN={show:show,sync:sync,visible:visible,alert:function(){return 0;},inTraining:inTraining,stageOf:stageOf,_take:take};
})();
