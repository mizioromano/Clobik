package it.mizio.clobik;

import static android.opengl.GLES30.*;

import android.graphics.Bitmap;
import android.graphics.SurfaceTexture;
import android.opengl.GLES11Ext;
import android.opengl.GLUtils;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/** Disegno e lettura della telecamera con la scheda grafica: stessi passaggi di scene.js. */
final class Gl {
  private static final String FLAT = "uniform mat4 m;uniform vec2 s;out vec2 u;void main(){u=vec2(gl_VertexID&1,gl_VertexID>>1);gl_Position=m*vec4((u-.5)*s*vec2(1.,-1.),0.,1.);}";
  private static final String FULL = "uniform vec4 r;out vec2 u;void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1);u=r.xy+p*r.zw;gl_Position=vec4(p*2.-1.,0.,1.);}";
  private static final String OES = "uniform samplerExternalOES t;uniform mat4 x;vec4 cam(vec2 u){return texture(t,(x*vec4(u.x,1.-u.y,0.,1.)).xy);}";
  /** Lettura di una zona in corso: i pixel arrivano qualche millisecondo dopo, senza fermare il disegno. */
  static final class Grab { int buf; long sync; int n; }
  final SurfaceTexture camera; final float[] camMatrix = new float[16];
  private final int mesh, pan, show, first, blur, edge, camTex, panTex, empty; private final int[] vao = new int[4], vbo = new int[4], count = new int[4], tex = new int[2], fbo = new int[3], outTex = new int[3]; private int ow, oh;
  private final java.util.ArrayDeque<Integer> free = new java.util.ArrayDeque<>();

  private static int prog(String v, String f) {
    int p = glCreateProgram(); String[] s = {v, f};
    for (int i = 0; i < 2; i++) { int h = glCreateShader(i == 0 ? GL_VERTEX_SHADER : GL_FRAGMENT_SHADER); boolean ext = s[i].contains("External"); glShaderSource(h, "#version 300 es\n" + (ext ? "#extension GL_OES_EGL_image_external_essl3 : require\n" : "") + "precision highp float;" + s[i]); glCompileShader(h); int[] ok = new int[1]; glGetShaderiv(h, GL_COMPILE_STATUS, ok, 0); if (ok[0] == 0) throw new IllegalStateException("shader: " + glGetShaderInfoLog(h)); glAttachShader(p, h); }
    glLinkProgram(p); int[] ok = new int[1]; glGetProgramiv(p, GL_LINK_STATUS, ok, 0); if (ok[0] == 0) throw new IllegalStateException("shader: " + glGetProgramInfoLog(p)); return p;
  }
  private static int u(int p, String n) { return glGetUniformLocation(p, n); }
  private static int texture(int kind, boolean mip) { int[] t = new int[1]; glGenTextures(1, t, 0); glBindTexture(kind, t[0]); glTexParameteri(kind, GL_TEXTURE_MIN_FILTER, mip ? GL_LINEAR_MIPMAP_LINEAR : GL_LINEAR); glTexParameteri(kind, GL_TEXTURE_MAG_FILTER, GL_LINEAR); glTexParameteri(kind, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE); glTexParameteri(kind, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE); return t[0]; }

  Gl() {
    mesh = prog("layout(location=0) in vec3 a;layout(location=1) in vec3 c;uniform mat4 m;out vec3 k;void main(){k=c;gl_Position=m*vec4(a,1.);}", "in vec3 k;out vec4 o;void main(){o=vec4(k,1.);}");
    pan = prog(FLAT, "in vec2 u;uniform sampler2D t;out vec4 o;void main(){o=texture(t,u);if(o.a<.01)discard;}");
    show = prog(FLAT, "in vec2 u;out vec4 o;" + OES + "void main(){o=vec4(cam(u).rgb,1.);}");
    String head = "in vec2 u;uniform vec2 d;out vec4 o;", four = "void main(){o=.25*(T(u+d)+T(u-d)+T(u+vec2(d.x,-d.y))+T(u+vec2(-d.x,d.y)));}";
    first = prog(FULL, head + OES + four.replace("T(", "cam(")); blur = prog(FULL, head + "uniform sampler2D t;" + four.replace("T(", "texture(t,"));
    edge = prog(FULL, head + "uniform sampler2D t;void main(){vec3 c=texture(t,u).rgb,a=texture(t,u+vec2(d.x,0.)).rgb,b=texture(t,u-vec2(d.x,0.)).rgb,e=texture(t,u+vec2(0.,d.y)).rgb,f=texture(t,u-vec2(0.,d.y)).rgb;"
      + "vec3 m=max(max(abs(a-b),abs(e-f)),max(abs(2.*c-a-b),abs(2.*c-e-f)));o=vec4(c,min(max(m.r,max(m.g,m.b)),254./255.));}");
    camTex = texture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, false); camera = new SurfaceTexture(camTex); panTex = texture(GL_TEXTURE_2D, true); glGenFramebuffers(3, fbo, 0); for (int i = 0; i < 3; i++) outTex[i] = texture(GL_TEXTURE_2D, false);
    int[] e = new int[1]; glGenVertexArrays(1, e, 0); empty = e[0]; glGenVertexArrays(4, vao, 0); glGenBuffers(4, vbo, 0);
    for (int i = 0; i < 4; i++) { glBindVertexArray(vao[i]); glBindBuffer(GL_ARRAY_BUFFER, vbo[i]); for (int k = 0; k < 2; k++) { glEnableVertexAttribArray(k); glVertexAttribPointer(k, 3, GL_FLOAT, false, 24, k * 12); } } glBindVertexArray(0);
  }
  void upload(int i, ByteBuffer src, int offset, int n) { count[i] = n; if (n == 0) return; ByteBuffer b = src.duplicate(); b.position(offset); glBindBuffer(GL_ARRAY_BUFFER, vbo[i]); glBufferData(GL_ARRAY_BUFFER, n * 24, b.slice(), GL_DYNAMIC_DRAW); }
  void draw(int i, float[] mvp) { if (count[i] == 0) return; glUseProgram(mesh); glUniformMatrix4fv(u(mesh, "m"), 1, false, mvp, 0); glBindVertexArray(vao[i]); glDrawArrays(GL_TRIANGLES, 0, count[i]); }
  void setPanel(Bitmap b) { glActiveTexture(GL_TEXTURE0); glBindTexture(GL_TEXTURE_2D, panTex); GLUtils.texImage2D(GL_TEXTURE_2D, 0, b, 0); glGenerateMipmap(GL_TEXTURE_2D); }
  private void flat(int p, int kind, int t, float[] mvp, float w, float h) { glUseProgram(p); glUniformMatrix4fv(u(p, "m"), 1, false, mvp, 0); glUniform2f(u(p, "s"), w, h); glBindVertexArray(empty); glActiveTexture(GL_TEXTURE0); glBindTexture(kind, t); glDrawArrays(GL_TRIANGLE_STRIP, 0, 4); }
  void drawPanel(float[] mvp, float w, float h) { glEnable(GL_BLEND); glBlendFunc(GL_ONE, GL_ONE_MINUS_SRC_ALPHA); flat(pan, GL_TEXTURE_2D, panTex, mvp, w, h); glDisable(GL_BLEND); }
  void drawCamera(float[] mvp, float w, float h) { glUseProgram(show); glUniformMatrix4fv(u(show, "x"), 1, false, camMatrix, 0); flat(show, GLES11Ext.GL_TEXTURE_EXTERNAL_OES, camTex, mvp, w, h); }

  private void firstPass(double x, double y, double w, double h, int w0, int h0) {
    glDisable(GL_DEPTH_TEST); glDisable(GL_BLEND); glBindVertexArray(empty); glViewport(0, 0, w0, h0); glActiveTexture(GL_TEXTURE0); glUseProgram(first); glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, camTex); glUniformMatrix4fv(u(first, "x"), 1, false, camMatrix, 0);
    glUniform4f(u(first, "r"), (float) (x / Cam.W), (float) (y / Cam.H), (float) (w / Cam.W), (float) (h / Cam.H)); glUniform2f(u(first, "d"), (float) (w / w0 / 4 / Cam.W), (float) (h / h0 / 4 / Cam.H));
  }
  /** Avvia la lettura della zona x,y,w,h ridotta a w0 x h0: rgb sfocato, bordi nell'alfa. */
  Grab grab(double x, double y, double w, double h, int w0, int h0) {
    for (int i = 0; i < 3; i++) {
      glBindFramebuffer(GL_FRAMEBUFFER, fbo[i]);
      if (ow != w0 || oh != h0) { glBindTexture(GL_TEXTURE_2D, outTex[i]); glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, w0, h0, 0, GL_RGBA, GL_UNSIGNED_BYTE, null); glFramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, outTex[i], 0); }
      if (i == 0) firstPass(x, y, w, h, w0, h0); else { int p = i == 1 ? blur : edge; float k = i == 1 ? 0.5f : 1; glUseProgram(p); glBindTexture(GL_TEXTURE_2D, outTex[i - 1]); glUniform4f(u(p, "r"), 0, 0, 1, 1); glUniform2f(u(p, "d"), k / w0, k / h0); }
      glDrawArrays(GL_TRIANGLE_STRIP, 0, 4);
    }
    ow = w0; oh = h0; Grab g = new Grab(); g.n = w0 * h0 * 4; if (free.isEmpty()) { int[] b = new int[1]; glGenBuffers(1, b, 0); g.buf = b[0]; } else g.buf = free.pop();
    glBindBuffer(GL_PIXEL_PACK_BUFFER, g.buf); glBufferData(GL_PIXEL_PACK_BUFFER, g.n, null, GL_STREAM_READ); glReadPixels(0, 0, w0, h0, GL_RGBA, GL_UNSIGNED_BYTE, 0); glBindBuffer(GL_PIXEL_PACK_BUFFER, 0);
    g.sync = glFenceSync(GL_SYNC_GPU_COMMANDS_COMPLETE, 0); glFlush(); glBindFramebuffer(GL_FRAMEBUFFER, 0); return g;
  }
  /** Copia i pixel se sono pronti. */
  boolean take(Grab g, ByteBuffer out) {
    int s = glClientWaitSync(g.sync, 0, 0); if (s == GL_TIMEOUT_EXPIRED) return false; glBindBuffer(GL_PIXEL_PACK_BUFFER, g.buf); ByteBuffer p = (ByteBuffer) glMapBufferRange(GL_PIXEL_PACK_BUFFER, 0, g.n, GL_MAP_READ_BIT); if (p != null) { ByteBuffer o = out.duplicate(); o.clear(); p.limit(g.n); o.put(p); glUnmapBuffer(GL_PIXEL_PACK_BUFFER); }
    glBindBuffer(GL_PIXEL_PACK_BUFFER, 0); drop(g); return p != null;
  }
  void drop(Grab g) { glDeleteSync(g.sync); free.push(g.buf); }
  /** Il fotogramma intero, solo per il pulsante Foto. */
  Bitmap photo() {
    int[] t = {texture(GL_TEXTURE_2D, false)}, f = new int[1]; glGenFramebuffers(1, f, 0); glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, Cam.W, Cam.H, 0, GL_RGBA, GL_UNSIGNED_BYTE, null); glBindFramebuffer(GL_FRAMEBUFFER, f[0]); glFramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, t[0], 0);
    firstPass(0, 0, Cam.W, Cam.H, Cam.W, Cam.H); glDrawArrays(GL_TRIANGLE_STRIP, 0, 4); ByteBuffer b = ByteBuffer.allocateDirect(Cam.W * Cam.H * 4).order(ByteOrder.nativeOrder()); glReadPixels(0, 0, Cam.W, Cam.H, GL_RGBA, GL_UNSIGNED_BYTE, b); glBindFramebuffer(GL_FRAMEBUFFER, 0); glDeleteFramebuffers(1, f, 0); glDeleteTextures(1, t, 0);
    for (int i = 3; i < b.capacity(); i += 4) b.put(i, (byte) 255); Bitmap m = Bitmap.createBitmap(Cam.W, Cam.H, Bitmap.Config.ARGB_8888); m.copyPixelsFromBuffer(b); return m;
  }
}
