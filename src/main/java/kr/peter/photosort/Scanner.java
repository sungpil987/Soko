package kr.peter.photosort;

import android.content.*;
import android.database.*;
import android.database.sqlite.SQLiteDatabase;
import android.graphics.*;
import android.net.Uri;
import android.provider.MediaStore.Images.Media;
import android.util.Size;
import java.io.*;
import java.security.MessageDigest;
import java.text.SimpleDateFormat;
import java.util.*;
import java.util.concurrent.TimeUnit;
import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.label.*;
import com.google.mlkit.vision.label.defaults.ImageLabelerOptions;

class Scanner {
 static final Uri VIDEO=android.provider.MediaStore.Video.Media.EXTERNAL_CONTENT_URI;
 static Uri uri(Photo p){return ContentUris.withAppendedId(p.video?VIDEO:Media.EXTERNAL_CONTENT_URI,p.id);}
 static final String[][] subjects={
  {"음식","food","meal","cuisine","dessert","bread","pizza","cake","sushi","fruit","vegetable","lunch","breakfast","dish","meat","snack"},
  {"카페","coffee","tea","cappuccino","latte","drink","cafe","café","cup"},
  {"동물","animal","pet","dog","cat","bird","rabbit","kitten","puppy","fish","wildlife"},
  {"사람","person","people","face","selfie","smile","child","baby","bride","groom","portrait","human","crowd"},
  {"자연","sky","flower","tree","plant","beach","sunset","sea","mountain","landscape","lake","forest","cloud","garden","snow","ocean","water"},
  {"건축","building","city","architecture","house","tower","skyscraper","bridge","room"},
  {"문서","document","receipt","paper","text","book","handwriting","menu","poster"},
  {"반려견","dog","puppy","dog breed"},
  {"고양이","cat","kitten"},
  {"여행","airplane","train","airport","vacation","tourism","landmark","hotel"},
  {"바다","beach","ocean","sea","coast","surfing"},
  {"꽃","flower","rose","petal","bouquet"},
  {"결혼식","bride","wedding","groom","wedding dress"},
  {"운동","fitness","sport","gym","exercise","running","cycling","football","basketball"},
  {"패션","clothing","fashion","dress","shoe","sunglasses","jewelry"},
  {"디저트","cake","dessert","pastry","bread","cookie","chocolate"},
  {"공연","concert","stage","music","musician","guitar","microphone"},
  {"자동차","car","vehicle","truck","wheel","tire","automotive"}
 };
 final ContentResolver cr;
 final Context ctx;
 int missed,untagged;
 Scanner(Context c){ctx=c;cr=c.getContentResolver();}
 List<Photo> read(){
  List<Photo> list=new ArrayList<>();
  SimpleDateFormat date=new SimpleDateFormat("yyyy-MM-dd",Locale.KOREA),day=new SimpleDateFormat("E",Locale.KOREA);
  for(boolean video:new boolean[]{false,true}){
   if(android.os.Build.VERSION.SDK_INT>=33&&ctx.checkSelfPermission(video?"android.permission.READ_MEDIA_VIDEO":"android.permission.READ_MEDIA_IMAGES")!=0&&
     (android.os.Build.VERSION.SDK_INT<34||ctx.checkSelfPermission("android.permission.READ_MEDIA_VISUAL_USER_SELECTED")!=0))continue;
  String[] cols={"_id","_display_name","_size","datetaken","date_added","date_modified","bucket_display_name","width","height","is_favorite"};
  if(video){cols=Arrays.copyOf(cols,11);cols[10]="duration";}
  try(Cursor c=cr.query(video?VIDEO:Media.EXTERNAL_CONTENT_URI,cols,"is_trashed=0 AND is_pending=0",null,"datetaken DESC")){
   if(c==null)throw new IllegalStateException();
   while(c.moveToNext()){
    Photo p=new Photo();p.id=c.getLong(0);p.name=Objects.toString(c.getString(1),"사진");p.size=c.getLong(2);
    p.time=c.getLong(3);if(p.time<=0)p.time=c.getLong(4)*1000;
    p.date=date.format(new Date(p.time));p.day=day.format(new Date(p.time));p.modified=c.getLong(5);
    p.folder=Objects.toString(c.getString(6),"기타");p.width=c.getInt(7);p.height=c.getInt(8);p.star=c.getInt(9)==1;
    p.video=video;if(video)p.duration=c.getLong(10);
    list.add(p);
   }
  }
  }
  list.sort(Comparator.comparingLong((Photo p)->p.time).reversed());
  return list;
 }
 String digest(Photo p){
  try(InputStream in=cr.openInputStream(uri(p))){
   MessageDigest md=MessageDigest.getInstance("SHA-256");byte[] buf=new byte[65536];long count=0;
   for(int n;(n=in.read(buf))!=-1;){md.update(buf,0,n);count+=n;if(Thread.currentThread().isInterrupted())return "";}
   if(count>0 && count==p.size)return android.util.Base64.encodeToString(md.digest(),2);
  }catch(Exception ignored){}
  return "";
 }
 int gray(int rgb){return (Color.red(rgb)*30+Color.green(rgb)*59+Color.blue(rgb)*11)/100;}
 void measure(Photo p,Bitmap image){
  Bitmap small=Bitmap.createScaledBitmap(image,9,8,true);
  for(int y=0;y<8;y++)for(int x=0;x<8;x++)
   if(gray(small.getPixel(x,y))>gray(small.getPixel(x+1,y)))p.hash|=1L<<(y*8+x);
  Bitmap b=Bitmap.createScaledBitmap(image,64,64,true);
  int sum=0,edges=0;
  for(int y=1;y<63;y++)for(int x=1;x<63;x++){
   int v=gray(b.getPixel(x,y));sum+=v;
   edges+=Math.abs(4*v-gray(b.getPixel(x-1,y))-gray(b.getPixel(x+1,y))-gray(b.getPixel(x,y-1))-gray(b.getPixel(x,y+1)));
  }
  p.sharp=edges/3844;p.tone=sum/3844;p.valid=true;
 }
 interface Progress{void update(int done);}
 void analyze(List<Photo> list,Progress progress){
  Map<Long,Integer> sizes=new HashMap<>();
  for(Photo p:list)sizes.merge(p.size,1,Integer::sum);
  ImageLabeler model=ImageLabeling.getClient(ImageLabelerOptions.DEFAULT_OPTIONS);
  try(SQLiteDatabase db=ctx.openOrCreateDatabase("index.db",0,null)){
   db.execSQL("CREATE TABLE IF NOT EXISTS features(k TEXT PRIMARY KEY,h INTEGER,t INTEGER,s INTEGER,labels TEXT,d TEXT)");
   db.execSQL("CREATE TEMP TABLE live(k TEXT PRIMARY KEY)");
   int n=0;
   for(Photo p:list){
    if(Thread.currentThread().isInterrupted())return;
    String k=p.key();
    db.execSQL("INSERT OR IGNORE INTO live VALUES(?)",new Object[]{k});
    try(Cursor c=db.rawQuery("SELECT * FROM features WHERE k=?",new String[]{k})){
     if(c.moveToFirst()){
      p.hash=c.getLong(1);p.tone=c.getInt(2);p.sharp=c.getInt(3);p.tags=c.getString(4);p.digest=c.getString(5);p.valid=true;
     }
    }
    boolean dirty=!p.valid,cacheable=true;
    if(p.digest.isEmpty() && p.size>0 && sizes.get(p.size)>1){p.digest=digest(p);dirty=true;if(p.digest.isEmpty())missed++;}
    if(!p.valid){
     try{
      Bitmap b=cr.loadThumbnail(uri(p),new Size(320,320),null);
      if(b.getConfig()==Bitmap.Config.HARDWARE)b=b.copy(Bitmap.Config.ARGB_8888,false);
      measure(p,b);
      Set<String> labels=new LinkedHashSet<>();
      for(ImageLabel l:Tasks.await(model.process(InputImage.fromBitmap(b,0)),15,TimeUnit.SECONDS)){
       String word=l.getText().toLowerCase(Locale.ROOT);labels.add(word);
       for(String[] row:subjects)if(Arrays.asList(row).contains(word))labels.add(row[0]);
      }
      p.tags=String.join(" ",labels);
     }catch(InterruptedException e){Thread.currentThread().interrupt();return;}
     catch(Exception e){cacheable=false;if(p.valid)untagged++;else missed++;}
    }
    if(dirty && p.valid && cacheable)db.execSQL("REPLACE INTO features VALUES(?,?,?,?,?,?)",new Object[]{k,p.hash,p.tone,p.sharp,p.tags,p.digest});
    if(++n%10==0 || n==1)progress.update(n);
   }
   db.execSQL("DELETE FROM features WHERE k NOT IN (SELECT k FROM live)");
  }finally{model.close();}
 }
}