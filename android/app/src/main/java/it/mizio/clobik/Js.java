package it.mizio.clobik;

import com.caoccao.javet.interop.V8Host;
import com.caoccao.javet.interop.V8Runtime;
import com.caoccao.javet.values.V8Value;
import com.caoccao.javet.values.reference.V8ValueArrayBuffer;
import com.caoccao.javet.values.reference.V8ValueGlobalObject;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/** Un motore V8 con i suoi file e una memoria condivisa con Java. Va usato sempre dallo stesso filo. */
final class Js implements AutoCloseable {
  interface Source { String read(String name) throws Exception; }
  final ByteBuffer shared;
  private final V8Runtime v8; private final V8ValueGlobalObject global; private final V8ValueArrayBuffer array;

  Js(Source src, int bytes, String... files) throws Exception {
    v8 = V8Host.getV8Instance().createV8Runtime();
    for (String f : files) v8.getExecutor(src.read(f)).setResourceName(f).executeVoid();
    global = v8.getGlobalObject(); array = v8.createV8ValueArrayBuffer(bytes); shared = array.getByteBuffer().order(ByteOrder.nativeOrder()); global.set("memoria", array);
  }
  void run(String code) throws Exception { v8.getExecutor(code).executeVoid(); }
  void call(String f, Object... a) throws Exception { global.invokeVoid(f, a); }
  String text(String f, Object... a) throws Exception { try (V8Value v = global.invoke(f, a)) { return v == null || v.isNullOrUndefined() ? null : v.toString(); } }
  /** Fa avanzare le promesse in sospeso. */
  void pump() { v8.await(); }
  @Override public void close() throws Exception { array.close(); global.close(); v8.close(); }
}
