'use strict';
const assert=require('node:assert/strict');
const Pad=require('../app/src/main/assets/pad.js');
class Clock{
  constructor(){this.now=0;this.id=0;this.jobs=new Map();}
  setTimeout(fn,delay){const id=++this.id;this.jobs.set(id,{at:this.now+delay,fn});return id;}
  clearTimeout(id){this.jobs.delete(id);}
  advance(ms){
    const end=this.now+ms;
    for(;;){
      let next=null;
      for(const [id,j] of this.jobs)if(j.at<=end&&(!next||j.at<next[1].at))next=[id,j];
      if(!next)break;
      this.now=next[1].at;this.jobs.delete(next[0]);next[1].fn();
    }
    this.now=end;
  }
}
const clock=new Clock(),events=[],marks=[];let discarded=0;
const pad=new Pad({emit:(d,repeat)=>events.push([d,repeat]),mark:d=>marks.push(d),discard:()=>discarded++},clock);
pad.press(11,1);clock.advance(100);
pad.press(22,0);pad.release(11);clock.advance(330);
assert.deepEqual(events,[[1,false],[0,false],[0,true]]);
assert.equal(pad.owner.id,22);
pad.slide(11,3);assert.equal(pad.owner.dir,0);
pad.slide(22,2);clock.advance(330);pad.release(22);clock.advance(1000);
assert.deepEqual(events,[[1,false],[0,false],[0,true],[2,false],[2,true]]);
assert.equal(pad.owner,null);assert.equal(marks.at(-1),null);
pad.press(30,3);pad.cancel(99);assert.equal(pad.owner.dir,3);
pad.cancel(30);clock.advance(1000);assert.equal(events.at(-1)[0],3);
assert(discarded>=4);
console.log('Directional ownership, switching, cancellation and repeat passed.');
