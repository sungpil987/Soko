package kr.peter.photosort;
import org.junit.*;
import org.junit.rules.TemporaryFolder;
import static org.junit.Assert.*;
import java.io.*;
import java.nio.file.*;
import java.util.*;
public class EntryTest {
 @Rule public TemporaryFolder dir=new TemporaryFolder();
 @Test public void kinds(){
  assertEquals("앱 설치 파일",Entry.kind("app.APK"));assertEquals("자막 · 가사",Entry.kind("t.srt"));
  assertEquals("미디어",Entry.kind("a.MOV"));assertEquals("문서",Entry.kind("계약.hwpx"));
 }
 @Test public void names(){
  for(String n:new String[]{"..","a/b",".hidden","../etc"," "})assertFalse(Entry.safe(n));assertTrue(Entry.safe("카페 예산.xlsx"));
 }
 @Test public void duplicate()throws Exception{
  File a=dir.newFile(),b=dir.newFile(),c=dir.newFile();
  Files.write(a.toPath(),new byte[]{1});Files.write(b.toPath(),new byte[]{1});Files.write(c.toPath(),new byte[]{2});
  a.setLastModified(100000);List<Entry> copies=Entry.copies(Arrays.asList(new Entry(b),new Entry(a),new Entry(c)));
  assertEquals(1,copies.size());assertEquals(b,copies.get(0).file);Files.write(b.toPath(),new byte[]{1,2});assertFalse(copies.get(0).same());
 }
}