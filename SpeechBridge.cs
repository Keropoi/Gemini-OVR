using System.Diagnostics;
using System.Net;
using System.Net.WebSockets;
using System.Text;

internal static class SpeechBridge
{
    private const int Port = 49735;
    private static readonly SemaphoreSlim Slot = new(1, 1);

    public static async Task Run(bool launchOvr)
    {
        var builder = WebApplication.CreateSlimBuilder();
        builder.Logging.ClearProviders();
        builder.WebHost.ConfigureKestrel(s => s.Listen(IPAddress.Loopback, Port));
        var app = builder.Build();
        app.UseWebSockets();
        app.MapGet("/speech", Handle);
        await app.StartAsync();
        if (launchOvr)
        {
            if (!OvrRunning())
                Process.Start(new ProcessStartInfo("steam://rungameid/1068820") { UseShellExecute = true });
            var deadline = DateTime.UtcNow.AddMinutes(3);
            while (!OvrRunning() && DateTime.UtcNow < deadline) await Task.Delay(1500);
            while (OvrRunning()) await Task.Delay(2000);
            await app.StopAsync();
        }
        else await app.WaitForShutdownAsync();
    }

    private static bool OvrRunning()
    {
        var matches = Process.GetProcessesByName("OVR Toolkit");
        foreach (var process in matches) process.Dispose();
        return matches.Length != 0;
    }

    private static async Task Handle(HttpContext ctx)
    {
        if (!ctx.WebSockets.IsWebSocketRequest || ctx.Request.Host.Value != $"127.0.0.1:{Port}" ||
            ctx.Request.Headers.Origin.ToString() != "http://localhost:5000")
        { ctx.Response.StatusCode = 403; return; }
        if (!await Slot.WaitAsync(0)) { ctx.Response.StatusCode = 409; return; }
        try
        {
            using var local = await ctx.WebSockets.AcceptWebSocketAsync();
            using var life = CancellationTokenSource.CreateLinkedTokenSource(ctx.RequestAborted);
            try
            {
                using var opening = CancellationTokenSource.CreateLinkedTokenSource(life.Token);
                opening.CancelAfter(TimeSpan.FromSeconds(12));
                using var cloud = await GeminiLive.Open(opening.Token);
                await GeminiLive.Send(local, new { ready = true }, life.Token);
                var upload = Upload(local, cloud, life.Token);
                var download = Download(cloud, local, life.Token);
                try
                {
                    var done = await Task.WhenAny(upload, download);
                    await done;
                    if (done == upload && local.State == WebSocketState.Open)
                        await Task.WhenAny(download, Task.Delay(1500, life.Token));
                }
                finally
                {
                    life.Cancel();
                    try { await Task.WhenAll(upload, download); } catch (OperationCanceledException) { }
                }
            }
            catch (Exception error)
            {
                // Exception details can contain provider data. Only return a short status to the local UI.
                if (local.State == WebSocketState.Open)
                {
                    using var brief = new CancellationTokenSource(1500);
                    var message = error is MissingGeminiKey ? error.Message :
                        error is ProviderClosed p ? p.UserMessage : "Connection lost. Check the Gemini-OVR launcher and your network.";
                    try { await GeminiLive.Send(local, new { error = message }, brief.Token); } catch (WebSocketException) { }
                }
            }
            if (local.State is WebSocketState.Open or WebSocketState.CloseReceived)
            {
                using var brief = new CancellationTokenSource(1000);
                try { await local.CloseOutputAsync(WebSocketCloseStatus.NormalClosure, "", brief.Token); } catch (WebSocketException) { }
            }
        }
        finally { Slot.Release(); }
    }

    private static async Task Upload(WebSocket browser, WebSocket cloud, CancellationToken cancel)
    {
        var bytes = new byte[8192];
        while (true)
        {
            var r = await browser.ReceiveAsync(new ArraySegment<byte>(bytes), cancel);
            if (r.MessageType == WebSocketMessageType.Close) return;
            if (!r.EndOfMessage) throw new InvalidDataException("Oversized local frame.");
            if (r.MessageType == WebSocketMessageType.Text && Encoding.ASCII.GetString(bytes, 0, r.Count) == "end")
            {
                await GeminiLive.Send(cloud, new { realtimeInput = new { audioStreamEnd = true } }, cancel);
                return;
            }
            if (r.MessageType != WebSocketMessageType.Binary || r.Count == 0 || r.Count % 2 != 0)
                throw new InvalidDataException("Expected 16-bit PCM.");
            await GeminiLive.Audio(cloud, bytes[..r.Count], cancel);
        }
    }

    private static async Task Download(WebSocket cloud, WebSocket browser, CancellationToken cancel)
    {
        while (true)
        {
            var response = await GeminiLive.Read(cloud, cancel);
            foreach (var (text, final) in GeminiLive.Transcripts(response))
                await GeminiLive.Send(browser, new { text, final }, cancel);
        }
    }
}
