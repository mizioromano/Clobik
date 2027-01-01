package it.mizio.clobik;

import static android.opengl.GLES30.*;

import android.content.ContentValues;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.opengl.Matrix;
import android.os.Environment;
import android.os.Process;
import android.os.SystemClock;
import android.provider.MediaStore;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.DoubleBuffer;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

/** Il ciclo del visore: telecamera, lavoratori, app.js, disegno. */
final class App extends Thread {
  private static final int GEO = 4096, SLOT = 60000 * 4, DETECTORS = 2;
  volatile boolean visible; private volatile boolean stop; private final MainActivity act;
  private final ConcurrentLinkedQueue<Runnable> inbox = new ConcurrentLinkedQueue<>();
  private Js js; private DoubleBuffer io; private Gl gl; private Cam cam; private final Sound sound = new Sound(); private Panel panel; private final Worker[] det = new Worker[DETECTORS]; private Worker solver;
  private final double[] d = new double[64], pose = new double[7]; private final float[] proj = new float[16], view = new float[16], vp = new float[16], mvp = new float[16], tmp = new float[16];
  private boolean haveFrame; private long liveAt, leaveAt; private String lastError = "";

  App(MainActivity a) { super("visore"); act = a; }
  void stopNow() { stop = true; try { join(1500); } catch (InterruptedException ignored) { } }

  /** Un filo con il suo motore V8. */
  private final class Worker {
    final ExecutorService ex; volatile Js js; Gl.Grab grab; String question; boolean busy; long since;
    Worker(String name, int bytes, int priority, String... files) { ex = Executors.newSingleThreadExecutor(r -> new Thread(() -> { Process.setThreadPriority(priority); r.run(); }, name)); ex.execute(() -> { try { js = new Js(App.this::asset, bytes, files); } catch (Throwable e) { Diario.log("motore " + name, e); } }); }
  }
  private String asset(String n) throws Exception { boolean own = n.equals("app.js") || n.equals("worker.js"); try (InputStream i = act.getAssets().open(own ? n : "js/" + n)) { return new String(i.readAllBytes(), StandardCharsets.UTF_8); } }
  private void oops(String what, Throwable e) { String s = what + ": " + e; if (!s.equals(lastError)) { lastError = s; Diario.log(what, e); } }

  @Override public void run() {
    try {
      Process.setThreadPriority(Process.THREAD_PRIORITY_DISPLAY); String err = Xr.init(act); if (err != null) { Diario.log("OpenXR: " + err); act.runOnUiThread(act::finish); return; }
      gl = new Gl(); panel = new Panel(act); js = new Js(this::asset, 1 << 20, "app.js", "core.js", "scene.js", "track.js", "guide.js"); js.run("boot(memoria)"); io = js.shared.asDoubleBuffer();
      for (int i = 0; i < DETECTORS; i++) det[i] = new Worker("lettura" + i, 480 * 480 * 4, Process.THREAD_PRIORITY_DISPLAY, "worker.js", "core.js", "track.js", "detector-worker.js");
      solver = new Worker("soluzione", 16, Process.THREAD_PRIORITY_DEFAULT, "worker.js", "cube.js", "solve.js", "solver-worker.js"); cam = new Cam(act, gl.camera, () -> act.runOnUiThread(act::askGeneric)); Diario.log("pronto");
      boolean on = false, camOn = false;
      while (!stop) {
        int s = Xr.poll(); if (s == 2 || (leaveAt > 0 && SystemClock.elapsedRealtime() - leaveAt > 2500)) break; boolean now = s == 1;
        if (now != on) { on = now; Diario.log(on ? "sessione attiva" : "sessione in pausa"); if (on) js.call("resumed"); }
        boolean want = on && visible && act.allowed(); if (want != camOn) { camOn = want; liveAt = SystemClock.elapsedRealtime(); if (want) cam.start(); else cam.stop(); }
        if (!on) { Thread.sleep(30); continue; }
        boolean drawn = false, draw = Xr.begin(d); try { if (draw) drawn = frame(camOn); } catch (Exception e) { oops("fotogramma", e); } Xr.release(0); Xr.release(1); Xr.end(drawn);
      }
    } catch (Throwable e) { Diario.log("fermata", e); }
    if (cam != null) cam.quit(); sound.quit(); Diario.log("chiusa"); act.runOnUiThread(act::finishAndRemoveTask);
  }
  private static double ms() { return System.nanoTime() / 1e6; }
  private void matrix(double[] p, int o, int at) { double x = p[o + 3], y = p[o + 4], z = p[o + 5], w = p[o + 6]; double[] m = {1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0, 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, p[o], p[o + 1], p[o + 2], 1}; for (int i = 0; i < 16; i++) { if (at >= 0) io.put(at + i, m[i]); else tmp[i] = (float) m[i]; } }

  private boolean frame(boolean camOn) throws Exception {
    Runnable r; while ((r = inbox.poll()) != null) r.run();
    double now = ms(); io.put(0, now); matrix(d, 0, 2); for (int i = 0; i < 28; i++) io.put(100 + i, d[29 + i]); io.put(20, 0); io.put(250, act.allowed() ? 0 : 1);
    // 1. fotogramma nuovo della telecamera, con la posa della testa nell'istante dello scatto
    boolean shot = false;
    if (cam.fresh.getAndSet(0) > 0) {
      gl.camera.updateTexImage(); gl.camera.getTransformMatrix(gl.camMatrix); long ns = monotonic(gl.camera.getTimestamp()); haveFrame = true; liveAt = SystemClock.elapsedRealtime();
      if (Xr.headAt(ns, pose) || Xr.headAt(System.nanoTime() - 35_000_000L, pose)) { matrix(pose, 0, 22); double[] c = cam.toHead; for (int i = 0; i < 16; i++) io.put(41 + i, c[i]); io.put(18, Cam.W); io.put(19, Cam.H); io.put(38, cam.focal); io.put(21, ns / 1e6); io.put(20, 1); shot = true; }
    } else if (camOn && SystemClock.elapsedRealtime() - liveAt > 2500) { liveAt = SystemClock.elapsedRealtime(); cam.revive(); }
    // 2. pixel pronti -> lavoratore
    for (int i = 0; i < DETECTORS; i++) { Worker w = det[i]; if (w.grab != null && w.js != null && gl.take(w.grab, w.js.shared)) { w.grab = null; send(i, w, w.question); } else if (w.grab != null && now - w.since > 3000) { gl.drop(w.grab); w.grab = null; w.busy = false; js.call("dropped", i); } }
    // 3. logica
    String ev = js.text("frame"); if (ev != null) events(new JSONArray(ev));
    // 4. lavoratore libero -> zona da leggere nel fotogramma appena arrivato
    if (shot) for (int i = 0; i < DETECTORS; i++) { Worker w = det[i]; if (w.busy || w.js == null) continue; String q = js.text("ask", i); if (q != null) { JSONObject o = new JSONObject(q.substring(0, q.indexOf("\"id\"")) + "\"id\":0}"), z = o.getJSONObject("roi"); w.grab = gl.grab(z.getDouble("x"), z.getDouble("y"), z.getDouble("w"), z.getDouble("h"), o.getInt("w"), o.getInt("h")); w.question = q; w.busy = true; w.since = (long) now; } break; }
    return draw();
  }
  private void send(int slot, Worker w, String q) {
    w.ex.execute(() -> { String out = null; double t = ms(); try { out = w.js.text("detectShared", q); } catch (Throwable e) { oops("lettura", e); } double took = ms() - t; String res = out;
      inbox.add(() -> { w.busy = false; try { if (res != null) js.call("result", slot, res, took); else js.call("dropped", slot); } catch (Exception e) { oops("esito", e); } }); });
  }
  /** L'ora dello scatto può arrivare con l'orologio che conta anche la sospensione: la riporta a quello monotono. */
  private static long monotonic(long ns) { long now = System.nanoTime(), a = now - ns; if (a >= 0 && a < 300_000_000L) return ns; long b = SystemClock.elapsedRealtimeNanos() - ns; return now - (b >= 0 && b < 300_000_000L ? b : 35_000_000L); }

  private void events(JSONArray a) throws Exception {
    for (int i = 0; i < a.length(); i++) {
      JSONObject e = a.getJSONObject(i);
      if (e.has("panel")) { panel.paint(e.getJSONObject("panel")); gl.setPanel(panel.bitmap); }
      if (e.has("beep")) sound.beep(e.getJSONArray("beep")); if (e.has("exit")) { Diario.log("uscita"); leaveAt = SystemClock.elapsedRealtime(); Xr.exit(); } if (e.has("permission")) act.runOnUiThread(act::askAgain); if (e.has("log")) Diario.log(e.getString("log"));
      if (e.has("solve")) { String q = e.getJSONObject("solve").toString(); int id = e.getJSONObject("solve").getInt("id");
        solver.ex.execute(() -> { String out = null; double t = ms(); try { solver.js.call("solve", q); for (int k = 0; k < 400 && out == null; k++) { solver.js.pump(); out = solver.js.text("take"); if (out == null) Thread.sleep(5); } } catch (Throwable x) { oops("soluzione", x); } String res = out != null ? out : "{\"id\":" + id + ",\"error\":\"x\"}"; Diario.log("soluzione in " + Math.round(ms() - t) + " ms"); inbox.add(() -> { try { js.call("solved", res); js.pump(); } catch (Exception x) { oops("soluzione", x); } }); }); }
      if (e.has("photo") && haveFrame) photo(e.getJSONObject("photo"));
    }
  }
  private void photo(JSONObject p) {
    Bitmap b = gl.photo();
    new Thread(() -> { try {
      Canvas g = new Canvas(b); Paint q = new Paint(Paint.ANTI_ALIAS_FLAG); q.setStyle(Paint.Style.STROKE); q.setStrokeWidth(4); q.setColor(0xffff4fd8); JSONArray z = p.getJSONArray("quads"); for (int i = 0; i < z.length(); i++) { Path l = new Path(); for (int k = 0; k < 4; k++) { JSONArray c = z.getJSONArray(i).getJSONArray(k); if (k == 0) l.moveTo((float) c.getDouble(0), (float) c.getDouble(1)); else l.lineTo((float) c.getDouble(0), (float) c.getDouble(1)); } l.close(); g.drawPath(l, q); }
      q.setStyle(Paint.Style.FILL); q.setColor(0xffffffff); q.setTextSize(24); q.setShadowLayer(4, 0, 0, 0xff000000); JSONArray t = p.getJSONArray("text"); for (int i = 0; i < t.length(); i++) g.drawText(t.getString(i), 20, 40 + i * 32, q);
      ContentValues v = new ContentValues(); v.put(MediaStore.Images.Media.DISPLAY_NAME, "clobik-" + System.currentTimeMillis() + ".png"); v.put(MediaStore.Images.Media.MIME_TYPE, "image/png"); v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Clobik");
      try (OutputStream o = act.getContentResolver().openOutputStream(act.getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v))) { b.compress(Bitmap.CompressFormat.PNG, 100, o); } Diario.log("foto salvata");
    } catch (Exception e) { Diario.log("foto", e); } }, "foto").start();
  }

  // ---- disegno ----
  private float[] at(int o) { for (int i = 0; i < 16; i++) tmp[i] = (float) io.get(256 + o + i); Matrix.multiplyMM(mvp, 0, vp, 0, tmp, 0); return mvp; }
  private int n(int i) { return (int) io.get(256 + i); }
  private boolean draw() {
    ByteBuffer all = js.shared.duplicate().order(ByteOrder.nativeOrder()); if (n(0) >= 0) gl.upload(0, all, GEO, n(0)); for (int i = 1; i < 4; i++) gl.upload(i, all, GEO + i * SLOT, n(i));
    for (int e = 0; e < 2; e++) {
      if (!Xr.eye(e)) return false; glDisable(GL_SCISSOR_TEST); glDisable(GL_CULL_FACE); glEnable(GL_DEPTH_TEST); glDepthMask(true); glClearColor(0, 0, 0, 0); glClear(GL_COLOR_BUFFER_BIT | GL_DEPTH_BUFFER_BIT);
      int o = 7 + e * 11; float near = 0.05f; Matrix.frustumM(proj, 0, near * (float) Math.tan(d[o + 7]), near * (float) Math.tan(d[o + 8]), near * (float) Math.tan(d[o + 10]), near * (float) Math.tan(d[o + 9]), near, 20); matrix(d, o, -1); Matrix.invertM(view, 0, tmp, 0); Matrix.multiplyMM(vp, 0, proj, 0, view, 0);
      gl.drawPanel(at(10), (float) io.get(256 + 7), (float) io.get(256 + 8)); if (n(4) == 1) { gl.draw(0, at(30)); gl.draw(1, mvp); } if (n(3) > 0) gl.draw(3, at(50));
      at(70); if (haveFrame) gl.drawCamera(mvp, (float) io.get(256 + 5), (float) io.get(256 + 6)); gl.draw(2, mvp); Xr.release(e);
    }
    return true;
  }
}
