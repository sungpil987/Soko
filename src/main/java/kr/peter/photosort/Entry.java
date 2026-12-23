package kr.peter.photosort;
import java.io.*;
import java.util.*;
import java.security.MessageDigest;

class Entry {
 final File file;
 final long size,time;
 final String name,type;
 Entry(File file){
  this.file=file;size=file.length();time=file.lastModified();name=file.getName();
  type=kind(name);
 }
 static String kind(String name){
  String ext=name.substring(name.lastIndexOf('.')+1).toLowerCase(Locale.ROOT);
  switch(ext){
   case "jpg":case "jpeg":case "gif":case "png":case "bmp":case "heic":case "heif":case "webp":case "avif":case "dng":case "tiff":case "mp4":case "mov":case "webm":case "avi":case "mkv":case "3gp":case "m4v":case "wmv":return "미디어";
   case "doc":case "docx":case "txt":case "md":case "ppt":case "pptx":case "xls":case "xlsx":case "csv":case "hwp":case "hwpx":case "odt":case "epub":case "rtf":return "문서";
   case "pdf":return "PDF";
   case "apk":case "apks":case "xapk":case "apkm":case "aab":return "앱 설치 파일";
   case "zip":case "rar":case "7z":case "tar":case "gz":case "alz":case "egg":case "bz2":return "압축 파일";
   case "mp3":case "flac":case "wav":case "m4a":case "aac":case "amr":case "ogg":case "opus":case "wma":return "음악 · 녹음";
   case "srt":case "lrc":case "vtt":case "ass":case "smi":return "자막 · 가사";
   case "ttf":case "otf":case "woff":case "woff2":return "폰트";
   case "crdownload":case "part":case "tmp":case "download":return "미완료 · 임시";
   default:return "기타";
  }
 }
 boolean same(){return file.isFile()&&file.length()==size&&file.lastModified()==time;}
 static boolean safe(String s){return !s.trim().isEmpty()&&!s.startsWith(".")&&!s.contains("/")&&!s.contains("\\")&&s.indexOf(0)<0;}
 String digest()throws Exception{
  MessageDigest md=MessageDigest.getInstance("SHA-256");
  try(InputStream input=new BufferedInputStream(new FileInputStream(file))){
   byte[] buf=new byte[131072];for(int n;(n=input.read(buf))!=-1;){
    if(Thread.currentThread().isInterrupted())throw new InterruptedIOException();
    md.update(buf,0,n);
   }
  }
  if(!same())throw new IOException();
  return Base64.getEncoder().encodeToString(md.digest());
 }
 static List<Entry> copies(List<Entry> files){
  Map<Long,List<Entry>> sizes=new HashMap<>();List<Entry> out=new ArrayList<>();
  for(Entry e:files)if(e.size>0)sizes.computeIfAbsent(e.size,k->new ArrayList<>()).add(e);
  for(List<Entry> group:sizes.values()){
   if(group.size()<2)continue;
   group.sort(Comparator.comparingLong(e->e.time));
   Set<String> seen=new HashSet<>();
   for(Entry e:group){
    if(Thread.currentThread().isInterrupted())return out;
    try{if(!seen.add(e.digest()))out.add(e);}catch(Exception ignored){}
   }
  }
  return out;
 }
}