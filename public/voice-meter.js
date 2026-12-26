'use strict';
/* Local-only voice activity: the audio stream is never recorded or relayed here. */
class SpeechGate {
  constructor({on=0.022,off=0.013,holdMs=280}={}){this.on=on;this.off=off;this.holdMs=holdMs;this.active=false;this.lastVoice=-Infinity;}
  update(samples,now,enabled=true){
    if(!enabled){this.active=false;this.lastVoice=-Infinity;return false;}
    let sum=0;for(let i=0;i<samples.length;i++)sum+=samples[i]*samples[i];
    const rms=samples.length?Math.sqrt(sum/samples.length):0;
    if(rms>=(this.active?this.off:this.on)){this.active=true;this.lastVoice=now;}
    else if(now-this.lastVoice>=this.holdMs)this.active=false;
    return this.active;
  }
}
class VoiceMeter {
  constructor(onChange,isEnabled=()=>true){this.onChange=onChange;this.isEnabled=isEnabled;this.entries=new Map();this.context=null;this.timer=null;}
  open(){
    const Context=typeof window!=='undefined'&&(window.AudioContext||window.webkitAudioContext);
    if(!Context)return false;
    try{if(!this.context||this.context.state==='closed')this.context=new Context();
      if(this.context.state==='suspended')this.context.resume().catch(()=>{});return true;
    }catch{return false;}
  }
  attach(uid,stream){
    this.detach(uid);if(!stream?.getAudioTracks().length||!this.open())return;
    try{const source=this.context.createMediaStreamSource(stream);const analyser=this.context.createAnalyser();analyser.fftSize=1024;source.connect(analyser);
      this.entries.set(uid,{source,analyser,stream,gate:new SpeechGate(),samples:new Float32Array(analyser.fftSize),active:false});
      if(!this.timer)this.timer=setInterval(()=>this.tick(),70);
    }catch(e){console.warn('Indicatore voce non disponibile:',e.message);}
  }
  tick(now=performance.now()){
    for(const [uid,v] of this.entries){const track=v.stream.getAudioTracks()[0];let enabled=!!track&&track.readyState==='live'&&track.enabled&&!track.muted&&this.isEnabled(uid)&&this.context?.state==='running';
      if(enabled){try{v.analyser.getFloatTimeDomainData(v.samples);}catch{enabled=false;}}
      const active=v.gate.update(v.samples,now,enabled);if(active!==v.active){v.active=active;this.onChange(uid,active);}
    }
  }
  reset(uid){const v=this.entries.get(uid);if(v){v.gate.update(v.samples,performance.now(),false);if(v.active){v.active=false;this.onChange(uid,false);}}}
  detach(uid){const v=this.entries.get(uid);if(!v)return;this.entries.delete(uid);try{v.source.disconnect();v.analyser.disconnect();}catch{}this.onChange(uid,false);if(!this.entries.size&&this.timer){clearInterval(this.timer);this.timer=null;}}
  close(){for(const uid of [...this.entries.keys()])this.detach(uid);if(this.context){const old=this.context;this.context=null;old.close().catch(()=>{});}}
}
if(typeof module!=='undefined')module.exports={SpeechGate,VoiceMeter};
