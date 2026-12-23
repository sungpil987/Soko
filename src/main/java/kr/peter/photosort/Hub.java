package kr.peter.photosort;
import android.app.*;
import android.app.usage.*;
import android.content.*;
import android.content.pm.*;
import android.graphics.*;
import android.graphics.drawable.*;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.webkit.MimeTypeMap;
import android.widget.*;
import androidx.core.content.FileProvider;
import java.io.*;
import java.nio.file.Files;
import java.text.SimpleDateFormat;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.*;

public class Hub extends Activity {
 final int ink=0xff143e36,accent=0xff136b52,pale=0xffdbf1df,grey=0xff506860,bg=0xfff4f6f1,white=Color.WHITE,red=0xffaa3527;
 final ExecutorService worker=Executors.newSingleThreadExecutor();
 final File base=Environment.getExternalStorageDirectory(),bin=new File(base,".DrawerTrash3");
 final List<Entry> files=new ArrayList<>(),trash=new ArrayList<>(),copies=new ArrayList<>();
 final List<App> apps=new ArrayList<>();
 final Set<Entry> picked=new LinkedHashSet<>();
 LinearLayout root,body;
 int tab,epoch;
 boolean pending,working,usage;
 Future<?> task;
 Runnable back;
 String filter="";
 int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
 String bytes(long v){return android.text.format.Formatter.formatShortFileSize(this,v);}
 String date(long t){return new SimpleDateFormat("yyyy.MM.dd",Locale.KOREA).format(new Date(t));}
 LinearLayout box(boolean row){
  LinearLayout l=new LinearLayout(this);l.setOrientation(row?0:1);l.setGravity(Gravity.CENTER_VERTICAL);return l;
 }
 void flex(LinearLayout l,View v){l.addView(v,new LinearLayout.LayoutParams(0,-2,1));}
 void fill(LinearLayout l,View v){l.addView(v,new LinearLayout.LayoutParams(-1,0,1));}
 void gap(LinearLayout l){l.addView(new Space(this),-1,dp(9));}
 void tint(View v,int c){GradientDrawable b=new GradientDrawable();b.setColor(c);b.setCornerRadius(dp(16));v.setBackground(b);}
 TextView text(String s,int size,int c){
  TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(c);t.setPadding(dp(10),dp(5),dp(10),dp(5));
  if(size>=15)t.setTypeface(Typeface.DEFAULT_BOLD);return t;
 }
 TextView button(String s,int color,int fg,Runnable r){
  TextView b=text(s,14,fg);b.setMinHeight(dp(47));b.setGravity(Gravity.CENTER);tint(b,color);b.setOnClickListener(v->{if(!working)r.run();});return b;
 }
 void row(LinearLayout l,String title,String sub,Runnable action){
  gap(l);LinearLayout r=box(true),words=box(false);tint(r,white);r.setPadding(dp(5),dp(8),dp(5),dp(8));
  words.addView(text(title,17,ink));words.addView(text(sub,13,grey));flex(r,words);r.addView(text("›",22,accent));r.setOnClickListener(v->{if(!working)action.run();});l.addView(r,-1,-2);
 }
 void toast(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
 void confirm(String title,String msg,Runnable ok){new AlertDialog.Builder(this).setTitle(title).setMessage(msg).setNegativeButton("취소",null).setPositiveButton("확인",(a,i)->ok.run()).show();}
 void choose(String title,String[] choices,IntConsumer action){new AlertDialog.Builder(this).setTitle(title).setItems(choices,(a,i)->action.accept(i)).show();}
 void input(String title,String old,Consumer<String> action){
  EditText e=new EditText(this);e.setSingleLine();e.setText(old);e.selectAll();
  new AlertDialog.Builder(this).setTitle(title).setView(e).setNegativeButton("취소",null).setPositiveButton("확인",(a,i)->action.accept(e.getText().toString().trim())).show();
 }
 void launch(Intent i,boolean refresh){
  try{pending=refresh;startActivity(i);}catch(Exception e){pending=false;toast("연결할 앱이나 설정을 찾지 못했어.");}
 }
 @Override public void onCreate(Bundle b){
  super.onCreate(b);root=box(false);root.setBackgroundColor(bg);setContentView(root);
  getWindow().setDecorFitsSystemWindows(false);
  root.setOnApplyWindowInsetsListener((v,i)->{Insets s=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());v.setPadding(s.left+dp(12),s.top,s.right+dp(12),s.bottom);return i;});
  getWindow().getInsetsController().setSystemBarsAppearance(24,24);home();
 }
 @Override protected void onResume(){super.onResume();if(pending){pending=false;go(tab);}}
 @Override protected void onDestroy(){epoch++;if(task!=null&&!working)task.cancel(true);worker.shutdown();super.onDestroy();}
 @Override public void onBackPressed(){if(working)return;if(back!=null)back.run();else if(tab!=0)go(0);else finish();}
 void go(int i){
  if(i==1){launch(new Intent(this,MainActivity.class),true);return;}
  epoch++;if(task!=null)task.cancel(true);tab=i;filter="";picked.clear();
  if(i==0)home();else if(i==2)scan();else appScan();
 }
 void page(String title,Runnable prev){
  back=prev;root.removeAllViews();LinearLayout h=box(true);
  if(prev!=null)h.addView(button("‹ 뒤로",bg,accent,prev));
  flex(h,text(title,22,ink));h.addView(button("새로고침",bg,accent,()->go(tab)));root.addView(h,-1,-2);
  body=box(false);fill(root,body);LinearLayout nav=box(true);
  String[] names={"홈","사진·영상","파일","앱"};
  for(int i=0;i<4;i++){int t=i;flex(nav,button(names[i],i==tab?pale:bg,i==tab?accent:grey,()->go(t)));}
  gap(root);root.addView(nav,-1,-2);
 }
 LinearLayout scroll(){ScrollView sv=new ScrollView(this);LinearLayout l=box(false);sv.addView(l);fill(body,sv);return l;}
 void home(){
  page("정리서랍",null);LinearLayout l=scroll(),hero=box(false);gap(l);tint(hero,ink);hero.setPadding(dp(10),dp(12),dp(10),dp(16));
  StatFs fs=new StatFs(Environment.getDataDirectory().getPath());long free=fs.getAvailableBytes(),total=fs.getTotalBytes();
  hero.addView(text("내부 저장공간  ·  "+(100-free*100/total)+"% 사용",14,pale));
  hero.addView(text(bytes(free)+" 남음",30,white));
  ProgressBar bar=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);bar.setProgress((int)(100-free*100/total));bar.setProgressTintList(android.content.res.ColorStateList.valueOf(0xffb6ef94));hero.addView(bar,-1,dp(18));
  hero.addView(text(bytes(total-free)+" 사용   /   전체 "+bytes(total),13,pale));l.addView(hero,-1,-2);
  row(l,"사진 · 동영상","유사 사진, 연속 촬영, 영상 재생, AI 앨범",()->go(1));
  row(l,"파일 정리","다운로드, 문서, 음악, 압축 파일, 중복 사본",()->go(2));
  row(l,"설치된 앱","앱 크기, 사용 기록, 앱 정보와 제거",()->go(3));
  row(l,"시스템 저장공간","기기 설정에서 저장공간 상세 보기",()->launch(new Intent(Settings.ACTION_INTERNAL_STORAGE_SETTINGS),true));
  gap(l);l.addView(text("기기에서만 분석해요. 정리 후보는 직접 확인한 뒤 삭제해 주세요.",14,grey));
 }
 String relative(File f){return base.toPath().relativize(f.toPath()).toString();}
 boolean inside(File f,File parent)throws IOException{return f.getCanonicalFile().equals(f)&&f.toPath().startsWith(parent.toPath())&&!f.equals(parent);}
 boolean allowed(File f)throws IOException{
  if(!inside(f,base))return false;
  for(String part:relative(f).split("/"))if(!Entry.safe(part))return false;
  return !relative(f).split("/")[0].equalsIgnoreCase("Android");
 }
 void walk(File dir,boolean deleted,List<Entry> out){
  File[] children=dir.listFiles();if(children==null)return;
  for(File f:children){
   if(Thread.currentThread().isInterrupted())return;
   if(f.isHidden()||Files.isSymbolicLink(f.toPath())||dir.equals(base)&&f.getName().equalsIgnoreCase("Android"))continue;
   if(f.isDirectory())walk(f,deleted,out);
   else if(f.isFile()&&(deleted||!Entry.kind(f.getName()).equals("미디어")&&!mime(f).startsWith("image/")&&!mime(f).startsWith("video/")))out.add(new Entry(f));
  }
 }
 void scan(){
  page("파일 정리",null);
  if(!Environment.isExternalStorageManager()){
   body.addView(text("다운로드와 문서 등을 찾고 이동하거나 복원하려면 ‘모든 파일 접근’을 허용해 줘. 사진과 앱 메뉴는 따로 쓸 수 있어.",16,ink));
   body.addView(button("파일 접근 설정",accent,white,()->{
    Intent i=new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,Uri.parse("package:"+getPackageName()));
    try{pending=true;startActivity(i);}catch(Exception e){launch(new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION),true);}
   }),-1,-2);return;
  }
  body.addView(text("내부 저장소를 분류하고 있어…",16,ink));int v=epoch;
  task=worker.submit(()->{
   List<Entry> normal=new ArrayList<>(),deleted=new ArrayList<>();
   try{walk(base,false,normal);if(inside(bin,base))walk(bin,true,deleted);}
   catch(Exception e){runOnUiThread(()->{if(v==epoch)body.addView(text("일부 경로를 읽지 못했어.",14,red));});}
   runOnUiThread(()->{if(v!=epoch)return;files.clear();files.addAll(normal);trash.clear();trash.addAll(deleted);fileHome();});
  });
 }
 long sum(Collection<Entry> es){long n=0;for(Entry e:es)n+=e.size;return n;}
 void category(LinearLayout l,String title,Predicate<Entry> rule){
  List<Entry> list=new ArrayList<>();for(Entry e:files)if(rule.test(e))list.add(e);
  if(!list.isEmpty())fileRow(l,title,list);
 }
 void fileRow(LinearLayout l,String title,List<Entry> list){
  row(l,title,list.size()+"개   ·   "+bytes(sum(list)),()->browse(title,list,list==trash));
 }
 void fileHome(){
  picked.clear();page("파일 정리",null);LinearLayout l=scroll();
  fileRow(l,"전체 일반 파일 · 검색",files);
  fileRow(l,"파일 휴지통 · 복원",trash);
  row(l,"중복 사본 찾기","내용이 같으면 가장 오래된 한 개를 남겨요",()->{
   page("중복 검사",()->go(2));body.addView(text("같은 크기의 파일 내용을 비교 중…",16,ink));int v=epoch;
   task=worker.submit(()->{List<Entry> result=Entry.copies(files);runOnUiThread(()->{if(v==epoch)browse("중복 사본",result,false);});});
  });
  row(l,"폴더별 보기","저장 위치와 폴더 용량 확인",this::folders);
  category(l,"다운로드",e->relative(e.file).startsWith("Download/"));
  category(l,"대용량 · 50 MB 이상",e->e.size>=50000000);
  category(l,"최근 7일",e->e.time>System.currentTimeMillis()-604800000L);
  category(l,"다운로드 후 90일 이상",e->relative(e.file).startsWith("Download/")&&e.time>0&&e.time<System.currentTimeMillis()-7776000000L);
  category(l,"빈 파일",e->e.size==0);
  Map<String,List<Entry>> groups=new TreeMap<>();
  for(Entry e:files)groups.computeIfAbsent(e.type,x->new ArrayList<>()).add(e);
  groups.forEach((name,list)->fileRow(l,name,list));
  l.addView(text("내부 공유 저장소 기준 · 숨김 폴더와 Android 폴더 제외. 사진과 영상은 전용 메뉴에서 관리해.",13,grey));
 }
 void folders(){
  page("폴더별 용량",this::fileHome);LinearLayout l=scroll();Map<String,List<Entry>> map=new TreeMap<>();
  for(Entry e:files)map.computeIfAbsent(relative(e.file.getParentFile()),x->new ArrayList<>()).add(e);
  map.forEach((name,list)->fileRow(l,name.isEmpty()?"최상위":name,list));
 }
 String mime(File f){
  String n=f.getName();String m=MimeTypeMap.getSingleton().getMimeTypeFromExtension(n.substring(n.lastIndexOf('.')+1).toLowerCase(Locale.ROOT));return m==null?"application/octet-stream":m;
 }
 void send(Entry e,boolean share){
  try{
   if(!e.same()||!allowed(e.file))throw new IOException();
   Uri uri=FileProvider.getUriForFile(this,getPackageName()+".files",e.file);
   Intent i=share?new Intent(Intent.ACTION_SEND).setType(mime(e.file)).putExtra(Intent.EXTRA_STREAM,uri):new Intent(Intent.ACTION_VIEW).setDataAndType(uri,mime(e.file));
   i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);launch(Intent.createChooser(i,share?"공유":"열기"),false);
  }catch(Exception x){toast("파일을 열 수 없어. 새로고침해 줘.");}
 }
 <T> void list(List<T> rows,Function<T,String> title,Function<T,String> sub,Consumer<T> tap,Consumer<T> hold,Predicate<T> on){
  if(rows.isEmpty()){body.addView(text("표시할 항목이 없어.",15,grey));return;}
  ListView lv=new ListView(this);lv.setDividerHeight(dp(6));fill(body,lv);
  lv.setAdapter(new BaseAdapter(){
   public int getCount(){return rows.size();}
   public Object getItem(int i){return rows.get(i);}
   public long getItemId(int i){return i;}
   public View getView(int i,View old,ViewGroup parent){
    T item=rows.get(i);LinearLayout l=old==null?box(false):(LinearLayout)old;
    if(old==null){l.setPadding(dp(5),dp(5),dp(5),dp(5));l.addView(text("",15,ink));l.addView(text("",12,grey));}
    boolean marked=on.test(item);tint(l,marked?pale:white);
    ((TextView)l.getChildAt(0)).setText((marked?"✓  ":"")+title.apply(item));((TextView)l.getChildAt(1)).setText(sub.apply(item));return l;
   }
  });
  lv.setOnItemClickListener((a,b,i,id)->tap.accept(rows.get(i)));
  lv.setOnItemLongClickListener((a,b,i,id)->{hold.accept(rows.get(i));return true;});
 }
 void browse(String title,List<Entry> source,boolean deleted){
  picked.clear();List<Entry> rows=new ArrayList<>(source);
  rows.sort(Comparator.comparingLong((Entry e)->e.size).reversed());
  show(title,rows,deleted);
 }
 void show(String title,List<Entry> rows,boolean deleted){
  page(title,this::fileHome);LinearLayout tools=box(true);
  flex(tools,button("검색",pale,ink,()->input("파일명 · 경로 검색","",q->{
   List<Entry> result=new ArrayList<>();for(Entry e:rows)if(relative(e.file).toLowerCase(Locale.ROOT).contains(q.toLowerCase(Locale.ROOT)))result.add(e);
   browse("검색 결과",result,deleted);
  })));
  flex(tools,button("정렬",bg,ink,()->choose("정렬",new String[]{"큰 순","최신순","오래된 순","이름순"},i->{
   Comparator<Entry> time=Comparator.comparingLong(e->e.time);
   rows.sort(i==0?Comparator.comparingLong((Entry e)->e.size).reversed():i==1?time.reversed():i==2?time:Comparator.comparing(e->e.name));
   show(title,rows,deleted);
  })));
  flex(tools,button("전체 선택",pale,ink,()->{picked.addAll(rows);show(title,rows,deleted);}));
  body.addView(tools);TextView summary=text("",13,grey);body.addView(summary);
  LinearLayout actions=box(true);
  Runnable update=()->{
   boolean any=!picked.isEmpty();actions.setVisibility(any?View.VISIBLE:View.GONE);
   summary.setText(any?picked.size()+"개 선택 · "+bytes(sum(picked)):rows.size()+"개 · "+bytes(sum(rows))+"  |  길게 눌러 여러 개 선택");
  };
  flex(actions,button("해제",bg,ink,()->{picked.clear();show(title,rows,deleted);}));
  flex(actions,button(deleted?"복원":"이동",pale,ink,()->{if(deleted)process(new ArrayList<>(picked),"복원",null);else destination(new ArrayList<>(picked),base,"이동");}));
  flex(actions,button(deleted?"영구 삭제":"휴지통",red,white,()->process(new ArrayList<>(picked),deleted?"영구 삭제":"휴지통",null)));
  body.addView(actions);update.run();
  if(deleted)body.addView(text("자동으로 비워지지 않아. 영구 삭제하면 복구할 수 없어.",13,red));
  Consumer<Entry> mark=e->{if(!picked.add(e))picked.remove(e);update.run();
   View last=body.getChildAt(body.getChildCount()-1);if(last instanceof ListView)((BaseAdapter)((ListView)last).getAdapter()).notifyDataSetChanged();};
  list(rows,e->e.name,e->bytes(e.size)+"   ·   "+date(e.time)+"   ·   "+e.type+"\n"+(deleted?bin.toPath().relativize(e.file.toPath()):relative(e.file)),e->{
   if(!picked.isEmpty())mark.accept(e);
   else if(deleted)choose(e.name,new String[]{"원래 위치로 복원","영구 삭제"},i->process(Collections.singletonList(e),i==0?"복원":"영구 삭제",null));
   else options(e);
  },mark,picked::contains);
 }
 void options(Entry e){
  List<Entry> one=Collections.singletonList(e);
  choose(e.name,new String[]{"열기","공유","이름 변경","이동","복사","휴지통으로 이동"},i->{
   if(i<2)send(e,i==1);
   else if(i==2)input("새 파일 이름",e.name,n->{if(Entry.safe(n))process(one,"이름 변경",new File(e.file.getParentFile(),n));else toast("올바른 이름을 입력해 줘.");});
   else if(i<5)destination(one,base,i==3?"이동":"복사");
   else process(one,"휴지통",null);
  });
 }
 void destination(List<Entry> items,File dir,String op){
  List<File> dirs=new ArrayList<>();File[] children=dir.listFiles();
  if(children!=null)for(File child:children)if(child.isDirectory()&&!child.isHidden()&&!Files.isSymbolicLink(child.toPath())&&!child.getName().equalsIgnoreCase("Android"))dirs.add(child);
  Collections.sort(dirs);
  List<String> names=new ArrayList<>(Arrays.asList("여기에 "+op,"새 폴더 만들기","상위 폴더"));
  for(File f:dirs)names.add("▸  "+f.getName());
  choose(dir.equals(base)?"내부 저장소":relative(dir),names.toArray(new String[0]),i->{
   if(i==0)process(items,op,dir);
   else if(i==1)input("새 폴더","",n->{
    try{File child=new File(dir,n);if(Entry.safe(n)&&allowed(child)&&child.mkdir()){destination(items,child,op);return;}}catch(Exception ignored){}
    toast("폴더를 만들 수 없어.");
   });
   else destination(items,i==2?(dir.equals(base)?base:dir.getParentFile()):dirs.get(i-3),op);
  });
 }
 void process(List<Entry> entries,String op,File target){
  String note=target==null?"":relative(target);
  if(op.equals("영구 삭제"))note="복구할 수 없어.";
  if(op.equals("휴지통"))note="파일 휴지통에서 복원할 수 있어.";
  confirm(entries.size()+"개 · "+op,bytes(sum(entries))+"\n"+note+"\n같은 이름이 있거나 변경된 파일은 건너뛰어.",()->{
   working=true;page(op,null);body.addView(text("처리 중…",18,ink));
   worker.submit(()->{
    int count=0;
    for(Entry entry:entries)try{
     File from=entry.file;boolean restore=op.equals("복원"),erase=op.equals("영구 삭제"),discard=op.equals("휴지통");
     if(!entry.same()||!(restore||erase?inside(from,bin):allowed(from)))continue;
     if(erase){Files.delete(from.toPath());count++;continue;}
     File dest=restore?new File(base,bin.toPath().relativize(from.toPath()).toString()):discard?new File(bin,relative(from)):op.equals("이름 변경")?target:new File(target,entry.name);
     if(!(discard?inside(dest,bin):allowed(dest))||dest.exists())continue;
     Files.createDirectories(dest.getParentFile().toPath());
     if(op.equals("복사"))Files.copy(from.toPath(),dest.toPath());else Files.move(from.toPath(),dest.toPath());
     count++;
    }catch(Exception ignored){}
    int done=count;runOnUiThread(()->{working=false;if(!isDestroyed()){toast(done+"개 완료 · "+(entries.size()-done)+"개 건너뜀");go(2);}});
   });
  });
 }
 static class App{
  String pkg,name;long size,installed,last;boolean system,stats;
 }
 int sort=0;
 void appScan(){
  page("앱 관리",null);body.addView(text("앱 목록을 확인하고 있어…",16,ink));int v=epoch;
  task=worker.submit(()->{
   try{
    PackageManager pm=getPackageManager();List<App> all=new ArrayList<>();
    boolean enabled=getSystemService(AppOpsManager.class).unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS,android.os.Process.myUid(),getPackageName())==AppOpsManager.MODE_ALLOWED;
    long now=System.currentTimeMillis();
    Map<String,UsageStats> stats=enabled?getSystemService(UsageStatsManager.class).queryAndAggregateUsageStats(now-90L*86400000,now):Collections.emptyMap();
    Set<String> known=new HashSet<>();
    for(ResolveInfo info:pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER),0)){
     if(Thread.currentThread().isInterrupted())return;
     ApplicationInfo ai=info.activityInfo.applicationInfo;
     if(!known.add(ai.packageName)||ai.packageName.equals(getPackageName()))continue;
     App a=new App();a.pkg=ai.packageName;a.name=ai.loadLabel(pm).toString();a.system=(ai.flags&ApplicationInfo.FLAG_SYSTEM)!=0;
     a.size=new File(ai.sourceDir).length();if(ai.splitSourceDirs!=null)for(String s:ai.splitSourceDirs)a.size+=new File(s).length();
     try{a.installed=pm.getPackageInfo(a.pkg,0).firstInstallTime;}catch(Exception ignored){}
     if(enabled){
      UsageStats u=stats==null?null:stats.get(a.pkg);if(u!=null)a.last=u.getLastTimeUsed();
      try{StorageStats ss=getSystemService(StorageStatsManager.class).queryStatsForPackage(ai.storageUuid,a.pkg,android.os.Process.myUserHandle());a.size=ss.getAppBytes()+ss.getDataBytes();a.stats=true;}catch(Exception ignored){}
     }
     all.add(a);
    }
    runOnUiThread(()->{if(epoch==v){usage=enabled;apps.clear();apps.addAll(all);appPage();}});
   }catch(Exception e){runOnUiThread(()->{if(epoch==v)body.addView(text("앱 목록 확인 실패 · 새로고침해 줘.",14,red));});}
  });
 }
 void appPage(){
  page("앱 관리",null);
  body.addView(button(usage?"사용 기록 접근 설정":"사용 기록 허용 · 최근 사용과 데이터 용량 확인",pale,ink,()->{
   Intent detail=new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS,Uri.parse("package:"+getPackageName()));
   launch(detail.resolveActivity(getPackageManager())==null?new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS):detail,true);
  }),-1,-2);
  LinearLayout r=box(true);
  String[] options=usage?new String[]{"용량순","최근 설치","이름순","30일 사용 기록 없음","기본 앱 제외"}:new String[]{"용량순","최근 설치","이름순","기본 앱 제외"};
  if(!usage&&sort==3)sort=0;
  flex(r,button(options[sort==4?options.length-1:sort],bg,accent,()->choose("앱 보기",options,i->{sort=i==options.length-1?4:i;appPage();})));
  flex(r,button("검색",bg,accent,()->input("이름 또는 패키지명",filter,q->{filter=q;appPage();})));
  flex(r,button("전체 설정",bg,accent,()->launch(new Intent(Settings.ACTION_MANAGE_APPLICATIONS_SETTINGS),true)));body.addView(r);
  List<App> result=new ArrayList<>();long cutoff=System.currentTimeMillis()-2592000000L;
  for(App a:apps)if((a.name+" "+a.pkg).toLowerCase(Locale.ROOT).contains(filter.toLowerCase(Locale.ROOT))&&(sort!=4||!a.system)&&(sort!=3||!a.system&&a.installed>0&&a.installed<cutoff&&a.last<cutoff))result.add(a);
  result.sort(sort==2?Comparator.comparing(a->a.name):Comparator.comparingLong((App a)->sort==1?a.installed:a.size).reversed());
  body.addView(text("실행 가능한 앱 "+result.size()+"개 · 기록 누락 가능"+(filter.isEmpty()?"":" · "+filter),13,grey));
  list(result,a->a.name+(a.system?"  · 기본 앱":""),a->(a.stats?"앱과 데이터 ":"설치 파일 ")+bytes(a.size)+(usage?(a.last>0?" · 사용 "+date(a.last):" · 기록 없음"):"")+"\n"+a.pkg,this::appActions,this::appActions,a->false);
 }
 void appActions(App a){
  Uri uri=Uri.parse("package:"+a.pkg);
  choose(a.name,a.system?new String[]{"앱 열기","앱 정보 · 저장공간 관리"}:new String[]{"앱 열기","앱 정보 · 저장공간 관리","앱 제거"},i->{
   if(i==0){Intent intent=getPackageManager().getLaunchIntentForPackage(a.pkg);if(intent!=null)launch(intent,false);else toast("앱을 열 수 없어.");}
   else if(i==1)launch(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,uri),true);
   else launch(new Intent(Intent.ACTION_UNINSTALL_PACKAGE,uri),true);
  });
 }
}