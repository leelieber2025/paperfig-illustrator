'use strict';
/* 1.3.2-1.3.3: Java search for the Jaunch raw service, ASCII macro paths for Java 8 on
 * Chinese Windows, combined Fiji output in errors, retry kills the process tree,
 * and Chinese text for the Fiji launcher errors. */
const fs=require('fs'),path=require('path'),os=require('os'),vm=require('vm'),assert=require('assert'),EventEmitter=require('events');
const root=path.resolve(__dirname,'..');
const src=fs.readFileSync(path.join(root,'client/fiji-bridge.js'),'utf8');
const base=fs.mkdtempSync(path.join(os.tmpdir(),'paperfig-robust-'));
const ZH='\u6d4b\u8bd5';
let count=0;
async function test(name,f){await f();count++;console.log('PASS '+name);}
function load(platform,arch,home,env,extras){extras=extras||{};const fakeOs=Object.assign({},os,{homedir:()=>home||base});if(extras.tmpdir)fakeOs.tmpdir=()=>extras.tmpdir;const ctx={process:{platform,arch,env:env||{}},Buffer,Promise,setTimeout,clearTimeout,setInterval,clearInterval,window:{require:m=>m==='os'?fakeOs:(m==='child_process'&&extras.childProcess)?extras.childProcess:require(m)}};ctx.window.window=ctx.window;vm.createContext(ctx);vm.runInContext(src,ctx);return ctx.SciBitmapFiji;}
function touch(p){fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,'');return p;}
function fijiHome(name,withJava){
 const home=path.join(base,name,'Fiji.app');
 const exe=touch(path.join(home,'fiji-windows-x64.exe'));
 const legacy=touch(path.join(home,'ImageJ-win64.exe'));
 fs.mkdirSync(path.join(home,'jars','bio-formats'),{recursive:true});
 fs.mkdirSync(path.join(home,'plugins'),{recursive:true});
 const java=withJava?touch(path.join(home,'java','win64','zulu8-jdk','jre','bin','java.exe')):'';
 return {home,exe,legacy,java};
}
/* Spawn mock: the legacy launcher prints macro output; Jaunch prints nothing and
 * only the marker file shows success. A macro path that is not ASCII is treated
 * as not found, as both launchers do on Java 8 with a GBK code page. */
function mockSpawn(opts){
 opts=opts||{};
 const calls=[];
 const cp={spawn(cmd,args,o){
  const proc=new EventEmitter();proc.stdout=new EventEmitter();proc.stderr=new EventEmitter();proc.pid=4242;proc.kill=()=>{};
  const call={cmd,args:args.slice(),opts:o};calls.push(call);
  process.nextTick(()=>{
   const macro=args.filter(a=>/\.ijm$/i.test(a)).pop();call.macro=macro;
   const isJaunch=/fiji-windows/.test(path.basename(cmd));
   let code=0;
   if(!/^[\x20-\x7e]*$/.test(macro)){call.badPath=true;code=1;}
   else{
    const text=fs.readFileSync(macro,'utf8');call.macroText=text;
    /* opts.fail: the macro itself fails (it calls exit); the probe macro still runs. */
    const fail=!!opts.fail&&/\bexit\(/.test(text);
    if(fail&&opts.stdout){proc.stdout.emit('data',opts.stdout);}
    if(fail&&opts.stderr){proc.stderr.emit('data',opts.stderr);}
    if(!isJaunch&&!fail){const m=/print\("([^"]*)"\)/.exec(text);if(m)proc.stdout.emit('data',m[1]+'\n');}
    const save=/File\.saveString\("([^"]*)", "([^"]*)"\);\s*$/.exec(text);
    if(save&&!fail){fs.writeFileSync(save[2],save[1]);call.markerPath=save[2];}
    if(fail)code=1;
   }
   proc.emit('close',code,null);
  });
  return proc;
 }};
 return {cp,calls};
}

(async()=>{
try{
await test('Jaunch raw service passes the Fiji -D settings, native lib path and Java 9+ opens',()=>{
 const f=fijiHome('dirs',true);fs.mkdirSync(path.join(f.home,'lib','win64'),{recursive:true});
 const F=load('win32','x64',base,{});
 const spec=F.launchSpec(f.exe,'script','/t/engine.groovy');
 assert.equal(spec.command,f.java);
 for(const k of ['imagej.dir','ij.dir','fiji.dir','plugins.dir','scijava.app.directory'])assert(spec.args.includes('-D'+k+'='+f.home),k);
 assert(spec.args.includes('-Djava.library.path='+path.join(f.home,'lib','win64')));
 assert(spec.args.includes('-Dfiji.executable='+path.resolve(f.exe)));
 assert.equal(spec.args[0],'-Djava.awt.headless=true');
 const cp=spec.args.indexOf('-cp');assert(cp>0);
 assert.deepEqual(spec.args.slice(cp+2),['org.scijava.launcher.ClassLauncher','net.imagej.Main','--headless','--run','/t/engine.groovy']);
 assert(/--add-opens=java.base\/java.lang=ALL-UNNAMED/.test(spec.env.JDK_JAVA_OPTIONS));
 assert(spec.args.every(a=>!/^--add-opens/.test(a)),'Java 8 rejects --add-opens on the command line');
 const kept=load('win32','x64',base,{JDK_JAVA_OPTIONS:'-Dkeep=1'}).launchSpec(f.exe,'script','/t/e.groovy');
 assert(/^-Dkeep=1 --add-opens/.test(kept.env.JDK_JAVA_OPTIONS));
 const leg=F.launchSpec(f.legacy,'script','/t/e.groovy');assert.deepEqual(leg.args,['--ij2','--headless','--console','--run','/t/e.groovy']);assert(!leg.env);
});
await test('No bundled Java: fiji.cfg jvm-dir, then JAVA_HOME, then the cjdk cache, then PATH',()=>{
 const f=fijiHome('nojre',false);
 const cfgJdk=path.join(base,'cfg-jdk');const cfgJava=touch(path.join(cfgJdk,'bin','java.exe'));
 const jh=path.join(base,'jh');const jhJava=touch(path.join(jh,'bin','java.exe'));
 const lad=path.join(base,'lad');const cjdk=touch(path.join(lad,'cjdk','cache','v0','jdks','abc','jdk-21.0.2+13','bin','java.exe'));
 const pathDir=path.join(base,'pathbin');const pathJava=touch(path.join(pathDir,'java.exe'));
 const env={JAVA_HOME:jh,LOCALAPPDATA:lad,PATH:['/nope',pathDir].join(path.delimiter)};
 assert.equal(load('win32','x64',base,env).launchSpec(f.exe,'script','/e').command,jhJava);
 assert.equal(load('win32','x64',base,{LOCALAPPDATA:lad,PATH:pathDir}).launchSpec(f.exe,'script','/e').command,cjdk);
 assert.equal(load('win32','x64',base,{PATH:pathDir}).launchSpec(f.exe,'script','/e').command,pathJava);
 touch(path.join(f.home,'config','jaunch','fiji.cfg'));fs.writeFileSync(path.join(f.home,'config','jaunch','fiji.cfg'),'jvm.dir='+cfgJdk+'\n');
 assert.equal(load('win32','x64',base,env).launchSpec(f.exe,'script','/e').command,cfgJava);
 fs.unlinkSync(path.join(f.home,'config','jaunch','fiji.cfg'));
 const F=load('win32','x64',base,{JAVA_HOME:path.join(base,'missing-jdk'),PATH:'/nope'});
 assert.throws(()=>F.launchSpec(f.exe,'script','/e'),e=>/^No Java was found for Fiji\. Checked: /.test(e.message)&&e.message.indexOf(path.join(f.home,'java'))!==-1&&e.message.indexOf('missing-jdk')!==-1&&/PATH\. Install Fiji with its bundled Java, or set JAVA_HOME\.$/.test(e.message));
 const g=fijiHome('withjre',true);
 assert.equal(load('win32','x64',base,env).launchSpec(g.exe,'script','/e').command,g.java,'bundled Java still wins over JAVA_HOME');
});
await test('ijString keeps ASCII as a literal and writes other characters with fromCharCode',()=>{
 const F=load('win32','x64');
 assert.equal(F.ijString('C:/Temp/a.marker'),'"C:/Temp/a.marker"');
 assert.equal(F.ijString('a"b\\c'),'"a\\"b\\\\c"');
 assert.equal(F.ijString('C:/Users/'+ZH+'/x'),'"C:/Users/" + fromCharCode(27979,35797) + "/x"');
 assert.equal(F.ijString(''),'""');
 const marked=F.macroWithMarker('print("x");','SCI_BITMAP_PONG','C:\\Users\\'+ZH+'\\m.marker');
 assert(marked.indexOf(ZH)===-1);assert(/^[\x00-\x7e]*$/.test(marked));
 assert(marked.indexOf('File.saveString("SCI_BITMAP_PONG", "C:/Users/" + fromCharCode(27979,35797) + "/m.marker");')!==-1);
});
await test('Chinese temp folder: macro copy and marker go to an ASCII folder for both launchers',async()=>{
 const f=fijiHome('zh',true);
 const zhTmp=path.join(base,'Temp'+ZH);fs.mkdirSync(zhTmp,{recursive:true});
 const pd=path.join(base,'ProgramData');
 const zhMacroDir=path.join(base,'ext'+ZH);fs.mkdirSync(zhMacroDir,{recursive:true});
 const ping=path.join(zhMacroDir,'ping.ijm');fs.writeFileSync(ping,'print("SCI_BITMAP_PONG");\n');
 let m=mockSpawn();let F=load('win32','x64',base,{ProgramData:pd},{tmpdir:zhTmp,childProcess:m.cp});
 const asciiRoot=F.asciiWorkRoot();assert.equal(asciiRoot,path.join(pd,'PaperFig','tmp'));
 let r=await F.testConnection(f.exe,ping);assert.equal(r.ok,true);
 assert(m.calls[0].macro.indexOf(asciiRoot)===0&&m.calls[0].markerPath.indexOf(asciiRoot)===0);
 assert.deepEqual(fs.readdirSync(asciiRoot),[],'copy and marker are removed');
 m=mockSpawn();F=load('win32','x64',base,{ProgramData:pd},{tmpdir:zhTmp,childProcess:m.cp});
 r=await F.testConnection(f.legacy,ping);assert.equal(r.ok,true);
 assert.deepEqual(m.calls[0].args.slice(0,3),['--headless','--console','-macro']);
 assert(m.calls[0].args[3].indexOf(asciiRoot)===0);assert.equal(m.calls[0].macroText.indexOf('print("SCI_BITMAP_PONG");\nFile.saveString("SCI_BITMAP_PONG", '),0);
 assert.equal(fs.readFileSync(ping,'utf8'),'print("SCI_BITMAP_PONG");\n');
 m=mockSpawn();F=load('win32','x64',base,{},{tmpdir:base,childProcess:m.cp});
 assert.equal(F.asciiWorkRoot(),base,'an ASCII temp folder is used as is');
 const asciiPing=path.join(base,'ping.ijm');fs.writeFileSync(asciiPing,'print("SCI_BITMAP_PONG");\n');
 await F.testConnection(f.legacy,asciiPing);assert.equal(path.dirname(m.calls[0].args[3]),base,'the marker copy stays in the ASCII temp folder');
});
await test('Fiji errors keep stdout and stderr together',async()=>{
 const f=fijiHome('out',true);
 const mac=path.join(base,'fail.ijm');fs.writeFileSync(mac,'exit("bad");\n');
 let m=mockSpawn({fail:true,stdout:'Macro Error: Requires one RGB8 image\n',stderr:'WARNING: java warning\n'});
 let F=load('win32','x64',base,{},{tmpdir:base,childProcess:m.cp});
 await assert.rejects(()=>F.runMacro(f.legacy,mac,null,{timeoutMs:5000,successMarker:'SCI_RGB_DECODE_OK'}),e=>e.message==='Fiji exited with code 1. Macro Error: Requires one RGB8 image\nWARNING: java warning');
 m=mockSpawn({fail:true,stdout:'Requires one RGB8 image',stderr:'  '});
 F=load('win32','x64',base,{},{tmpdir:base,childProcess:m.cp});
 await assert.rejects(()=>F.runMacro(f.exe,mac,null,{timeoutMs:5000,successMarker:'SCI_RGB_DECODE_OK'}),e=>e.message==='Fiji macro did not finish (no success marker, exit 1). Requires one RGB8 image');
 assert.equal(F.outputText('',''),'');assert.equal(F.outputText(' a ','\nb\n'),'a\nb');
});
await test('Raw service: ASCII inbox, Java options in the environment, and retry ends the process tree',async()=>{
 const f=fijiHome('raw',true);
 const zhTmp=path.join(base,'RawTemp'+ZH);fs.mkdirSync(zhTmp,{recursive:true});
 const pd=path.join(base,'PD2');
 const fakeOs=Object.assign({},os,{tmpdir:()=>zhTmp});
 const spawned=[],killed=[];
 const cp={spawn(cmd,args,o){
  if(cmd==='taskkill'){killed.push(args.slice());return new EventEmitter();}
  const proc=new EventEmitter();proc.stdout=new EventEmitter();proc.stderr=new EventEmitter();proc.pid=700+spawned.length;proc.kill=()=>{proc.plainKill=true;};
  spawned.push({cmd,args:args.slice(),opts:o,proc});
  fs.writeFileSync(path.join(o.cwd,'stopping'),'1');
  return proc;
 }};
 const F=load('win32','x64',base,{ProgramData:pd},{tmpdir:zhTmp,childProcess:cp});
 const ctx={console,setTimeout,clearTimeout,Uint8Array,Uint16Array,Promise,Date,JSON,process:{platform:'win32',env:{}},window:{require:m=>m==='child_process'?cp:m==='os'?fakeOs:require(m),SciScientific:require('../client/scientific-core'),SciBitmapFiji:F}};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(root,'client/raw-bridge.js'),'utf8'),ctx);
 const b=ctx.window.SciRawBridge.create(root,()=>f.exe);
 const srcFile=path.join(base,'s.czi');fs.writeFileSync(srcFile,'x');
 await assert.rejects(()=>b.load(srcFile,{}),/Fiji service restarted during request/);
 assert.equal(spawned.length,2);
 assert.equal(spawned[0].cmd,f.java);
 assert(spawned[0].opts.cwd.indexOf(path.join(pd,'PaperFig','tmp'))===0,'inbox is under the ASCII folder');
 assert.equal(spawned[0].opts.env.PAPERFIG_INBOX,spawned[0].opts.cwd);
 assert(/--add-opens/.test(spawned[0].opts.env.JDK_JAVA_OPTIONS));
 assert(spawned[0].args.includes('-Dimagej.dir='+f.home));
 assert.deepEqual(killed[0],['/PID','700','/T','/F']);
 assert(!spawned[0].proc.plainKill,'retry no longer calls proc.kill() on the launcher only');
 b.stop(true);
});
await test('Raw service with a Java too old for this Fiji reports which Java to use, without retrying',async()=>{
 const f=fijiHome('rawold',true);
 fs.mkdirSync(path.join(f.home,'config','jaunch'),{recursive:true});
 fs.writeFileSync(path.join(f.home,'config','jaunch','fiji.toml'),"jvm.config = ['-Dscijava.app.java-version-recommended=21.0.13.0.3']\n");
 const spawned=[];
 const cp={spawn(cmd,args,o){
  if(cmd==='taskkill')return new EventEmitter();
  const proc=new EventEmitter();proc.stdout=new EventEmitter();proc.stderr=new EventEmitter();proc.pid=900+spawned.length;proc.kill=()=>{};
  spawned.push(cmd);
  setTimeout(()=>{proc.stderr.emit('data','Error: LinkageError occurred while loading main class org.scijava.launcher.ClassLauncher\n\tjava.lang.UnsupportedClassVersionError: org/scijava/launcher/ClassLauncher has been compiled by a more recent version of the Java Runtime (class file version 55.0), this version of the Java Runtime only recognizes class file versions up to 52.0\n');proc.emit('close',1,null);},20);
  return proc;
 }};
 const F=load('win32','x64',base,{},{tmpdir:base,childProcess:cp});
 const ctx={console,setTimeout,clearTimeout,Uint8Array,Uint16Array,Promise,Date,JSON,process:{platform:'win32',env:{}},window:{require:m=>m==='child_process'?cp:require(m),SciScientific:require('../client/scientific-core'),SciBitmapFiji:F}};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(root,'client/raw-bridge.js'),'utf8'),ctx);
 const b=ctx.window.SciRawBridge.create(root,()=>f.exe);
 const srcFile=path.join(base,'old.czi');fs.writeFileSync(srcFile,'x');
 await assert.rejects(()=>b.load(srcFile,{}),e=>e.message==='This Fiji needs Java 21 or newer, but PaperFig started '+f.java+'. Point JAVA_HOME at Java 21 or newer, or install Fiji with its bundled Java.');
 assert.equal(spawned.length,1,'no retry');
 b.stop(true);
});
await test('Chinese UI translates the Fiji launcher errors',()=>{
 const store={paperfig_ui_lang:'zh'};
 const doc={readyState:'complete',addEventListener(){},querySelectorAll(){return [];},querySelector(){return null;},getElementById(){return null;},documentElement:{setAttribute(){},lang:''}};
 const ctx={console,document:doc,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>{store[k]=v;}}};ctx.window=ctx;
 vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(root,'client/i18n.js'),'utf8'),ctx);
 const L=ctx.PaperFigI18n.localizeError;
 assert.equal(L('Fiji macro did not finish (no success marker, exit 0). Requires one RGB8 image\nWARNING: x'),'Fiji \u5b8f\u6ca1\u6709\u5b8c\u6210\uff08\u6ca1\u6709\u6210\u529f\u6807\u8bb0\uff0c\u9000\u51fa\u7801 0\uff09\u3002Requires one RGB8 image\nWARNING: x');
 assert.equal(L('Fiji jars folder was not found for C:\\Fiji.app\\fiji-windows-x64.exe.'),'\u6ca1\u6709\u627e\u5230 C:\\Fiji.app\\fiji-windows-x64.exe \u5bf9\u5e94\u7684 Fiji jars \u6587\u4ef6\u5939\u3002');
 const java=L('No Java was found for Fiji. Checked: C:\\Fiji.app\\java; PATH. Install Fiji with its bundled Java, or set JAVA_HOME.');
 assert(/^\u6ca1\u6709\u627e\u5230 Fiji \u53ef\u7528\u7684 Java\u3002\u5df2\u68c0\u67e5\uff1aC:\\Fiji\.app\\java; PATH\u3002/.test(java),java);
 assert(/^Fiji \u4ee5\u4ee3\u7801 1 \u9000\u51fa\u3002line1\nline2$/.test(L('Fiji exited with code 1. line1\nline2')),'multi-line Fiji output is still translated');
 assert(/^Fiji \u670d\u52a1\u5df2\u9000\u51fa\uff1aa\nb$/.test(L('Fiji service exited: a\nb')));
 const none=L('Fiji could not run a PaperFig macro with any launch method (tried: Fiji Java --headless -macro; launcher -batch).\nSupported: Fiji for Windows from July 2023 onward: x.\nlauncher -batch - exit 0');
 assert(/^Fiji \u7528\u6240\u6709\u542f\u52a8\u65b9\u5f0f\u90fd\u6ca1\u80fd\u8fd0\u884c PaperFig \u5b8f\uff08\u5df2\u8bd5\uff1aFiji Java --headless -macro; launcher -batch\uff09\u3002\n\u652f\u6301\u8303\u56f4\uff1a2023 \u5e74 7 \u6708/.test(none),none);
 assert(/\nlauncher -batch - exit 0$/.test(none));
 const old=L('This Fiji needs Java 21 or newer, but PaperFig started C:\\jdk8\\bin\\java.exe. Point JAVA_HOME at Java 21 or newer, or install Fiji with its bundled Java.');
 assert.equal(old,'\u8fd9\u4e2a Fiji \u9700\u8981 Java 21 \u6216\u66f4\u9ad8\u7248\u672c\uff0c\u4f46 PaperFig \u542f\u52a8\u7684\u662f C:\\jdk8\\bin\\java.exe\u3002\u8bf7\u628a JAVA_HOME \u6307\u5411 Java 21 \u6216\u66f4\u9ad8\u7248\u672c\uff0c\u6216\u5b89\u88c5\u81ea\u5e26 Java \u7684 Fiji\u3002');
});
console.log('\n'+count+' Fiji robustness checks passed.');
}catch(e){console.error(e);process.exitCode=1;}
finally{fs.rmSync(base,{recursive:true,force:true});}
})();
