// Runs the Rust engine (engine.wasm) off the main thread so the 3D scene
// keeps animating while the bot thinks.

let w = null;
const enc = new TextEncoder();
const dec = new TextDecoder();

function output() {
  return dec.decode(new Uint8Array(w.memory.buffer, w.output_ptr(), w.output_len()));
}

function input(text) {
  const bytes = enc.encode(text);
  new Uint8Array(w.memory.buffer, w.input_buffer(bytes.length), bytes.length).set(bytes);
}

function state() {
  w.state();
  const [fen, status, check, legal] = output().split('\n');
  return { fen, status, inCheck: check === '1', legal: legal ? legal.split(' ') : [] };
}

self.onmessage = (e) => {
  const msg = e.data;
  if (msg.type === 'reset') {
    w.reset();
    self.postMessage({ type: 'state', state: state() });
  } else if (msg.type === 'move') {
    input(msg.uci);
    const ok = w.play_move() === 1;
    self.postMessage({ type: 'moved', ok, uci: msg.uci, state: state() });
  } else if (msg.type === 'think') {
    w.think(msg.ms);
    const uci = output();
    input(uci);
    w.play_move();
    self.postMessage({ type: 'botmove', uci, state: state() });
  }
};

(async () => {
  const res = await fetch('./engine.wasm');
  const { instance } = await WebAssembly.instantiateStreaming(res, {
    env: { js_now_ms: () => performance.now() },
  });
  w = instance.exports;
  self.postMessage({ type: 'ready', state: state() });
})().catch((err) => self.postMessage({ type: 'error', message: String(err) }));
