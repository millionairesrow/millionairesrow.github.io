/* MILLIONAIRES ROW Sales Hub: Jarvis (the same bot as on the 5IVE STAR hub), the underwriting bot on the Underwriting Guide tab.
   An agent enters the client's age, tobacco status, height, weight and health conditions. Jarvis answers
   DON'T WRITE, QUALITY TRIAL, POSSIBLE TRIAL or GOOD TO WRITE, with the reasons and the questionnaires to fill out.
   Everything is worked out in the browser. Nothing typed here is saved or sent anywhere.

   The brain is the lists below:
     SET    the 5IVE STAR rules (age and build thresholds)
     CHART  the Build Chart for ages 16 and over (UW Flash Sheet AG-2512, back page); KIDS is the juvenile chart
     Q      the questionnaires (Quality Trial Guidelines, 2025)
     CONDS  every condition: how agents type it, the questions Jarvis asks, the boxes an agent can tick, and the automatic rules
   The decline and trial wording quotes the Underwriting Guide in resources.js (UW). Change a rule here and in the guide together.
   scripts/test-jarvis.mjs runs the test clients. scripts/build-jarvis-workbook.mjs writes the workbook from these same lists. */
(function(root){
"use strict";

/* ================= 5IVE STAR rules ================= */
var SET={
  seniorAge:60,     /* 60 and up is a senior */
  u60T:3,           /* under 60: a build of T-3 or higher ... */
  u60Issues:3,      /* ... with 3 or more issues listed is a trial */
  seniorOverT:8,    /* senior: a build over T-8 is a trial */
  diabT:2,          /* any diabetes with a table rating (T-2 and up) is a trial, at T-6 and up too */
  underLb:10        /* 10 lb or more under the average range is a possible trial */
};

/* ================= Build Chart ================= */
/* inches, average low, average high, then the weight where each table starts: T-2 T-3 T-4 T-5 T-6 T-8 T-10 T-12.
   A weight between two columns rounds down to the last column it reached. Over the T-12 weight is over the chart. */
var TCOLS=[2,3,4,5,6,8,10,12];
var CHART=[
[56,87,140,172,179,186,190,195,203,208,212],[57,91,145,178,185,192,197,202,211,215,220],[58,94,150,185,192,199,204,209,218,223,228],
[59,97,155,191,199,206,211,216,226,231,236],[60,100,161,198,205,213,218,223,233,239,244],[61,104,166,204,212,220,225,231,241,247,252],
[62,107,172,211,219,227,233,238,249,255,260],[63,111,177,218,226,235,240,246,257,263,269],[64,114,183,225,234,242,248,254,266,271,277],
[65,118,189,232,241,250,256,262,274,280,286],[66,121,195,239,248,258,264,270,282,289,295],[67,125,201,246,256,265,272,278,291,297,304],
[68,129,207,254,264,273,280,287,300,306,313],[69,133,213,261,271,282,288,295,309,315,322],[70,136,219,269,279,290,297,304,318,325,332],
[71,140,225,277,287,298,305,312,327,334,341],[72,144,232,284,295,306,314,321,336,343,351],[73,148,238,292,304,315,323,330,345,353,361],
[74,152,245,300,312,324,332,339,355,363,370],[75,157,252,309,321,333,341,349,365,373,381],[76,161,258,317,329,341,350,358,374,383,391],
[77,165,265,325,338,350,359,367,384,393,401],[78,169,272,334,347,360,368,377,394,403,412],[79,174,279,342,356,369,378,387,404,413,422],
[80,178,286,351,365,378,387,396,415,424,433],[81,182,293,360,374,388,397,406,425,434,444]];
/* ages 2 to 15: age, inches low, inches high, pounds low, pounds high */
var KIDS=[[2,29,42,21,40],[3,30,46,24,47],[4,32,48,27,54],[5,34,51,30,61],[6,36,55,34,68],[7,38,57,38,75],[8,40,60,42,82],[9,42,63,47,98],
[10,44,65,52,112],[11,46,67,58,127],[12,48,70,65,141],[13,50,72,73,155],[14,52,75,81,166],[15,54,78,87,179]];

function buildOf(age,inches,lb){
  var b={t:0,over:false,under:false,kid:false,kidOver:false,off:"",label:"",avg:null,inches:inches,lb:lb,known:false};
  if(!(inches>0)||!(lb>0))return b;
  if(age<16&&inches<56){b.kid=true;
    if(age<2){b.off="Under age 2: check the juvenile Build Chart by months.";b.label="Juvenile chart";return b;}
    var k=null;KIDS.forEach(function(r){if(r[0]===age)k=r;});
    if(k){b.known=true;b.avg=[k[3],k[4]];b.kidOver=lb>k[4];b.label=b.kidOver?"Over the juvenile chart":"Within the juvenile chart";}
    return b;}
  if(inches<56){b.off="Under 4'8\": this height is not on the Build Chart. Check the build by hand.";b.label="Off the chart";return b;}
  if(inches>81){b.off="Over 6'9\": this height is not on the Build Chart. Check the build by hand.";b.label="Off the chart";return b;}
  var row=CHART[Math.round(inches)-56],i;b.known=true;b.avg=[row[1],row[2]];
  if(lb>row[10]){b.over=true;b.t=99;b.label="Over the Build Chart";return b;}
  for(i=0;i<TCOLS.length;i++)if(lb>=row[3+i])b.t=TCOLS[i];
  if(lb<=row[1]-SET.underLb)b.under=true;
  b.label=b.t?"T-"+b.t:(b.under?"Under average":"Within the chart");
  return b;}

/* ================= questionnaires ================= */
var Q={hbp:"High Blood Pressure Questionnaire",heart:"Stroke / Heart Questionnaire",diab:"Diabetes Questionnaire",mood:"Depression Questionnaire",
  drug:"Drug Questionnaire",alc:"Alcohol Questionnaire",arr:"Arrest Questionnaire",resp:"Respiratory Questionnaire",apnea:"Sleep Apnea Questionnaire",
  back:"Back / Joint Questionnaire",cancer:"Cancer / Tumor Questionnaire",seiz:"Seizure Questionnaire"};
/* the Underwriting Guide sections a reason links back to */
var G={"ad-cancer":"Cancer","ad-diabetes":"Diabetes","ad-habits":"Habits, drugs, alcohol, arrest","ad-heart":"Heart and circulatory","ad-other":"Other medical",
  "qt-hbp":"High blood pressure","qt-heart":"Stroke and heart","qt-diabetes":"Diabetes","qt-mood":"Depression and anxiety","qt-drugs":"Drug use","qt-alcohol":"Alcohol",
  "qt-arrests":"Arrests","qt-resp":"Respiratory","qt-sleep":"Sleep apnea","qt-back":"Back and joint","qt-cancer":"Cancer / tumor","qt-auto":"Autoimmune",
  "qt-covid":"COVID","qt-seizure":"Seizure","qt-misc":"Miscellaneous"};

/* ================= rule builders ================= */
/* a box the agent can tick: D decline, T trial, M possible trial */
function ck(id,r,t,lines,g,o){o=o||{};return {id:id,r:r,t:t,lines:lines||"",g:g||"",row:o.row||"",when:o.when||null,d:o.d||""};}
function D(id,t,lines,g,o){return ck(id,"D",t,lines,g,o);}
function T(id,t,g,o){return ck(id,"T",t,"",g,o);}
function M(id,t,g,o){return ck(id,"M",t,"",g,o);}
/* a box that adds another condition to the client */
function A(id,t,add){return {id:id,t:t,add:add};}
/* an automatic rule: d says when it fires (for the workbook), test decides, t is the reason shown */
function R(r,lines,g,d,test,t,o){o=o||{};return {r:r,lines:lines||"",g:g||"",d:d,test:test,t:t,rule:!!o.rule,note:o.note||""};}

var HEARTS=["cad","heartattack","chf","bypass","stent","angina","valve"];       /* heart disease */
var CADS=["cad","heartattack","bypass","stent","angina"];                        /* coronary artery disease */
var HX=[A("x-thin","On a blood thinner","thinner"),A("x-stent","Has stents, or had angioplasty","stent"),A("x-pace","Has a pacemaker","pacemaker"),
  A("x-defib","Has a defibrillator","defib"),A("x-ha","Has had a heart attack","heartattack"),A("x-stroke","Has had a stroke or TIA","stroke"),
  A("x-bypass","Has had bypass or other heart surgery","bypass")];
function hx(self){return HX.filter(function(k){return k.add!==self;});}
var WHEN4=[["a","Within the last 6 months"],["b","6 months to 2 years ago"],["c","2 to 5 years ago"],["d","More than 5 years ago"]];
var NARC=[T("narc-daily","Takes narcotic pain medication daily","qt-back",{row:"Narcotic pain medication daily."}),
  T("narc-multi","Takes more than one narcotic pain medication","qt-back",{row:"Multiple narcotic pain medications."}),
  D("narc-benzo","Takes a narcotic (opiate) pain medication together with a benzodiazepine","LAHD","ad-habits",{row:"Combination of opiate and benzodiazepine medications."}),
  M("narc-patch","Uses a narcotic medication patch","qt-back"),
  M("narc-strong","High-strength opiate (Oxycodone, Morphine, Hydromorphone and so on)","qt-back")];

/* ================= conditions ================= */
/* w: how agents type it, split by |. A phrase ending in =flag also sets that flag. Longer phrases are matched first.
   asks: questions Jarvis must have answered before he makes the call. c: boxes to tick. auto: rules that fire by themselves. */
var CONDS=[
{id:"hbp",name:"High blood pressure",q:"hbp",g:"qt-hbp",
 w:"high blood pressure|blood pressure|hbp|high bp|bp|hypertension|htn|hypertensive|pressure pills|blood pressure pills|blood pressure medication|blood pressure meds",
 c:[T("sys","Top number (systolic) is 160 or higher","qt-hbp"),T("dia","Bottom number (diastolic) is 100 or higher","qt-hbp"),
    T("doc","Hasn't seen a doctor in over a year","qt-hbp"),
    D("hosp","Hospitalized for high blood pressure within the last year","LAHD","ad-heart",{row:"High blood pressure with a hospitalization for HBP within 1 year."}),
    T("er","ER visit within the last year because of blood pressure","qt-hbp",{row:"Hospitalization or ER within a year due to HBP."}),
    T("ctrl","Blood pressure is not under control","qt-hbp"),T("new","Diagnosed within the last 6 months","qt-hbp",{row:"High blood pressure diagnosis within 6 months."}),
    M("meds","Takes more than one blood pressure medication","qt-hbp"),M("near","Readings run close to 160 / 100","qt-hbp"),M("patch","Uses a medication patch","qt-hbp")],
 auto:[R("T","","qt-hbp","Build is T-5 or higher",function(x){return x.T>=5&&x.T<99;},"Height / weight ratio T-5 and above with HBP."),
       R("M","","qt-hbp","Diabetes or sleep apnea is also listed",function(x){return x.has("diabetes")||x.has("apnea");},"High blood pressure with other conditions (diabetes, sleep apnea).")]},

{id:"lowbp",name:"Low blood pressure",benign:true,w:"low blood pressure|hypotension|low bp"},

{id:"prediabetes",name:"Pre-diabetes",benign:true,w:"prediabetes|prediabetic|pre diabetes|pre diabetic|borderline diabetes|borderline diabetic|gestational diabetes",
 note:"Pre-diabetes is not on the lists. If the client takes diabetes medication, enter it as diabetes."},

{id:"diabetes",name:"Diabetes",q:"diab",g:"qt-diabetes",
 w:"diabetes|diabetic|diabetics|sugar diabetes|blood sugar|high blood sugar|high sugar|type 1|type 2|type one|type two|typ 1|typ 2|tipe 1|tipe 2|type1|type2|t1d|t2d|dm1|dm2|metformin|"+
   "insulin=ins|insulin dependent=ins|lantus=ins|humalog=ins|novolog=ins|basaglar=ins|tresiba=ins|levemir=ins|toujeo=ins|insulin pump=pump",
 label:function(x){var t=x.val("diabetes.type");return t==="t1"?"Type 1 diabetes":t==="t2"?"Type 2 diabetes":"Diabetes";},
 asks:[{id:"type",t:"Which type of diabetes?",opts:[["t1","Type 1"],["t2","Type 2"],["ns","Client isn't sure"]]},
       {id:"ins",t:"On insulin?",opts:[["y","Yes"],["n","No"]],show:function(x){var t=x.val("diabetes.type");return !!t&&t!=="t1";}}],
 c:[D("kidney","Has kidney disease along with the diabetes","LHD","ad-diabetes",{row:"Diabetes combined with kidney disease."}),
    D("idoc","On insulin and hasn't seen a doctor within 2 years","LAHD","ad-diabetes",{when:function(x){return x.insulin;},d:"Shown when on insulin",row:"Insulin diabetes with no doctor visit within 2 years."}),
    T("pump","Uses an insulin pump","qt-diabetes",{when:function(x){return x.insulin&&!x.flag("diabetes","pump");},d:"Shown when on insulin",row:"Use of an insulin pump."}),
    T("sugar","Blood sugar reading of 160 or higher (12 or higher in Canada)","qt-diabetes"),T("doc","Hasn't seen a doctor in over a year","qt-diabetes"),
    T("hosp","Hospitalized or in the ER within the last year because of diabetes","qt-diabetes"),T("new","Diagnosed within the last 6 months","qt-diabetes",{row:"Diabetes diagnosis within 6 months."}),
    M("meds","Takes more than one diabetes medication","qt-diabetes")],
 auto:[R("T","","qt-diabetes","On insulin (type 1 always is)",function(x){return x.insulin;},"Insulin diabetes."),
       R("L","AHD","ad-diabetes","On insulin",function(x){return x.insulin;},"Life only. Insulin diabetes declines Accident, Health and Disability."),
       R("T","","qt-diabetes","Typed as an insulin pump",function(x){return x.flag("diabetes","pump");},"Use of an insulin pump."),
       R("D","LAHD","ad-diabetes","On insulin, and a stroke / TIA, heart disease or peripheral artery disease is also listed",
         function(x){return x.insulin&&(x.has("stroke")||x.any(HEARTS)||x.has("pad"));},"Insulin diabetes with cerebral vascular disease (stroke / TIA), heart disease or peripheral arterial disease."),
       R("D","LHD","ad-diabetes","Kidney disease or dialysis is also listed",function(x){return x.has("kidney")||x.has("dialysis");},"Diabetes combined with kidney disease."),
       R("T","","","Any table rating, T-2 and up (team rule, used in place of the guide's decline at T-6 and up)",function(x){return x.T>=SET.diabT&&x.T<99;},
         function(x){return "Diabetes with a weight rating (T-"+x.T+"): trial it.";},
         {rule:true,note:function(x){return x.T>=6?"The flash sheet lists diabetes at T-6 and up as an auto-decline. The team trials it, and the underwriter has the final word.":"";}})]},

{id:"heartattack",name:"Heart attack",q:"heart",g:"qt-heart",count:true,w:"heart attack|heart attacks|heartattack|myocardial infarction|widowmaker|widow maker",
 label:function(x){var n=x.val("heartattack.n");return n==="2"?"2 heart attacks":n==="3"?"3 or more heart attacks":"Heart attack";},
 asks:[{id:"n",t:"How many heart attacks?",opts:[["1","1"],["2","2"],["3","3 or more"]]},{id:"when",t:"When was the last one?",opts:WHEN4}],
 c:[D("u40","It happened before age 40","LHD","ad-heart",{row:"Heart attack occurring under age 40."}),T("dis","Disabled because of it","qt-heart",{row:"Disabled due to stroke or heart-attack history."}),
    M("meds","Takes more than one heart medication","qt-heart")].concat(hx("heartattack")),
 auto:[R("D","LAHD","ad-heart","3 or more heart attacks",function(x){return x.val("heartattack.n")==="3";},"Multiple heart attacks: more than 2 heart attacks."),
       R("D","LAHD","ad-heart","2 heart attacks and uses tobacco",function(x){return x.val("heartattack.n")==="2"&&x.tob;},"Multiple heart attacks: 2 heart attacks and smokes."),
       R("D","LHD","ad-heart","Last one within the last 6 months",function(x){return x.val("heartattack.when")==="a";},"Heart attack within the last 6 months."),
       R("T","","qt-heart","Last one within the last 2 years",function(x){var w=x.val("heartattack.when");return w==="a"||w==="b";},"Stroke or heart attack within 2 years."),
       R("M","","qt-heart","Last one 2 to 5 years ago",function(x){return x.val("heartattack.when")==="c";},"Heart event within 5 years."),
       R("T","","qt-heart","Uses tobacco",function(x){return x.tob;},"Stroke or heart attack and still smokes.")]},

{id:"stroke",name:"Stroke / TIA",q:"heart",g:"qt-heart",count:true,w:"stroke|strokes|tia|tias|mini stroke|mini strokes|ministroke|transient ischemic attack|cva|cerebral vascular disease|cerebrovascular",
 label:function(x){return x.val("stroke.n")==="2"?"More than 1 stroke":"Stroke / TIA";},
 asks:[{id:"n",t:"How many strokes or TIAs?",opts:[["1","1"],["2","2 or more"]]},{id:"when",t:"When was the last one?",opts:WHEN4}],
 c:[T("u40","It happened before age 40","qt-heart",{row:"Stroke or heart attack under age 40."}),T("dis","Disabled because of it","qt-heart",{row:"Disabled due to stroke or heart-attack history."}),
    M("meds","Takes more than one heart medication","qt-heart")].concat(hx("stroke")),
 auto:[R("D","LAHD","ad-heart","2 or more strokes",function(x){return x.val("stroke.n")==="2";},"Multiple strokes."),
       R("D","LAHD","ad-heart","Last one within the last 6 months",function(x){return x.val("stroke.when")==="a";},"Stroke less than 6 months ago."),
       R("T","","qt-heart","Last one within the last 2 years",function(x){var w=x.val("stroke.when");return w==="a"||w==="b";},"Stroke or heart attack within 2 years."),
       R("M","","qt-heart","Last one 2 to 5 years ago",function(x){return x.val("stroke.when")==="c";},"Heart event within 5 years."),
       R("T","","qt-heart","Uses tobacco",function(x){return x.tob;},"Stroke or heart attack and still smokes.")]},

{id:"stent",name:"Stents / angioplasty",q:"heart",g:"qt-heart",w:"stent|stents|stint|stints|angioplasty|heart stent|heart stents|balloon angioplasty",
 c:[D("recent","Placed or done within the last 6 months","LHD","ad-heart",{row:"Angioplasty within the last 6 months."}),D("u40","It was done before age 40","LHD","ad-heart",{row:"Angioplasty occurring under age 40."})].concat(hx("stent")),
 auto:[R("T","","qt-heart","Always",function(){return true;},"Implants: stents, pacemaker or defibrillator.")]},

{id:"bypass",name:"Bypass / heart surgery",q:"heart",g:"ad-heart",w:"bypass|cabg|open heart surgery|open heart|heart surgery|triple bypass|quadruple bypass|double bypass|heart bypass",
 c:[D("recent","Bypass within the last 6 months","LHD","ad-heart",{row:"Coronary bypass within the last 6 months."}),D("u40","It was done before age 40","LHD","ad-heart",{row:"Coronary bypass occurring under age 40."}),
    D("multi","More than one heart surgery","LHD","ad-heart",{row:"Coronary artery bypass: multiple heart surgeries."})].concat(hx("bypass"))},

{id:"pacemaker",name:"Pacemaker",q:"heart",g:"qt-heart",w:"pacemaker|pace maker|pacemakers",c:hx("pacemaker"),
 auto:[R("T","","qt-heart","Always",function(){return true;},"Implants: stents, pacemaker or defibrillator.")]},

{id:"defib",name:"Defibrillator",q:"heart",g:"ad-heart",w:"defibrillator|defib|icd|aicd|implanted defibrillator",
 auto:[R("D","LAHD","ad-heart","Always",function(){return true;},"Defibrillator implant.")]},

{id:"angina",name:"Angina / chest pain",q:"heart",g:"ad-heart",w:"angina|chest pain|chest pains",
 c:[D("recent","Angina diagnosed within the last 6 months","LHD","ad-heart",{row:"Diagnosis of angina within the last 6 months."}),D("u40","Diagnosed before age 40","LHD","ad-heart",{row:"Angina occurring under age 40."})].concat(hx("angina"))},

{id:"cad",name:"Heart disease",q:"heart",g:"ad-heart",w:"coronary artery disease|cad|heart disease|coronary disease|coronary heart disease|blocked artery|blocked arteries|clogged arteries|clogged artery",
 c:[A("x-valve","Has had a heart valve replacement","valve")].concat(hx("cad"))},

{id:"heartother",name:"Heart condition (not specified)",q:"heart",g:"qt-heart",w:"heart condition|heart conditions|heart problems|heart problem|heart trouble|heart issues|heart issue|bad heart|cardiac arrest|cardiac|heart",
 note:"Find out exactly what the heart condition is, then tick it below or type it in.",
 c:[A("x-cad","Coronary artery disease or blocked arteries","cad"),A("x-chf","Heart failure","chf"),A("x-rhythm","AFib or irregular heartbeat","rhythm")].concat(HX)},

{id:"chf",name:"Congestive heart failure",q:"heart",g:"ad-heart",w:"congestive heart failure|chf|heart failure|cardiac failure|enlarged heart|cardiomyopathy",
 c:[D("recent","Heart failure within the last year","LHD","ad-heart",{row:"Congestive heart failure within 1 year."})].concat(hx("chf"))},

{id:"pad",name:"Peripheral artery disease",q:"heart",g:"ad-heart",w:"peripheral artery disease|peripheral arterial disease|pad|pvd|peripheral vascular disease|poor circulation",
 c:[D("surg","Has had surgery for it","LAHD","ad-heart",{row:"Peripheral vascular disease with surgery."})]},

{id:"valve",name:"Heart valve replacement",q:"heart",g:"ad-heart",w:"valve replacement|heart valve replacement|heart valve|valve replaced|artificial valve",
 auto:[R("D","LHD","ad-heart","Heart disease, a heart attack, stents, bypass or angina is also listed",function(x){return x.any(CADS);},"Coronary artery disease and heart valve replacement.")]},

/* fires from any of the heart conditions above; kept on its own row so the workbook shows it once */
{id:"combo",name:"Heart, stroke and artery combinations",hidden:true,w:"",
 auto:[R("D","LAHD","ad-heart","Two of these are listed: coronary artery disease (heart disease, heart attack, stents, bypass, angina), stroke / TIA, peripheral artery disease",
   function(x){return (x.any(CADS)?1:0)+(x.has("stroke")?1:0)+(x.has("pad")?1:0)>=2;},"Any combination of coronary artery disease, cerebral vascular disease (TIA / stroke) or peripheral artery disease.")]},

{id:"thinner",name:"Blood thinner",q:"heart",g:"qt-heart",
 w:"blood thinner|blood thinners|blood thiner|blood thiners|thinner|thinners|warfarin|coumadin|eliquis|xarelto|plavix|pradaxa|brilinta|apixaban|rivaroxaban|clopidogrel|anticoagulant|anticoagulants",
 note:"List the blood thinner by name, and what it is for, on the application and the Stroke / Heart Questionnaire.",
 asks:[{id:"why",t:"What is the blood thinner for? Pick every one that applies.",multi:true,
   opts:[["stent","Stents or angioplasty"],["heartattack","Heart attack"],["stroke","Stroke or TIA"],["pacemaker","Pacemaker"],["defib","Defibrillator"],["rhythm","AFib or irregular heartbeat"],["clot","Blood clots"],["valve","Heart valve"],["other","Something else or not sure"]]}],
 auto:[R("T","","qt-heart","Always",function(){return true;},"Currently on blood thinners.")]},

{id:"clot",name:"Blood clots",q:"heart",g:"qt-heart",w:"blood clot|blood clots|clot|clots|dvt|deep vein thrombosis|pulmonary embolism|embolism",c:[A("x-thin","On a blood thinner","thinner")],
 auto:[R("M","","qt-heart","Always",function(){return true;},"Blood-clot history.")]},

{id:"rhythm",name:"AFib / irregular heartbeat",q:"heart",g:"qt-heart",w:"afib|a fib|atrial fibrillation|arrhythmia|irregular heartbeat|irregular heart beat|heart murmur|murmur|palpitations|atrial flutter",
 note:"AFib or an irregular heartbeat is not on the lists by itself. Ask about blood thinners.",c:[A("x-thin","On a blood thinner","thinner")]},

{id:"sickle",name:"Sickle-cell anemia",q:"heart",g:"ad-heart",w:"sickle cell|sickle cell anemia|sickle cell disease",
 auto:[R("D","LAHD","ad-heart","Client is under age 21",function(x){return x.age<21;},"Sickle-cell anemia at less than age 21."),
       R("M","","qt-heart","Client is 21 or older",function(x){return x.age>=21;},"Blood disorders (sickle cell, factor V).")]},

{id:"factorv",name:"Factor V",q:"heart",g:"qt-heart",w:"factor v|factor 5|factor five|factor v leiden|blood disorder|clotting disorder",
 auto:[R("M","","qt-heart","Always",function(){return true;},"Blood disorders (sickle cell, factor V).")]},

{id:"asthma",name:"Asthma",q:"resp",g:"qt-resp",w:"asthma|asthmatic|asthmatics",
 c:[D("icu","In intensive care for asthma within the past 5 years","LHD","ad-other",{row:"Asthma: hospitalized in intensive care within the past 5 years."}),
    D("adm2","Admitted to the hospital 2 or more times within 2 years","LHD","ad-other",{row:"Asthma: admitted to hospital 2 or more times within 2 years without ICU."}),
    T("er","ER treatment for asthma in the last 6 months","qt-resp"),T("hosp","Hospitalized for asthma within the last year","qt-resp"),
    D("jdx","Diagnosed within the last year","LHD","ad-other",{when:function(x){return x.age<18;},d:"Shown under age 18",row:"Juvenile asthma diagnosed within 1 year."}),
    D("jsym","Daily moderate or severe symptoms","LHD","ad-other",{when:function(x){return x.age<18;},d:"Shown under age 18",row:"Juvenile asthma with daily moderate or severe symptoms."}),
    T("kid3","Diagnosed under age 3","qt-resp",{when:function(x){return x.age<18;},d:"Shown under age 18",row:"Kids diagnosed with asthma under age 3."})],
 auto:[R("D","LHD","ad-other","Client is age 2 or under",function(x){return x.age<=2;},"Juvenile asthma at age 2 or under.")]},

{id:"copd",name:"COPD / emphysema",q:"resp",g:"qt-resp",w:"copd|emphysema|chronic bronchitis|chronic lung disease|chronic obstructive pulmonary disease|lung disease",
 c:[D("o2hf","Uses home oxygen and has a history of heart failure","LHD","ad-other",{row:"Emphysema / COPD or chronic lung disease / COLD using home oxygen with a history of cardiac failure."}),M("o2","Uses oxygen","qt-sleep",{row:"Oxygen use."})],
 auto:[R("T","","qt-resp","Always",function(){return true;},"Emphysema or COPD."),
       R("D","LHD","ad-other","Oxygen and heart failure are also listed",function(x){return x.has("oxygen")&&x.has("chf");},"Emphysema / COPD or chronic lung disease / COLD using home oxygen with a history of cardiac failure.")]},

{id:"oxygen",name:"Oxygen use",q:"resp",g:"qt-sleep",w:"oxygen|home oxygen|on oxygen|o2|oxygen tank",auto:[R("M","","qt-sleep","Always",function(){return true;},"Oxygen use.")]},

{id:"pneumonia",name:"Pneumonia",q:"resp",g:"qt-resp",w:"pneumonia|pnuemonia",c:[T("hosp","Hospitalized for pneumonia within the last 6 months","qt-resp")]},

{id:"apnea",name:"Sleep apnea",q:"apnea",g:"qt-sleep",w:"sleep apnea|apnea|cpap|c pap|bipap|sleep apnia",
 c:[T("treat","Not following the recommended treatment (not using the CPAP)","qt-sleep",{row:"Not following recommended treatment."}),M("o2","Uses oxygen","qt-sleep",{row:"Oxygen use."})],
 auto:[R("T","","qt-sleep","Build is T-5 or higher, and high blood pressure or diabetes is also listed",function(x){return x.T>=5&&x.T<99&&(x.has("hbp")||x.has("diabetes"));},"Sleep apnea combined with a T-5 build and HBP and / or diabetes.")]},

{id:"depression",name:"Depression / anxiety",q:"mood",g:"qt-mood",w:"depression|depressed|anxiety|anxious|panic attacks|panic attack|panic disorder|antidepressant|antidepressants",
 c:[T("anti","Takes any bipolar or antipsychotic medication","qt-mood",{row:"Any bipolar or antipsychotic medication."}),
    D("benzo","Takes a benzodiazepine together with a narcotic (opiate) pain medication","LAHD","ad-habits",{row:"Combination of opiate and benzodiazepine medications."}),
    T("hosp6","Hospitalized or missed work for it within the last 6 months","qt-mood"),T("dis","Currently disabled because of it","qt-mood",{row:"Currently disabled due to depression or anxiety."}),
    T("ptsd","Also has PTSD","qt-mood",{row:"PTSD."}),T("meds3","Takes 3 or more depression or anxiety medications","qt-mood"),T("new","Diagnosed within the last 6 months","qt-mood",{row:"Depression or anxiety diagnosis within 6 months."}),
    M("ever","Has ever been hospitalized or missed work for depression","qt-mood")],
 auto:[R("T","","qt-mood","Client is under age 18",function(x){return x.age<18;},"Kids under 18 diagnosed with depression or anxiety.")]},

{id:"bipolar",name:"Bipolar / schizophrenia",q:"mood",g:"qt-mood",w:"bipolar|bi polar|manic|manic depression|schizophrenia|schizophrenic|schizoaffective|antipsychotic|antipsychotics|psychosis",
 auto:[R("T","","qt-mood","Always",function(){return true;},"Any bipolar or antipsychotic medication.")]},

{id:"ptsd",name:"PTSD",q:"mood",g:"qt-mood",w:"ptsd|post traumatic stress|post traumatic stress disorder|post traumatic",auto:[R("T","","qt-mood","Always",function(){return true;},"PTSD.")]},

{id:"adhd",name:"ADHD",g:"qt-mood",w:"adhd|attention deficit|attention deficit disorder",
 auto:[R("M","","qt-mood","Client is under age 9",function(x){return x.age<9;},"Kids diagnosed with ADHD under age 9.")]},

{id:"moodpd",name:"Mood or personality disorder",q:"mood",g:"qt-mood",w:"mood disorder|personality disorder|bpd|borderline personality|borderline personality disorder",
 auto:[R("M","","qt-mood","Always",function(){return true;},"Mood or personality disorders.")]},

{id:"suicide",name:"Suicide attempt",q:"mood",g:"ad-other",w:"suicide attempt|suicide|attempted suicide|suicidal",
 c:[D("r2","Within the last 2 years","LAHD","ad-other",{row:"Suicide attempt within 2 years."}),D("subs","Along with drug or alcohol abuse","LAHD","ad-other",{row:"Suicide attempt with drug and / or alcohol abuse."})]},

{id:"drugs",name:"Drug use",q:"drug",g:"qt-drugs",w:"drug use|drugs|drug|cocaine|meth|methamphetamine|heroin|hallucinogens|lsd|mushrooms|drug abuse|substance abuse|drug rehab|addiction|addict|hard drugs|crack|recovering addict",
 c:[D("use2","Drug use (other than marijuana) or a drug-related arrest within the last 2 years","LAHD","ad-habits"),
    T("hard5","Hard-drug use within the last 5 years (cocaine, meth, hallucinogens, abuse of prescription drugs)","qt-drugs"),T("b18","Marijuana or any drug use before age 18","qt-drugs"),
    T("hardmj","Hard-drug history and marijuana use within the last 2 years","qt-drugs"),T("treatuse","Treated for drug abuse and still using","qt-drugs",{row:"Treated for drug abuse and currently using drugs."}),
    D("mjcombo","Uses marijuana now, with a past voluntary alcohol treatment, hard-drug use, drug arrest or felony arrest","LAHD","ad-habits",{row:"Current marijuana use with any past history of voluntary alcohol treatment, hard-drug use, drug arrest or felony arrest."}),
    D("alctreat","Voluntary alcohol treatment too, and clean and dry from both for less than 5 years","LAHD","ad-habits",{row:"Voluntary alcohol treatment with any hard-drug history: clean and dry from both for less than 5 years."})],
 auto:[R("M","","qt-drugs","Always",function(){return true;},"Any drug history."),
       R("T","","qt-drugs","Alcohol or a DUI is also listed",function(x){return x.has("alcohol")||x.has("dui");},"Combination of drug and alcohol history."),
       R("T","","qt-drugs","An arrest is also listed",function(x){return x.has("arrest");},"Combination of drug and arrest history.")]},

{id:"marijuana",name:"Marijuana",q:"drug",g:"qt-drugs",w:"marijuana|weed|cannabis|thc|pot|edibles|medical marijuana|marajuana|marijuanna",
 note:"Marijuana use alone is not on the lists. Tick anything below that applies.",
 c:[T("b18","Started before age 18","qt-drugs",{row:"Marijuana or any drug use before age 18."}),
    D("mjcombo","Uses it now, with a past voluntary alcohol treatment, hard-drug use, drug arrest or felony arrest","LAHD","ad-habits",{row:"Current marijuana use with any past history of voluntary alcohol treatment, hard-drug use, drug arrest or felony arrest."}),
    T("hardmj","Used within the last 2 years and has any hard-drug history","qt-drugs",{row:"Any hard-drug history and marijuana use within the last 2 years."})]},

{id:"dependmeds",name:"Opiate or alcohol dependence medication",q:"drug",g:"qt-drugs",w:"suboxone|buprenorphine|naltrexone|methadone|vivitrol|subutex",
 auto:[R("T","","qt-drugs","Always",function(){return true;},"Prescription meds to manage opiate or alcohol dependence (Suboxone, Buprenorphine, Naltrexone, Methadone).")]},

{id:"opiates",name:"Pain medication",q:"back",g:"qt-back",
 w:"oxycodone=strong|oxycontin=strong|morphine=strong|hydromorphone=strong|dilaudid=strong|fentanyl=strong|percocet|hydrocodone|norco|vicodin|tramadol|narcotic|narcotics|opiate|opiates|opioid|opioids|pain pills|pain pill|pain medication|pain meds|pain killers|painkillers|pain medicine",
 c:NARC.slice(0,4),
 auto:[R("M","","qt-back","Typed as a high-strength opiate",function(x){return x.flag("opiates","strong");},"Prescription for high-strength opiates (Oxycodone, Morphine, Hydromorphone and so on)."),
       R("D","LAHD","ad-habits","A benzodiazepine is also listed",function(x){return x.has("benzo");},"Combination of opiate and benzodiazepine medications.")]},

{id:"benzo",name:"Benzodiazepine",q:"mood",g:"qt-mood",w:"xanax|klonopin|valium|ativan|benzodiazepine|benzodiazepines|benzo|benzos|alprazolam|clonazepam|lorazepam|diazepam",
 c:[D("opi","Also takes a narcotic (opiate) pain medication","LAHD","ad-habits",{row:"Combination of opiate and benzodiazepine medications."})]},

{id:"alcohol",name:"Alcohol",q:"alc",g:"qt-alcohol",w:"alcohol|alcoholic|alcoholism|drinking|drinks|drinker|heavy drinker|aa|alcohol treatment|alcohol rehab|sober|sobriety|alcohol abuse|recovering alcoholic",
 c:[D("treatdrink","Went through voluntary alcohol treatment and still drinks, or has been dry less than 1 year","LAHD","ad-habits",{row:"Voluntary alcohol treatment and still drinks, or dry less than 1 year."}),
    D("treatdrug","Voluntary alcohol treatment with any hard-drug history, clean and dry from both for less than 5 years","LAHD","ad-habits"),
    T("wk","Drinks 16 to 35 drinks a week","qt-alcohol"),T("day","Drinks 4 to 6 drinks a day","qt-alcohol"),T("daily","Drinks almost daily","qt-alcohol")],
 auto:[R("T","","qt-alcohol","Drug use is also listed",function(x){return x.has("drugs");},"Combination of alcohol and drug history."),
       R("T","","qt-alcohol","An arrest is also listed",function(x){return x.has("arrest");},"Combination of alcohol and arrest history.")]},

{id:"dui",name:"DUI / DWI",q:"alc",g:"qt-alcohol",w:"dui|duis|dwi|dwis|drunk driving|owi|driving under the influence",
 c:[D("d25","2 DUIs within the last 5 years, with the last one within 2 years","LAHD","ad-habits",{row:"Multiple DWIs: 2 within the last 5 years with the last within 2 years."}),
    D("d3","3 or more DUIs, and drinking alcohol within the past year","LAHD","ad-habits",{row:"Multiple DWIs: 3 or more DWIs and drinking alcohol within the past year."}),
    T("d1","DUI within the last year","qt-alcohol"),T("d2drink","2 or more DUIs and still drinks","qt-alcohol")],
 auto:[R("T","","qt-alcohol","Drug use is also listed",function(x){return x.has("drugs");},"Combination of alcohol and drug history.")]},

{id:"arrest",name:"Arrest history",q:"arr",g:"qt-arrests",w:"arrest|arrests|arrested|felony|felonies|felon|probation|parole|misdemeanor|misdemeanors|jail|prison|incarcerated|convicted|conviction|charges",
 c:[D("jail","In jail right now","LAHD","ad-habits",{row:"Auto-decline if the applicant is in jail while the application is being underwritten."}),
    D("felpp","Drug arrest or any felony arrest, starting probation or parole within the past 5 years","LAHD","ad-habits"),
    D("multi5","2 or more arrests, with the last one within 5 years","LAHD","ad-habits",{row:"Multiple arrests: 2 or more, with the last one within 5 years of the application."}),
    D("misdprob","Misdemeanor arrest with probation within the last year","LAHD","ad-habits"),
    T("misd1","Misdemeanor within the last year","qt-arrests"),T("multi","More than one arrest","qt-arrests",{row:"Multiple arrests."}),T("pp5","Started parole or probation within the past 5 years","qt-arrests")],
 auto:[R("T","","qt-arrests","Drug use is also listed",function(x){return x.has("drugs");},"Combination of arrest and drug history."),
       R("T","","qt-arrests","Alcohol or a DUI is also listed",function(x){return x.has("alcohol")||x.has("dui");},"Combination of arrest and alcohol history.")]},

{id:"cancer",name:"Cancer / tumor",q:"cancer",g:"qt-cancer",
 w:"cancer|cancers|tumor|tumors|tumour|chemo|chemotherapy|radiation|carcinoma|melanoma|malignant|remission|lung cancer=lung|pancreatic cancer=panc|pancreas cancer=panc|leukemia=leuk|lymphoma=lymph|hodgkins=lymph|hodgkin=lymph|non hodgkins=lymph|non hodgkin=lymph|"+
   "brain tumor=brain|brain tumour=brain|brain cancer=brain|breast cancer=int|colon cancer=int|uterine cancer=int|prostate cancer=int|ovarian cancer=int|cervical cancer=int|kidney cancer=int|liver cancer=int|bladder cancer=int|thyroid cancer=int|stomach cancer=int|skin cancer=skin|basal cell=skin|squamous cell=skin|metastatic|metastasized",
 note:"Any form of cancer at any age is an auto-decline for a Cancer policy.",
 asks:[{id:"kind",t:"What kind of cancer?",opts:[["lung","Lung"],["panc","Pancreatic"],["leuk","Leukemia"],["lymph","Hodgkin's or non-Hodgkin's lymphoma"],["brain","Brain tumor"],["int","Other internal (breast, colon, uterine, prostate and so on)"],["skin","Skin (basal or squamous cell)"],["other","Something else"]]},
       {id:"tx",t:"When was the last treatment?",opts:[["a","Within the last 2 years"],["b","2 to 5 years ago"],["c","5 to 10 years ago"],["d","More than 10 years ago"]]}],
 c:[D("met10","Spread to lymph nodes or other parts of the body, and treated within the past 10 years","LHD","ad-cancer",{row:"Metastatic cancer (spread to lymph nodes or other parts of the body) treated within the past 10 years."}),
    T("nodes","Spread to lymph nodes within the last 10 years","qt-cancer"),
    D("acute","Acute leukemia diagnosed within the last 5 years","LHD","ad-cancer",{when:function(x){return x.val("cancer.kind")==="leuk";},d:"Shown for leukemia"}),
    D("chronic","Chronic leukemia, untreated, less than 2 years from diagnosis","LHD","ad-cancer",{when:function(x){return x.val("cancer.kind")==="leuk";},d:"Shown for leukemia"}),
    T("recur","The cancer has come back (recurrence)","qt-cancer",{row:"Recurrences of the cancer."}),M("prev","Taking preventative medication now","qt-cancer",{row:"Currently taking preventative medications."})],
 auto:[R("D","LHD","ad-cancer","Other internal cancer, last treatment within 2 years",function(x){return x.val("cancer.kind")==="int"&&x.val("cancer.tx")==="a";},"Internal cancer (breast, colon, uterine and so on) treated within the past 2 years."),
       R("D","LHD","ad-cancer","Lung cancer, last treatment within 5 years",function(x){var t=x.val("cancer.tx");return x.val("cancer.kind")==="lung"&&(t==="a"||t==="b");},"Lung cancer: last treatment within 5 years."),
       R("D","LHD","ad-cancer","Lung cancer and uses tobacco",function(x){return x.val("cancer.kind")==="lung"&&x.tob;},"Lung cancer: the applicant currently smokes."),
       R("D","LHD","ad-cancer","Lymphoma, last treatment within 2 years",function(x){return x.val("cancer.kind")==="lymph"&&x.val("cancer.tx")==="a";},"Hodgkin’s or non-Hodgkin’s lymphoma treated within the last 2 years."),
       R("D","LHD","ad-cancer","Pancreatic cancer, last treatment within 5 years",function(x){var t=x.val("cancer.tx");return x.val("cancer.kind")==="panc"&&(t==="a"||t==="b");},"Pancreatic cancer: last treatment within 5 years."),
       R("T","","qt-cancer","Last treatment within 2 years",function(x){return x.val("cancer.tx")==="a";},"Treatment within 2 years."),
       R("T","","qt-cancer","Brain tumor",function(x){return x.val("cancer.kind")==="brain";},"Brain tumors, benign or malignant.")]},

{id:"kidney",name:"Kidney disease",g:"ad-diabetes",w:"kidney disease|kidney failure|renal failure|ckd|kidney problems|kidney problem|kidney|kidneys|renal|chronic kidney disease",c:[A("x-dial","On dialysis","dialysis")]},
{id:"dialysis",name:"Kidney dialysis",g:"ad-other",w:"dialysis",auto:[R("D","LHD","ad-other","Always",function(){return true;},"Kidney dialysis.")]},

{id:"transplant",name:"Organ transplant",g:"ad-other",w:"transplant|organ transplant|kidney transplant=kidney|pancreas transplant=panc|liver transplant=other|heart transplant=other|lung transplant=other|bone marrow transplant=other",
 asks:[{id:"organ",t:"Which organ?",opts:[["kidney","Kidney"],["panc","Pancreas"],["pk","Pancreas and kidney"],["other","Another organ (heart, liver, lung and so on)"]]}],
 c:[D("k1","Kidney transplant within the last year","LAHD","ad-other",{when:function(x){return x.val("transplant.organ")==="kidney";},d:"Shown for a kidney"}),
    D("p2","Pancreas transplant within the last 2 years","LHD","ad-other",{when:function(x){return x.val("transplant.organ")==="panc";},d:"Shown for a pancreas"}),
    D("pk1","Pancreas and kidney transplant within the last year","LHD","ad-other",{when:function(x){return x.val("transplant.organ")==="pk";},d:"Shown for pancreas and kidney"})],
 auto:[R("D","LHD","ad-other","Another organ (heart, liver, lung and so on)",function(x){return x.val("transplant.organ")==="other";},"Transplant recipient: all other organs."),
       R("D","LHD","ad-other","Client is under age 16",function(x){return x.age<16;},"Transplant recipient at less than age 16."),
       R("D","LAHD","ad-other","Kidney transplant, and diabetes, heart disease or peripheral artery disease is also listed",function(x){return x.val("transplant.organ")==="kidney"&&(x.has("diabetes")||x.any(HEARTS)||x.has("pad"));},"Kidney transplant in combination with diabetes, heart disease or peripheral artery disease."),
       R("T","","qt-misc","Always",function(){return true;},"Organ transplants.")]},

{id:"cirrhosis",name:"Cirrhosis of the liver",g:"ad-other",w:"cirrhosis|cirrosis|liver cirrhosis",c:[D("r3","Diagnosed within the last 3 years","LAHD","ad-other",{row:"Cirrhosis of the liver: any type diagnosed within 3 years."})]},
{id:"fattyliver",name:"Fatty liver",g:"qt-misc",w:"fatty liver|fatty liver disease|nafld",auto:[R("T","","qt-misc","Always",function(){return true;},"Fatty liver disease.")]},
{id:"hepatitis",name:"Hepatitis",g:"qt-misc",w:"hepatitis|hep c|hep b|hepatitis c|hepatitis b|hep|autoimmune hepatitis=auto|auto immune hepatitis=auto",
 c:[D("tx","Under treatment for it now","LHD","ad-other",{row:"Hepatitis currently under treatment."}),D("auto","It is auto-immune hepatitis","LHD","ad-other",{when:function(x){return !x.flag("hepatitis","auto");},row:"Auto-immune hepatitis."})],
 auto:[R("T","","qt-misc","Always",function(){return true;},"Hepatitis B or Hepatitis C."),R("D","LHD","ad-other","Typed as auto-immune hepatitis",function(x){return x.flag("hepatitis","auto");},"Auto-immune hepatitis.")]},

{id:"hiv",name:"HIV / AIDS",g:"ad-other",w:"hiv|aids|hiv positive|hiv aids",note:"Family members of an HIV-positive applicant are a trial.",
 auto:[R("D","LAHD","ad-other","Always",function(){return true;},"HIV / AIDS, including a positive antibody test for the AIDS virus.")]},
{id:"prep",name:"HIV prep medication",g:"qt-misc",w:"hiv prep|truvada|descovy|prep medication|on prep",auto:[R("T","","qt-misc","Always",function(){return true;},"HIV prep meds.")]},
{id:"alz",name:"Alzheimer's / dementia",g:"ad-other",w:"alzheimers|alzheimer|dementia|alzheimers disease",auto:[R("D","LAHD","ad-other","Always",function(){return true;},"Alzheimer’s disease.")]},
{id:"autism",name:"Autism",g:"qt-misc",w:"autism|autistic|aspergers|on the spectrum",
 auto:[R("D","LAHD","ad-other","Client is under age 2",function(x){return x.age<2;},"Autism at less than age 2."),R("M","","qt-misc","Client is 2 or older",function(x){return x.age>=2;},"Autism or Down’s syndrome.")]},
{id:"downs",name:"Down's syndrome",g:"qt-misc",w:"down syndrome|downs syndrome|downs",c:[D("sev","More than a mild degree of intellectual disability","LAHD","ad-other")],
 auto:[R("D","LAHD","ad-other","Client is over age 40",function(x){return x.age>40;},"Down’s syndrome at over age 40."),R("M","","qt-misc","Client is 40 or under",function(x){return x.age<=40;},"Autism or Down’s syndrome.")]},
{id:"crohns",name:"Crohn's / ulcerative colitis",g:"ad-other",w:"crohns|crohn|crohns disease|ulcerative colitis|colitis",
 c:[D("dis","It is disabling","LHD","ad-other",{row:"Crohn’s disease or ulcerative colitis if disabling."}),D("r2","Diagnosed, or had surgery for it, within the last 2 years","LHD","ad-other",{row:"Crohn’s disease or ulcerative colitis within 2 years of diagnosis or surgery."})],
 auto:[R("D","LHD","ad-other","Client is age 5 or under",function(x){return x.age<=5;},"Crohn’s disease or ulcerative colitis at age 5 or under.")]},
{id:"cf",name:"Cystic fibrosis",g:"ad-other",w:"cystic fibrosis",auto:[R("D","LHD","ad-other","Always",function(){return true;},"Cystic fibrosis.")]},
{id:"hydro",name:"Hydrocephalus",g:"ad-other",w:"hydrocephalus",c:[D("r6","Diagnosed within the last 6 months","LAHD","ad-other")],
 auto:[R("D","LAHD","ad-other","Client is under age 19",function(x){return x.age<19;},"Hydrocephalus at less than age 19.")]},

{id:"lupus",name:"Lupus",g:"qt-auto",w:"lupus|sle|systemic lupus",
 c:[D("sym","Has symptoms right now","LHD","ad-other",{when:function(x){return x.age<18;},d:"Shown under age 18",row:"Juvenile lupus / SLE with current symptoms."}),
    D("tx2","Finished treatment within the last 2 years","LHD","ad-other",{when:function(x){return x.age<18;},d:"Shown under age 18",row:"Juvenile lupus / SLE with completion of treatment within 2 years."}),
    D("organ","Kidney or cerebral involvement","LHD","ad-other",{when:function(x){return x.age<18;},d:"Shown under age 18",row:"Juvenile lupus / SLE with kidney or cerebral involvement."})],
 auto:[R("T","","qt-auto","Always",function(){return true;},"Lupus.")]},
{id:"ms",name:"Multiple sclerosis",g:"qt-auto",w:"multiple sclerosis|ms",c:[D("ext","Extreme disability","LAHD","ad-other",{row:"Multiple sclerosis with extreme disability."})],
 auto:[R("T","","qt-auto","Always",function(){return true;},"Multiple sclerosis, depending on meds and severity.")]},
{id:"ra",name:"Rheumatoid arthritis",q:"back",g:"qt-auto",w:"rheumatoid arthritis|rheumatoid|ra|rheumatoid arthritus",
 c:[T("sev","Severe, disabling or degenerative","qt-auto",{row:"Rheumatoid arthritis: disabled, degenerative or severe."})],
 auto:[R("L","AHD","ad-other","Ticked as severe, disabling or degenerative",function(x){return x.chk("ra.sev");},"Life only. Severe or disabling rheumatoid arthritis declines Accident, Health and Disability."),
       R("M","","qt-auto","Not ticked as severe",function(x){return !x.chk("ra.sev");},"Other auto-immune disorders.")]},
{id:"hashimoto",name:"Hashimoto's disease",g:"qt-auto",w:"hashimotos|hashimoto|hashimotos disease",auto:[R("T","","qt-auto","Always",function(){return true;},"Hashimoto’s disease.")]},
{id:"marfan",name:"Marfan syndrome",g:"qt-auto",w:"marfan|marfans|marfan syndrome",auto:[R("T","","qt-auto","Always",function(){return true;},"Marfan syndrome.")]},
{id:"sclero",name:"Scleroderma",g:"ad-other",w:"scleroderma|crest syndrome|crest",auto:[R("D","LAHD","ad-other","Always",function(){return true;},"Scleroderma: CREST syndrome.")]},
{id:"autoimmune",name:"Other auto-immune disorder",g:"qt-auto",w:"autoimmune|auto immune|autoimmune disease|psoriatic arthritis|sjogrens|graves disease|graves|myasthenia gravis|ankylosing spondylitis",
 auto:[R("M","","qt-auto","Always",function(){return true;},"Other auto-immune disorders.")]},

{id:"seizure",name:"Seizures",q:"seiz",g:"qt-seizure",w:"seizure|seizures|epilepsy|epileptic|grand mal|convulsions",
 c:[D("new6","Newly diagnosed within the last 6 months","LAHD","ad-other",{row:"Seizure: newly diagnosed within the last 6 months."}),T("gm2","Grand mal seizure within the last 2 years","qt-seizure"),M("meds","Takes more than one seizure medication","qt-seizure")]},

{id:"back",name:"Back / joint",q:"back",g:"qt-back",
 w:"back pain|back surgery|back problems|bad back|back injury|herniated disc|herniated disk|bulging disc|bulging disk|slipped disc|sciatica|spinal fusion|spinal stenosis|joint replacement|knee replacement|hip replacement|knee surgery|hip surgery|shoulder surgery|joint pain|degenerative disc|degenerative disc disease|spinal|spine",
 c:[T("surg6","Back or joint surgery within the last 6 months","qt-back")].concat(NARC.slice(0,3)).concat([M("pmeds","Takes more than one pain medication","qt-back"),M("dis","Currently disabled because of an injury","qt-back"),M("neuro","Spinal or neurological disorder","qt-back")])},
{id:"neuro",name:"Neuropathy / neurological disorder",q:"back",g:"qt-back",w:"neuropathy|neurological disorder|neurological|nerve damage|parkinsons|parkinson",
 auto:[R("M","","qt-back","Always",function(){return true;},"Neurological disorders.")]},
{id:"chronicpain",name:"Chronic pain",q:"back",g:"qt-misc",w:"chronic pain|fibromyalgia|fibro",c:NARC.slice(0,3),auto:[R("T","","qt-misc","Always",function(){return true;},"Chronic pain.")]},

{id:"covid",name:"COVID",g:"qt-covid",w:"covid|covid 19|covid19|coronavirus|long covid",note:"COVID with no hospital stay is not on the lists.",
 c:[T("ward","Hospitalized in a general ward (no ICU or ventilation)","qt-covid"),T("icu","Hospitalized in ICU or the equivalent (no ventilation)","qt-covid"),T("vent","Hospitalized and ventilated","qt-covid")]},
{id:"sepsis",name:"Sepsis",g:"qt-misc",w:"sepsis|septic|septic shock",auto:[R("T","","qt-misc","Always",function(){return true;},"Sepsis.")]},
{id:"headinjury",name:"Head or brain injury",g:"qt-misc",w:"head injury|brain injury|tbi|concussion|concussions|head trauma|brain trauma|traumatic brain injury",auto:[R("T","","qt-misc","Always",function(){return true;},"Head or brain injuries or trauma.")]},
{id:"wls",name:"Weight-loss surgery",g:"ad-other",w:"gastric bypass|gastric sleeve|gastric banding|gastric band|lap band|weight loss surgery|bariatric|bariatric surgery|stomach stapling",
 c:[D("band3","Gastric banding within the last 3 months","LHD","ad-other"),D("byp6","Gastric bypass within the last 6 months","LHD","ad-other")]},
{id:"premature",name:"Premature birth of a child",g:"qt-misc",w:"premature birth|preemie|premature baby|born premature|born early",auto:[R("T","","qt-misc","Always",function(){return true;},"Premature birth of a child.")]},
{id:"prevdecline",name:"Previous decline",g:"qt-misc",w:"previous decline|declined before|previously declined|was declined|denied coverage|declined|denied|turned down",
 note:"Always list the reason for the previous decline on the new application.",auto:[R("T","","qt-misc","Always",function(){return true;},"Previous decline for the applicant.")]},
{id:"recent",name:"Surgery, ER or hospital stay",g:"qt-misc",w:"surgery|surgeries|er visit|emergency room|hospitalized|hospitalization|hospital|in the hospital|operation",
 c:[D("now","In the hospital right now","LAHD","ad-other",{row:"Auto-decline if the applicant is hospitalized while the application is being underwritten."}),
    T("r6","It was within the last 6 months","qt-misc",{row:"Surgery, ER visit or hospitalization in the last 6 months: reviewed case by case."})]},
{id:"pending",name:"Pending diagnosis",g:"qt-misc",w:"pending diagnosis|pending|waiting on results|test results|biopsy|undiagnosed",auto:[R("M","","qt-misc","Always",function(){return true;},"Pending diagnosis.")]},
{id:"para",name:"Paraplegic / quadriplegic",g:"qt-misc",w:"paraplegic|quadriplegic|paralyzed|paralysis|wheelchair",auto:[R("M","","qt-misc","Always",function(){return true;},"Paraplegic or quadriplegic.")]},
{id:"disabled",name:"On disability",g:"qt-misc",w:"disabled|disability|ssdi|on disability",note:"Find out what the disability is for and enter that condition. Being disabled by a condition is a trial trigger for several of them."},

/* typed in the conditions box, but answered elsewhere on the form: never counted as an issue */
{id:"tobaccoword",name:"Tobacco",benign:true,skip:true,w:"smoker|smokes|smoking|cigarettes|cigarette|vape|vapes|vaping|chewing tobacco|nicotine|tobacco",note:"Tobacco use is set with the Tobacco button, not typed here."},
{id:"weightword",name:"Weight",benign:true,skip:true,w:"overweight|obese|obesity|morbidly obese|over weight",note:"Weight is read from the height and weight you entered."},

/* common things that are on neither list, so Jarvis can say so instead of saying he doesn't know them */
{id:"ok",name:"Not on the lists",benign:true,
 w:"high cholesterol|cholesterol|thyroid|hypothyroidism|hypothyroid|hyperthyroid|hyperthyroidism|acid reflux|reflux|gerd|heartburn|allergies|allergy|seasonal allergies|migraines|migraine|headaches|arthritis|osteoarthritis|gout|glaucoma|cataracts|anemia|ibs|"+
   "kidney stones|kidney stone|gallbladder|gallstones|vertigo|eczema|psoriasis|osteoporosis|enlarged prostate|bph|menopause|insomnia|carpal tunnel|hearing loss|hearing aid|hearing aids|walking aid|walking aids|tinnitus|ulcer|ulcers|hernia|"+
   "appendix|tonsils|hysterectomy|c section|broken bone|broken leg|broken arm|glasses|vitamins|vitamin d|low iron|sinus|sinuses|bronchitis|uti|diverticulitis|restless leg|restless legs|high triglycerides|triglycerides|water pill|fluid pill|"+
   "kidney infection|kidney donor|donated a kidney|one kidney|hair transplant|cornea transplant|corneal transplant|heat stroke|heatstroke|sun stroke|sleep aid|sleep aids|first aid|drug allergy|drug allergies|penicillin allergy|allergic|"+
   "hypoglycemia|low blood sugar|heating pad|colonoscopy|physical therapy|braces|pregnant|pregnancy|nearsighted|lasik|wisdom teeth|dentures|tubes tied|vasectomy"}
];

/* asked of every senior (60 and up), whatever was typed */
var SENIOR=HX;

/* ================= reading what the agent typed ================= */
var BY={},PH=[];
CONDS.forEach(function(c){BY[c.id]=c;if(!c.w)return;c.w.split("|").forEach(function(p){var f="",i=p.indexOf("=");if(i>=0){f=p.slice(i+1);p=p.slice(0,i);}if(p)PH.push({c:c.id,w:p.split(" "),f:f,n:p});});});
PH.sort(function(a,b){return b.w.length-a.w.length||b.n.length-a.n.length;});
var FILL={};("a an and the of with has have had having history hx past mild moderate severe slight slightly some little bit been being is was were are on for in at to from by his her their he she they client clients patient "+
  "takes take taking took uses use using used gets get getting got diagnosed dx since years year yrs yr ago old months month mos weeks week days day about around over under more less than also but no not none any very really "+
  "maybe possibly probably current currently controlled uncontrolled well meds med medication medications medicine pills pill daily twice issues issue problems problem condition conditions disease type stage level high low bad good "+
  "chronic acute recent recently last this that it its im i my me or who when where still now then just only both all so too off out up down two three four five one x times time first second lbs lb pounds weight tall").split(" ").forEach(function(w){FILL[w]=1;});
/* words that sit one letter away from a condition but are not it */
var NOFUZZ={};"canker store strike spent addition additional value poison stroll stoke tutor humor rumor cover coper asked drunk drank drink stand strong stress stressed pressed press presser arrears hospice central carrier career cancel".split(" ").forEach(function(w){NOFUZZ[w]=1;});
var NUM={a:1,an:1,one:1,"1":1,single:1,once:1,two:2,"2":2,twice:2,couple:2,three:3,"3":3,four:4,"4":4,five:5,"5":5,six:6,"6":6,multiple:"m",several:"m",many:"m",numerous:"m",few:"m"};
var TYP={type:1,typ:1,tipe:1,tyep:1,typr:1,tpye:1,ty:1},N1={"1":1,one:1,i:1},N2={"2":1,two:1,ii:1};
var NONE={"":1,none:1,no:1,nothing:1,healthy:1,na:1,"n a":1,"no health issues":1,"no health problems":1,"no issues":1,"no conditions":1,"good health":1,"no problems":1,"none known":1,"nothing wrong":1};

/* letters swapped, dropped, added or changed: how far apart two words are (stops counting past 3) */
function dist(a,b){var m=a.length,n=b.length,i,j,d=[],c;if(Math.abs(m-n)>2)return 3;
  for(i=0;i<=m;i++){d[i]=[i];}for(j=1;j<=n;j++)d[0][j]=j;
  for(i=1;i<=m;i++)for(j=1;j<=n;j++){c=a.charAt(i-1)===b.charAt(j-1)?0:1;d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+c);
    if(i>1&&j>1&&a.charAt(i-1)===b.charAt(j-2)&&a.charAt(i-2)===b.charAt(j-1))d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);}
  return d[m][n];}
/* does a typed word mean this keyword? short words must be exact; longer ones may be off by a letter or two */
function same(tok,word){if(tok===word)return true;var n=word.length;
  if(n<5)return false;
  if(NOFUZZ[tok]||FILL[tok]||tok.length<4||tok.charAt(0)!==word.charAt(0))return false;
  return dist(tok,word)<=(n>=8?2:1);}
function words(s){return String(s||"").toLowerCase().replace(/[\u2018\u2019'`]/g,"").replace(/[^a-z0-9]+/g," ").trim().split(" ").filter(Boolean);}
function pieces(text){return String(text||"").split(/[,;\n\r\u2022|]+|\.(?=\s|$)|\s+(?:and|plus|also)\s+|\s*[&+\/]\s*/i).map(function(s){return s.replace(/\s+/g," ").trim();}).filter(Boolean);}

function parse(text){
  var P={ids:[],flags:{},pre:{},benign:[],unknown:[],heard:[]};
  if(NONE[words(text).join(" ")])return P;
  pieces(text).forEach(function(raw){
    var tk=words(raw),used=[],hits=[],i,k,p,ok;if(!tk.length)return;
    /* exact spellings claim their words first, so "hypotension" is never read as a misspelt "hypertension" */
    for(var fz=0;fz<2;fz++)for(k=0;k<PH.length;k++){p=PH[k];
      for(i=0;i+p.w.length<=tk.length;i++){ok=true;
        for(var j=0;j<p.w.length;j++)if(used[i+j]||!(fz?same(tk[i+j],p.w[j]):tk[i+j]===p.w[j])){ok=false;break;}
        if(ok){for(j=0;j<p.w.length;j++)used[i+j]=p.c;hits.push({c:p.c,f:p.f,s:i,e:i+p.w.length,n:p.n});}}}
    hits.sort(function(a,b){return a.s-b.s;});
    hits.forEach(function(h){var c=BY[h.c],prev,n,v;
      if(h.f){P.flags[h.c]=P.flags[h.c]||{};P.flags[h.c][h.f]=1;}
      if(c.benign&&c.id==="ok"){var lab=h.n.charAt(0).toUpperCase()+h.n.slice(1);if(P.benign.indexOf(lab)<0)P.benign.push(lab);return;}
      if(P.ids.indexOf(h.c)<0)P.ids.push(h.c);
      if(c.count){prev=tk[h.s-1];n=NUM[prev];v=/^x?(\d)$/.exec(tk[h.e]||"");if(v&&!n)n=+v[1];
        if(n&&n!=="m"){P.pre[h.c+".n"]=h.c==="stroke"?(n>=2?"2":"1"):(n>=3?"3":String(n));}
        else if(n==="m"&&h.c==="stroke")P.pre["stroke.n"]="2";}
    });
    /* which type of diabetes, however it was typed: "type 1", "typ1", "t1d", "1 diabetes", "diabetes 2" */
    if(hits.some(function(h){return h.c==="diabetes";})){var ty="";
      for(i=0;i<tk.length&&!ty;i++){if(/^(type?1|t1d?|dm1|iddm)$/.test(tk[i]))ty="t1";else if(/^(type?2|t2d?|dm2|niddm)$/.test(tk[i]))ty="t2";
        else if(TYP[tk[i]]&&N1[tk[i+1]])ty="t1";else if(TYP[tk[i]]&&N2[tk[i+1]])ty="t2";}
      if(!ty)hits.forEach(function(h){if(h.c!=="diabetes"||ty)return;if(N1[tk[h.s-1]]||N1[tk[h.e]])ty="t1";else if(N2[tk[h.s-1]]||N2[tk[h.e]])ty="t2";});
      if(!ty&&tk.indexOf("juvenile")>=0)ty="t1";
      if(ty&&!P.pre["diabetes.type"])P.pre["diabetes.type"]=ty;}
    /* anything left in this piece that Jarvis has no rule for */
    if(!hits.length&&tk.some(function(t){return !FILL[t]&&!/^\d+$/.test(t)&&t.length>2;}))P.unknown.push(raw.length>70?raw.slice(0,67)+"...":raw);
    else if(hits.length)P.heard.push(raw);
  });
  if(P.flags.diabetes&&(P.flags.diabetes.ins||P.flags.diabetes.pump))P.pre["diabetes.ins"]="y";
  ["cancer","transplant"].forEach(function(c){var f=P.flags[c],key=c==="cancer"?"cancer.kind":"transplant.organ",ks;if(!f)return;ks=Object.keys(f);if(ks.length===1)P.pre[key]=ks[0];});
  return P;}

/* ================= the call ================= */
function evaluate(inp){
  inp=inp||{};
  var age=Math.floor(+inp.age),tob=!!inp.tobacco,ans=inp.ans||{},chk=inp.chk||{};
  var inches=(+inp.ft||0)*12+(+inp.inch||0),lb=+inp.lb||0,B=buildOf(age,inches,lb),P=parse(inp.text);
  var ids=P.ids.slice(),pass,grew;
  function val(k){var v=ans[k];return v!=null&&v!==""&&!(v instanceof Array&&!v.length)?v:P.pre[k];}
  function push(id){if(BY[id]&&ids.indexOf(id)<0){ids.push(id);grew=true;}}
  var senior=age>=SET.seniorAge;
  /* boxes and answers that bring in another condition */
  for(pass=0;pass<8;pass++){grew=false;
    ids.slice().forEach(function(id){var c=BY[id];
      (c.c||[]).forEach(function(k){if(k.add&&chk[id+"."+k.id])push(k.add);});
      (c.asks||[]).forEach(function(a){var v;if(a.multi){v=val(id+"."+a.id);(v instanceof Array?v:[]).forEach(push);}});});
    if(senior)SENIOR.forEach(function(k){if(chk["senior."+k.id])push(k.add);});
    if(!grew)break;}
  var x={age:age,tob:tob,T:B.t,over:B.over,under:B.under,senior:senior,val:val,
    has:function(id){return ids.indexOf(id)>=0;},any:function(l){return l.some(function(id){return ids.indexOf(id)>=0;});},
    chk:function(k){return !!chk[k];},flag:function(c,f){return !!(P.flags[c]&&P.flags[c][f]);}};
  var dt=val("diabetes.type");x.insulin=x.has("diabetes")&&(dt==="t1"||val("diabetes.ins")==="y");
  x.issues=ids.filter(function(id){return !BY[id].skip;}).length+P.benign.length+P.unknown.length;

  var F=[],limits=[],notes=[],open=[],out=[],seniorBlock=senior&&!x.has("thinner");
  function add(r,t,g,lines,rule,cond,note){var i;if(typeof t==="function")t=t(x);if(typeof note==="function")note=note(x);
    if(r==="L"){if(limits.indexOf(t)<0)limits.push(t);return;}
    for(i=0;i<F.length;i++)if(F[i].t===t)return;
    F.push({r:r,t:t,g:g||"",lines:r==="D"?(lines||"LAHD"):"",rule:!!rule,cond:cond||"",note:note||"",src:rule?"Team rule":(g&&G[g]?"Guide · "+G[g]:"Guide")});}

  /* build */
  if(B.over)add("D","Overweight exceeding the Build Chart.","ad-other","LAHD");
  else{
    if(B.t>=12)add("T","Height / weight combination T-11 or above.","qt-misc");
    if(senior&&B.t>SET.seniorOverT)add("T","Senior with a build over T-"+SET.seniorOverT+" (T-"+B.t+").","","",true);
    else if(B.t>=8&&B.t<12)add("M","T-8 or above build.","qt-misc");
    if(!senior&&B.t>=SET.u60T&&x.issues>=SET.u60Issues)add("T","Under "+SET.seniorAge+", build T-"+SET.u60T+" or higher (T-"+B.t+"), with "+SET.u60Issues+" or more issues listed ("+x.issues+").","","",true);
  }
  if(B.under)add("M","10 lb or more under the average build.","qt-misc");
  if(B.kidOver)add("M","Kids’ build over the chart range.","qt-misc");
  if(B.off)notes.push(B.off);

  /* conditions */
  ids.concat(["combo"]).forEach(function(id){var c=BY[id],card;if(!c)return;
    card={id:id,name:c.label?c.label(x):c.name,q:c.q?Q[c.q]:"",g:c.g||"",benign:!!c.benign,typed:P.ids.indexOf(id)>=0,asks:[],checks:[]};
    (c.asks||[]).forEach(function(a){if(a.show&&!a.show(x))return;var k=id+"."+a.id,v=val(k),has=a.multi?(v instanceof Array&&v.length>0):!!v;
      card.asks.push({key:k,t:a.t,opts:a.opts,val:v||(a.multi?[]:""),multi:!!a.multi,open:!has});if(!has)open.push({key:k,cond:card.name,t:a.t});});
    (c.c||[]).forEach(function(k){var key=id+"."+k.id;if(k.when&&!k.when(x))return;
      /* a box that adds a condition is dropped once that condition is on the client another way, and a senior gets the heart boxes once, in their own block */
      if(k.add){if(!chk[key]&&(x.has(k.add)||(seniorBlock&&HX.indexOf(k)>=0)))return;card.checks.push({key:key,t:k.t,r:"A",on:!!chk[key]});return;}
      card.checks.push({key:key,t:k.t,r:k.r,on:!!chk[key]});if(chk[key])add(k.r,k.row||k.t+".",k.g||c.g,k.lines,false,id);});
    (c.auto||[]).forEach(function(a){if(a.test(x))add(a.r,a.t,a.g||c.g,a.lines,a.rule,id,a.note);});
    if(c.note&&notes.indexOf(c.note)<0)notes.push(c.note);
    if(!c.hidden)out.push(card);});

  /* seniors: the heart questions get asked every time */
  var seniorAsk=[];
  /* (a senior already on a blood thinner gets the same list as the "what is it for" question instead) */
  if(seniorBlock)SENIOR.forEach(function(k){if(!chk["senior."+k.id]&&x.has(k.add))return;seniorAsk.push({key:"senior."+k.id,t:k.t,r:"A",on:!!chk["senior."+k.id]});});
  if(senior&&x.has("thinner")){var sn="Senior on a blood thinner: list it on the application, then go back over stents, pacemaker, defibrillator, heart attack and stroke with the client.";if(notes.indexOf(sn)<0)notes.unshift(sn);}

  var hasD=F.some(function(f){return f.r==="D"&&f.lines.indexOf("L")>=0;}),hasT=F.some(function(f){return f.r==="T";}),hasM=F.some(function(f){return f.r==="M";});
  /* something typed that Jarvis has no rule for is never waved through as good to write */
  var verdict=hasD?"decline":open.length?"ask":hasT?"trial":P.unknown.length?"check":hasM?"maybe":"good";
  /* a decline that leaves Life alone (Accident, Health or Disability only) is a limit, not a don't-write */
  F.forEach(function(f){if(f.r==="D"&&f.lines.indexOf("L")<0){var t="Life only. "+f.t+" Declines "+f.lines.split("").map(function(c){return {A:"Accident",H:"Health",D:"Disability"}[c];}).join(", ")+".";if(limits.indexOf(t)<0)limits.push(t);}});
  var ORD={D:0,T:1,M:2};
  var why=F.filter(function(f){return verdict==="decline"?f.r==="D"&&f.lines.indexOf("L")>=0:verdict==="trial"?f.r!=="D":verdict==="maybe"?f.r==="M":false;}).sort(function(a,b){return ORD[a.r]-ORD[b.r];});
  /* every condition's questionnaire gets filled out whenever the client can be written: on a trial, a possible trial, and on
     good to write as well. Only a don't-write lists none, and nothing is listed while Jarvis is still waiting on an answer. */
  var quests=[];
  if(verdict!=="decline"&&verdict!=="ask")out.forEach(function(c){if(c.q&&quests.indexOf(c.q)<0)quests.push(c.q);});
  var lines="";if(hasD)["L","A","H","D"].forEach(function(l){if(F.some(function(f){return f.r==="D"&&f.lines.indexOf("L")>=0&&f.lines.indexOf(l)>=0;}))lines+=l;});
  return {verdict:verdict,why:why,findings:F,limits:verdict==="decline"?[]:limits,notes:notes,open:open,quests:quests,lines:lines,build:B,conds:out,benign:P.benign,unknown:P.unknown,
    issues:x.issues,senior:senior,seniorAsk:seniorAsk,age:age,tob:tob};}

var J={SET:SET,TCOLS:TCOLS,CHART:CHART,KIDS:KIDS,Q:Q,G:G,CONDS:CONDS,SENIOR:SENIOR,buildOf:buildOf,parse:parse,evaluate:evaluate};
if(typeof module!=="undefined"&&module.exports){module.exports=J;return;}

/* ================= the panel ================= */
/* ran: Jarvis has made a first call, and from then on the call follows every change to the client.
   edit: on a phone the client form folds away after the call; Edit brings it back. */
function blank(){return {ran:false,edit:false,age:"",tob:null,ft:"",inch:"",lb:"",text:"",ans:{},chk:{}};}
var S=blank(),box=null,TM=0;
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c];});}
var DOC='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="M10 13h6"/><path d="M10 17h6"/></svg>';
var WORD={decline:["DON'T WRITE","This is an auto-decline. Do not write it up."],trial:["QUALITY TRIAL","Write it up as a trial."],
  maybe:["POSSIBLE TRIAL","Not an automatic trial, but quality may trial it. Fill out the questionnaires to be safe."],
  good:["GOOD TO WRITE","No decline or trial trigger in what you entered."],ask:["ONE MORE QUESTION","Answer below and I'll make the call."],
  check:["CHECK THE GUIDE","I don't have a rule for something you typed. Fix the spelling, or look it up in the guide before you write it."]};
function num(v,lo,hi){var n=+v;return v!==""&&v!=null&&isFinite(n)&&n>=lo&&n<=hi;}
function ready(){return num(S.age,0,110)&&S.tob!==null&&num(S.ft,1,8)&&(S.inch===""||num(S.inch,0,11))&&num(S.lb,5,900);}
function input(){return {age:S.age,tobacco:S.tob,ft:S.ft,inch:S.inch||0,lb:S.lb,text:S.text,ans:S.ans,chk:S.chk};}
function tall(){return S.ft+"'"+(+S.inch||0)+'"';}

function formHtml(){var b=num(S.ft,1,8)&&num(S.lb,5,900)&&num(S.age,0,110)?buildOf(Math.floor(+S.age),(+S.ft)*12+(+S.inch||0),+S.lb):null;
  return '<p class="note jv-lead">Enter the client and I\'ll tell you if it\'s a don\'t write, a trial, or good to write.</p>'+
  '<div class="jv-f"><div class="jv-l"><label for="jvAge">Client age</label><i>Required</i></div><input type="number" id="jvAge" data-f="age" inputmode="numeric" min="0" max="110" placeholder="Age" value="'+esc(S.age)+'"></div>'+
  '<div class="jv-f"><div class="jv-l"><span id="jvTobL">Tobacco</span><i>Required</i></div><div class="jv-2" role="group" aria-labelledby="jvTobL">'+
    '<button type="button" class="jv-opt" data-tob="1" aria-pressed="'+(S.tob===true)+'">Tobacco</button><button type="button" class="jv-opt" data-tob="0" aria-pressed="'+(S.tob===false)+'">Non-tobacco</button></div></div>'+
  '<div class="jv-f"><div class="jv-l"><span id="jvHwL">Height and weight</span><i>Required</i></div><div class="jv-3" role="group" aria-labelledby="jvHwL">'+
    '<input type="number" data-f="ft" inputmode="numeric" min="1" max="8" placeholder="Feet" aria-label="Height, feet" value="'+esc(S.ft)+'">'+
    '<input type="number" data-f="inch" inputmode="numeric" min="0" max="11" placeholder="Inches" aria-label="Height, inches" value="'+esc(S.inch)+'">'+
    '<input type="number" data-f="lb" inputmode="numeric" min="5" max="900" placeholder="Pounds" aria-label="Weight, pounds" value="'+esc(S.lb)+'"></div>'+
    '<div class="note jv-bld" id="jvBld">'+bldLine(b)+'</div></div>'+
  '<div class="jv-f"><div class="jv-l"><label for="jvText">Health conditions</label></div><textarea id="jvText" data-f="text" rows="4" placeholder="Type what the client has. Example: asthma, high blood pressure, type 1 diabetes">'+esc(S.text)+'</textarea></div>'+
  '<button type="button" class="btn primary jv-run" id="jvRun"'+(ready()?"":" disabled")+'>'+(S.ran?"Update the call":"Run it by Jarvis")+'</button>'+
  '<div class="note jv-hint" id="jvHint">'+hint()+'</div>'+
  (S.ran?'<button type="button" class="btn sm ghost jv-new" data-act="new">New client</button>':"")+
  '<p class="note jv-priv">Nothing typed here is saved or sent.</p>';}
function hint(){return !ready()?"Enter age, tobacco, height and weight to unlock.":S.ran?"The call updates as you change the client.":"Leave the conditions empty if the client has none.";}
var KEY='<div class="jv-key"><div><b class="jv-c-decline">DON\'T WRITE</b><span>An auto-decline. Do not write it up.</span></div>'+
  '<div><b class="jv-c-trial">QUALITY TRIAL</b><span>Write it as a trial, with the questionnaires listed.</span></div>'+
  '<div><b class="jv-c-maybe">POSSIBLE TRIAL</b><span>Quality may trial it. Fill out the questionnaires to be safe.</span></div>'+
  '<div><b class="jv-c-good">GOOD TO WRITE</b><span>No decline or trial trigger found. Still fill out the questionnaires listed.</span></div></div>';
function bldLine(b){if(!b||(!b.known&&!b.off))return "Jarvis reads the Build Chart and sets the table rating.";
  if(b.off)return esc(b.off);return "Build: <b>"+esc(b.label)+"</b>"+(b.avg&&!b.kid?" · average for this height is "+b.avg[0]+" to "+b.avg[1]+" lb":"");}

function box1(k,extra){return '<label class="jv-ck'+(k.on?" on":"")+'"><input type="checkbox" data-chk="'+esc(k.key)+'"'+(k.on?" checked":"")+'><span>'+esc(k.t)+'</span>'+(extra||"")+'</label>';}
function tag(r){return r==="D"?'<i class="jv-t jv-c-decline">Decline</i>':r==="T"?'<i class="jv-t jv-c-trial">Trial</i>':r==="M"?'<i class="jv-t jv-c-maybe">Possible</i>':"";}
function askHtml(a){return '<div class="jv-ask'+(a.open?" open":"")+'"><div class="jv-askq">'+esc(a.t)+'</div><div class="jv-opts">'+a.opts.map(function(o){var on=a.multi?a.val.indexOf(o[0])>=0:a.val===o[0];
  return '<button type="button" class="jv-opt sm" data-ans="'+esc(a.key)+'" data-v="'+esc(o[0])+'"'+(a.multi?' data-multi="1"':"")+' aria-pressed="'+on+'">'+esc(o[1])+'</button>';}).join("")+'</div></div>';}

function resultHtml(){var r=evaluate(input()),w=WORD[r.verdict],h="",B=r.build;LAST=r.verdict;
  h+='<div class="jv-client"><div class="jv-cells"><div><span>Age</span><b>'+esc(S.age)+'</b></div><div><span>Tobacco</span><b>'+(S.tob?"Tobacco":"Non-tobacco")+'</b></div>'+
    '<div><span>Build</span><b>'+esc(B.label||"Not rated")+'</b><em>'+esc(tall())+' · '+esc(S.lb)+' lb</em></div></div>'+
    '<div class="jv-chips"><span class="jv-readl">Read as</span>'+(r.conds.length||r.benign.length||r.unknown.length?r.conds.map(function(c){return '<span class="jv-chip">'+esc(c.name)+'</span>';}).join("")+
      r.benign.map(function(n){return '<span class="jv-chip dim">'+esc(n)+'</span>';}).join("")+r.unknown.map(function(n){return '<span class="jv-chip unk">'+esc(n)+'</span>';}).join(""):'<span class="jv-chip dim">No health conditions entered</span>')+'</div>'+
    '<div class="jv-acts"><button type="button" class="btn sm ghost" data-act="edit">Edit</button><button type="button" class="btn sm ghost" data-act="new">New client</button></div></div>';
  h+='<div class="jv-v jv-v-'+r.verdict+'" role="status" aria-live="polite"><div class="eyebrow">Jarvis says</div><div class="jv-vt">'+w[0]+'</div><div class="jv-vs">'+w[1]+
    (r.verdict==="good"&&r.quests.length?" Still fill out the questionnaire"+(r.quests.length>1?"s":"")+" below.":"")+'</div>'+
    (r.verdict==="decline"&&r.lines?'<div class="jv-vl">Declines on '+r.lines.split("").map(function(c){return {L:"Life",A:"Accident",H:"Health",D:"Disability"}[c];}).join(" · ")+'. Not a trial: no questionnaires, no application.</div>':"")+'</div>';
  if(r.unknown.length)h+='<div class="jv-sec"><div class="jv-note unk"><b>Jarvis has no rule for:</b> '+esc(r.unknown.join("; "))+'. Fix the spelling in the conditions box, or search the guide. For a medication, type the condition it is for. If it is not listed in the guide, it is most likely acceptable.</div></div>';
  if(r.open.length&&r.verdict!=="decline")h+='<div class="jv-sec"><div class="eyebrow jv-gold">Jarvis needs to know</div>'+r.conds.map(function(c){return c.asks.filter(function(a){return a.open;}).map(askHtml).join("");}).join("")+'</div>';
  if(!r.quests.length&&(r.verdict==="trial"||r.verdict==="maybe"))h+='<div class="jv-sec"><div class="eyebrow">Questionnaires</div><div class="jv-note">No questionnaire covers this one. Note the details on the application.</div></div>';
  if(r.quests.length)h+='<div class="jv-sec"><div class="eyebrow">'+(r.verdict==="maybe"?"Questionnaires to be safe":"Questionnaires to fill out")+'</div><div class="jv-qs">'+r.quests.map(function(q){return '<div class="jv-q">'+DOC+'<span>'+esc(q)+'</span></div>';}).join("")+'</div></div>';
  if(r.limits.length)h+='<div class="jv-sec">'+r.limits.map(function(t){return '<div class="jv-limit">'+esc(t)+'</div>';}).join("")+'</div>';
  if(r.why.length)h+='<div class="jv-sec"><div class="eyebrow">Why</div>'+r.why.map(function(f){
    return '<div class="jv-why"><span class="jv-src '+(f.rule?"jv-gold":f.r==="D"?"jv-c-decline":f.r==="M"?"jv-c-maybe":"jv-c-trial")+'">'+esc(f.src)+(f.r==="M"&&r.verdict==="trial"?" · possible":"")+'</span><b>'+esc(f.t)+'</b>'+
      (f.note?'<em>'+esc(f.note)+'</em>':"")+(f.g?'<button type="button" class="jv-link" data-jump="rs-'+esc(f.g)+'">See it in the guide</button>':"")+'</div>';}).join("")+'</div>';
  if(r.notes.length)h+='<div class="jv-sec"><div class="eyebrow">Reminders</div>'+r.notes.map(function(t){return '<div class="jv-note">'+esc(t)+'</div>';}).join("")+'</div>';
  var cards=r.conds.filter(function(c){return c.checks.length||c.asks.some(function(a){return !a.open;});});
  if(cards.length&&r.verdict!=="ask")h+='<div class="jv-sec"><div class="eyebrow">'+(r.verdict==="good"?"Confirm none of these apply":"Double check the details")+'</div><p class="note jv-tap">Tap anything that applies. The call updates right away.</p>'+
    cards.map(function(c){return '<div class="jv-cond"><div class="jv-condh"><b>'+esc(c.name)+'</b>'+(c.q?'<span>'+esc(c.q)+'</span>':"")+'</div>'+
      c.asks.filter(function(a){return !a.open;}).map(askHtml).join("")+c.checks.map(function(k){return box1(k,tag(k.r));}).join("")+'</div>';}).join("")+'</div>';
  if(r.senior&&r.seniorAsk.length)h+='<div class="jv-sec"><div class="eyebrow jv-gold">Ask every senior</div><p class="note jv-tap">Blood thinners and heart history. Tap what the client has.</p><div class="jv-cond">'+r.seniorAsk.map(function(k){return box1(k);}).join("")+'</div></div>';
  if(r.benign.length)h+='<div class="jv-sec"><div class="jv-note"><b>Not on the decline or trial lists:</b> '+esc(r.benign.join(", "))+'.</div></div>';
  h+='<p class="note jv-foot">'+(r.verdict==="trial"||r.verdict==="maybe"?"Trials are reviewed case by case. The underwriter has the final word.":"Quick reference only. Check the current manual before you quote a decision.")+'</p>';
  return h;}

/* the answer side: nothing run yet, the client's details incomplete, or the call itself */
function outHtml(){
  if(!S.ran){LAST="idle";return '<div class="jv-empty"><canvas class="jv-orb jv-orb-big" width="440" height="440" aria-hidden="true"></canvas><div class="eyebrow">What comes back</div>'+KEY+'<p class="note">Enter the client and run it by Jarvis. He takes a few seconds to think. After that, the call updates every time you change the client.</p></div>';}
  if(!ready()){LAST="ask";return '<div class="jv-v jv-v-ask" role="status" aria-live="polite"><div class="eyebrow">Jarvis says</div><div class="jv-vt">FINISH THE CLIENT</div><div class="jv-vs">I need the age, tobacco, height and weight to make the call.</div></div>';}
  return resultHtml();}

/* ---------- the particle ball ---------- */
/* Jarvis's face: a ball of particles turning in 3D. It idles slowly, picks up a little while the agent enters the client,
   spins fast and pulses while he thinks (think), and takes the colour of the call when he makes it. It stops drawing when it is
   off screen or the tab is hidden, uses fewer particles on a phone, and stands still for anyone whose device asks for reduced motion. */
var ORB=null,BIG=null,LAST="idle",PREV="idle";
function tint(name,fb){var v="",m,n;try{v=getComputedStyle(document.documentElement).getPropertyValue(name).trim();}catch(e){}
  m=/^#([0-9a-f]{6})$/i.exec(v);if(!m)return fb;n=parseInt(m[1],16);return [n>>16&255,n>>8&255,n&255];}
function makeOrb(cv,many){
  var g=cv&&cv.getContext&&cv.getContext("2d");if(!g)return null;
  var mq=window.matchMedia,N=many||(mq&&mq("(max-width:640px)").matches?150:240),P=[],i,y,r,t,ga=Math.PI*(3-Math.sqrt(5));
  for(i=0;i<N;i++){y=1-2*(i+.5)/N;r=Math.sqrt(1-y*y);t=ga*i;P.push([Math.cos(t)*r,y,Math.sin(t)*r,.55+.45*((i*7919)%13)/12]);}
  var gold=tint("--gold",[232,193,132]),warn=tint("--warn",[243,210,159]);
  var COL={idle:gold,ask:gold,decline:tint("--bad",[255,138,138]),trial:tint("--globe",[98,182,203]),maybe:warn,check:warn,good:tint("--good",[111,214,154])};
  var still=!!(mq&&mq("(prefers-reduced-motion: reduce)").matches);
  var a=.6,sp=.006,base=.006,swell=0,hot=false,ph=0,col=gold.slice(),to=gold,raf=0,seen=true,dead=false,W=0,io=null;
  function fit(){var d=Math.min(window.devicePixelRatio||1,2),w=cv.clientWidth||72,n=Math.round(w*d);if(n!==W||cv.width!==n){W=n;cv.width=n;cv.height=n;}}
  function paint(){var c=W/2,R=W*.36*(1+.07*swell),ca=Math.cos(a),sa=Math.sin(a),ct=Math.cos(.42),st=Math.sin(.42),k,p,x,z,y2,z2,d,s,gl,rgb=(col[0]|0)+","+(col[1]|0)+","+(col[2]|0);
    g.clearRect(0,0,W,W);
    gl=g.createRadialGradient(c,c,0,c,c,W*.5);gl.addColorStop(0,"rgba("+rgb+","+(.2+.18*swell)+")");gl.addColorStop(1,"rgba("+rgb+",0)");
    g.fillStyle=gl;g.fillRect(0,0,W,W);g.globalCompositeOperation="lighter";
    for(k=0;k<N;k++){p=P[k];x=p[0]*ca+p[2]*sa;z=p[2]*ca-p[0]*sa;y2=p[1]*ct-z*st;z2=p[1]*st+z*ct;d=(z2+1)/2;s=1/(1.55-z2*.45);
      g.fillStyle="rgba("+rgb+","+((.16+.84*d*d)*p[3]).toFixed(3)+")";g.beginPath();g.arc(c+x*R*s,c+y2*R*s,W*(.0075+.0125*d)*s,0,6.2832);g.fill();}
    g.globalCompositeOperation="source-over";}
  function tick(){raf=0;if(dead)return;for(var j=0;j<3;j++)col[j]+=(to[j]-col[j])*.08;sp+=((hot?.085:base)-sp)*.03;
    if(hot){ph+=.1;swell=.55+.4*Math.sin(ph);}else swell*=.955;a+=sp;paint();go();}
  function go(){if(!raf&&!dead&&seen&&!still&&!document.hidden)raf=requestAnimationFrame(tick);}
  function redo(){fit();if(still)col=to.slice();paint();go();}
  if(window.IntersectionObserver){io=new IntersectionObserver(function(es){seen=es[es.length-1].isIntersecting;if(seen)redo();});io.observe(cv);}
  document.addEventListener("visibilitychange",go);window.addEventListener("resize",redo);
  redo();
  return {set:function(mood,burst){to=COL[mood]||gold;base=mood==="idle"?.006:.011;if(burst&&!still){sp=.085;swell=1;}redo();},
    stir:function(){if(sp<.03)sp=.03;go();},
    think:function(on){hot=!!on&&!still;if(hot){ph=0;if(sp<.045)sp=.045;go();}},
    stop:function(){dead=true;if(raf)cancelAnimationFrame(raf);if(io)io.disconnect();document.removeEventListener("visibilitychange",go);window.removeEventListener("resize",redo);}};}

function drawForm(){var el=box.querySelector("#jvIn"),a=document.activeElement,f=a&&el.contains(a)&&a.getAttribute("data-f"),p=null,n;
  if(f)try{p=[a.selectionStart,a.selectionEnd];}catch(e){}
  el.innerHTML=formHtml();
  if(f&&(n=el.querySelector('[data-f="'+f+'"]'))&&n.offsetParent){try{n.focus({preventScroll:true});if(p&&p[0]!=null)n.setSelectionRange(p[0],p[1]);}catch(e){}}}
/* redraw the answer from the client as it stands now; keep the keyboard where it was when a box or answer was tapped */
function refresh(keep){if(!box)return;var out=box.querySelector("#jvOut"),act=document.activeElement,key=keep&&act&&out.contains(act)?(act.getAttribute("data-chk")||((act.getAttribute("data-ans")||"")+"|"+(act.getAttribute("data-v")||""))):"";
  if(BIG){BIG.stop();BIG=null;}
  out.innerHTML=outHtml();
  BIG=makeOrb(out.querySelector(".jv-orb-big"),520);
  box.classList.toggle("jv-live",S.ran);box.classList.toggle("jv-ran",S.ran&&!S.edit);
  if(ORB)ORB.set(LAST,S.ran&&LAST!==PREV);PREV=LAST;
  if(key){var els=out.querySelectorAll("[data-chk],[data-ans]"),i,k;for(i=0;i<els.length;i++){k=els[i].getAttribute("data-chk")||((els[i].getAttribute("data-ans")||"")+"|"+(els[i].getAttribute("data-v")||""));if(k===key){try{els[i].focus({preventScroll:true});}catch(e){}break;}}}}
/* the client changed: what was typed now beats an earlier tapped answer, and answers for conditions no longer listed are dropped */
function prune(typed){var ok={senior:1},k;
  if(typed){var pre=parse(S.text).pre;for(k in pre)delete S.ans[k];}
  evaluate(input()).conds.forEach(function(c){ok[c.id]=1;});
  [S.ans,S.chk].forEach(function(o){Object.keys(o).forEach(function(q){if(!ok[q.split(".")[0]])delete o[q];});});}
function sync(){var run=box.querySelector("#jvRun"),h=box.querySelector("#jvHint"),bl=box.querySelector("#jvBld");
  if(run)run.disabled=!ready()||BUSY;if(h)h.textContent=hint();
  if(bl)bl.innerHTML=bldLine(num(S.ft,1,8)&&num(S.lb,5,900)&&num(S.age,0,110)?buildOf(Math.floor(+S.age),(+S.ft)*12+(+S.inch||0),+S.lb):null);}
function changed(typed,wait){if(!S.ran||BUSY)return;clearTimeout(TM);TM=setTimeout(function(){prune(typed);refresh();},wait);}

/* Run it by Jarvis: he thinks before he answers. The ball spins fast for 3 to 5 seconds (longer the more conditions there are
   to read) and then the call appears. Changes to the client made after that refresh the call straight away, with no second wait.
   A device that asks for reduced motion gets a short pause and no spinning. */
var TH=0,ST=0,BUSY=false,STEPS=["Reading the Build Chart","Reading the conditions","Checking the declines and trial guidelines","Making the call"];
function calm(){return !!(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);}
function thinkMs(){return calm()?600:3000+Math.min(2000,500*evaluate(input()).conds.length);}
function settle(){clearTimeout(TH);clearInterval(ST);TH=ST=0;if(!BUSY)return;BUSY=false;if(box)box.classList.remove("jv-busy");if(ORB)ORB.think(false);}
function run(){if(!ready()||BUSY)return;clearTimeout(TM);
  var out=box.querySelector("#jvOut"),btn=box.querySelector("#jvRun"),ms=thinkMs(),i=0,t;
  BUSY=true;PREV="idle";box.classList.add("jv-busy");
  if(btn){btn.disabled=true;btn.textContent="Jarvis is thinking";}
  if(BIG){BIG.stop();BIG=null;}
  out.innerHTML='<div class="jv-think" role="status"><canvas class="jv-orb jv-orb-big" width="440" height="440" aria-hidden="true"></canvas>'+
    '<div class="jv-thinkt">Jarvis is thinking</div><div class="note jv-step" aria-hidden="true">'+STEPS[0]+'</div></div>';
  BIG=makeOrb(out.querySelector(".jv-orb-big"),520);if(BIG)BIG.think(true);if(ORB){ORB.set("idle");ORB.think(true);}
  ST=setInterval(function(){var el=out.querySelector(".jv-step");if(el&&i<STEPS.length-1)el.textContent=STEPS[++i];},ms/STEPS.length);
  t=out.getBoundingClientRect().top;if(t<0||t>window.innerHeight*.55)out.scrollIntoView({block:"start"});
  TH=setTimeout(function(){settle();if(S.ran)prune(true);else{S.ans={};S.chk={};}S.ran=true;S.edit=false;drawForm();refresh();},ms);}

function mount(el){if(!el)return;settle();box=el;
  el.innerHTML='<div class="jv-h"><span class="jv-ic"><canvas class="jv-orb" width="192" height="192" aria-hidden="true"></canvas></span><div class="jv-id"><h2>Jarvis</h2><div class="eyebrow jv-gold">Underwriting bot</div></div><span class="pill good">Online</span></div>'+
    '<div class="jv-grid"><div class="jv-in" id="jvIn"></div><div class="jv-out" id="jvOut"></div></div>';
  el.addEventListener("input",function(e){var f=e.target.getAttribute&&e.target.getAttribute("data-f");if(!f)return;S[f]=e.target.value;sync();if(ORB)ORB.stir();if(BIG)BIG.stir();changed(f==="text",f==="text"?450:200);});
  el.addEventListener("focusin",function(e){if(e.target.getAttribute&&e.target.getAttribute("data-f")){if(ORB)ORB.stir();if(BIG)BIG.stir();}});
  el.addEventListener("keydown",function(e){if(e.key!=="Enter")return;var t=e.target;if(!t.getAttribute("data-f"))return;if(t.tagName==="INPUT"||(e.ctrlKey||e.metaKey)){e.preventDefault();run();}});
  el.addEventListener("change",function(e){var k=e.target.getAttribute&&e.target.getAttribute("data-chk");if(!k)return;if(e.target.checked)S.chk[k]=true;else delete S.chk[k];refresh(true);});
  el.addEventListener("click",function(e){var t=e.target.closest("button");if(!t||!el.contains(t))return;var a,v,cur,f;
    if(t.hasAttribute("data-tob")){S.tob=t.getAttribute("data-tob")==="1";Array.prototype.forEach.call(el.querySelectorAll("[data-tob]"),function(b){b.setAttribute("aria-pressed",String((b.getAttribute("data-tob")==="1")===S.tob));});sync();if(ORB)ORB.stir();if(BIG)BIG.stir();changed(false,0);return;}
    if(t.id==="jvRun"){run();return;}
    /* "See it in the guide": clear the guide's search and light the section up; the guide (resources.js) scrolls the page down to it */
    if(t.classList.contains("jv-link")){var sec=document.getElementById(t.getAttribute("data-jump")),col=sec&&sec.closest(".jv-guide"),q=col&&col.querySelector(".rs-search");
      if(q&&q.value){q.value="";q.dispatchEvent(new Event("input",{bubbles:true}));}
      if(sec){sec.classList.remove("jv-flash");void sec.offsetWidth;sec.classList.add("jv-flash");}
      return;}
    if(t.hasAttribute("data-ans")){a=t.getAttribute("data-ans");v=t.getAttribute("data-v");
      if(t.hasAttribute("data-multi")){cur=(S.ans[a]||[]).slice();if(cur.indexOf(v)>=0)cur.splice(cur.indexOf(v),1);else cur.push(v);S.ans[a]=cur;}else S.ans[a]=v;refresh(true);return;}
    a=t.getAttribute("data-act");
    if(a==="edit"){S.edit=true;refresh();f=el.querySelector("#jvText");el.scrollIntoView({block:"start"});if(f)try{f.focus({preventScroll:true});}catch(x){}}
    else if(a==="new"){clearTimeout(TM);settle();S=blank();drawForm();refresh();el.scrollIntoView({block:"nearest"});f=el.querySelector("#jvAge");if(f)f.focus();}});
  if(ORB)ORB.stop();ORB=makeOrb(el.querySelector(".jv-orb"));
  drawForm();refresh();}
J.mount=mount;J._state=function(){return S;};J._thinkMs=thinkMs;
root.JARVIS=J;
})(typeof window!=="undefined"?window:this);
