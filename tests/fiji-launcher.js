'use strict';
/* 1.2.9: Fiji Jaunch launchers (fiji-<os>-<arch>) and nested macOS bundles. */
const fs=require('fs'),path=require('path'),os=require('os'),vm=require('vm'),assert=require('assert');
const root=path.resolve(__dirname,'..'),src=fs.readFileSync(path.join(root,'client/fiji-bridge.js'),'utf8');
const base=fs.mkdtempSync(path.join(os.tmpdir(),'paperfig-fiji-'));
let count=0;function test(name,f){f();count++;console.log('PASS '+name);}
function load(platform,arch,home,env,extras){extras=extras||{};const fakeOs=Object.assign({},os,{homedir:()=>home||base});if(extras.tmpdir)fakeOs.tmpdir=()=>extras.tmpdir;const ctx={process:{platform,arch,env:env||{}},Buffer,Promise,setTimeout,clearTimeout,window:{require:m=>m==='os'?fakeOs:(m==='child_process'&&extras.childProcess)?extras.childProcess:require(m)}};ctx.window.window=ctx.window;vm.createContext(ctx);vm.runInContext(src,ctx);return ctx.SciBitmapFiji;}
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
test('Jaunch macros omit -macro; legacy keeps --console -macro; Jaunch --run is not an exe flag',()=>{
 const F=load('darwin','arm64');
 assert.deepEqual(Array.from(F.launcherArgs('C:\\Fiji\\fiji-windows-x64.exe','macro','m.ijm')),['--headless','m.ijm']);
 assert.deepEqual(Array.from(F.launcherArgs('/A/Fiji.app/Contents/MacOS/fiji-macos-arm64','macro','m.ijm')),['--headless','m.ijm']);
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
 assert.deepEqual(spec.args.slice(cpAt+2),['org.scijava.launcher.ClassLauncher','net.imagej.Main','--ij2','--headless','--run',script]);
 assert(!spec.args.includes('-macro')&&!spec.args.includes('--console')&&!spec.args.includes('-batch'));
 const leg=F.launchSpec(legacy,'script',script);
 assert.equal(leg.command,path.resolve(legacy));
 assert.deepEqual(leg.args,['--ij2','--headless','--console','--run',script]);
 const macro=F.launchSpec(jaunch,'macro','m.ijm');
 assert.equal(macro.command,path.resolve(jaunch));
 assert.deepEqual(macro.args,['--headless','m.ijm']);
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
 assert.deepEqual(spec.args.slice(spec.args.indexOf('-cp')+2),['org.scijava.launcher.ClassLauncher','net.imagej.Main','--ij2','--headless','--run','/tmp/engine.groovy']);
});
}finally{fs.rmSync(base,{recursive:true,force:true});}
console.log('\n'+count+' Fiji launcher checks passed.');

/* Spawned macros: Jaunch has empty pipes and exits 0 on failure. The marker file is the signal. */
(async function(){
 const EventEmitter=require('events');
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'paperfig-fiji-run-'));
 const home=path.join(tmp,'Fiji.app');
 const jaunch=touch(path.join(home,'fiji-windows-x64.exe'));
 const legacy=touch(path.join(home,'ImageJ-win64.exe'));
 const ping=path.join(root,'macros','ping.ijm');
 const pingBefore=fs.readFileSync(ping,'utf8');
 function mock(){
  const calls=[];
  const cp={spawn(cmd,args,opts){
   const proc=new EventEmitter();proc.stdout=new EventEmitter();proc.stderr=new EventEmitter();proc.pid=4242;proc.kill=()=>{proc.killed=true;};
   const call={cmd,args:args.slice(),opts,stdout:'',wroteMarker:false,code:0,macroText:''};calls.push(call);
   process.nextTick(()=>{
    const macro=(args||[]).filter(a=>typeof a==='string'&&/\.ijm$/i.test(a)).pop();
    let code=0,text='';
    if(macro&&fs.existsSync(macro)){
     text=fs.readFileSync(macro,'utf8');call.macroText=text;
     const exitAt=text.search(/\bexit\s*\(/),openAt=text.search(/open\(\s*"MISSING/);
     const saveRe=/File\.saveString\(\s*"((?:\\.|[^"\\])*)"\s*,\s*"((?:\\.|[^"\\])*)"\s*\)/g;
     let m,last=null;while((m=saveRe.exec(text)))last=m;
     const saveAt=last?text.lastIndexOf(last[0]):-1;
     const aborted=(exitAt!==-1&&(saveAt===-1||exitAt<saveAt))||(openAt!==-1&&(saveAt===-1||openAt<saveAt));
     const isJaunch=/fiji-(windows|macos|linux)/i.test(path.basename(String(cmd)));
     if(text.indexOf('/*emit-stdout*/')!==-1){call.stdout='SCI_RGB_DECODE_OK';proc.stdout.emit('data',call.stdout+'\n');}
     if(!isJaunch){
      const prints=[];const pr=/print\(\s*"((?:\\.|[^"\\])*)"\s*\)/g;let pm;
      while((pm=pr.exec(text)))prints.push(pm[1].replace(/\\"/g,'"').replace(/\\\\/g,'\\'));
      if(!aborted&&prints.length){call.stdout=prints.join('\n');proc.stdout.emit('data',call.stdout);}
     }
     if(!aborted&&last){
      const marker=last[1].replace(/\\"/g,'"').replace(/\\\\/g,'\\');
      const dest=last[2].replace(/\\"/g,'"').replace(/\\\\/g,'\\');
      fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,marker);
      call.wroteMarker=true;call.markerPath=dest;
     }
     if(text.indexOf('/*force-exit-1*/')!==-1)code=1;
     else if(aborted&&!isJaunch)code=1;
     else code=0;
    }
    call.code=code;proc.emit('close',code,null);
   });
   return proc;
  }};
  return {calls,cp};
 }
 function bridge(){const mocked=mock();const F=load('win32','x64',home,{},{tmpdir:tmp,childProcess:mocked.cp});return {F,calls:mocked.calls};}
 try{
  {const {F,calls}=bridge();const pinged=await F.testConnection(jaunch,ping);
   assert.equal(pinged.ok,true);assert.equal(pinged.executable,path.resolve(jaunch));
   assert(pinged.output.indexOf('SCI_BITMAP_PONG')!==-1);
   assert.equal(path.basename(calls[0].cmd),'fiji-windows-x64.exe');
   assert.equal(calls[0].stdout,'');assert.equal(calls[0].wroteMarker,true);assert.equal(calls[0].code,0);
   assert.equal(calls[0].args[0],'--headless');assert.ok(calls[0].args[1].endsWith('.ijm'));
   assert.notEqual(path.resolve(calls[0].args[1]),path.resolve(ping));
   assert.equal(calls[0].args[2],'SCI_BITMAP_TEST');
   assert(!calls[0].args.includes('-macro')&&!calls[0].args.includes('--console'));
   assert(calls[0].macroText.indexOf('print("SCI_BITMAP_PONG")')>=0);
   assert(calls[0].macroText.indexOf('runMacro(')<0);
   assert(calls[0].macroText.indexOf('File.saveString("SCI_BITMAP_PONG",')>calls[0].macroText.indexOf('print("SCI_BITMAP_PONG")'));
   assert(!fs.existsSync(calls[0].markerPath));
   assert.equal(fs.readFileSync(ping,'utf8'),pingBefore);
   count++;console.log('PASS Jaunch ping uses --headless <macro> <argument> and a marker file, not stdout');}
  {const {F,calls}=bridge();const pinged=await F.testConnection(legacy,ping);
   assert.equal(pinged.ok,true);assert.equal(pinged.executable,path.resolve(legacy));
   assert.equal(path.basename(calls[0].cmd),'ImageJ-win64.exe');
   assert.deepEqual(calls[0].args.slice(0,4),['--headless','--console','-macro',path.resolve(ping)]);
   assert.equal(calls[0].args[4],'SCI_BITMAP_TEST');
   assert(calls[0].stdout.indexOf('SCI_BITMAP_PONG')!==-1);assert.equal(calls[0].wroteMarker,false);
   assert.equal(calls[0].macroText,pingBefore);
   count++;console.log('PASS Legacy ImageJ-win64.exe ping keeps --console -macro and reads stdout');}
  {const {F,calls}=bridge();const fail=path.join(tmp,'fail-exit.ijm');
   fs.writeFileSync(fail,'open("MISSING.tif");\nexit("Macro canceled");\nprint("SCI_RGB_DECODE_OK");\n');
   await assert.rejects(()=>F.runMacro(jaunch,fail,null,{timeoutMs:5000,successMarker:'SCI_RGB_DECODE_OK'}),/no success marker/);
   assert.equal(calls[0].code,0);assert.equal(calls[0].wroteMarker,false);assert.equal(calls[0].stdout,'');
   assert(calls[0].macroText.indexOf('SCI_RGB_DECODE_OK')!==-1);
   assert(calls[0].macroText.indexOf('exit(')<calls[0].macroText.indexOf('File.saveString('));
   assert.equal(path.basename(calls[0].cmd),'fiji-windows-x64.exe');
   count++;console.log('PASS Jaunch exit 0 is not success when the macro calls exit()');}
  {const {F,calls}=bridge();const fail=path.join(tmp,'fail-open.ijm');
   fs.writeFileSync(fail,'open("MISSING.tif");\nprint("SCI_RGB_DECODE_OK");\n');
   await assert.rejects(()=>F.testConnection(jaunch,fail),/no success marker|ping response/);
   assert.equal(calls[0].code,0);assert.equal(calls[0].wroteMarker,false);assert.equal(calls[0].stdout,'');
   count++;console.log('PASS Jaunch exit 0 is not success when open() fails before the marker');}
  {const {F,calls}=bridge();const fail=path.join(tmp,'fail-stdout.ijm');
   fs.writeFileSync(fail,'exit("Macro canceled");\nprint("SCI_RGB_DECODE_OK");\n/*emit-stdout*/\n');
   await assert.rejects(()=>F.runMacro(jaunch,fail,null,{timeoutMs:5000,successMarker:'SCI_RGB_DECODE_OK'}),/no success marker/);
   assert.equal(calls[0].code,0);assert.equal(calls[0].wroteMarker,false);
   assert(calls[0].stdout.indexOf('SCI_RGB_DECODE_OK')!==-1);
   count++;console.log('PASS Jaunch stdout marker is not success when the marker file was not written');}
  {const {F,calls}=bridge();const ok=path.join(tmp,'decode.ijm');
   fs.writeFileSync(ok,'setBatchMode(true);\nprint("SCI_RGB_DECODE_OK");\n/*force-exit-1*/\n');
   const result=await F.runMacro(jaunch,ok,null,{timeoutMs:5000,successMarker:'SCI_RGB_DECODE_OK'});
   assert.equal(result.code,1);assert(result.stdout.indexOf('SCI_RGB_DECODE_OK')!==-1);
   assert.equal(calls[0].stdout,'');assert.equal(calls[0].wroteMarker,true);
   assert.equal(path.basename(calls[0].cmd),'fiji-windows-x64.exe');
   count++;console.log('PASS Jaunch marker file counts as success even when the process exits 1');}
  {const {F,calls}=bridge();const fail=path.join(tmp,'legacy-fail.ijm');
   fs.writeFileSync(fail,'exit("nope");\nprint("SCI_RGB_DECODE_OK");\n');
   await assert.rejects(()=>F.runMacro(legacy,fail,null,{timeoutMs:5000,successMarker:'SCI_RGB_DECODE_OK'}),/exited with code 1/);
   assert.equal(calls[0].wroteMarker,false);assert.equal(path.basename(calls[0].cmd),'ImageJ-win64.exe');
   assert(calls[0].args.includes('-macro')&&calls[0].args.includes('--console'));
   count++;console.log('PASS Legacy macro that exits is still a failure');}
  console.log('\n'+count+' Fiji launcher checks passed.');
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
