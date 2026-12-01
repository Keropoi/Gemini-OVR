// The stock proxy replies with a small vocabulary of calls. Dispatch the known
// functions with data arguments; never run response text as JavaScript.
function dispatchOvrCommand(line) {
  const command = line.trim();
  if (command === 'window.close()') { WebGLSpeechDetectionPlugin.Abort(); window.close(); return; }
  if (command === 'console.log("Init Complete")') return;
  const call = /^(WebGLSpeechDetectionPlugin|WebGLSpeechSynthesisPlugin)\.(\w+)\((.*)\)$/.exec(command);
  if (!call) return;
  const recognition = call[1] === 'WebGLSpeechDetectionPlugin';
  const methods = recognition ? ['Start','Stop','Abort','GetLanguages','SetLanguage'] :
    ['Cancel','GetVoices','CreateSpeechSynthesisUtterance','SetUtterancePitch','SetUtteranceRate',
      'SetUtteranceText','SetUtteranceVoice','SetUtteranceVolume','Speak'];
  if (!methods.includes(call[2])) return;
  const args = JSON.parse('[' + call[3] + ']');
  if (args.length > 2 || !args.every(a => typeof a === 'string' || typeof a === 'number')) return;
  const receiver = recognition ? WebGLSpeechDetectionPlugin : WebGLSpeechSynthesisPlugin;
  receiver[call[2]](...args);
}

(() => {
  const plugin = WebGLSpeechDetectionPlugin;
  let current = null;
  const label = document.createElement('p');
  label.setAttribute('role', 'status');
  document.body.appendChild(label);
  const status = text => { label.textContent = 'Gemini 普通话 · ' + text; };
  function emit(text, final) {
    // OVR uses the confidence field as a display threshold for interim text.
    const result = {isFinal: final, length: 1, alternatives: [{confidence: 1, transcript: text}]};
    proxyData('SpeechDetectionGetResult:' + encodeURIComponent(JSON.stringify({results: [result]})));
  }
  const worklet = `class PCM16 extends AudioWorkletProcessor {
    constructor() { super(); this.buf = new Int16Array(1600); this.used = 0; }
    process(inputs) {
      const data = inputs[0][0];
      if (!data) return true;
      for (const value of data) {
        this.buf[this.used++] = Math.round(Math.max(-1, Math.min(1, value)) * (value < 0 ? 32768 : 32767));
        if (this.used === this.buf.length) {
          this.port.postMessage(this.buf.buffer, [this.buf.buffer]);
          this.buf = new Int16Array(1600); this.used = 0;
        }
      }
      return true;
    }
  } registerProcessor('ovr-gemini-pcm16', PCM16);`;
  function closeMic(s) {
    if (s.node) { s.node.port.onmessage = null; s.node.disconnect(); }
    if (s.mic) s.mic.getTracks().forEach(t => t.stop());
    if (s.ctx && s.ctx.state !== 'closed') s.ctx.close().catch(() => {});
  }
  function dispose(s, graceful) {
    if (current !== s) return;
    current = null;
    clearTimeout(s.timer);
    clearTimeout(s.rotate);
    closeMic(s);
    if (s.ws) {
      const ws = s.ws;
      ws.onclose = ws.onerror = ws.onmessage = null;
      if (graceful && s.ready && ws.readyState === WebSocket.OPEN) ws.send('end');
      if (ws.readyState < WebSocket.CLOSING) ws.close();
    }
    s.buffer = [];
  }
  function fail(s, message) {
    if (current !== s) return;
    dispose(s, false);
    status(message);
  }
  function connect(s) {
    if (current !== s) return;
    s.ready = false;
    const ws = new WebSocket('ws://127.0.0.1:49735/speech');
    s.ws = ws;
    let deliberateRotation = false;
    s.timer = setTimeout(() => fail(s, '连接超时，请检查本机转写程序。'), 15000);
    ws.onmessage = e => {
      if (current !== s || s.ws !== ws) return;
      const msg = JSON.parse(e.data);
      if (msg.error) { fail(s, msg.error); return; }
      if (msg.ready) {
        clearTimeout(s.timer);
        s.ready = true;
        s.retries = 0;
        for (const frame of s.buffer) ws.send(frame);
        s.buffer = [];
        status('正在听写');
        s.rotate = setTimeout(() => {
          // Finish the current segment before switching the ten-minute session.
          deliberateRotation = true; s.ready = false;
          ws.send('end');
        }, 570000);
      }
      if (typeof msg.text === 'string' && msg.text && typeof msg.final === 'boolean') emit(msg.text, msg.final);
    };
    ws.onerror = () => {}; // onclose also fires for connection failures.
    ws.onclose = () => {
      if (current !== s || s.ws !== ws) return;
      clearTimeout(s.timer); clearTimeout(s.rotate);
      s.ready = false;
      if (!deliberateRotation && ++s.retries > 2) {
        fail(s, '连接失败，请打开 Gemini 转写启动程序，再点一次 OVR 麦克风。'); return;
      }
      status('正在重新连接');
      s.timer = setTimeout(() => connect(s), deliberateRotation ? 150 : 600 * s.retries);
    };
  }
  async function start() {
    if (current) return;
    const s = {buffer: [], retries: 0, ready: false};
    current = s;
    status('正在连接 Virtual Desktop 麦克风');
    try {
      if (!window.isSecureContext || location.origin !== 'http://localhost:5000')
        throw Error('请从 OVR Toolkit 打开的本机 Speech Proxy 页面使用。');
      let devices = await navigator.mediaDevices.enumerateDevices();
      const vd = d => d.kind === 'audioinput' && d.deviceId !== 'default' &&
        d.deviceId !== 'communications' && /virtual desktop audio/i.test(d.label);
      let device = devices.find(vd);
      if (!device && !devices.some(d => d.kind === 'audioinput' && d.label)) {
        const permission = await navigator.mediaDevices.getUserMedia({audio: true});
        permission.getTracks().forEach(t => t.stop());
        if (current !== s) return;
        devices = await navigator.mediaDevices.enumerateDevices();
        device = devices.find(vd);
      }
      if (current !== s) return;
      if (!device) throw Error('未发现 Virtual Desktop 麦克风，请连接头显并启用麦克风透传。');
      const mic = await navigator.mediaDevices.getUserMedia({audio: {deviceId: {exact: device.deviceId}, channelCount: 1}});
      if (current !== s) { mic.getTracks().forEach(t => t.stop()); return; }
      s.mic = mic;
      mic.getAudioTracks()[0].onended = () => fail(s, '麦克风已断开。');
      s.ctx = new AudioContext({sampleRate: 16000});
      if (s.ctx.sampleRate !== 16000) throw Error('浏览器无法以 16 kHz 采集。');
      if (s.ctx.state === 'suspended') {
        status('请在此页面点击“启用麦克风”，然后继续。');
        await s.ctx.resume();
      }
      if (current !== s) return;
      const url = URL.createObjectURL(new Blob([worklet], {type: 'text/javascript'}));
      try { await s.ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
      if (current !== s) return;
      s.node = new AudioWorkletNode(s.ctx, 'ovr-gemini-pcm16', {channelCount: 1, channelCountMode: 'explicit'});
      const source = s.ctx.createMediaStreamSource(mic);
      const mute = s.ctx.createGain(); mute.gain.value = 0;
      source.connect(s.node).connect(mute).connect(s.ctx.destination);
      s.node.port.onmessage = e => {
        if (current !== s) return;
        if (s.ready && s.ws.readyState === WebSocket.OPEN) {
          if (s.ws.bufferedAmount > 160000) { fail(s, '网络发送堵塞，请重新开始听写。'); return; }
          s.ws.send(e.data);
        } else if (s.buffer.length < 100) s.buffer.push(e.data);
        else fail(s, '连接等待时间过长，请重新开始听写。');
      };
      connect(s);
    } catch (e) {
      fail(s, e.name === 'NotAllowedError' ? '请在此页面允许浏览器使用麦克风。' : e.message);
    }
  }
  const enable = document.createElement('button');
  enable.textContent = '启用麦克风';
  enable.onclick = async () => {
    try {
      if (current && current.ctx && current.ctx.state === 'suspended') await current.ctx.resume();
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      stream.getTracks().forEach(t => t.stop());
      if (!current) status('已授权，可在 OVR 点击麦克风');
    } catch { status('请在浏览器中允许麦克风权限。'); }
  };
  document.body.appendChild(enable);
  plugin.Init = () => { proxyData('SpeechDetectionInit:'); status('就绪'); };
  plugin.IsAvailable = () => proxyData('SpeechDetectionIsAvailable:true');
  plugin.Start = start;
  plugin.Stop = () => { if (current) dispose(current, true); status('已停止'); };
  plugin.Abort = () => { if (current) dispose(current, false); status('已取消'); };
  plugin.SetLanguage = () => {}; // The adapter always requests Simplified Mandarin.
  window.addEventListener('pagehide', plugin.Abort);
})();
