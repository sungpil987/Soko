package kr.peter.photosort;

import java.util.*;

class Photo {
 long id,size,time,hash,modified;
 int width,height,tone,sharp;
 String name="",folder="",date="",day="",digest="",tags="";
 boolean star,valid;
 String key(){return id+"-"+size+"-"+modified;}
 boolean screen(){return matches("screenshot|screen_shot|screen-shot|스크린샷|화면 캡처");}
 boolean matches(String query){
  String data=(name+" "+folder+" "+tags+" "+date+" "+day+"요일").toLowerCase(Locale.ROOT);
  for(String part:query.toLowerCase(Locale.ROOT).split("[,|]"))
   if(!part.trim().isEmpty() && data.contains(part.trim()))return true;
  return false;
 }
 double quality(){return (star?1000:0)+Math.min(80,sharp)+Math.log1p((double)width*height)*6-Math.abs(tone-130)*.12;}
 static List<List<Photo>> groups(List<Photo> photos,boolean identical,Set<String> safe){
  List<List<Photo>> all=new ArrayList<>();
  Map<String,List<Photo>> exact=new HashMap<>();
  Map<Long,List<List<Photo>>> buckets=new HashMap<>();
  for(Photo p:photos){
   if(identical){
    if(p.digest.isEmpty())continue;
    List<Photo> g=exact.get(p.digest);
    if(g==null){g=new ArrayList<>();exact.put(p.digest,g);all.add(g);}
    g.add(p);continue;
   }
   if(!p.valid)continue;
   List<Photo> chosen=null;
   int best=5;
   for(int i=0;i<5;i++){
    long k=((p.hash>>>(13*i))&8191)*5+i;
    List<List<Photo>> bin=buckets.get(k);
    if(bin==null)continue;
    for(List<Photo> g:bin){
     Photo a=g.get(0);
     int d=Long.bitCount(p.hash^a.hash);
     if(d>=best || Math.abs(a.tone-p.tone)>20 ||
       Math.abs((double)a.width/Math.max(1,a.height)-(double)p.width/Math.max(1,p.height))>.07)continue;
     chosen=g;best=d;
     if(d==0)break;
    }
    if(best==0)break;
   }
   if(chosen==null){
    chosen=new ArrayList<>();all.add(chosen);
    for(int i=0;i<5;i++)buckets.computeIfAbsent(((p.hash>>>(13*i))&8191)*5+i,x->new ArrayList<>()).add(chosen);
   }
   chosen.add(p);
  }
  all.removeIf(g->g.size()<2);
  for(List<Photo> g:all)g.sort(Comparator.comparingDouble((Photo p)->p.quality()+(safe.contains(p.key())?2000:0)).reversed());
  if(!identical)all.removeIf(g->!g.get(0).digest.isEmpty() && g.stream().allMatch(p->p.digest.equals(g.get(0).digest)));
  return all;
 }
}
