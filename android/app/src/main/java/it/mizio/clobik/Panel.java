package it.mizio.clobik;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PorterDuff;
import android.graphics.Typeface;
import org.json.JSONArray;
import org.json.JSONObject;

/** Disegna il pannello descritto da app.js. */
final class Panel {
  final Bitmap bitmap = Bitmap.createBitmap(1024, 389, Bitmap.Config.ARGB_8888);
  private final Canvas g = new Canvas(bitmap); private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG), line = new Paint(Paint.ANTI_ALIAS_FLAG), ink = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
  private static final int BLUE = 0xff0046ad, DARK = 0xff00296b, PALE = 0xffcfe0ff, PINK = 0xffff4fd8, NIGHT = 0xff14021a;
  Panel(Context c) { ink.setTypeface(Typeface.createFromAsset(c.getAssets(), "Rubik.ttf")); line.setStyle(Paint.Style.STROKE); line.setStrokeCap(Paint.Cap.ROUND); line.setStrokeJoin(Paint.Join.ROUND); }
  private void font(float px, int weight, int color, Paint.Align a) { ink.setTextSize(px); ink.setFontVariationSettings("'wght' " + weight); ink.setColor(color); ink.setTextAlign(a); }
  private void box(float x, float y, float w, float h, float r, int c) { fill.setColor(c); g.drawRoundRect(x, y, x + w, y + h, r, r, fill); }
  private void fit(String s, float x, float y, float px, int weight, int color) { do font(px, weight, color, Paint.Align.LEFT); while (ink.measureText(s) > 1024 - x - 40 && (px -= 2) > 20); g.drawText(s, x, y, ink); }
  void paint(JSONObject p) throws Exception {
    g.drawColor(0, PorterDuff.Mode.CLEAR); JSONObject sig = p.optJSONObject("signal"); int H = bitmap.getHeight(); box(8, 8, 1008, H - 16, 40, BLUE);
    if (sig != null) {
      boolean ok = sig.getBoolean("ok"); int tint = ok ? 0xff2fe07f : 0xffffd500; String t = sig.getString("text"); line.setColor(tint); line.setStrokeWidth(14); g.drawRoundRect(8, 8, 1016, H - 8, 40, 40, line);
      font(34, 700, 0xff06210f, Paint.Align.LEFT); float pill = 44 + ink.measureText(t) + 84; box(44, 34, pill - 44, 56, 28, tint); g.drawText(t, 106, 74, ink); line.setColor(0xff06210f); line.setStrokeWidth(7); Path k = new Path();
      if (ok) { k.moveTo(68, 63); k.lineTo(77, 73); k.lineTo(92, 51); } else { k.moveTo(80, 48); k.lineTo(80, 63); k.moveTo(80, 76); k.lineTo(80, 76.1f); } g.drawPath(k, line);
      font(23, 500, PALE, Paint.Align.RIGHT); String s = p.getString("stats"); if (684 - ink.measureText(s) > pill + 12) g.drawText(s, 684, 70, ink);
    }
    fit(p.getString("a"), 44, sig != null ? 168 : 110, 66, 800, Color.WHITE); fit(p.getString("b"), 44, sig != null ? 224 : 166, 38, 500, PALE);
    JSONArray cells = p.optJSONArray("cells");
    if (cells != null) for (int i = 0; i < 6; i++) for (int j = 0; j < 9; j++) { JSONArray c = cells.getJSONArray(i).getJSONArray(j); fill.setColor(Color.rgb(c.getInt(0), c.getInt(1), c.getInt(2))); float x = 44 + i * 108 + (j % 3) * 31, y = 256 + (j / 3) * 31; g.drawRect(x, y, x + 29, y + 29, fill); }
    JSONArray bs = p.getJSONArray("buttons"); String hover = p.isNull("hover") ? "" : p.getString("hover");
    for (int i = 0; i < bs.length(); i++) { JSONObject b = bs.getJSONObject(i); boolean on = hover.equals(b.getString("id")), main = b.getBoolean("main"); float x = b.getInt("x"), y = b.getInt("y"), w = b.getInt("w"), h = b.getInt("h"); box(x, y, w, h, 23, on ? Color.WHITE : main ? PINK : DARK); font(h > 80 ? 36 : 32, 600, on || main ? NIGHT : Color.WHITE, Paint.Align.CENTER); g.drawText(b.getString("label"), x + w / 2, y + h / 2 + 12, ink); }
  }
}
