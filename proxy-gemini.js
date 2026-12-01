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
  let mode = '';
  const modes = [
    {id: 'cmn-Hans-CN', label: '普通话听写', mode: ''},
    {id: 'ja-x-ovr-leda', label: '中译日 · Leda', mode: 'ja'},
    {id: 'zh-x-ovr-leda', label: '中文换声 · Leda', mode: 'zh'}
  ];
  const label = document.createElement('p');
  label.setAttribute('role', 'status');
  document.body.appendChild(label);
  const status = text => { label.textContent = 'Gemini Mandarin · ' + text; };
  function emit(text, final) {
    // OVR uses the confidence field as a display threshold for interim text.
    const result = {isFinal: final, length: 1, alternatives: [{confidence: 1, transcript: text}]};
    proxyData('SpeechDetectionGetResult:' + encodeURIComponent(JSON.stringify({results: [result]})));
  }
  const worklet = `class PCM16 extends AudioWorkletProcessor {
    constructor() {
      super(); this.buf = new Int16Array(1600); this.used = 0;
      this.port.onmessage = () => {
        if (this.used) this.port.postMessage(this.buf.slice(0, this.used).buffer);
        this.port.postMessage(null); this.finished = true;
      };
    }
    process(inputs) {
      if (this.finished) return false;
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
    if (s.node) { s.node.port.onmessage = null; s.node.disconnect(); s.node = null; }
    if (s.mic) s.mic.getTracks().forEach(t => t.stop());
    if (s.ctx && s.ctx.state !== 'closed') s.ctx.close().catch(() => {});
    s.ctx = null;
  }
  function play(s, bytes) {
    const pcm = new Int16Array(bytes);
    if (!pcm.length) return;
    const ctx = s.output;
    const buffer = ctx.createBuffer(1, pcm.length, 24000);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) samples[i] = pcm[i] / 32768;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    s.sources.add(source);
    source.onended = () => {
      source.disconnect();
      s.sources.delete(source);
      if (s.drained && !s.sources.size) dispose(s, false);
    };
    const when = Math.max(ctx.currentTime, s.playAt);
    source.start(when);
    s.playAt = when + buffer.duration;
  }
  function dispose(s, graceful) {
    if (current !== s) return;
    current = null;
    clearTimeout(s.timer);
    clearTimeout(s.rotate);
    closeMic(s);
    if (s.output) s.output.close().catch(() => {});
    if (s.ws) {
      const ws = s.ws;
      ws.onclose = ws.onerror = ws.onmessage = null;
      if (graceful && s.ready && ws.readyState === WebSocket.OPEN) ws.send('end');
      if (ws.readyState < WebSocket.CLOSING) ws.close();
    }
    s.buffer = [];
  }
  function waitForVoiceTail(s) {
    clearTimeout(s.timer);
    s.timer = setTimeout(() => s.ws.close(), 15000);
  }
  function endInput(s) {
    if (!s.ready || !s.ws || s.ws.readyState !== WebSocket.OPEN) return;
    s.ready = false;
    s.ending = true;
    s.ws.send('end');
    if (s.mode) waitForVoiceTail(s);
  }
  function fail(s, message) {
    if (current !== s) return;
    dispose(s, false);
    status(message);
  }
  function connect(s) {
    if (current !== s) return;
    s.ready = false;
    s.ending = false;
    const ws = new WebSocket('ws://127.0.0.1:49735/speech' + (s.mode ? '?mode=' + s.mode : ''));
    ws.binaryType = 'arraybuffer';
    s.ws = ws;
    let deliberateRotation = false;
    s.timer = setTimeout(() => fail(s, 'Connection timed out. Check that Gemini-OVR is running.'), 15000);
    ws.onmessage = e => {
      if (current !== s || s.ws !== ws) return;
      if (e.data instanceof ArrayBuffer) {
        if (s.ending) waitForVoiceTail(s);
        play(s, e.data);
        return;
      }
      const msg = JSON.parse(e.data);
      if (msg.error) { fail(s, msg.error); return; }
      if (msg.ready) {
        clearTimeout(s.timer);
        s.ready = true;
        s.retries = 0;
        for (const frame of s.buffer) ws.send(frame);
        s.buffer = [];
        if (s.stopping && !s.node) { endInput(s); return; }
        status('Listening');
        s.rotate = setTimeout(() => {
          // Finish the current segment before switching the ten-minute session.
          deliberateRotation = true;
          endInput(s);
        }, 570000);
      }
      if (msg.interrupted) {
        for (const source of s.sources) source.stop();
        s.playAt = 0;
      }
      if (msg.turnComplete && s.ending) ws.close();
      if (typeof msg.text === 'string' && msg.text && typeof msg.final === 'boolean') emit(msg.text, msg.final);
    };
    ws.onerror = () => {}; // onclose also fires for connection failures.
    ws.onclose = () => {
      if (current !== s || s.ws !== ws) return;
      clearTimeout(s.timer); clearTimeout(s.rotate);
      s.ready = false;
      if (s.stopping) {
        s.drained = true;
        if (!s.sources.size) dispose(s, false);
        status('Stopped');
        return;
      }
      if (!deliberateRotation && ++s.retries > 2) {
        fail(s, 'Connection failed. Run Start-Gemini-OVR.cmd, then tap the OVR microphone again.'); return;
      }
      status('Reconnecting');
      s.timer = setTimeout(() => connect(s), deliberateRotation ? 150 : 600 * s.retries);
    };
  }
  async function start() {
    if (current && current.stopping) dispose(current, false);
    if (current) return;
    const s = {mode, buffer: [], retries: 0, ready: false, sources: new Set(), playAt: 0};
    current = s;
    status('Connecting to the Virtual Desktop microphone');
    try {
      if (!window.isSecureContext || location.origin !== 'http://localhost:5000')
        throw Error('Use the local Speech Proxy page opened by OVR Toolkit.');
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
      if (!device) throw Error('Virtual Desktop microphone not found. Connect your headset and enable microphone passthrough.');
      const mic = await navigator.mediaDevices.getUserMedia({audio: {deviceId: {exact: device.deviceId}, channelCount: 1}});
      if (current !== s) { mic.getTracks().forEach(t => t.stop()); return; }
      s.mic = mic;
      mic.getAudioTracks()[0].onended = () => fail(s, 'The microphone disconnected.');
      if (s.mode) {
        const outputs = await navigator.mediaDevices.enumerateDevices();
        if (current !== s) return;
        const cable = outputs.find(d => d.kind === 'audiooutput' && d.deviceId !== 'default' &&
          d.deviceId !== 'communications' && /\bCABLE Input\b/i.test(d.label));
        if (!cable) throw Error('Install or enable VB-CABLE (CABLE Input) for Leda voice.');
        s.output = new AudioContext();
        if (!s.output.setSinkId) throw Error('Open Speech Proxy in current Chrome or Edge for audio routing.');
        await s.output.setSinkId(cable.deviceId);
        if (current !== s) return;
        if (s.output.state === 'suspended') {
          status('Click Enable microphone on this page to enable Leda audio.');
          await s.output.resume();
        }
        if (current !== s) return;
      }
      s.ctx = new AudioContext({sampleRate: 16000});
      if (s.ctx.sampleRate !== 16000) throw Error('This browser cannot capture audio at 16 kHz.');
      if (s.ctx.state === 'suspended') {
        status('Click Enable microphone on this page to continue.');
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
        if (e.data === null) { closeMic(s); endInput(s); return; }
        if (s.ready && s.ws.readyState === WebSocket.OPEN) {
          if (s.ws.bufferedAmount > 160000) { fail(s, 'The network is too slow to send audio. Restart dictation.'); return; }
          s.ws.send(e.data);
        } else if (s.buffer.length < 100) s.buffer.push(e.data);
        else fail(s, 'The connection took too long. Restart dictation.');
      };
      connect(s);
    } catch (e) {
      fail(s, e.name === 'NotAllowedError' ? 'Allow microphone access on this page.' : e.message);
    }
  }
  const enable = document.createElement('button');
  enable.textContent = 'Enable microphone';
  enable.onclick = async () => {
    try {
      if (current && current.output && current.output.state === 'suspended') await current.output.resume();
      if (current && current.ctx && current.ctx.state === 'suspended') await current.ctx.resume();
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      stream.getTracks().forEach(t => t.stop());
      if (!current) status('Microphone access granted. Tap the microphone in OVR.');
    } catch { status('Allow microphone access in your browser.'); }
  };
  document.body.appendChild(enable);
  plugin.Init = () => { proxyData('SpeechDetectionInit:'); status('Ready'); };
  plugin.IsAvailable = () => proxyData('SpeechDetectionIsAvailable:true');
  plugin.Start = start;
  plugin.Stop = () => {
    const s = current;
    if (s && s.mode && s.node) {
      if (s.stopping) return;
      s.stopping = true;
      clearTimeout(s.rotate);
      s.node.port.postMessage('flush');
      status('Finishing voice and captions');
      return;
    }
    if (s && !s.stopping) dispose(s, true);
    if (!s || !s.stopping) status('Stopped');
  };
  plugin.Abort = () => { if (current) dispose(current, false); status('Cancelled'); };
  plugin.GetLanguages = () => {
    const dialects = modes.map(m => ({name: m.id, description: m.label, display: m.label}));
    const languages = [{name: 'Gemini', display: 'Gemini', dialects}];
    proxyData('SpeechDetectionGetLanguages:' + encodeURIComponent(JSON.stringify({languages})));
  };
  plugin.SetLanguage = dialect => { mode = modes.find(m => m.id === dialect)?.mode || ''; };
  window.addEventListener('pagehide', plugin.Abort);
})();
