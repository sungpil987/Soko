package kr.peter.photosort;

import android.content.Context;
import android.view.*;
import android.widget.ImageView;

class ZoomView extends ImageView {
 float zoom=1,x,y;
 final ScaleGestureDetector pinch;
 final GestureDetector drag;
 ZoomView(Context c){
  super(c);setScaleType(ScaleType.FIT_CENTER);
  pinch=new ScaleGestureDetector(c,new ScaleGestureDetector.SimpleOnScaleGestureListener(){
   public boolean onScale(ScaleGestureDetector detector){
    scale(zoom*detector.getScaleFactor(),detector.getFocusX(),detector.getFocusY());return true;
   }
  });
  drag=new GestureDetector(c,new GestureDetector.SimpleOnGestureListener(){
   public boolean onDown(MotionEvent e){return true;}
   public boolean onDoubleTap(MotionEvent e){scale(zoom>1?1:2.5f,e.getX(),e.getY());return true;}
   public boolean onScroll(MotionEvent a,MotionEvent b,float dx,float dy){
    if(!pinch.isInProgress()){x-=dx;y-=dy;apply();}return true;
   }
  });
 }
 void scale(float target,float fx,float fy){
  float next=Math.max(1,Math.min(5,target));
  x+=(fx-getWidth()/2f-x)*(1-next/zoom);y+=(fy-getHeight()/2f-y)*(1-next/zoom);zoom=next;apply();
 }
 void apply(){
  float mx=getWidth()*(zoom-1)/2,my=getHeight()*(zoom-1)/2;
  x=Math.max(-mx,Math.min(mx,x));y=Math.max(-my,Math.min(my,y));
  invalidate();
 }
 @Override protected void onDraw(android.graphics.Canvas canvas){
  canvas.save();canvas.translate(x,y);canvas.scale(zoom,zoom,getWidth()/2f,getHeight()/2f);
  super.onDraw(canvas);canvas.restore();
 }
 @Override public boolean onTouchEvent(MotionEvent e){pinch.onTouchEvent(e);drag.onTouchEvent(e);return true;}
}
