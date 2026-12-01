using System.IO.Pipes;
using System.Net;
using System.Net.Sockets;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;

// Two local WebSocket pairs stand in for the browser and Gemini. OSC uses a
// private ephemeral port so running the build cannot post in an open VRChat world.
static async Task<(WebSocket, WebSocket)> ConnectPair(CancellationToken token)
{
    var name = "leda-smoke-" + Guid.NewGuid().ToString("N");
    var server = new NamedPipeServerStream(name, PipeDirection.InOut, 1, PipeTransmissionMode.Byte, PipeOptions.Asynchronous);
    var client = new NamedPipeClientStream(".", name, PipeDirection.InOut, PipeOptions.Asynchronous);
    await Task.WhenAll(server.WaitForConnectionAsync(token), client.ConnectAsync(token));
    return (WebSocket.CreateFromStream(server, true, null, Timeout.InfiniteTimeSpan),
            WebSocket.CreateFromStream(client, false, null, Timeout.InfiniteTimeSpan));
}

static void Check(bool passed, string message)
{
    if (!passed) throw new InvalidDataException(message);
}

foreach (var mode in new[] { SpeechMode.Japanese, SpeechMode.Mandarin })
{
    using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(8));
    var ct = timeout.Token;
    var setup = JsonSerializer.SerializeToElement(GeminiLive.Setup(mode)).GetProperty("setup");
    var config = setup.GetProperty("generationConfig");
    Check(config.GetProperty("responseModalities")[0].GetString() == "AUDIO" &&
          config.GetProperty("speechConfig").GetProperty("voiceConfig").GetProperty("prebuiltVoiceConfig").GetProperty("voiceName").GetString() == "Leda" &&
          setup.TryGetProperty("outputAudioTranscription", out _), "Expected Leda audio and captions.");
    var instruction = setup.GetProperty("systemInstruction").GetProperty("parts")[0].GetProperty("text").GetString()!;
    Check(instruction.Contains(mode == SpeechMode.Japanese ? "日语" : "逐字复述"), "Wrong language instruction.");

    var (local, browser) = await ConnectPair(ct);
    var (provider, cloud) = await ConnectPair(ct);
    using var bridgeIn = local;
    using var proxy = browser;
    using var fixture = provider;
    using var bridgeOut = cloud;
    using var osc = new UdpClient(new IPEndPoint(IPAddress.Loopback, 0));
    var upload = SpeechBridge.Upload(local, cloud, mode, ct);
    var download = SpeechBridge.Download(cloud, local, mode, (IPEndPoint)osc.Client.LocalEndPoint!, ct);
    byte[] mic = [1, 0, 2, 0];
    await browser.SendAsync(mic.AsMemory(), WebSocketMessageType.Binary, true, ct);
    var input = (await GeminiLive.Read(provider, ct)).GetProperty("realtimeInput").GetProperty("audio");
    Check(input.GetProperty("mimeType").GetString() == "audio/pcm;rate=16000" &&
          mic.SequenceEqual(input.GetProperty("data").GetBytesFromBase64()), "Microphone upload failed.");
    await browser.SendAsync("end"u8.ToArray().AsMemory(), WebSocketMessageType.Text, true, ct);
    Check((await GeminiLive.Read(provider, ct)).GetProperty("realtimeInput").GetProperty("audioStreamEnd").GetBoolean(), "Missing end of input.");

    var words = mode == SpeechMode.Japanese ? "こんにちは" : "你好";
    byte[] voice = [24, 0, 48, 0];
    await GeminiLive.Send(provider, new { serverContent = new {
        modelTurn = new { parts = new[] { new { inlineData = new { mimeType = "audio/pcm;rate=24000", data = voice } } } },
        outputTranscription = new { text = words }
    } }, ct);
    var buffer = new byte[32];
    var frame = await browser.ReceiveAsync(buffer.AsMemory(), ct);
    Check(frame.MessageType == WebSocketMessageType.Binary && buffer[..frame.Count].SequenceEqual(voice), "PCM playback frame mismatch.");
    await GeminiLive.Send(provider, new { serverContent = new { outputTranscription = new { text = "！" }, turnComplete = true } }, ct);
    var expectedCaption = words + "！";
    var packet = (await osc.ReceiveAsync(ct)).Buffer;
    var fields = Encoding.UTF8.GetString(packet).Split('\0', StringSplitOptions.RemoveEmptyEntries);
    Check(packet.Length % 4 == 0 && fields.SequenceEqual(new[] { "/chatbox/input", ",sTF", expectedCaption }), "OSC caption mismatch.");
    Check((await GeminiLive.Read(browser, ct)).GetProperty("turnComplete").GetBoolean(), "Missing end of output.");
    await browser.CloseOutputAsync(WebSocketCloseStatus.NormalClosure, "", ct);
    await upload;
    await provider.CloseOutputAsync(WebSocketCloseStatus.NormalClosure, "", ct);
    try { await download; } catch (ProviderClosed) { }
    Console.WriteLine($"{mode}: Leda setup, microphone upload, playback PCM and OSC caption passed.");
}
