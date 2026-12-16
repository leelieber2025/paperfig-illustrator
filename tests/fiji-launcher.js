'use strict';
/* 1.2.9: Fiji Jaunch launchers (fiji-<os>-<arch>) and nested macOS bundles. */
const fs=require('fs'),path=require('path'),os=require('os'),vm=require('vm'),assert=require('assert');
const root=path.resolve(__dirname,'..'),src=fs.readFileSync(path.join(root,'client/fiji-bridge.js'),'utf8');
const base=fs.mkdtempSync(path.join(os.tmpdir(),'paperfig-fiji-'));
let count=0;function test(name,f){f();count++;console.log('PASS '+name);}
function load(platform,arch,home,env,extras){extras=extras||{};const fakeOs=Object.assign({},os,{homedir:()=>home||base});if(extras.tmpdir)fakeOs.tmpdir=()=>extras.tmpdir;const ctx={process:{platform,arch,env:env||{}},Buffer,Promise,setTimeout,clearTimeout,setInterval,clearInterval,window:{localStorage:extras.localStorage,require:m=>m==='os'?fakeOs:(m==='child_process'&&extras.childProcess)?extras.childProcess:require(m)}};ctx.window.window=ctx.window;vm.createContext(ctx);vm.runInContext(src,ctx);return ctx.SciBitmapFiji;}
function touch(p){fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,'');return p;}
try{
test('macOS Apple silicon: nested Fiji/Fiji.app with fiji-macos-arm64 resolves and beats legacy ImageJ-macosx',()=>{
 const dir=path.join(base,'mac1','Fiji');touch(path.join(dir,'Contents/MacOS/ImageJ-macosx'));const exe=touch(path.join(dir,'Fiji.app/Contents/MacOS/fiji-macos-arm64'));
 const F=load('darwin','arm64');assert.equal(F.resolveExecutable(dir),exe);assert.equal(F.resolveExecutable(path.join(dir,'Fiji.app')),exe);
});
test('macOS Intel prefers fiji-macos-x64; legacy ImageJ-macosx bundle still works',()=>{
 const dir=path.join(base,'mac2','Fiji.app');touch(path.join(dir,'Contents/MacOS/fiji-macos-arm64'));const x64=touch(path.join(dir,'Contents/MacOS/fiji-macos-x64'));
 assert.equal(load('darwin','x64').resolveExecutable(dir),x64);
 const old=path.join(base,'mac3','Fiji.app'),legacy=touch(path.join(old,'Contents/MacOS/ImageJ-macosx'));assert.equal(load('darwin','x64').resolveExecutable(old),legacy);
});
test('Windows and Linux folders resolve Jaunch launchers before ImageJ-*',()=>{
 const win=path.join(base,'win','Fiji');touch(path.join(win,'ImageJ-win64.exe'));const wexe=touch(path.join(win,'fiji-windows-x64.exe'));assert.equal(load('win32','x64').resolveExecutable(win),wexe);
 const lin=path.join(base,'lin','Fiji');const lexe=touch(path.join(lin,'fiji-linux-x64'));assert.equal(load('linux','x64').resolveExecutable(lin),lexe);
});
test('Auto-detect finds /Applications-style Fiji folder under the home Applications directory',()=>{
 const home=path.join(base,'home');const exe=touch(path.join(home,'Applications/Fiji/Fiji.app/Contents/MacOS/fiji-macos-arm64'));
 assert.deepEqual(Array.from(load('darwin','arm64',home).detectCandidates()),[exe]);
});
test('Jaunch exe macros use -batch; legacy keeps --console -macro; Jaunch --run is not an exe flag',()=>{
 const F=load('darwin','arm64');
 assert.deepEqual(Array.from(F.launcherArgs('C:\\Fiji\\fiji-windows-x64.exe','macro','m.ijm')),['-batch','m.ijm']);
 assert.deepEqual(Array.from(F.launcherArgs('/A/Fiji.app/Contents/MacOS/fiji-macos-arm64','macro','m.ijm')),['-batch','m.ijm']);
 assert.deepEqual(Array.from(F.launcherArgs('ImageJ-win64.exe','macro','m')),['--headless','--console','-macro','m']);
 assert.deepEqual(Array.from(F.launcherArgs('/A/Fiji.app/Contents/MacOS/ImageJ-macosx','script','s')),['--ij2','--headless','--console','--run','s']);
 assert.throws(()=>F.launcherArgs('/A/Fiji.app/Contents/MacOS/fiji-macos-arm64','script','/t/e.groovy'),/launchSpec/);
 assert(F.isJaunchLauncher('/x/fiji-linux-x64'));assert(!F.isJaunchLauncher('/x/ImageJ-linux64'));assert(!F.isJaunchLauncher('C:\\Fiji\\ImageJ-win64.exe'));
});
test('Success marker is appended to a copy, not wrapped in runMacro()',()=>{
 const F=load('win32','x64');
 const marked=F.macroWithMarker('open("MISSING.tif");\nexit("Macro canceled");\nprint("SCI_RGB_DECODE_OK");\n','SCI_RGB_DECODE_OK','C:\\Temp\\paperfig.marker');
 assert(marked.indexOf('runMacro(')<0);
 assert(marked.indexOf('exit(')<marked.indexOf('File.saveString('));
 assert(marked.indexOf('File.saveString("SCI_RGB_DECODE_OK", "C:/Temp/paperfig.marker");')>=0);
});
test('Windows Jaunch raw service uses bundled java; ImageJ-win64.exe stays on --ij2 --run',()=>{
 const home=path.join(base,'win-app','Fiji.app');
 const jaunch=touch(path.join(home,'fiji-windows-x64.exe'));
 const legacy=touch(path.join(home,'ImageJ-win64.exe'));
 const java64=touch(path.join(home,'java','win64','bin','java.exe'));
 touch(path.join(home,'java','win-arm64','bin','java.exe'));
 fs.mkdirSync(path.join(home,'jars','bio-formats'),{recursive:true});
 fs.mkdirSync(path.join(home,'plugins'),{recursive:true});
 const F=load('win32','x64');
 const script=path.join(home,'engine.groovy');
 const spec=F.launchSpec(jaunch,'script',script);
 assert.equal(spec.command,java64);
 assert.notEqual(spec.command,jaunch);
 assert.notEqual(spec.command,legacy);
 assert.equal(spec.args[0],'-Djava.awt.headless=true');
 const cpAt=spec.args.indexOf('-cp');
 assert(cpAt>0);
 assert(spec.args.includes('-Dimagej.dir='+home)&&spec.args.includes('-Dij.dir='+home));
 assert.deepEqual(spec.args[cpAt+1].split(path.delimiter),[path.join(home,'jars','*'),path.join(home,'jars','bio-formats','*'),path.join(home,'plugins','*')]);
 assert.deepEqual(spec.args.slice(cpAt+2),['org.scijava.launcher.ClassLauncher','net.imagej.Main','--headless','--run',script]);
 assert(!spec.args.includes('-macro')&&!spec.args.includes('--console')&&!spec.args.includes('-batch'));
 const leg=F.launchSpec(legacy,'script',script);
 assert.equal(leg.command,path.resolve(legacy));
 assert.deepEqual(leg.args,['--ij2','--headless','--console','--run',script]);
 const macro=F.launchSpec(jaunch,'macro','m.ijm');
 assert.equal(macro.command,java64,'Jaunch macros start Fiji Java first');
 assert.deepEqual(macro.args.slice(-3),['--headless','-macro','m.ijm']);
 assert.equal(F.findBundledJava(home),java64);
 assert.equal(load('win32','arm64').findBundledJava(home),path.join(home,'java','win-arm64','bin','java.exe'));
});
test('macOS Jaunch root is Contents and prefers the native JDK',()=>{
 const contents=path.join(base,'mac-app','Fiji.app','Contents');
 const exe=touch(path.join(contents,'MacOS','fiji-macos-arm64'));
 const arm=touch(path.join(contents,'java','macos-arm64','bin','java'));
 touch(path.join(contents,'java','macos-x64','bin','java'));
 fs.mkdirSync(path.join(contents,'jars'),{recursive:true});
 const F=load('darwin','arm64');
 assert.equal(F.fijiInstallRoot(exe),contents);
 const spec=F.launchSpec(exe,'script','/tmp/engine.groovy');
 assert.equal(spec.command,arm);
 assert.deepEqual(spec.args.slice(spec.args.indexOf('-cp')+2),['org.scijava.launcher.ClassLauncher','net.imagej.Main','--headless','--run','/tmp/engine.groovy']);
});
}finally{fs.rmSync(base,{recursive:true,force:true});}
console.log('\n'+count+' Fiji launcher checks passed.');

/* 1.3.3: spawned macros. Each launch mode is tried with a marker file; the first mode
 * whose macro writes the marker is remembered per Fiji install. */
(async function(){
 const EventEmitter=require('events');
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'paperfig-fiji-run-'));
 /* Jaunch-only install like Fiji Latest: launcher, bundled Java, jars. */
 const home=path.join(tmp,'Fiji');
 const jaunch=touch(path.join(home,'fiji-windows-x64.exe'));
 const java=touch(path.join(home,'java','win64','zulu21-jdk','bin','java.exe'));
 touch(path.join(home,'jars','app-launcher-2.3.1.jar'));fs.mkdirSync(path.join(home,'plugins'),{recursive:true});
 /* Fiji 2025 stable: both launchers. Old Fiji: ImageJ-win64 only. */
 const both=path.join(tmp,'Fiji.app');
 const bothJaunch=touch(path.join(both,'fiji-windows-x64.exe'));
 const bothLegacy=touch(path.join(both,'ImageJ-win64.exe'));
 touch(path.join(both,'java','win64','zulu8','jre','bin','java.exe'));touch(path.join(both,'jars','app-launcher-2.3.1.jar'));
 const old=path.join(tmp,'Old.app');const oldLegacy=touch(path.join(old,'ImageJ-win64.exe'));fs.mkdirSync(path.join(old,'jars'),{recursive:true});
 const ping=path.join(root,'macros','ping.ijm');
 const pingBefore=fs.readFileSync(ping,'utf8');
 function modeOf(cmd,args){
  const b=path.basename(String(cmd)).toLowerCase();
  if(b==='java.exe')return args.includes('-macro')?'java-macro':(args.includes('-batch')?'java-batch':'java-other');
  if(/^fiji-windows/.test(b))return args.includes('-batch')?'jaunch-batch':'jaunch-headless';
  return args.includes('-macro')?'legacy-macro':'legacy-batch';
 }
 /* opts.works: modes that really run the macro. opts.stderr: text on stderr. */
 function mock(opts){
  opts=opts||{};
  const works=opts.works||['java-macro','java-batch','jaunch-batch','jaunch-headless','legacy-macro','legacy-batch'];
  const calls=[];
  const cp={spawn(cmd,args,o){
   if(cmd==='taskkill'){calls.push({cmd,args,killed:true});return new EventEmitter();}
   const proc=new EventEmitter();proc.stdout=new EventEmitter();proc.stderr=new EventEmitter();proc.pid=4242+calls.length;proc.kill=()=>{proc.killed=true;};
   const mode=modeOf(cmd,args);
   const call={cmd,args:args.slice(),opts:o,mode,stdout:'',wroteMarker:false,code:0,macroText:''};calls.push(call);
   process.nextTick(()=>{
    const macro=(args||[]).filter(a=>typeof a==='string'&&/\.ijm$/i.test(a)).pop();
    let code=0,text='';
    if(macro&&fs.existsSync(macro))text=fs.readFileSync(macro,'utf8');
    call.macroText=text;
    const console_=mode!=='jaunch-batch'&&mode!=='jaunch-headless';
    if(opts.stderr){proc.stderr.emit('data',opts.stderr);}
    if(works.indexOf(mode)!==-1&&text){
     const exitAt=text.search(/\bexit\s*\(/),openAt=text.search(/open\(\s*"MISSING/);
     const saveRe=/File\.saveString\(\s*"((?:\\.|[^"\\])*)"\s*,\s*"((?:\\.|[^"\\])*)"\s*\)/g;
     let m,last=null;while((m=saveRe.exec(text)))last=m;
     const saveAt=last?text.lastIndexOf(last[0]):-1;
     const aborted=(exitAt!==-1&&exitAt<saveAt)||(openAt!==-1&&openAt<saveAt);
     if(console_){
      const prints=[];const pr=/print\(\s*"((?:\\.|[^"\\])*)"\s*\)/g;let pm;
      while((pm=pr.exec(text))&&(exitAt===-1||pm.index<exitAt))prints.push(pm[1]);
      const ex=/exit\(\s*"([^"]*)"\s*\)/.exec(text);if(aborted&&ex)prints.push(ex[1]);
      if(prints.length){call.stdout=prints.join('\n');proc.stdout.emit('data',call.stdout);}
     }
     if(!aborted&&last&&!opts.noMarker){
      const dest=last[2].replace(/\\\\/g,'\\');
      fs.writeFileSync(dest,last[1]);call.wroteMarker=true;call.markerPath=dest;
     }
     if(aborted&&/^legacy/.test(mode))code=1;
     if(text.indexOf('/*force-exit-1*/')!==-1)code=1;
    }
    call.code=code;
    if(opts.linger&&call.wroteMarker)return;
    proc.emit('close',code,null);
   });
   return proc;
  }};
  return {calls,cp};
 }
 function storage(){const s={};return {data:s,getItem:k=>s[k]===undefined?null:s[k],setItem:(k,v)=>{s[k]=String(v);},removeItem:k=>{delete s[k];}};}
 function bridge(opts,store){
  const mocked=mock(opts);const F=load('win32','x64',home,{},{tmpdir:tmp,childProcess:mocked.cp,localStorage:store||storage()});
  return {F,calls:mocked.calls.filter?mocked.calls:mocked.calls,all:mocked.calls};
 }
 const spawned=calls=>calls.filter(c=>!c.killed);
 try{
  {const F=load('win32','x64');
   assert.deepEqual(Array.from(F.macroModes(jaunch)),['java-macro','java-batch','jaunch-batch','jaunch-headless']);
   assert.deepEqual(Array.from(F.macroModes(bothJaunch)),['java-macro','java-batch','jaunch-batch','jaunch-headless','sibling-legacy']);
   assert.deepEqual(Array.from(F.macroModes(oldLegacy)),['legacy-macro','legacy-batch']);
   const s=F.macroSpec(jaunch,'java-macro','C:\\t\\m.ijm');
   assert.equal(s.command,java);
   assert.deepEqual(s.args.slice(s.args.indexOf('-cp')+2),['org.scijava.launcher.ClassLauncher','net.imagej.Main','--headless','-macro','C:\\t\\m.ijm']);
   assert(s.args.includes('-Dimagej.dir='+home)&&s.args.includes('-Djava.awt.headless=true'));
   assert(/--add-opens=java.base\/java.lang=ALL-UNNAMED/.test(s.env.JDK_JAVA_OPTIONS));
   assert.deepEqual(F.macroSpec(jaunch,'java-batch','m.ijm').args.slice(-2),['-batch','m.ijm']);
   assert.deepEqual(Array.from(F.macroSpec(jaunch,'jaunch-batch','m.ijm').args),['-batch','m.ijm']);
   assert.deepEqual(Array.from(F.macroSpec(jaunch,'jaunch-headless','m.ijm').args),['--headless','m.ijm']);
   assert.equal(F.macroSpec(bothJaunch,'sibling-legacy','m.ijm').command,bothLegacy);
   assert.deepEqual(Array.from(F.macroSpec(oldLegacy,'legacy-macro','m.ijm').args),['--headless','--console','-macro','m.ijm']);
   count++;console.log('PASS Mode list: Jaunch tries Fiji Java -macro, Java -batch, launcher -batch, launcher --headless; ImageJ-win64 tries -macro then -batch');}
  {const {F,calls}=bridge();const pinged=await F.testConnection(jaunch,ping);
   assert.equal(pinged.ok,true);assert.equal(pinged.mode,'java-macro');assert.equal(pinged.executable,path.resolve(jaunch));
   assert(pinged.output.indexOf('SCI_BITMAP_PONG')!==-1);
   assert.equal(spawned(calls).length,1);assert.equal(calls[0].cmd,java);assert.equal(calls[0].args[calls[0].args.length-1],'SCI_BITMAP_TEST');
   assert.notEqual(path.resolve(calls[0].args[calls[0].args.length-2]),path.resolve(ping));
   assert(calls[0].macroText.indexOf('File.saveString("SCI_BITMAP_PONG",')>calls[0].macroText.indexOf('print("SCI_BITMAP_PONG")'));
   assert(!fs.existsSync(calls[0].markerPath));assert.equal(fs.readFileSync(ping,'utf8'),pingBefore);
   count++;console.log('PASS Jaunch-only Fiji (Latest): ping runs through Fiji Java --headless -macro with a marker file');}
  {const store=storage();let {F,calls}=bridge({works:['jaunch-headless']},store);
   const ok=path.join(tmp,'decode.ijm');fs.writeFileSync(ok,'setBatchMode(true);\nprint("SCI_RGB_DECODE_OK");\n');
   const r=await F.runMacro(jaunch,ok,null,{timeoutMs:5000,successMarker:'SCI_RGB_DECODE_OK'});
   assert.equal(r.mode,'jaunch-headless');assert(r.stdout.indexOf('SCI_RGB_DECODE_OK')!==-1);
   assert.deepEqual(spawned(calls).map(c=>c.mode),['java-macro','java-macro','java-batch','jaunch-batch','jaunch-headless','jaunch-headless']);
   assert.equal(store.data[Object.keys(store.data)[0]],'jaunch-headless');
   ({F,calls}=bridge({works:['jaunch-headless']},store));
   await F.runMacro(jaunch,ok,null,{timeoutMs:5000,successMarker:'SCI_RGB_DECODE_OK'});
   assert.deepEqual(spawned(calls).map(c=>c.mode),['jaunch-headless'],'the saved mode is used directly next session');
   count++;console.log('PASS A mode that does not run the macro falls through to the next one, and the working mode is saved');}
  {const store=storage();const {F,calls}=bridge({},store);
   const fail=path.join(tmp,'fail-exit.ijm');fs.writeFileSync(fail,'open("MISSING.tif");\nexit("Macro canceled");\nprint("SCI_RGB_DECODE_OK");\n');
   await assert.rejects(()=>F.runMacro(jaunch,fail,null,{timeoutMs:5000,successMarker:'SCI_RGB_DECODE_OK'}),/^Error: Fiji macro did not finish \(no success marker, exit 0\)/);
   assert.deepEqual(spawned(calls).map(c=>c.mode),['java-macro','java-macro'],'one probe confirms the mode; the macro failure is reported');
   assert(calls[0].macroText.indexOf('exit(')<calls[0].macroText.indexOf('File.saveString('));
   await assert.rejects(()=>F.runMacro(jaunch,fail,null,{timeoutMs:5000,successMarker:'SCI_RGB_DECODE_OK'}),/no success marker/);
   assert.equal(spawned(calls).length,3,'a mode verified this session is not probed again');
   count++;console.log('PASS A macro that fails on its own is reported, not retried through every mode');}
  {const {F,calls}=bridge({works:[]});
   await assert.rejects(()=>F.testConnection(jaunch,ping),e=>/^Fiji could not run a PaperFig macro with any launch method \(tried: Fiji Java --headless -macro; Fiji Java -batch; launcher -batch; launcher --headless\)\.\nSupported: Fiji for Windows from July 2023/.test(e.message));
   assert.equal(spawned(calls).length,4);
   count++;console.log('PASS When no mode works, the error lists the modes tried and the supported Fiji range');}
  {const {F,calls}=bridge({works:[],stderr:'Exception in thread "main" java.lang.UnsupportedClassVersionError: net/imagej/Main has been compiled by a more recent version of the Java Runtime (class file version 65.0), this version of the Java Runtime only recognizes class file versions up to 52.0'});
   await assert.rejects(()=>F.testConnection(jaunch,ping),e=>e.message==='This Fiji needs Java 21 or newer, but PaperFig started '+java+'. Point JAVA_HOME at Java 21 or newer, or install Fiji with its bundled Java.');
   assert.equal(spawned(calls).length,1,'no launcher modes after a Java version error');
   count++;console.log('PASS A Java that is too old for this Fiji gets its own error');}
  {const store=storage();let {F,calls}=bridge({works:['java-macro']},store);
   await F.testConnection(jaunch,ping);
   const key=Object.keys(store.data)[0];store.data[key]='jaunch-batch';
   ({F,calls}=bridge({works:['java-macro']},store));
   const ok=path.join(tmp,'ok2.ijm');fs.writeFileSync(ok,'print("SCI_RGB_DECODE_OK");\n');
   const r=await F.runMacro(jaunch,ok,null,{timeoutMs:5000,successMarker:'SCI_RGB_DECODE_OK'});
   assert.equal(r.mode,'java-macro');assert.deepEqual(spawned(calls).map(c=>c.mode),['jaunch-batch','java-macro','java-macro']);
   assert.equal(store.data[key],'java-macro');
   count++;console.log('PASS A saved mode that stopped working (Fiji updated) is probed again');}
  {const {F,calls}=bridge({works:['legacy-macro','legacy-batch']});const pinged=await F.testConnection(oldLegacy,ping);
   assert.equal(pinged.mode,'legacy-macro');
   assert.deepEqual(calls[0].args.slice(0,3),['--headless','--console','-macro']);assert.equal(calls[0].args[4],'SCI_BITMAP_TEST');
   assert(calls[0].stdout.indexOf('SCI_BITMAP_PONG')!==-1);
   count++;console.log('PASS ImageJ-win64 only (Fiji 2023/2024): --headless --console -macro with console output');}
  {const {F,calls}=bridge({works:['legacy-macro']});const fail=path.join(tmp,'legacy-fail.ijm');
   fs.writeFileSync(fail,'exit("nope");\nprint("SCI_RGB_DECODE_OK");\n');
   await assert.rejects(()=>F.runMacro(oldLegacy,fail,null,{timeoutMs:5000,successMarker:'SCI_RGB_DECODE_OK'}),/^Error: Fiji exited with code 1\. nope/);
   assert.equal(path.basename(calls[0].cmd),'ImageJ-win64.exe');
   count++;console.log('PASS Legacy macro that exits is still a failure');}
  {const {F,calls}=bridge({works:['sibling-legacy','legacy-macro']});const pinged=await F.testConnection(bothJaunch,ping);
   assert.equal(pinged.mode,'sibling-legacy');assert.equal(spawned(calls).pop().cmd,bothLegacy);
   count++;console.log('PASS Fiji with both launchers can fall back to ImageJ-win64 next to the Jaunch launcher');}
  {const {F,calls}=bridge({linger:true});const ok=path.join(tmp,'linger.ijm');fs.writeFileSync(ok,'print("SCI_RGB_DECODE_OK");\n');
   const t0=Date.now();const r=await F.runMacro(jaunch,ok,null,{timeoutMs:20000,successMarker:'SCI_RGB_DECODE_OK',lingerMs:200});
   assert(Date.now()-t0<5000);assert.equal(r.code,0);assert(calls.some(c=>c.killed),'the lingering process tree is ended');
   count++;console.log('PASS A Fiji that stays up after writing the marker is ended and the macro counts as done');}
  {const F=load('win32','x64');
   assert.equal(F.outputText('[INFO] Overriding BigStitcher; identifier: command:x; jar: file:/C:/Fiji/jars/BigStitcher-3.0.8.jar\nMacro Error\n','NOTE: Picked up JDK_JAVA_OPTIONS: --add-opens=x\n'),'Macro Error');
   count++;console.log('PASS Plugin override notices and the JDK_JAVA_OPTIONS echo are left out of errors');}
  console.log('\n'+count+' Fiji launcher checks passed.');
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
