'use strict';const fs=require('fs'),path=require('path'),os=require('os'),vm=require('vm'),assert=require('assert'),EventEmitter=require('events');const base=fs.mkdtempSync(path.join(os.tmpdir(),'sci-service-test-'));let spawns=0,requests=0;const timers=[];
const cp={spawn(exe,args,opts){spawns++;assert(args.includes('--run'));assert.equal(args.includes('--ij2'),!/fiji-macos/.test(exe));assert(!args.includes('-macro'));const proc=new EventEmitter();proc.stdout=new EventEmitter();proc.stderr=new EventEmitter();proc.kill=()=>{clearInterval(timer);proc.emit('close',0);};let timer=setInterval(()=>{if(fs.existsSync(path.join(opts.cwd,'shutdown'))){proc.kill();return;}for(const name of fs.readdirSync(opts.cwd).filter(n=>n.endsWith('.request.json'))){const request=path.join(opts.cwd,name),r=JSON.parse(fs.readFileSync(request)),f=path.join(path.dirname(r.output),'channel-0.raw');requests++;const b=Buffer.alloc(4);b.writeUInt16LE(100,0);b.writeUInt16LE(65535,2);fs.writeFileSync(f,b);fs.writeFileSync(r.output,JSON.stringify({ok:true,width:2,height:1,bits:16,names:['C1'],files:[f],physical:{x:0.5,y:0.5},series:0,z:0,t:0,sizeZ:1,sizeT:1,seriesCount:1}));fs.writeFileSync(path.join(opts.cwd,name.replace('.request.json','.response.json')),JSON.stringify({ok:true}));fs.unlinkSync(request);}},10);timers.push(timer);return proc;}};
const root=path.resolve(__dirname,'..'),context={console,setTimeout,clearTimeout,Uint8Array,Uint16Array,Promise,Date,JSON,window:{require:m=>m==='child_process'?cp:m==='os'?{tmpdir:()=>base}:require(m),SciScientific:require('../client/scientific-core'),SciBitmapFiji:{resolveExecutable:p=>p}}};vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(root,'client/raw-bridge.js'),'utf8'),context);const file=path.join(base,'source.czi');fs.writeFileSync(file,'protocol mock');const bridge=context.window.SciRawBridge.create(root,()=>'/mock/Fiji');
(async()=>{const result=await Promise.all([bridge.load(file,{series:0,z:0,t:0}),bridge.load(file,{series:0,z:0,t:0})]);assert.equal(spawns,1);assert.equal(requests,2);assert.equal(result[0].planes[0][1],65535);assert.equal(result[1].histograms[0][100],1);console.log('PASS Raw inbox queues two jobs through one persistent process and decodes uint16 planes');bridge.stop();await new Promise(r=>setTimeout(r,50));assert.equal(bridge.status(),'stopped');console.log('PASS Raw service shuts down via inbox signal');timers.forEach(clearInterval);fs.rmSync(base,{recursive:true,force:true});})().catch(e=>{console.error(e);timers.forEach(clearInterval);fs.rmSync(base,{recursive:true,force:true});process.exitCode=1;});
/* 1.3.1: Jaunch raw service is bundled Java + ClassLauncher. Legacy ImageJ-win64.exe keeps --ij2 --console --run. */
(function(){
 const jtmp=fs.mkdtempSync(path.join(os.tmpdir(),'sci-jaunch-test-'));
 const home=path.join(jtmp,'Fiji.app');
 function touch(p){fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,'');return p;}
 const jaunch=touch(path.join(home,'fiji-windows-x64.exe'));
 const legacy=touch(path.join(home,'ImageJ-win64.exe'));
 const javaBin=touch(path.join(home,'java','win64','bin','java.exe'));
 fs.mkdirSync(path.join(home,'jars','bio-formats'),{recursive:true});
 fs.mkdirSync(path.join(home,'plugins'),{recursive:true});
 const F=(()=>{const ctx={process:{platform:'win32',arch:'x64',env:{}},window:{require}};ctx.window.window=ctx.window;vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(root,'client/fiji-bridge.js'),'utf8'),ctx);return ctx.SciBitmapFiji;})();
 const bridgeSrc=fs.readFileSync(path.join(root,'client/raw-bridge.js'),'utf8');
 function boot(exe){
  const seen=[];
  const ctx={console,setTimeout,clearTimeout,Uint8Array,Uint16Array,Promise,Date,JSON,window:{require:m=>m==='child_process'?{spawn(command,args,opts){seen.push({command,args,env:opts&&opts.env});throw new Error('stop');}}:m==='os'?{tmpdir:()=>jtmp}:require(m),SciScientific:require('../client/scientific-core'),SciBitmapFiji:{resolveExecutable:()=>exe,launchSpec:F.launchSpec}}};
  vm.createContext(ctx);vm.runInContext(bridgeSrc,ctx);
  const b=ctx.window.SciRawBridge.create(root,()=>exe);
  const f=path.join(jtmp,'source-'+path.basename(exe)+'.czi');fs.writeFileSync(f,'x');
  return b.load(f,{series:0,z:0,t:0}).catch(()=>{}).then(()=>{try{b.stop();}catch(e){}return seen;});
 }
 boot(jaunch).then(seen=>{
  assert(seen.length>=1,'Jaunch spawn expected');
  assert.equal(seen[0].command,javaBin);
  assert.notEqual(seen[0].command,jaunch);
  assert.equal(seen[0].args[0],'-Djava.awt.headless=true');
  assert(seen[0].args.some(a=>/^-Dimagej\.dir=/.test(a)));
  assert.deepEqual(seen[0].args.slice(seen[0].args.indexOf('-cp')+2),['org.scijava.launcher.ClassLauncher','net.imagej.Main','--ij2','--headless','--run',seen[0].args[seen[0].args.length-1]]);
  assert(!seen[0].args.includes('-macro')&&!seen[0].args.includes('--console')&&!seen[0].args.includes('-batch'));
  assert.ok(String(seen[0].args[seen[0].args.indexOf('--run')+1]).endsWith('engine.groovy'));
  assert.ok(seen[0].env.PAPERFIG_INBOX);
  console.log('PASS Jaunch raw service starts bundled Java with ClassLauncher --ij2 --headless --run');
  return boot(legacy);
 }).then(seen=>{
  assert(seen.length>=1,'legacy spawn expected');
  assert.equal(seen[0].command,legacy);
  assert.deepEqual(seen[0].args.slice(0,4),['--ij2','--headless','--console','--run']);
  assert.ok(String(seen[0].args[4]).endsWith('engine.groovy'));
  assert.ok(seen[0].env.PAPERFIG_INBOX);
  console.log('PASS Legacy ImageJ-win64.exe raw service keeps --ij2 --headless --console --run');
 }).catch(e=>{console.error(e);process.exitCode=1;}).then(()=>{fs.rmSync(jtmp,{recursive:true,force:true});});
})();
