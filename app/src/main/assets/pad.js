/* Single-owner directional input. A newer press supersedes an older pointer. */
(function(root){
  'use strict';
  class DirectionPad {
    constructor({emit,mark,discard},clock=globalThis){
      this.emit=emit;this.mark=mark;this.discard=discard;this.clock=clock;
      this.owner=null;this.timer=null;
    }
    clearTimer(){
      if(this.timer!==null){this.clock.clearTimeout(this.timer);this.timer=null;}
    }
    press(id,dir){
      if(!Number.isInteger(dir)||dir<0||dir>3)return;
      this.cancel();
      this.owner={id,dir};this.mark(dir);this.emit(dir,false);
      const owner=this.owner;
      const repeat=()=>{
        if(this.owner!==owner)return;
        this.emit(dir,true);
        if(this.owner===owner)this.timer=this.clock.setTimeout(repeat,135);
      };
      if(this.owner===owner)this.timer=this.clock.setTimeout(repeat,330);
    }
    slide(id,dir){
      if(!this.owner||this.owner.id!==id||this.owner.dir===dir)return;
      this.press(id,dir);
    }
    release(id){
      if(!this.owner||this.owner.id!==id)return;
      this.clearTimer();this.owner=null;this.mark(null);
      // An explicit tap already accepted during an animation may finish once.
    }
    cancel(id){
      if(id!==undefined&&(!this.owner||this.owner.id!==id))return;
      this.clearTimer();this.owner=null;this.mark(null);this.discard();
    }
  }
  root.DirectionPad=DirectionPad;
  if(typeof module!=='undefined'&&module.exports)module.exports=DirectionPad;
})(globalThis);
