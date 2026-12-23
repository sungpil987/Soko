package kr.peter.photosort;

import java.util.*;

class Photo {
 long id,size,time,hash,modified;
 int width,height,tone,sharp;
 String name="",folder="",date="",day="",digest="",tags="";
 boolean star,valid,video;
 long duration;
 String length(){return String.format(Locale.ROOT,"%d:%02d",duration/60000,duration/1000%60);}
 boolean old(int days){return time>0&&System.currentTimeMillis()-time>=days*86400000L;}
 boolean recording(){return video&&matches("screenrecord,screen_record,screen recording,screen-record,화면 녹화,화면녹화");}
 boolean tiny(){return !video&&width>0&&height>0&&(long)width*height<250000;}
 String reason(){
  if(video){
   if(duration>0&&duration<=3000)return "3초 이하 영상";
   if(recording()&&old(30))return "30일 지난 화면 녹화";
   return "";
  }
  if(screen()&&old(30))return "30일 지난 스크린샷";
  if(tiny()&&old(7))return "저해상도 · 25만 화소 미만";
  if(!valid||screen())return "";
  if(tone<25)return "매우 어두움";
  if(tone>238)return "매우 밝음";
  if(sharp<5&&!tags.contains("문서"))return "디테일 적음 · 흐림 의심";
  return "";
 }
 static List<List<Photo>> bursts(List<Photo> list,Set<String> safe){
  List<List<Photo>> groups=new ArrayList<>();
  Map<String,List<Photo>> current=new HashMap<>();
  for(Photo p:list){
   if(p.video||p.screen()||p.time<=0)continue;
   List<Photo> g=current.get(p.folder);
   if(g==null||g.get(g.size()-1).time-p.time>3000||g.get(0).time-p.time>30000){
    g=new ArrayList<>();current.put(p.folder,g);groups.add(g);
   }
   g.add(p);
  }
  groups.removeIf(g->g.size()<3);
  for(List<Photo> g:groups)g.sort(Comparator.comparingDouble((Photo p)->p.quality()+(safe.contains(p.key())?2000:0)).reversed());
  return groups;
 }
 String key(){return (video?"v":"")+id+"-"+size+"-"+modified;}
 boolean screen(){return !video&&matches("screenshot|screen_shot|screen-shot|스크린샷|화면 캡처");}
 boolean matches(String query){
  String data=((video?"동영상 영상 ":"사진 ")+name+" "+folder+" "+tags+" "+date+" "+day+"요일").toLowerCase(Locale.ROOT);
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
    List<Photo> g=exact.get(p.video+p.digest);
    if(g==null){g=new ArrayList<>();exact.put(p.video+p.digest,g);all.add(g);}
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
     if(a.video!=p.video||p.video&&(a.duration<=0||p.duration<=0||Math.abs(a.duration-p.duration)>1500))continue;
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
