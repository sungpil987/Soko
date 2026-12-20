/* Save-format migration is independent of the UI so it can be tested offline. */
(function(root){
  'use strict';
  const defaults=()=>({version:2,current:0,unlockThrough:0,records:{},sessions:{},
    settings:{sound:true,vibration:false,motion:true}});
  function unlocked(data,count){
    let max=Number.isInteger(data.unlockThrough)?data.unlockThrough:0;
    for(const k of Object.keys(data.records||{})){
      const n=Number(k);
      if(Number.isInteger(n)&&n>=0&&n<count&&data.records[k])max=Math.max(max,n+1);
    }
    return Math.max(0,Math.min(count-1,max));
  }
  function restore(raw,levels,capacity=levels.length){
    const fresh=defaults();
    if(!raw||!raw.records||!raw.sessions)return fresh;
    const settings={...fresh.settings,...raw.settings};
    if(raw.version===2){
      const out={...fresh,...raw,settings};
      if(!Number.isInteger(out.current)||out.current<0||out.current>=capacity)out.current=0;
      out.unlockThrough=unlocked(out,capacity);
      return out;
    }
    if(raw.version!==1)return fresh;
    const map=new Map();
    levels.forEach((v,i)=>{if(Number.isInteger(v.legacyIndex))map.set(v.legacyIndex,i);});
    const out={...fresh,settings};
    for(const name of ['records','sessions']){
      for(const [old,value] of Object.entries(raw[name])){
        const n=map.get(Number(old));
        if(n!==undefined)out[name][n]=value;
      }
    }
    out.current=map.get(raw.current)??0;
    // Carry over access to previously unlocked stages after the new ordering.
    let oldOpen=Number.isInteger(raw.current)?raw.current:0;
    for(const k of Object.keys(raw.records)){
      const n=Number(k);
      if(Number.isInteger(n)&&raw.records[k])oldOpen=Math.max(oldOpen,n+1);
    }
    oldOpen=Math.min(47,Math.max(0,oldOpen));
    out.unlockThrough=Math.max(out.current,map.get(oldOpen)??0,unlocked(out,levels.length));
    return out;
  }
  root.DepotProgress={defaults,restore,unlocked};
  if(typeof module!=='undefined'&&module.exports)module.exports=root.DepotProgress;
})(globalThis);
