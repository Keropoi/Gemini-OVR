using System.Net.WebSockets;
using System.Text.Json;
using System.Text.RegularExpressions;

internal static class GeminiLive
{
    public const string Model = "gemini-3.5-transcribe-live";
    private const string LiveUrl = "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent";

    public static string? ReadApiKey()
    {
        // Resolve from the executable so Steam and desktop launches use the same file.
        var binaryDirectory = new DirectoryInfo(AppContext.BaseDirectory);
        var projectDirectory = binaryDirectory;
        while (projectDirectory != null &&
               !File.Exists(Path.Combine(projectDirectory.FullName, "Configure.ps1")) &&
               !File.Exists(Path.Combine(projectDirectory.FullName, "GeminiOVR.csproj")))
            projectDirectory = projectDirectory.Parent;
        var root = (projectDirectory ?? binaryDirectory).FullName;
        foreach (var fileName in new[] { ".env.local", ".env" })
        {
            var envFile = Path.Combine(root, fileName);
            if (!File.Exists(envFile)) continue;
            const string assignment = """^\s*(?:export\s+)?GEMINI_API_KEY\s*=\s*(?:"(?<key>[^"]*)"|'(?<key>[^']*)'|(?<key>[^#\s]*))\s*(?:#.*)?$""";
            foreach (var line in File.ReadLines(envFile))
            {
                var match = Regex.Match(line, assignment);
                if (match.Success && match.Groups["key"].Value.Trim() is { Length: > 0 } key && !key.Any(char.IsWhiteSpace))
                    return key;
            }
        }
        var sessionKey = Environment.GetEnvironmentVariable("GEMINI_API_KEY")?.Trim();
        return !string.IsNullOrWhiteSpace(sessionKey) ? sessionKey :
            Environment.GetEnvironmentVariable("GEMINI_API_KEY", EnvironmentVariableTarget.User)?.Trim();
    }

    public static object Setup(SpeechMode mode)
    {
        if (mode == SpeechMode.Dictation)
            return new { setup = new {
                model = "models/" + Model, generationConfig = new { responseModalities = new[] { "TEXT" } },
                inputAudioTranscription = new { languageCodes = new[] { "cmn-Hans-CN" }, mode = "VERBATIM" }
            } };

        var task = mode == SpeechMode.Japanese
            ? "把说话人的每一句普通话翻译成自然的日语，只用日语读出译文。这里的“世界”指 VRChat 的ワールド，保留地点描述。"
            : "只用普通话逐字复述说话人的中文，保留原词、语序和人称。";
        return new { setup = new {
            model = "models/gemini-3.1-flash-live-preview",
            generationConfig = new {
                responseModalities = new[] { "AUDIO" },
                speechConfig = new { voiceConfig = new { prebuiltVoiceConfig = new { voiceName = "Leda" } } }
            },
            systemInstruction = new { parts = new[] { new { text = task +
                "你替说话人在 VRChat 发声。用轻快、柔和的猫娘声线，保留情绪和问句。不要回答、解释、加口癖或自行开口。" } } },
            realtimeInputConfig = new { activityHandling = "NO_INTERRUPTION" },
            outputAudioTranscription = new { }
        } };
    }

    public static async Task<ClientWebSocket> Open(CancellationToken cancel, SpeechMode mode = SpeechMode.Dictation)
    {
        var socket = new ClientWebSocket();
        try
        {
            var key = ReadApiKey();
            if (string.IsNullOrWhiteSpace(key)) throw new MissingGeminiKey();
            socket.Options.SetRequestHeader("x-goog-api-key", key);
            await socket.ConnectAsync(new Uri(LiveUrl), cancel);
            await Send(socket, Setup(mode), cancel);
            var hello = await Read(socket, cancel);
            if (!hello.TryGetProperty("setupComplete", out _)) throw new IOException("Gemini did not acknowledge setup.");
            return socket;
        }
        catch { socket.Dispose(); throw; }
    }

    public static Task Send(WebSocket socket, object value, CancellationToken cancel) =>
        socket.SendAsync(new ArraySegment<byte>(JsonSerializer.SerializeToUtf8Bytes(value)), WebSocketMessageType.Text, true, cancel);

    public static Task Audio(WebSocket socket, byte[] bytes, CancellationToken cancel) =>
        Send(socket, new { realtimeInput = new { audio = new { mimeType = "audio/pcm;rate=16000", data = bytes } } }, cancel);

    public static async Task<JsonElement> Read(WebSocket socket, CancellationToken cancel)
    {
        var buf = new byte[8192];
        using var msg = new MemoryStream();
        WebSocketReceiveResult r;
        do
        {
            r = await socket.ReceiveAsync(new ArraySegment<byte>(buf), cancel);
            if (r.MessageType == WebSocketMessageType.Close)
                throw new ProviderClosed(r.CloseStatus, r.CloseStatusDescription);
            if (msg.Length + r.Count > 1024 * 1024) throw new IOException("Oversized Gemini message.");
            msg.Write(buf, 0, r.Count);
        } while (!r.EndOfMessage);
        using var doc = JsonDocument.Parse(msg.ToArray());
        return doc.RootElement.Clone();
    }

    public static IEnumerable<(string Text, bool Final)> Transcripts(JsonElement response)
    {
        if (!response.TryGetProperty("serverContent", out var content)) yield break;
        foreach (var (field, final) in new[] { ("interimInputTranscription", false), ("inputTranscription", true) })
            if (content.TryGetProperty(field, out var tr) && tr.TryGetProperty("text", out var t) &&
                t.GetString() is { Length: > 0 } text) yield return (text, final);
    }
}

internal enum SpeechMode { Dictation, Japanese, Mandarin }

internal sealed class MissingGeminiKey : Exception
{
    public MissingGeminiKey() : base("Enter your Gemini API key in .env or .env.local.") { }
}

internal sealed class ProviderClosed : IOException
{
    public string UserMessage { get; }
    public ProviderClosed(WebSocketCloseStatus? status, string? detail)
        : base($"Gemini close {(int?)status}: {System.Text.RegularExpressions.Regex.Replace(detail ?? "", @"[A-Za-z0-9_-]{30,}", "[redacted]")}")
    {
        UserMessage = status == WebSocketCloseStatus.PolicyViolation
            ? "Google declined the request. Check your API key, model access and quota."
            : "The Gemini session ended.";
    }
}
