'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{execFile}=require('node:child_process'),{promisify}=require('node:util');
const run=promisify(execFile);
let building=false;
function compilerCandidates(windir){return ['Framework64','Framework'].map(folder=>path.join(windir,'Microsoft.NET',folder,'v4.0.30319','csc.exe'));}
async function buildClientInstaller({platform=process.platform,windir=process.env.WINDIR||'C:\\Windows',sourceFile=path.join(__dirname,'relay-client-source.json'),compilerRun=run}={}){
  if(platform!=='win32')throw Object.assign(Error('L’installer può essere compilato solo sul PC Windows ospitante.'),{status:501});
  if(building)throw Object.assign(Error('Una compilazione è già in corso. Attendi.'),{status:409});
  const csc=compilerCandidates(windir).find(file=>fs.existsSync(file));if(!csc)throw Object.assign(Error('Compilatore .NET Framework non trovato. È necessario un ambiente Windows con .NET Framework 4.x.'),{status:503});
  building=true;let work;
  try{
    const source=JSON.parse(fs.readFileSync(sourceFile,'utf8'));if(!source||typeof source.source!=='string'||source.source.length>100000)throw Error('Sorgente installer non valida');
    work=fs.mkdtempSync(path.join(os.tmpdir(),'relay-setup-'));const src=path.join(work,'RelaySetup.cs'),exe=path.join(work,'RelaySetup.exe');fs.writeFileSync(src,'\ufeff'+source.source,'utf8');
    const args=['/nologo','/target:winexe','/optimize+','/platform:anycpu','/out:'+exe,'/reference:System.Windows.Forms.dll','/reference:System.Drawing.dll','/reference:System.Core.dll',src];
    try{await compilerRun(csc,args,{windowsHide:true,timeout:45000,maxBuffer:1024*1024,cwd:work});}catch(e){throw Error('Compilazione non riuscita: '+String(e.stdout||e.stderr||e.message).trim().slice(0,500));}
    const binary=fs.readFileSync(exe);if(binary.length<1000||binary.length>8*1024*1024||binary[0]!==0x4d||binary[1]!==0x5a)throw Error('File eseguibile non valido');
    try{await compilerRun(exe,['--self-test'],{windowsHide:true,timeout:10000,cwd:work});}catch{throw Error('Test di avvio dell’installer non superato.');}
    return binary;
  }finally{building=false;if(work)fs.rmSync(work,{recursive:true,force:true});}
}
module.exports={buildClientInstaller,compilerCandidates};
