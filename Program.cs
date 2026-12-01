using System.Runtime.InteropServices;

internal class Program
{
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int MessageBoxW(IntPtr owner, string message, string title, uint flags);
    static async Task<int> Main(string[] args)
    {
        if (args.SequenceEqual(new[] { "--check-key" }))
            return string.IsNullOrWhiteSpace(GeminiLive.ReadApiKey()) ? 1 : 0;
        if (args.Length == 2 && args[0] == "--test-pcm")
        {
            using var limit = new CancellationTokenSource(TimeSpan.FromSeconds(30));
            using var cloud = await GeminiLive.Open(limit.Token);
            Console.WriteLine("Gemini setup accepted.");
            var audio = await File.ReadAllBytesAsync(args[1], limit.Token);
            for (int i = 0; i < audio.Length; i += 3200)
            {
                await GeminiLive.Audio(cloud, audio[i..Math.Min(i + 3200, audio.Length)], limit.Token);
                await Task.Delay(100, limit.Token);
            }
            await GeminiLive.Send(cloud, new { realtimeInput = new { audioStreamEnd = true } }, limit.Token);
            while (true)
            {
                foreach (var result in GeminiLive.Transcripts(await GeminiLive.Read(cloud, limit.Token)))
                    if (result.Final) { Console.WriteLine("Synthetic test transcript: " + result.Text); return 0; }
            }
        }
        if (args.Length == 0 || args.SequenceEqual(new[] { "--bridge" }))
        {
            try { await SpeechBridge.Run(args.Length == 0); return 0; }
            catch (Exception ex) when (args.Length == 0) {
                MessageBoxW(IntPtr.Zero, ex.Message, "Gemini-OVR", 0x10);
                return 1;
            }
        }
        return 2;
    }
}
