package kr.peter.photosort;
import org.junit.Test;
import static org.junit.Assert.*;
import java.util.*;
public class PhotoTest {
 Photo p(long id,long hash,String digest){
  Photo p=new Photo();p.id=id;p.hash=hash;p.digest=digest;p.valid=true;return p;
 }
 @Test public void grouping(){
  Photo a=p(1,1,"a"),b=p(2,3,"a"),c=p(3,7,"b"),d=p(4,-1,"");
  List<Photo> list=Arrays.asList(a,b,c,d);
  assertEquals(2,Photo.groups(list,true,Collections.emptySet()).get(0).size());
  assertTrue(Photo.groups(Arrays.asList(a,b),false,Collections.emptySet()).isEmpty());
  b.star=true;
  List<Photo> group=Photo.groups(list,false,Collections.emptySet()).get(0);
  assertEquals(3,group.size());assertSame(b,group.get(0));
  assertSame(c,Photo.groups(list,false,Collections.singleton(c.key())).get(0).get(0));
 }
 @Test public void unreadable(){
  Photo a=p(1,3,""),b=p(2,3,"");b.valid=false;
  for(boolean exact:new boolean[]{true,false})assertTrue(Photo.groups(Arrays.asList(a,b),exact,Collections.emptySet()).isEmpty());
 }
 @Test public void filter(){
  Photo a=new Photo();a.folder="Screenshots";a.day="금";a.tags="음식";
  assertTrue(a.screen());assertTrue(a.matches("금요일"));assertTrue(a.matches("고양이,음식"));assertFalse(a.matches("여행"));
 }
 @Test public void separateExposureAndRatio(){
  Photo a=p(1,3,""),b=p(2,3,"");
  b.tone=80;
  assertTrue(Photo.groups(Arrays.asList(a,b),false,Collections.emptySet()).isEmpty());
  b.tone=0;b.width=120;b.height=120;
  assertTrue(Photo.groups(Arrays.asList(a,b),false,Collections.emptySet()).isEmpty());
 }
 @Test public void distanceLimit(){
  Photo a=p(1,0,""),b=p(2,15,""),c=p(3,31,"");
  assertEquals(2,Photo.groups(Arrays.asList(a,b,c),false,Collections.emptySet()).get(0).size());
 }
 @Test public void changedPhotoInvalidatesSelection(){
  Photo a=p(1,0,"");String key=a.key();a.modified++;
  assertNotEquals(key,a.key());
 }
 @Test public void videoRules(){
  Photo a=p(1,7,"a"),b=p(1,7,"a");b.video=true;b.duration=2100;
  assertNotEquals(a.key(),b.key());assertFalse(b.reason().isEmpty());
  for(boolean exact:new boolean[]{true,false})assertTrue(Photo.groups(Arrays.asList(a,b),exact,Collections.emptySet()).isEmpty());
  a.video=true;a.duration=8000;a.digest="b";
  assertTrue(Photo.groups(Arrays.asList(a,b),false,Collections.emptySet()).isEmpty());
  a.duration=3000;assertEquals(1,Photo.groups(Arrays.asList(a,b),false,Collections.emptySet()).size());
 }
 @Test public void burstRules(){
  Photo a=p(1,1,""),b=p(2,2,""),c=p(3,3,"");
  a.time=7000;b.time=4000;c.time=2000;
  assertEquals(1,Photo.bursts(Arrays.asList(a,b,c),Collections.emptySet()).size());
  c.video=true;assertTrue(Photo.bursts(Arrays.asList(a,b,c),Collections.emptySet()).isEmpty());
 }
}