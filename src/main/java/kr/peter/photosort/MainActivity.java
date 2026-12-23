package kr.peter.photosort;

import android.Manifest;
import android.app.*;
import android.os.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.provider.*;
import android.util.*;
import android.view.*;
import android.widget.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.*;

public class MainActivity extends Activity {
 final int ink=0xff173932,green=0xff19634f,mint=0xffdcf3df,bg=0xfff5f6f1,white=Color.WHITE,grey=0xff536b62,red=0xffa63825;
 LinearLayout root,body;
 SharedPreferences prefs;
 Set<String> safe,selected=new LinkedHashSet<>();
 List<Photo> photos=new ArrayList<>();
 List<List<Photo>> twins=new ArrayList<>(),similar=new ArrayList<>();
 ExecutorService scanPool=Executors.newSingleThreadExecutor(),loader=Executors.newFixedThreadPool(4);
 LruCache<String,Bitmap> cache=new LruCache<>(96);
 Future<?> job;
 int version,tab;
 boolean busy,ready,confirming;
 String status="";
 TextView progress;
 Deque<Runnable> pages=new ArrayDeque<>();
 int d(int x){return Math.round(x*getResources().getDisplayMetrics().density);}
 LinearLayout box(boolean horizontal){
  LinearLayout v=new LinearLayout(this);v.setOrientation(horizontal?0:1);v.setGravity(Gravity.CENTER_VERTICAL);return v;
 }
 void fill(LinearLayout parent,View v){parent.addView(v,new LinearLayout.LayoutParams(-1,0,1));}
 void flex(LinearLayout parent,View v){parent.addView(v,new LinearLayout.LayoutParams(0,-2,1));}
 GradientDrawable shape(int color,int radius){
  GradientDrawable s=new GradientDrawable();s.setColor(color);s.setCornerRadius(d(radius));return s;
 }
 TextView label(String s,int sp,int color,boolean bold){
  TextView v=new TextView(this);v.setText(s);v.setTextColor(color);v.setTextSize(sp);
  if(bold)v.setTypeface(Typeface.DEFAULT_BOLD);v.setPadding(d(10),d(6),d(10),d(6));return v;
 }
 TextView btn(String s,int color,int fg,Runnable r){
  TextView v=label(s,14,fg,true);v.setGravity(Gravity.CENTER);v.setMinHeight(d(48));v.setBackground(shape(color,15));
  v.setOnClickListener(x->r.run());return v;
 }
 void gap(LinearLayout l){l.addView(new Space(this),-1,d(8));}
 void toast(String s){Toast.makeText(this,s,Toast.LENGTH_SHORT).show();}
 void dialog(String title,String message,Runnable yes){
  new AlertDialog.Builder(this).setTitle(title).setMessage(message).setNegativeButton("취소",null).setPositiveButton("확인",(a,b)->yes.run()).show();
 }
 String bytes(long n){return android.text.format.Formatter.formatShortFileSize(this,n);}
 long total(List<Photo> list){long n=0;for(Photo p:list)n+=p.size;return n;}
 List<Photo> filter(Predicate<Photo> rule){List<Photo> out=new ArrayList<>();for(Photo p:photos)if(rule.test(p))out.add(p);return out;}
 boolean locked(Photo p){return p.star||safe.contains(p.key());}
 void save(){prefs.edit().putStringSet("safe",new HashSet<>(safe)).putStringSet("selected",new HashSet<>(selected)).apply();}
 @Override public void onCreate(Bundle b){
  super.onCreate(b);
  prefs=getSharedPreferences("sort",0);safe=new HashSet<>(prefs.getStringSet("safe",Collections.emptySet()));
  selected.addAll(prefs.getStringSet("selected",Collections.emptySet()));
  root=box(false);root.setBackgroundColor(bg);setContentView(root);
  getWindow().setDecorFitsSystemWindows(false);
  root.setOnApplyWindowInsetsListener((v,i)->{Insets s=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());v.setPadding(d(12)+s.left,s.top,d(12)+s.right,s.bottom);return i;});
  getWindow().getInsetsController().setSystemBarsAppearance(24,24);
  getWindow().setStatusBarColor(bg);getWindow().setNavigationBarColor(bg);
  if(access())scan();else welcome();
 }
 boolean granted(String permission){return checkSelfPermission(permission)==PackageManager.PERMISSION_GRANTED;}
 boolean images(){return granted(Build.VERSION.SDK_INT>=33?Manifest.permission.READ_MEDIA_IMAGES:Manifest.permission.READ_EXTERNAL_STORAGE);}
 boolean videos(){return granted(Build.VERSION.SDK_INT>=33?Manifest.permission.READ_MEDIA_VIDEO:Manifest.permission.READ_EXTERNAL_STORAGE);}
 boolean full(){return images()&&videos();}
 boolean access(){return images()||videos()||Build.VERSION.SDK_INT>=34&&granted(Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED);}
 void ask(){
  requestPermissions(Build.VERSION.SDK_INT>=34?new String[]{Manifest.permission.READ_MEDIA_IMAGES,Manifest.permission.READ_MEDIA_VIDEO,Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED}:
    Build.VERSION.SDK_INT==33?new String[]{Manifest.permission.READ_MEDIA_IMAGES,Manifest.permission.READ_MEDIA_VIDEO}:new String[]{Manifest.permission.READ_EXTERNAL_STORAGE},8);
 }
 void welcome(){
  root.removeAllViews();pages.clear();root.addView(label("사진서랍",34,ink,true));
  root.addView(label("사진과 동영상을 함께 정리해요.\n\n기기에서만 분석해요. 접근을 허용한 사진만 볼 수 있어요. 미리보기에서 바로 삭제하거나 검토함에 모아 정리할 수 있어요.",16,grey,false));
  gap(root);root.addView(btn("사진 접근 허용",green,white,this::ask),-1,-2);
  root.addView(btn("앱 설정 열기",bg,green,()->startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,android.net.Uri.parse("package:"+getPackageName())))),-1,-2);
 }
 @Override public void onRequestPermissionsResult(int r,String[] p,int[] g){super.onRequestPermissionsResult(r,p,g);if(access())scan();else welcome();}
 @Override public void onResume(){super.onResume();if(access()&&pages.isEmpty()&&!confirming)scan();else if(!access()){version++;if(job!=null)job.cancel(true);cache.evictAll();welcome();}}
 @Override public void onDestroy(){version++;scanPool.shutdownNow();loader.shutdownNow();super.onDestroy();}
 void scan(){
  if(!access()){welcome();return;}
  int token=++version;if(job!=null)job.cancel(true);
  busy=true;ready=false;status="사진 목록을 불러오는 중";photos=new ArrayList<>();twins.clear();similar.clear();bursts.clear();go(0);
  Scanner scanner=new Scanner(getApplicationContext());
  job=scanPool.submit(()->{
   try{
    List<Photo> list=scanner.read();
    runOnUiThread(()->{
     if(token!=version)return;photos=list;Set<String> active=new HashSet<>();
     for(Photo p:list)if(!locked(p))active.add(p.key());
     selected.retainAll(active);save();status="기기에서 분석 중 · "+list.size()+"개";if(pages.size()==1)render();
    });
    scanner.analyze(list,n->runOnUiThread(()->{if(token==version){status="분석 중   "+n+" / "+list.size()+"개";if(progress!=null)progress.setText(status);}}));
    if(Thread.currentThread().isInterrupted())return;
    runOnUiThread(()->{
     if(token!=version)return;
     ready=true;busy=false;regroup();status="분석 완료  ·  "+photos.size()+"개";
     if(scanner.missed+scanner.untagged>0)status+="  ·  일부 분석 실패 "+(scanner.missed+scanner.untagged)+"건";
     if(pages.size()==1)render();else toast(status);
    });
   }catch(Exception e){runOnUiThread(()->{if(token==version){busy=false;status="분석 중단 · 권한 확인 후 다시 시도해 줘";go(0);}});}
  });
 }
 List<List<Photo>> bursts=new ArrayList<>();
 void regroup(){bursts=Photo.bursts(photos,safe);twins=Photo.groups(photos,true,safe);similar=Photo.groups(photos,false,safe);}
 void go(int t){tab=t;pages.clear();push(new Runnable[]{this::home,this::timeline,this::albums,this::review}[t]);}
 void push(Runnable r){pages.push(r);render();}
 void render(){if(!pages.isEmpty())pages.peek().run();}
 @Override public void onBackPressed(){if(pages.size()>1){pages.pop();render();}else if(tab!=0)go(0);else finish();}
 TextView reviewTab;
 void page(String title){
  root.removeAllViews();progress=null;
  LinearLayout head=box(true);
  if(pages.size()>1||tab==0)head.addView(btn(pages.size()>1?"‹ 뒤로":"‹ 홈",bg,green,this::onBackPressed));
  TextView h=label(title,23,ink,true);h.setMaxLines(2);flex(head,h);
  head.addView(btn("검색",bg,green,this::search));root.addView(head,-1,-2);
  body=box(false);fill(root,body);
  LinearLayout nav=box(true);String[] items={"정리","날짜","앨범","검토 "+selected.size()};
  for(int i=0;i<4;i++){int t=i;TextView v=btn(items[i],i==tab?mint:bg,i==tab?green:grey,()->go(t));flex(nav,v);if(i==3)reviewTab=v;}
  gap(root);root.addView(nav,-1,-2);
 }
 LinearLayout scroll(){ScrollView s=new ScrollView(this);LinearLayout l=box(false);s.addView(l);fill(body,s);return l;}
 void row(LinearLayout l,String title,String sub,Runnable r){
  LinearLayout line=box(true);line.setBackground(shape(white,18));line.setPadding(d(6),d(8),d(6),d(8));
  LinearLayout words=box(false);words.addView(label(title,17,ink,true));if(!sub.isEmpty())words.addView(label(sub,13,grey,false));
  flex(line,words);line.addView(label("›",24,green,true));line.setOnClickListener(v->r.run());gap(l);l.addView(line,-1,-2);
 }
 void category(LinearLayout l,String title,Predicate<Photo> rule){
  List<Photo> list=filter(rule);if(list.isEmpty())return;
  row(l,title,list.size()+"개  ·  "+bytes(total(list)),()->open(title,list,false));
 }
 void home(){
  page("사진 · 동영상");LinearLayout l=scroll(),hero=box(false);hero.setBackground(shape(ink,24));hero.setPadding(d(10),d(12),d(10),d(14));
  progress=label(status,14,0xffcdf1c0,true);hero.addView(progress);
  List<Photo> extras=new ArrayList<>();for(List<Photo> g:twins)for(int i=1;i<g.size();i++)if(!locked(g.get(i)))extras.add(g.get(i));
  hero.addView(label(ready?bytes(total(extras)):bytes(total(photos)),34,white,true));
  hero.addView(label(ready?"중복 사본 "+extras.size()+"개 정리 가능":"접근 가능한 전체 용량 · 분석 중에도 둘러볼 수 있어요",14,white,false));
  if(!extras.isEmpty())hero.addView(btn("중복 사본만 검토함에 추가",mint,ink,()->{for(List<Photo> g:twins)selected.remove(g.get(0).key());add(extras);}),-1,-2);
  gap(l);l.addView(hero,-1,-2);
  if(ready&&photos.isEmpty())l.addView(label("표시할 사진이 없어. 접근 권한과 기기 저장소를 확인해 줘.",14,grey,false));
  if(!full())row(l,"접근 권한이 제한됨","사진과 동영상 접근 설정",this::ask);
  List<Photo> movies=filter(p->p.video),pics=filter(p->!p.video);
  gap(l);LinearLayout library=box(true);
  flex(library,btn("사진  "+pics.size()+"\n"+bytes(total(pics)),mint,ink,()->open("모든 사진",pics,false)));
  library.addView(new Space(this),d(8),1);
  flex(library,btn("동영상  "+movies.size()+"\n"+bytes(total(movies)),green,white,()->push(this::moviePage)));
  l.addView(library,-1,-2);
  if(ready){
   List<Photo> suspects=filter(p->!locked(p)&&!p.reason().isEmpty());
   row(l,"정리 후보   "+suspects.size()+"개",bytes(total(suspects))+"  ·  이유별 확인  ·  보호 항목 제외",()->push(this::cleanup));
   row(l,"완전 중복   "+twins.size()+"묶음","사진과 동영상 · 파일 내용 일치",()->groups(true));
   groupRow(l,"비슷한 사진",similar,false);
   groupRow(l,"연속 촬영",bursts,false);
   groupRow(l,"비슷한 동영상",similar,true);
  }
  row(l,"용량 큰 순서로 보기","사진과 영상 함께 보기 · 상위 100개",()->{
   List<Photo> big=new ArrayList<>(photos);big.sort(Comparator.comparingLong((Photo p)->p.size).reversed());
   open("용량 상위 100개",big.subList(0,Math.min(100,big.size())),false);
  });
  String today=new java.text.SimpleDateFormat("yyyy-MM-dd",Locale.KOREA).format(new Date());
  category(l,"오늘 촬영·저장",p->p.date.equals(today));
  category(l,"최근 7일",p->!p.old(7)&&p.time>0);
  category(l,"1년 이상 지난 파일",p->p.old(365));
  row(l,"종류별로 찾기","스크린샷 · 메신저 · GIF · AI 분류",()->go(2));
  row(l,busy?"분석 중지":"다시 분석",busy?"완료한 결과는 기기에 캐시돼요":"새 사진과 변경 사항 반영",()->{
   if(busy){version++;job.cancel(true);busy=false;status="분석 중지됨";render();}else scan();
  });
  l.addView(label("사진은 기기에서만 분석해요. 정리 후보는 틀릴 수 있어요. 휴지통을 비워야 실제 공간이 확보돼요.",13,grey,false));
 }
 void add(List<Photo> list){
  int n=selected.size();for(Photo p:list)if(!locked(p))selected.add(p.key());
  save();toast((selected.size()-n)+"개 추가됨 · 보호 항목 제외");go(3);
 }
 void search(){
  EditText q=new EditText(this);q.setHint("예: 금요일, 2026-12, 음식, cat");
  new AlertDialog.Builder(this).setTitle("이름 · 폴더 · 날짜 · 태그 검색").setView(q).setPositiveButton("검색",(a,b)->{
   String s=q.getText().toString().trim();if(!s.isEmpty())open(s,filter(p->p.matches(s)),false);
  }).setNegativeButton("닫기",null).show();
 }
 void image(ImageView v,Photo p,int size){
  String key=p.key()+"@"+size;v.setTag(key);v.setImageBitmap(null);v.setBackgroundColor(0xffe3e9e1);v.setContentDescription(p.name);
  Bitmap hit=cache.get(key);if(hit!=null){v.setImageBitmap(hit);return;}
  loader.execute(()->{
   if(!key.equals(v.getTag()))return;
   try{
    Bitmap b=getContentResolver().loadThumbnail(Scanner.uri(p),new Size(size,size),null);
    if(size<=320)cache.put(key,b);
    runOnUiThread(()->{if(key.equals(v.getTag()))v.setImageBitmap(b);});
   }catch(Exception ignored){runOnUiThread(()->{if(key.equals(v.getTag()))v.setImageResource(android.R.drawable.ic_menu_report_image);});}
  });
 }
 void groupRow(LinearLayout l,String title,List<List<Photo>> source,boolean video){
  List<List<Photo>> data=new ArrayList<>();
  for(List<Photo> group:source)if(group.get(0).video==video)data.add(group);
  String hint=source==twins?"파일 내용 일치":video?"대표 화면이 비슷하고 길이 차이 1.5초 이내":source==bursts?"같은 폴더 · 3초 간격 이내 3장 이상":"구도와 밝기가 비슷한 사진";
  row(l,title+"   "+data.size()+"묶음",hint,()->push(()->{
   page(title);body.addView(label(hint+" · 직접 비교 후 선택",13,grey,false));
   listRows(data,i->data.get(i).get(0).date,i->open(title,data.get(i),true));
  }));
 }
 void cleanup(){
  page("정리 후보");LinearLayout l=scroll();
  l.addView(label("추천은 틀릴 수 있어. 보호 항목은 제외했어. 사진을 눌러 이유를 보고 바로 삭제하거나 +로 모아 봐.",14,grey,false));
  Map<String,List<Photo>> bins=new LinkedHashMap<>();
  for(Photo p:photos)if(!locked(p)&&!p.reason().isEmpty())bins.computeIfAbsent(p.reason(),x->new ArrayList<>()).add(p);
  if(bins.isEmpty())l.addView(label("지금은 정리 후보가 없어.",16,ink,true));
  bins.forEach((reason,items)->row(l,reason,items.size()+"개 · "+bytes(total(items)),()->open(reason,items,false)));
 }
 void moviePage(){
  page("동영상");LinearLayout l=scroll();
  if(filter(p->p.video).isEmpty())row(l,"표시할 영상이 없어","접근 권한 확인",this::ask);
  category(l,"전체 동영상",p->p.video);
  category(l,"화면 녹화",Photo::recording);
  category(l,"짧은 클립 · 10초 이하",p->p.video&&p.duration>0&&p.duration<=10000);
  category(l,"긴 영상 · 10분 이상",p->p.video&&p.duration>=600000);
  category(l,"대용량 · 100 MB 이상",p->p.video&&p.size>=100000000);
  category(l,"4K급 · 긴 변 3840 이상",p->p.video&&Math.max(p.width,p.height)>=3840);
  category(l,"세로 영상",p->p.video&&p.height>p.width);
  category(l,"가로 영상",p->p.video&&p.width>p.height);
  if(ready){groupRow(l,"중복 동영상",twins,true);groupRow(l,"비슷한 동영상",similar,true);}
 }
 void groups(boolean exact){
  push(()->{page(exact?"중복 파일":"비슷한 사진");List<List<Photo>> data=exact?twins:similar;
   body.addView(label("첫 항목이 보관 추천이야. 묶음을 눌러 비교해 봐.",14,grey,false));
   listRows(data,i->(data.get(i).get(0).video?"영상 ":"사진 ")+data.get(i).get(0).date,i->open("파일 비교",data.get(i),true));
  });
 }
 void listRows(List<List<Photo>> data,IntFunction<String> name,IntConsumer click){
  if(data.isEmpty()){body.addView(label("해당하는 사진이 없어.",16,grey,false));return;}
  ListView lv=new ListView(this);fill(body,lv);lv.setDividerHeight(d(6));
  lv.setAdapter(new BaseAdapter(){
   public int getCount(){return data.size();}
   public Object getItem(int i){return data.get(i);}
   public long getItemId(int i){return i;}
   public View getView(int i,View old,ViewGroup parent){
    LinearLayout line=old==null?box(true):(LinearLayout)old;
    if(old==null){
     line.setBackground(shape(white,14));line.setPadding(d(8),d(8),d(8),d(8));
     for(int j=0;j<3;j++){ImageView im=new ImageView(MainActivity.this);im.setScaleType(ImageView.ScaleType.CENTER_CROP);line.addView(im,d(54),d(60));}
     flex(line,label("",14,ink,true));
    }
    List<Photo> g=data.get(i);
    for(int j=0;j<3;j++){ImageView im=(ImageView)line.getChildAt(j);im.setVisibility(j<g.size()?0:8);if(j<g.size())image(im,g.get(j),240);}
    ((TextView)line.getChildAt(3)).setText(name.apply(i)+"\n"+g.size()+"개   ›");return line;
   }
  });lv.setOnItemClickListener((a,b,i,id)->click.accept(i));
 }
 void by(String title,Function<Photo,String> key){
  push(()->{
   page(title);Map<String,List<Photo>> m=new LinkedHashMap<>();for(Photo p:photos)m.computeIfAbsent(key.apply(p),x->new ArrayList<>()).add(p);
   List<String> names=new ArrayList<>(m.keySet());listRows(new ArrayList<>(m.values()),names::get,i->open(names.get(i),m.get(names.get(i)),false));
  });
 }
 void timeline(){
  page("날짜별 보기");LinearLayout l=scroll();
  row(l,"날짜별","촬영일 기준 · 없으면 저장일",()->by("날짜별",p->p.date+"  "+p.day+"요일"));
  row(l,"월별","연도와 월로 모아 보기",()->by("월별",p->p.date.substring(0,7)));
  gap(l);l.addView(label("요일별",19,ink,true));
  String anniversary=new java.text.SimpleDateFormat("-MM-dd",Locale.KOREA).format(new Date());
  category(l,"지난해까지의 오늘",p->p.old(360)&&p.date.endsWith(anniversary));
  for(String day:"월 화 수 목 금 토 일".split(" "))category(l,day+"요일",p->day.equals(p.day));
 }
 Set<String> members(String name){return new HashSet<>(prefs.getStringSet("in:"+name,Collections.emptySet()));}
 List<String> names(){
  List<String> names=new ArrayList<>();for(String k:prefs.getAll().keySet())if(k.startsWith("rule:"))names.add(k.substring(5));Collections.sort(names);return names;
 }
 void albums(){
  page("앨범");LinearLayout l=scroll();gap(l);l.addView(btn("＋ 내 앨범 만들기",green,white,()->edit(null,null)),-1,-2);
  l.addView(label("원본은 그대로 두고 앱 안에서 묶어 봐. 사진을 길게 누르면 직접 추가할 수 있어.",13,grey,false));
  for(String name:names()){
   String q=prefs.getString("rule:"+name,"");Set<String> ids=members(name);
   List<Photo> list=filter(p->ids.contains(p.key())||p.matches(q));
   row(l,name,list.size()+"개  ·  "+(q.isEmpty()?"직접 추가":q),()->push(()->{
    page(name);body.addView(btn("자동 분류 조건 수정 · 앨범 삭제",mint,green,()->edit(name,null)),-1,-2);grid(list,false);
   }));
  }
  row(l,"기기 폴더","원본 저장 위치별",()->by("기기 폴더",p->p.folder));
  category(l,"보호한 사진 · 즐겨찾기",this::locked);
  category(l,"대용량 사진 · 5 MB 이상",p->!p.video&&p.size>=5000000);
  category(l,"GIF",p->p.name.toLowerCase(Locale.ROOT).endsWith(".gif"));
  category(l,"RAW 원본",p->p.matches(".dng,.arw,.nef,.cr2,.cr3,.raf"));
  category(l,"카메라",p->p.folder.equalsIgnoreCase("Camera"));
  category(l,"편집본 · 내보낸 파일",p->p.matches("edited,편집,export,capcut,jspyt,jogic,lightroom"));
  category(l,"파노라마 · 긴 이미지",p->!p.video&&Math.min(p.width,p.height)>0&&Math.max(p.width,p.height)>2.5*Math.min(p.width,p.height));
  category(l,"스크린샷",Photo::screen);
  category(l,"다운로드",p->p.matches("download,다운로드"));
  category(l,"메신저",p->p.matches("kakao,카카오,telegram,whatsapp,messenger"));
  if(ready){for(String[] s:Scanner.subjects)category(l,s[0],p->p.tags.contains(s[0]));}
  else l.addView(label("분석 완료 후 사물별 앨범이 표시돼.",14,grey,false));
 }
 void edit(String old,Photo photo){
  LinearLayout form=box(false);EditText name=new EditText(this),rule=new EditText(this);name.setHint("앨범 이름");rule.setHint("예: 카페, 커피, coffee");
  if(old!=null){name.setText(old);name.setEnabled(false);rule.setText(prefs.getString("rule:"+old,""));}
  form.addView(name);form.addView(label("파일명, 폴더, 날짜, 요일, AI 태그 중 하나라도 일치하면 추가해. 쉼표로 구분하고 직접 넣을 땐 비워 둬.",14,grey,false));form.addView(rule);
  AlertDialog.Builder b=new AlertDialog.Builder(this).setTitle("내 앨범").setView(form).setNegativeButton("취소",null).setPositiveButton("저장",(a,i)->{
   String s=name.getText().toString().trim();
   if(s.isEmpty()||old==null&&names().contains(s)){toast("다른 앨범 이름을 입력해 줘");return;}
   prefs.edit().putString("rule:"+s,rule.getText().toString().trim()).apply();
   if(photo!=null)toggleMember(s,photo);else go(2);
  });
  if(old!=null)b.setNeutralButton("앨범 삭제",(a,i)->dialog("앨범만 삭제할까?","원본 사진은 유지돼.",()->{prefs.edit().remove("rule:"+old).remove("in:"+old).apply();go(2);}));
  b.show();
 }
 void toggleMember(String s,Photo p){
  Set<String> ids=members(s);boolean add=ids.add(p.key());if(!add)ids.remove(p.key());
  prefs.edit().putStringSet("in:"+s,ids).apply();toast(add?"앨범에 추가했어":"직접 추가 해제 · 자동 조건은 유지돼");if(tab==2)go(2);
 }
 void assign(Photo p){
  List<String> names=names();String[] items=new String[names.size()+1];items[0]="＋ 새 앨범";
  for(int i=0;i<names.size();i++)items[i+1]=(members(names.get(i)).contains(p.key())?"✓  ":"")+names.get(i);
  new AlertDialog.Builder(this).setTitle("직접 추가 / 해제").setItems(items,(a,i)->{if(i==0)edit(null,p);else toggleMember(names.get(i-1),p);}).show();
 }
 void open(String title,List<Photo> list,boolean compare){
  push(()->{page(title);grid(list,compare);});
 }
 void review(){
  page("검토함");List<Photo> list=filter(p->selected.contains(p.key())&&!locked(p));
  if(list.isEmpty()){body.addView(label("아직 선택한 사진이 없어. 사진 오른쪽 위의 +를 누르면 여기에 모여.",16,grey,false));return;}
  List<Photo> batch=list.subList(0,Math.min(list.size(),2000));
  if(batch.size()<list.size())body.addView(label("이번에 검토할 첫 2,000개만 표시해. 나머지 "+(list.size()-2000)+"개은 검토함에 남아.",14,grey,false));
  LinearLayout actions=box(true);
  actions.addView(btn("전체 해제",bg,green,()->dialog("선택을 모두 해제할까?","원본은 그대로 유지돼.",()->{selected.clear();save();render();})));
  flex(actions,btn("휴지통으로 이동",red,white,()->trash(batch)));body.addView(actions);grid(batch,false);
 }
 List<Photo> chosenHere(List<Photo> list){
  List<Photo> out=new ArrayList<>();for(Photo p:list)if(selected.contains(p.key())&&!locked(p))out.add(p);
  return out;
 }
 void grid(List<Photo> list,boolean compare){
  LinearLayout info=box(true);flex(info,label(list.size()+"개 · "+bytes(total(list)),14,grey,true));
  if(!list.isEmpty()&&tab!=3&&!compare)info.addView(btn("모두 선택",mint,green,()->dialog("검토함에 추가할까?","보호 사진을 제외한 이 목록 전체가 선택돼.",()->add(list))));
  GridView g=new GridView(this);
  if(!compare&&tab!=3&&!list.isEmpty()&&pages.size()>1)info.addView(btn("정렬",bg,green,()->{
   new AlertDialog.Builder(this).setTitle("보기 순서").setItems(new String[]{"최신순","오래된 순","용량 큰 순","영상 길이순","파일명순"},(a,i)->{
    Comparator<Photo> time=Comparator.comparingLong(p->p.time);
    list.sort(i==0?time.reversed():i==1?time:i==2?Comparator.comparingLong((Photo p)->p.size).reversed():i==3?Comparator.comparingLong((Photo p)->p.duration).reversed():Comparator.comparing(p->p.name));
    ((BaseAdapter)g.getAdapter()).notifyDataSetChanged();g.setSelection(0);
   }).show();
  }));
  body.addView(info);
  if(list.isEmpty()){body.addView(label("사진이 없어.",16,grey,false));return;}
  if(compare)body.addView(btn("추천 1개 남기고 나머지 검토함에 추가",mint,green,()->{
   selected.remove(list.get(0).key());add(list.subList(1,list.size()));
  }),-1,-2);
  if(tab!=3){
   LinearLayout quick=box(true);
   flex(quick,btn("선택 항목 보호",bg,green,()->{
    List<Photo> chosen=chosenHere(list);
    if(chosen.isEmpty()){toast("오른쪽 위 +로 항목을 선택해 줘");return;}
    dialog(chosen.size()+"개 보호하기","이 목록에서 선택한 항목을 검토함에서 빼고 보호할게.",()->{
     for(Photo p:chosen){safe.add(p.key());selected.remove(p.key());}save();if(ready)regroup();go(tab);
    });
   }));
   flex(quick,btn("선택 항목 삭제",bg,red,()->{
    List<Photo> chosen=chosenHere(list);
    if(chosen.isEmpty()){toast("오른쪽 위 +로 항목을 선택해 줘");return;}
    if(chosen.size()>2000){toast("검토함에서 2,000개씩 처리할 수 있어");return;}
    trash(chosen);
   }));
   body.addView(quick,-1,-2);
  }
  int cols=compare?2:3;g.setNumColumns(cols);g.setHorizontalSpacing(d(4));g.setVerticalSpacing(d(4));fill(body,g);
  g.setAdapter(new BaseAdapter(){
   public int getCount(){return list.size();}
   public Object getItem(int i){return list.get(i);}
   public long getItemId(int i){return i;}
   public View getView(int i,View old,ViewGroup parent){
    Photo p=list.get(i);FrameLayout cell=old==null?new FrameLayout(MainActivity.this):(FrameLayout)old;
    int side=Math.max(d(80),(g.getWidth()-d(4)*(cols-1))/cols);
    cell.setLayoutParams(new AbsListView.LayoutParams(-1,side));
    if(old==null){
     ImageView im=new ImageView(MainActivity.this);im.setScaleType(ImageView.ScaleType.CENTER_CROP);cell.addView(im,-1,-1);
     cell.addView(label("",11,white,true),new FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM));
     cell.addView(label("",18,white,true),new FrameLayout.LayoutParams(d(44),d(44),Gravity.RIGHT|Gravity.TOP));
    }
    image((ImageView)cell.getChildAt(0),p,compare?480:320);
    TextView foot=(TextView)cell.getChildAt(1),tick=(TextView)cell.getChildAt(2);
    foot.setText((p.video?"▶ "+p.length()+"  ":"")+(compare?(i==0?"보관 추천  ":"")+p.width+"×"+p.height+"\n"+bytes(p.size):bytes(p.size)+"\n"+p.date.substring(2)+" "+p.day));
    foot.setBackgroundColor(compare&&i==0?green:0x85000000);
    boolean on=selected.contains(p.key());
    tick.setText(locked(p)?"★":on?"✓":"+");tick.setGravity(Gravity.CENTER);tick.setBackground(shape(on?red:0x99000000,24));
    tick.setContentDescription(locked(p)?"보호됨":on?"선택 해제":"검토함에 추가");
    tick.setOnClickListener(v->{if(toggle(p)){if(tab==3&&pages.size()==1)render();else notifyDataSetChanged();}});
    cell.setOnClickListener(v->preview(list,i,this));cell.setOnLongClickListener(v->{assign(p);return true;});return cell;
   }
  });
 }
 boolean toggle(Photo p){
  if(locked(p)){toast("보호된 사진이야");return false;}
  if(!selected.add(p.key()))selected.remove(p.key());save();reviewTab.setText("검토 "+selected.size());return true;
 }
 void playVideo(Photo p){
  Dialog player=new Dialog(this,android.R.style.Theme_Material_NoActionBar);
  LinearLayout layout=box(false);layout.setPadding(0,d(42),0,d(44));
  layout.addView(btn("닫기",ink,white,player::dismiss),-1,-2);
  FrameLayout frame=new FrameLayout(this);fill(layout,frame);
  VideoView video=new VideoView(this);
  frame.addView(video,new FrameLayout.LayoutParams(-1,-2,Gravity.CENTER));
  player.setContentView(layout);player.setOnDismissListener(v->video.stopPlayback());player.show();
  MediaController bar=new MediaController(this);video.setMediaController(bar);bar.setAnchorView(video);
  video.setOnErrorListener((v,x,y)->{toast("이 형식은 재생할 수 없어");player.dismiss();return true;});
  video.setVideoURI(Scanner.uri(p));video.start();
 }
 void preview(List<Photo> list,int start,BaseAdapter adapter){
  Dialog dlg=new Dialog(this,android.R.style.Theme_Material_NoActionBar);
  LinearLayout l=box(false);l.setPadding(d(10),d(36),d(10),d(36));l.setBackgroundColor(0xff102520);
  TextView details=label("",13,white,false);details.setMaxLines(5);
  ZoomView im=new ZoomView(this);
  LinearLayout controls=box(true),move=box(true),tools=box(true);
  int[] pos={start};boolean[] changed={false};
  Runnable draw=new Runnable(){public void run(){
   Photo p=list.get(pos[0]);im.scale(1,0,0);image(im,p,2048);
   tools.removeAllViews();
   if(p.video)flex(tools,btn("▶ "+p.length(),green,white,()->playVideo(p)));
   flex(tools,btn("공유",ink,white,()->{
    Intent share=new Intent(Intent.ACTION_SEND).setType(p.video?"video/*":"image/*").putExtra(Intent.EXTRA_STREAM,Scanner.uri(p)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    startActivity(Intent.createChooser(share,"공유"));
   }));
   if(!locked(p))flex(tools,btn("바로 삭제",red,white,()->{
    new AlertDialog.Builder(MainActivity.this).setTitle(p.name).setItems(new String[]{"휴지통으로 이동","영구 삭제 · 복구 불가"},(a,i)->{
     dlg.dismiss();removeFiles(Collections.singletonList(p),true,i==1);
    }).setNegativeButton("취소",null).show();
   }));
   details.setText((p.reason().isEmpty()?"":p.reason()+"\n")+p.name+"\n"+p.date+" "+p.day+"요일  ·  "+p.folder+"  ·  "+bytes(p.size)+"\n"+p.width+" × "+p.height+"   "+p.tags);
   controls.removeAllViews();move.removeAllViews();
   flex(move,btn("‹ 이전",ink,white,()->{pos[0]=(pos[0]+list.size()-1)%list.size();run();}));
   flex(move,btn((pos[0]+1)+" / "+list.size(),ink,white,()->dlg.dismiss()));
   flex(move,btn("다음 ›",ink,white,()->{pos[0]=(pos[0]+1)%list.size();run();}));
   flex(controls,btn("앨범",mint,ink,()->{dlg.dismiss();assign(p);}));
   flex(controls,btn(p.star?"즐겨찾기":locked(p)?"보호 해제":"보호",mint,ink,()->{
    if(p.star){toast("갤러리에서 즐겨찾기를 해제해 줘");return;}
    if(!safe.add(p.key()))safe.remove(p.key());selected.remove(p.key());save();changed[0]=true;run();
   }));
   flex(controls,btn(selected.contains(p.key())?"선택 해제":"검토 추가",green,white,()->{if(toggle(p))run();}));
  }};
  l.addView(btn("닫기",ink,white,dlg::dismiss),-1,-2);fill(l,im);l.addView(details);l.addView(tools);l.addView(move);gap(l);l.addView(controls);
  dlg.setContentView(l);dlg.setOnDismissListener(v->{if(changed[0]&&ready)regroup();if(tab==3||changed[0])go(tab);else adapter.notifyDataSetChanged();});dlg.show();draw.run();
 }
 void trash(List<Photo> list){removeFiles(new ArrayList<>(list),false,false);}
 void removeFiles(List<Photo> list,boolean direct,boolean permanent){
  if(confirming)return;

  Runnable request=()->{
   confirming=true;
   new Thread(()->{
    try{
     Set<String> valid=new HashSet<>();for(Photo p:new Scanner(getApplicationContext()).read())if(!p.star)valid.add(p.key());
     runOnUiThread(()->{
      if(isDestroyed()||isFinishing())return;
      ArrayList<android.net.Uri> uris=new ArrayList<>();
      for(Photo p:list){
       if(!valid.contains(p.key())||locked(p)||(!direct&&!selected.contains(p.key()))){confirming=false;toast("사진이 변경됐어. 다시 확인해 줘.");scan();return;}
       uris.add(Scanner.uri(p));
      }
      try{
       PendingIntent intent=permanent?MediaStore.createDeleteRequest(getContentResolver(),uris):MediaStore.createTrashRequest(getContentResolver(),uris,true);
       startIntentSenderForResult(intent.getIntentSender(),42,null,0,0,0);
      }catch(Exception e){confirming=false;toast("삭제 요청 실패 · 사진 접근 권한을 확인해 줘");}
     });
    }catch(Exception e){runOnUiThread(()->{confirming=false;toast("파일 상태를 확인할 수 없어 중단했어");});}
   }).start();
  };
  if(permanent)dialog("영구 삭제할까?",list.get(0).name+"\n휴지통을 거치지 않아 복구할 수 없어.",request);
  else if(direct)request.run();
  else dialog(list.size()+"개를 휴지통으로 보낼까?",bytes(total(list))+" · 시스템에서 한 번 더 확인해.",request);
 }
 @Override protected void onActivityResult(int request,int result,Intent data){
  super.onActivityResult(request,result,data);
  if(request==42){confirming=false;if(result==RESULT_OK){cache.evictAll();toast("삭제 처리 결과를 다시 확인 중이야");scan();}else toast("취소했어. 검토 목록은 유지돼.");}
 }
}
